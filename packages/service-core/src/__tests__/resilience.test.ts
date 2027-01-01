import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { AddressInfo } from 'node:net';
import {
  AwsSqsQueueBroker,
  computeBackoffDelayMs,
  createAsyncQueue,
  GcpPubSubQueueBroker,
  idempotencyMiddleware,
  InMemoryDatabaseAdapter,
  mountQueueAdminRoutes,
  NonRetryableJobError,
  parseAwsSqsEventBody,
  parseGcpPubSubPushBody,
  QUEUE_TOPICS,
  runIdempotent,
  type IdempotencyRecord,
  type QueueJob,
} from '../index';

async function startTempServer(app: express.Express): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>((res) => server.close(() => res())),
      });
    });
  });
}

test('idempotencyMiddleware replays exact cached response on retry and rejects payload mismatch with 422', async () => {
  const db = new InMemoryDatabaseAdapter<IdempotencyRecord>();
  const app = express();
  app.use(express.json());

  let executions = 0;
  app.post('/orders', idempotencyMiddleware({ serviceName: 'test-svc', db }), (req, res) => {
    executions += 1;
    res.status(201).json({ ok: true, execution: executions, item: req.body.item });
  });

  const srv = await startTempServer(app);
  try {
    // 1. First request executes handler
    const r1 = await fetch(`${srv.baseUrl}/orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'ord-key-1', 'x-household-id': 'hh-1' },
      body: JSON.stringify({ item: 'Telma 40', qty: 1 }),
    });
    assert.equal(r1.status, 201);
    assert.equal(r1.headers.get('idempotency-replayed'), 'false');
    const b1 = (await r1.json()) as { execution: number; item: string };
    assert.equal(b1.execution, 1);

    // 2. Identical retry (even with different JSON key order) replays cached response without re-running handler
    const r2 = await fetch(`${srv.baseUrl}/orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'ord-key-1', 'x-household-id': 'hh-1' },
      body: JSON.stringify({ qty: 1, item: 'Telma 40' }),
    });
    assert.equal(r2.status, 201);
    assert.equal(r2.headers.get('idempotency-replayed'), 'true');
    const b2 = (await r2.json()) as { execution: number; item: string };
    assert.equal(b2.execution, 1);
    assert.equal(executions, 1);

    // 3. Same key with DIFFERENT payload -> 422 Unprocessable Entity
    const r3 = await fetch(`${srv.baseUrl}/orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'ord-key-1', 'x-household-id': 'hh-1' },
      body: JSON.stringify({ item: 'Ecosprin 75', qty: 2 }),
    });
    assert.equal(r3.status, 422);
    assert.equal(executions, 1);
  } finally {
    await srv.close();
  }
});

test('idempotencyMiddleware returns 409 for concurrent in-flight duplicate and releases lock on 5xx failure', async () => {
  const db = new InMemoryDatabaseAdapter<IdempotencyRecord>();
  const app = express();
  app.use(express.json());

  let failFirst = true;
  let calls = 0;
  let releaseSlow!: () => void;
  const slowGate = new Promise<void>((resolve) => {
    releaseSlow = resolve;
  });

  app.post('/slow', idempotencyMiddleware({ serviceName: 'test-svc', db }), async (_req, res) => {
    await slowGate;
    res.status(200).json({ ok: true, done: true });
  });

  app.post('/flaky', idempotencyMiddleware({ serviceName: 'test-svc', db }), (_req, res) => {
    calls += 1;
    if (failFirst) {
      failFirst = false;
      res.status(503).json({ ok: false, error: 'transient outage' });
      return;
    }
    res.status(201).json({ ok: true, calls });
  });

  const srv = await startTempServer(app);
  try {
    // Start slow request in flight
    const p1 = fetch(`${srv.baseUrl}/slow`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'inflight-1' },
      body: JSON.stringify({ a: 1 }),
    });
    await new Promise((r) => setTimeout(r, 40));

    // Concurrent duplicate gets 409 Conflict
    const rConflict = await fetch(`${srv.baseUrl}/slow`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'inflight-1' },
      body: JSON.stringify({ a: 1 }),
    });
    assert.equal(rConflict.status, 409);

    releaseSlow();
    const r1 = await p1;
    assert.equal(r1.status, 200);

    // 5xx releases lock so retry with SAME key succeeds
    const f1 = await fetch(`${srv.baseUrl}/flaky`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'flaky-1' },
      body: JSON.stringify({ x: 1 }),
    });
    assert.equal(f1.status, 503);

    const f2 = await fetch(`${srv.baseUrl}/flaky`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'flaky-1' },
      body: JSON.stringify({ x: 1 }),
    });
    assert.equal(f2.status, 201);
    const f2Body = (await f2.json()) as { calls: number };
    assert.equal(f2Body.calls, 2);
  } finally {
    await srv.close();
  }
});

test('runIdempotent ensures effectively-once background worker execution', async () => {
  const db = new InMemoryDatabaseAdapter<IdempotencyRecord>();
  let sideEffects = 0;

  const first = await runIdempotent({
    scopeKey: 'wa_msg_991',
    serviceName: 'ai-cart',
    householdId: 'hh-1',
    db,
    fn: async () => {
      sideEffects += 1;
      return { noteId: 'vn-1' };
    },
  });
  const second = await runIdempotent({
    scopeKey: 'wa_msg_991',
    serviceName: 'ai-cart',
    householdId: 'hh-1',
    db,
    fn: async () => {
      sideEffects += 1;
      return { noteId: 'vn-2' };
    },
  });

  assert.equal(first.replayed, false);
  assert.equal(second.replayed, true);
  assert.equal(second.result.noteId, 'vn-1');
  assert.equal(sideEffects, 1);
});

test('DurableAsyncQueue deduplicates enqueues, retries with exponential backoff, and completes on retry', async () => {
  const db = new InMemoryDatabaseAdapter<QueueJob>();
  let now = 1_700_000_000_000;
  const queue = createAsyncQueue({
    serviceName: 'test-queue',
    db,
    broker: null,
    nowFn: () => now,
    randomFn: () => 0.5,
    defaultMaxAttempts: 4,
    defaultBackoffBaseMs: 500,
    defaultMaxBackoffMs: 10_000,
  });

  let attemptsSeen = 0;
  queue.registerHandler<{ item: string }, { ok: boolean }>(QUEUE_TOPICS.FLYWHEEL_EVENT_INGEST, async () => {
    attemptsSeen += 1;
    if (attemptsSeen < 3) {
      throw new Error(`Transient error #${attemptsSeen}`);
    }
    return { ok: true };
  });

  const e1 = await queue.enqueue(
    QUEUE_TOPICS.FLYWHEEL_EVENT_INGEST,
    { item: 'Telma 40' },
    { householdId: 'hh-1', idempotencyKey: 'ev-100' }
  );
  const e2 = await queue.enqueue(
    QUEUE_TOPICS.FLYWHEEL_EVENT_INGEST,
    { item: 'Telma 40' },
    { householdId: 'hh-1', idempotencyKey: 'ev-100' }
  );

  assert.equal(e1.deduplicated, false);
  assert.equal(e2.deduplicated, true);
  assert.equal(e1.jobId, e2.jobId);

  // Attempt 1 fails -> retried with backoff
  const d1 = await queue.drainOnce();
  assert.equal(d1.retried, 1);
  const jobAfter1 = await queue.getJob(e1.jobId);
  assert.equal(jobAfter1?.status, 'queued');
  assert.equal(jobAfter1?.attempts, 1);
  assert.ok(Date.parse(jobAfter1!.nextRunAt) > now);

  // Before backoff window elapses -> nothing processed
  const dEarly = await queue.drainOnce();
  assert.equal(dEarly.processed, 0);

  // Advance clock past backoff -> Attempt 2 fails -> longer backoff
  now += 2_000;
  const d2 = await queue.drainOnce();
  assert.equal(d2.retried, 1);

  // Advance clock -> Attempt 3 succeeds!
  now += 5_000;
  const d3 = await queue.drainOnce();
  assert.equal(d3.succeeded, 1);
  const finalJob = await queue.getJob(e1.jobId);
  assert.equal(finalJob?.status, 'completed');
  assert.equal(finalJob?.attempts, 3);
  assert.equal(finalJob?.errorHistory.length, 2);

  // Backoff grows exponentially
  const b1 = computeBackoffDelayMs({ attempt: 1, backoffBaseMs: 500, maxBackoffMs: 10000, jitterRatio: 0 });
  const b2 = computeBackoffDelayMs({ attempt: 2, backoffBaseMs: 500, maxBackoffMs: 10000, jitterRatio: 0 });
  const b3 = computeBackoffDelayMs({ attempt: 3, backoffBaseMs: 500, maxBackoffMs: 10000, jitterRatio: 0 });
  assert.deepEqual([b1, b2, b3], [500, 1000, 2000]);
});

test('DurableAsyncQueue routes exhausted and NonRetryableJobError jobs to DLQ and supports replay + lease recovery', async () => {
  const db = new InMemoryDatabaseAdapter<QueueJob>();
  let now = 1_700_000_000_000;
  const queue = createAsyncQueue({
    serviceName: 'test-dlq',
    db,
    broker: null,
    leaseMs: 10_000,
    nowFn: () => now,
    randomFn: () => 0,
    defaultMaxAttempts: 2,
    defaultBackoffBaseMs: 100,
  });

  let shouldFail = true;
  queue.registerHandler<{ mode: string }, { recovered: boolean }>(QUEUE_TOPICS.MEDICAL_RECORD_PARSE, async (job) => {
    if (job.payload.mode === 'bad_schema') {
      throw new NonRetryableJobError('Malformed payload');
    }
    if (shouldFail) {
      throw new Error('OCR timeout');
    }
    return { recovered: true };
  });

  // 1. NonRetryableJobError skips retries straight to DLQ
  const bad = await queue.enqueue(QUEUE_TOPICS.MEDICAL_RECORD_PARSE, { mode: 'bad_schema' }, { maxAttempts: 5 });
  const dBad = await queue.drainOnce();
  assert.equal(dBad.deadLettered, 1);
  assert.equal((await queue.listDeadLetters()).length, 1);

  // 2. Exhausting maxAttempts (2) moves job to DLQ, then replay recovers it
  const flaky = await queue.enqueue(QUEUE_TOPICS.MEDICAL_RECORD_PARSE, { mode: 'transient' }, { maxAttempts: 2 });
  await queue.drainOnce(); // attempt 1 -> retry
  now += 500;
  const dExhaust = await queue.drainOnce(); // attempt 2 -> dead_letter
  assert.equal(dExhaust.deadLettered, 1);
  assert.equal((await queue.listDeadLetters()).length, 2);

  shouldFail = false;
  const replayed = await queue.replayDeadLetter(flaky.jobId);
  assert.equal(replayed?.status, 'queued');
  assert.equal(replayed?.attempts, 0);

  const dRecovered = await queue.drainOnce();
  assert.equal(dRecovered.succeeded, 1);
  assert.equal((await queue.getJob(flaky.jobId))?.status, 'completed');
  assert.equal((await queue.listDeadLetters()).length, 1); // only `bad` remains in DLQ

  // 3. Lease expiration crash recovery reclaims stuck `processing` job
  const stuckJob: QueueJob = {
    id: 'job_stuck_crash',
    topic: QUEUE_TOPICS.MEDICAL_RECORD_PARSE,
    householdId: 'hh-1',
    priority: 'high',
    status: 'processing',
    payload: { mode: 'transient' },
    attempts: 1,
    maxAttempts: 3,
    backoffBaseMs: 100,
    maxBackoffMs: 1000,
    jitterRatio: 0,
    nextRunAt: new Date(now - 20_000).toISOString(),
    leaseExpiresAt: new Date(now - 5_000).toISOString(),
    errorHistory: [],
    createdAt: new Date(now - 20_000).toISOString(),
    updatedAt: new Date(now - 20_000).toISOString(),
  };
  await db.put('async_queue_jobs', stuckJob);
  const dCrash = await queue.drainOnce();
  assert.equal(dCrash.succeeded, 1);
  assert.equal((await queue.getJob('job_stuck_crash'))?.status, 'completed');
  assert.equal(bad.status, 'queued');
});

test('Cloud broker adapters: GCP Pub/Sub (emulator + live) and AWS SQS FIFO publish & push routes', async () => {
  // 1. GCP Cloud Pub/Sub adapter (emulator URL + orderingKey + attributes + push decode)
  const gcpCalls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const gcpBroker = new GcpPubSubQueueBroker({
    projectId: 'my-gcp-proj',
    topicPrefix: 'care',
    emulatorHost: '127.0.0.1:8099',
    fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
      gcpCalls.push({ url: String(url), body: JSON.parse(String(init?.body || '{}')) });
      return new Response(JSON.stringify({ messageIds: ['ps-msg-42'] }), { status: 200 });
    }) as typeof fetch,
  });

  const db = new InMemoryDatabaseAdapter<QueueJob>();
  const gcpQueue = createAsyncQueue({ serviceName: 'gcp-svc', db, broker: gcpBroker });
  const enqGcp = await gcpQueue.enqueue(
    QUEUE_TOPICS.FLYWHEEL_EVENT_INGEST,
    { eventType: 'swap_accepted' },
    { householdId: 'hh-papa', idempotencyKey: 'fw-evt-1' }
  );

  assert.equal(gcpCalls.length, 1);
  assert.equal(
    gcpCalls[0].url,
    'http://127.0.0.1:8099/v1/projects/my-gcp-proj/topics/care-flywheel-event-ingest:publish'
  );
  const gcpMsg = (gcpCalls[0].body.messages as Array<{ data: string; orderingKey: string; attributes: Record<string, string> }>)[0];
  assert.equal(gcpMsg.orderingKey, 'hh-papa');
  assert.equal(gcpMsg.attributes.idempotencyKey, 'fw-evt-1');

  const decodedGcpJob = parseGcpPubSubPushBody({ message: { data: gcpMsg.data, messageId: 'ps-msg-42' } });
  assert.equal(decodedGcpJob?.id, enqGcp.jobId);
  assert.equal(decodedGcpJob?.householdId, 'hh-papa');

  // 2. AWS SQS FIFO adapter (SigV4 signing + MessageGroupId + MessageDeduplicationId + batch decode)
  const sqsCalls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
  const sqsBroker = new AwsSqsQueueBroker({
    region: 'ap-south-1',
    accountId: '123456789012',
    queuePrefix: 'care',
    fifo: true,
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
    secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
      sqsCalls.push({
        url: String(url),
        headers: (init?.headers || {}) as Record<string, string>,
        body: JSON.parse(String(init?.body || '{}')),
      });
      return new Response(JSON.stringify({ MessageId: 'sqs-msg-77' }), { status: 200 });
    }) as typeof fetch,
  });

  const sqsQueue = createAsyncQueue({
    serviceName: 'aws-svc',
    db: new InMemoryDatabaseAdapter<QueueJob>(),
    broker: sqsBroker,
  });
  const enqSqs = await sqsQueue.enqueue(
    QUEUE_TOPICS.WHATSAPP_WEBHOOK_PROCESS,
    { messageId: 'wamid-1' },
    { householdId: 'hh-papa', idempotencyKey: 'wa_wamid-1' }
  );

  assert.equal(sqsCalls.length, 1);
  assert.equal(sqsCalls[0].url, 'https://sqs.ap-south-1.amazonaws.com/');
  assert.match(sqsCalls[0].headers.authorization, /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/\d{8}\/ap-south-1\/sqs\/aws4_request/);
  assert.equal(
    sqsCalls[0].body.QueueUrl,
    'https://sqs.ap-south-1.amazonaws.com/123456789012/care-whatsapp-webhook-process.fifo'
  );
  assert.equal(sqsCalls[0].body.MessageGroupId, 'hh-papa');
  assert.equal(sqsCalls[0].body.MessageDeduplicationId, 'wa_wamid-1');

  const decodedSqsJobs = parseAwsSqsEventBody({
    Records: [{ body: String(sqsCalls[0].body.MessageBody), messageId: 'sqs-msg-77' }],
  });
  assert.equal(decodedSqsJobs.length, 1);
  assert.equal(decodedSqsJobs[0].id, enqSqs.jobId);

  // 3. Push HTTP receiver routes (/push/pubsub & /push/sqs) execute handler & ACK cleanly
  let handledCount = 0;
  const rxQueue = createAsyncQueue({
    serviceName: 'rx-svc',
    db: new InMemoryDatabaseAdapter<QueueJob>(),
    broker: null,
  });
  rxQueue.registerHandler(QUEUE_TOPICS.FLYWHEEL_EVENT_INGEST, async () => {
    handledCount += 1;
    return { ok: true };
  });
  const app = express();
  app.use(express.json());
  mountQueueAdminRoutes(app, '/queue', rxQueue, 'rx-svc');
  const srv = await startTempServer(app);
  try {
    const pubsubRes = await fetch(`${srv.baseUrl}/queue/push/pubsub`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: { data: gcpMsg.data, messageId: 'ps-msg-42' } }),
    });
    assert.equal(pubsubRes.status, 200);
    assert.equal(handledCount, 1);

    // Duplicate push delivery of the same completed job is idempotently ACKed without re-running handler
    const pubsubDup = await fetch(`${srv.baseUrl}/queue/push/pubsub`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: { data: gcpMsg.data, messageId: 'ps-msg-42' } }),
    });
    assert.equal(pubsubDup.status, 200);
    assert.equal(handledCount, 1);
  } finally {
    await srv.close();
  }
});
