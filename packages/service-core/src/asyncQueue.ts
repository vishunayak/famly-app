import crypto from 'node:crypto';
import express, { type Express, type Request, type Response, type Router } from 'express';
import { createDatabaseAdapter } from './firestoreDb';
import type { DatabasePort } from './ports';
import { generateId, logError, logInfo, okResponse } from './index';
import {
  createQueueBrokerFromEnv,
  parseAwsSqsEventBody,
  parseGcpPubSubPushBody,
  resolveQueueProviderKind,
  type QueueBrokerPort,
  type QueueProviderKind,
} from './queueBrokers';

export const QUEUE_TOPICS = {
  FLYWHEEL_EVENT_INGEST: 'flywheel.event.ingest',
  WHATSAPP_WEBHOOK_PROCESS: 'whatsapp.webhook.process',
  MEDICAL_RECORD_PARSE: 'medical.record.parse',
  NOTIFICATION_DISPATCH: 'notification.dispatch',
  BRAIN_TAG_EXTRACT: 'brain.tag.extract',
} as const;

export type QueueTopic = (typeof QUEUE_TOPICS)[keyof typeof QUEUE_TOPICS] | (string & {});

export type JobStatus = 'queued' | 'processing' | 'completed' | 'dead_letter';
export type JobPriority = 'high' | 'normal' | 'low';

export interface JobErrorAttempt {
  attempt: number;
  error: string;
  failedAt: string;
  retryScheduledAt?: string;
}

export interface QueueJob<TPayload = Record<string, unknown>, TResult = unknown> {
  id: string;
  topic: QueueTopic;
  householdId: string;
  idempotencyKey?: string;
  priority: JobPriority;
  status: JobStatus;
  payload: TPayload;
  result?: TResult;
  attempts: number;
  maxAttempts: number;
  backoffBaseMs: number;
  maxBackoffMs: number;
  jitterRatio: number;
  nextRunAt: string;
  leaseExpiresAt?: string;
  lastError?: string;
  errorHistory: JobErrorAttempt[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  deadLetteredAt?: string;
}

export interface EnqueueOptions {
  householdId?: string;
  idempotencyKey?: string;
  priority?: JobPriority;
  maxAttempts?: number;
  initialDelayMs?: number;
  backoffBaseMs?: number;
  maxBackoffMs?: number;
  jitterRatio?: number;
}

export interface EnqueueResult {
  jobId: string;
  topic: QueueTopic;
  status: JobStatus;
  deduplicated: boolean;
  nextRunAt: string;
}

export interface QueueStats {
  service: string;
  provider: QueueProviderKind;
  workerRunning: boolean;
  inFlightCount: number;
  maxConcurrency: number;
  counts: Record<JobStatus, number>;
  byTopic: Record<string, Record<JobStatus, number>>;
  dlqCount: number;
}

export interface AsyncQueuePort {
  enqueue<T = Record<string, unknown>>(
    topic: QueueTopic,
    payload: T,
    options?: EnqueueOptions
  ): Promise<EnqueueResult>;
  processExternalDelivery(job: QueueJob): Promise<{ ok: boolean; status: JobStatus; result?: unknown; error?: string }>;
  getJob(jobId: string): Promise<QueueJob | null>;
  listJobs(filter?: { topic?: string; status?: JobStatus; householdId?: string }): Promise<QueueJob[]>;
  listDeadLetters(topic?: string): Promise<QueueJob[]>;
  replayDeadLetter(jobId: string): Promise<QueueJob | null>;
  getStats(): Promise<QueueStats>;
  registerHandler<TPayload = Record<string, unknown>, TResult = unknown>(
    topic: QueueTopic,
    handler: (job: QueueJob<TPayload, TResult>) => Promise<TResult>
  ): void;
  drainOnce(): Promise<{ processed: number; succeeded: number; retried: number; deadLettered: number }>;
  startWorker(): void;
  stopWorker(): void;
}

/**
 * Throw inside a queue handler when an error is permanent (e.g. invalid payload)
 * so the job routes straight to the Dead-Letter Queue without wasting retries.
 */
export class NonRetryableJobError extends Error {
  readonly nonRetryable = true;
  constructor(message: string) {
    super(message);
    this.name = 'NonRetryableJobError';
  }
}

export interface DurableAsyncQueueConfig {
  serviceName: string;
  jobsCollection?: string;
  dlqCollection?: string;
  pollIntervalMs?: number;
  maxConcurrency?: number;
  leaseMs?: number;
  defaultMaxAttempts?: number;
  defaultBackoffBaseMs?: number;
  defaultMaxBackoffMs?: number;
  defaultJitterRatio?: number;
  db?: DatabasePort<QueueJob>;
  dlqDb?: DatabasePort<QueueJob>;
  broker?: QueueBrokerPort | null;
  nowFn?: () => number;
  randomFn?: () => number;
}

const PRIORITY_WEIGHT: Record<JobPriority, number> = {
  high: 0,
  normal: 1,
  low: 2,
};

function computeDeterministicJobId(topic: string, householdId: string, idempotencyKey: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${topic}::${householdId}::${idempotencyKey.trim()}`)
    .digest('hex')
    .slice(0, 24);
  return `job_${hash}`;
}

export function computeBackoffDelayMs(params: {
  attempt: number;
  backoffBaseMs: number;
  maxBackoffMs: number;
  jitterRatio: number;
  randomFn?: () => number;
}): number {
  const exp = Math.min(params.maxBackoffMs, params.backoffBaseMs * Math.pow(2, Math.max(0, params.attempt - 1)));
  const rand = (params.randomFn ?? Math.random)();
  const jitter = Math.round(exp * params.jitterRatio * Math.max(0, Math.min(1, rand)));
  return Math.round(exp + jitter);
}

/**
 * Durable Asynchronous Queue with:
 * - Enqueue-time deduplication via `idempotencyKey`
 * - Exponential backoff + jitter retries
 * - Visibility lease locks + crashed-worker lease recovery
 * - Priority ordering (`high` > `normal` > `low`) + bounded worker concurrency
 * - Dead-Letter Queue (DLQ) persistence + one-click replay
 * - Cloud-agnostic storage (Firestore Emulator / GCP Firestore / Memory) + optional Pub/Sub push hook
 */
export class DurableAsyncQueue implements AsyncQueuePort {
  private readonly serviceName: string;
  private readonly jobsCollection: string;
  private readonly dlqCollection: string;
  private readonly pollIntervalMs: number;
  private readonly maxConcurrency: number;
  private readonly leaseMs: number;
  private readonly defaultMaxAttempts: number;
  private readonly defaultBackoffBaseMs: number;
  private readonly defaultMaxBackoffMs: number;
  private readonly defaultJitterRatio: number;
  private readonly db: DatabasePort<QueueJob>;
  private readonly dlqDb: DatabasePort<QueueJob>;
  private readonly broker: QueueBrokerPort | null;
  private readonly nowFn: () => number;
  private readonly randomFn: () => number;

  private readonly handlers = new Map<
    string,
    (job: QueueJob<any, any>) => Promise<any>
  >();
  private inFlight = new Set<string>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private draining = false;

  constructor(config: DurableAsyncQueueConfig) {
    this.serviceName = config.serviceName;
    this.jobsCollection = config.jobsCollection ?? 'async_queue_jobs';
    this.dlqCollection = config.dlqCollection ?? 'async_queue_dlq';
    this.pollIntervalMs = config.pollIntervalMs ?? Number(process.env.QUEUE_POLL_INTERVAL_MS || 500);
    this.maxConcurrency = config.maxConcurrency ?? Number(process.env.QUEUE_MAX_CONCURRENCY || 4);
    this.leaseMs = config.leaseMs ?? Number(process.env.QUEUE_LEASE_MS || 30_000);
    this.defaultMaxAttempts = config.defaultMaxAttempts ?? Number(process.env.QUEUE_MAX_ATTEMPTS || 5);
    this.defaultBackoffBaseMs = config.defaultBackoffBaseMs ?? Number(process.env.QUEUE_BACKOFF_BASE_MS || 500);
    this.defaultMaxBackoffMs = config.defaultMaxBackoffMs ?? Number(process.env.QUEUE_MAX_BACKOFF_MS || 30_000);
    this.defaultJitterRatio = config.defaultJitterRatio ?? 0.3;
    this.db = config.db ?? createDatabaseAdapter<QueueJob>();
    this.dlqDb = config.dlqDb ?? this.db;
    this.broker = config.broker !== undefined ? config.broker : createQueueBrokerFromEnv();
    this.nowFn = config.nowFn ?? (() => Date.now());
    this.randomFn = config.randomFn ?? (() => Math.random());
  }

  registerHandler<TPayload = Record<string, unknown>, TResult = unknown>(
    topic: QueueTopic,
    handler: (job: QueueJob<TPayload, TResult>) => Promise<TResult>
  ): void {
    this.handlers.set(topic, handler);
  }

  async enqueue<T = Record<string, unknown>>(
    topic: QueueTopic,
    payload: T,
    options: EnqueueOptions = {}
  ): Promise<EnqueueResult> {
    const householdId = options.householdId || 'global';
    const nowMs = this.nowFn();
    const nowIso = new Date(nowMs).toISOString();
    const jobId = options.idempotencyKey
      ? computeDeterministicJobId(topic, householdId, options.idempotencyKey)
      : generateId('job');

    if (options.idempotencyKey) {
      const existing = await this.db.getById(this.jobsCollection, jobId);
      if (existing && existing.status !== 'dead_letter') {
        return {
          jobId: existing.id,
          topic: existing.topic,
          status: existing.status,
          deduplicated: true,
          nextRunAt: existing.nextRunAt,
        };
      }
    }

    const nextRunAt = new Date(nowMs + Math.max(0, options.initialDelayMs ?? 0)).toISOString();
    const job: QueueJob<T> = {
      id: jobId,
      topic,
      householdId,
      idempotencyKey: options.idempotencyKey,
      priority: options.priority ?? 'normal',
      status: 'queued',
      payload,
      attempts: 0,
      maxAttempts: Math.max(1, options.maxAttempts ?? this.defaultMaxAttempts),
      backoffBaseMs: Math.max(10, options.backoffBaseMs ?? this.defaultBackoffBaseMs),
      maxBackoffMs: Math.max(50, options.maxBackoffMs ?? this.defaultMaxBackoffMs),
      jitterRatio: options.jitterRatio ?? this.defaultJitterRatio,
      nextRunAt,
      errorHistory: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await this.db.put(this.jobsCollection, job as QueueJob);

    // Cloud broker dispatch: GCP Cloud Pub/Sub (`gcp_pubsub`) or AWS SQS (`aws_sqs`)
    if (this.broker) {
      let lastBrokerErr: unknown = null;
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
          const published = await this.broker.publish(job as QueueJob);
          logInfo(this.serviceName, 'queue_broker_published', {
            provider: published.provider,
            jobId: job.id,
            brokerMessageId: published.brokerMessageId,
            destination: published.destination,
          });
          lastBrokerErr = null;
          break;
        } catch (err) {
          lastBrokerErr = err;
        }
      }
      if (lastBrokerErr) {
        logError(
          this.serviceName,
          `External broker (${this.broker.provider}) publish failed for ${job.id}; job remains persisted in durable queue for fallback/replay`,
          lastBrokerErr
        );
      }
    }

    return {
      jobId: job.id,
      topic: job.topic,
      status: job.status,
      deduplicated: false,
      nextRunAt: job.nextRunAt,
    };
  }

  /**
   * Executes a job delivered externally by GCP Cloud Pub/Sub push or AWS SQS consumer
   * using the exact same handler, state persistence, and DLQ semantics.
   */
  async processExternalDelivery(
    job: QueueJob
  ): Promise<{ ok: boolean; status: JobStatus; result?: unknown; error?: string }> {
    const handler = this.handlers.get(job.topic);
    if (!handler) {
      return { ok: false, status: 'dead_letter', error: `No handler registered for topic ${job.topic}` };
    }
    const existing = await this.db.getById(this.jobsCollection, job.id);
    if (existing?.status === 'completed') {
      return { ok: true, status: 'completed', result: existing.result };
    }
    const nowIso = new Date(this.nowFn()).toISOString();
    const attemptNum = (existing?.attempts ?? job.attempts ?? 0) + 1;
    const running: QueueJob = {
      ...(existing ?? job),
      status: 'processing',
      attempts: attemptNum,
      updatedAt: nowIso,
    };
    await this.db.put(this.jobsCollection, running);
    try {
      const result = await handler(running);
      const doneIso = new Date(this.nowFn()).toISOString();
      await this.db.put(this.jobsCollection, {
        ...running,
        status: 'completed',
        result,
        completedAt: doneIso,
        updatedAt: doneIso,
      });
      return { ok: true, status: 'completed', result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err ?? 'Unknown error');
      const isNonRetryable =
        err instanceof NonRetryableJobError ||
        Boolean((err as { nonRetryable?: boolean })?.nonRetryable);
      const failIso = new Date(this.nowFn()).toISOString();
      const nextStatus: JobStatus =
        isNonRetryable || attemptNum >= running.maxAttempts ? 'dead_letter' : 'queued';
      const failed: QueueJob = {
        ...running,
        status: nextStatus,
        lastError: message,
        deadLetteredAt: nextStatus === 'dead_letter' ? failIso : undefined,
        updatedAt: failIso,
        errorHistory: [
          ...(running.errorHistory || []),
          { attempt: attemptNum, error: message, failedAt: failIso },
        ],
      };
      await this.db.put(this.jobsCollection, failed);
      if (nextStatus === 'dead_letter') {
        await this.dlqDb.put(this.dlqCollection, failed);
      }
      return { ok: false, status: nextStatus, error: message };
    }
  }

  async getJob(jobId: string): Promise<QueueJob | null> {
    return this.db.getById(this.jobsCollection, jobId);
  }

  async listJobs(filter?: { topic?: string; status?: JobStatus; householdId?: string }): Promise<QueueJob[]> {
    const all = await this.db.list(this.jobsCollection);
    return all
      .filter((j) => {
        if (filter?.topic && j.topic !== filter.topic) return false;
        if (filter?.status && j.status !== filter.status) return false;
        if (filter?.householdId && j.householdId !== filter.householdId) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listDeadLetters(topic?: string): Promise<QueueJob[]> {
    const all = await this.dlqDb.list(this.dlqCollection);
    return all
      .filter((j) => !topic || j.topic === topic)
      .sort((a, b) => (b.deadLetteredAt || b.updatedAt).localeCompare(a.deadLetteredAt || a.updatedAt));
  }

  async replayDeadLetter(jobId: string): Promise<QueueJob | null> {
    const dead = (await this.dlqDb.getById(this.dlqCollection, jobId)) ?? (await this.db.getById(this.jobsCollection, jobId));
    if (!dead) return null;

    const nowIso = new Date(this.nowFn()).toISOString();
    const requeued: QueueJob = {
      ...dead,
      status: 'queued',
      attempts: 0,
      nextRunAt: nowIso,
      leaseExpiresAt: undefined,
      deadLetteredAt: undefined,
      lastError: undefined,
      updatedAt: nowIso,
    };

    await this.db.put(this.jobsCollection, requeued);
    await this.dlqDb.delete(this.dlqCollection, jobId).catch(() => undefined);
    logInfo(this.serviceName, 'queue_dlq_replayed', { jobId, topic: requeued.topic });
    return requeued;
  }

  async getStats(): Promise<QueueStats> {
    const [jobs, dlq] = await Promise.all([
      this.db.list(this.jobsCollection),
      this.dlqDb.list(this.dlqCollection),
    ]);
    const counts: Record<JobStatus, number> = {
      queued: 0,
      processing: 0,
      completed: 0,
      dead_letter: 0,
    };
    const byTopic: Record<string, Record<JobStatus, number>> = {};

    for (const j of jobs) {
      counts[j.status] = (counts[j.status] || 0) + 1;
      if (!byTopic[j.topic]) {
        byTopic[j.topic] = { queued: 0, processing: 0, completed: 0, dead_letter: 0 };
      }
      byTopic[j.topic][j.status] += 1;
    }

    const provider: QueueProviderKind = this.broker
      ? this.broker.provider
      : resolveQueueProviderKind();

    return {
      service: this.serviceName,
      provider,
      workerRunning: this.pollTimer !== null,
      inFlightCount: this.inFlight.size,
      maxConcurrency: this.maxConcurrency,
      counts,
      byTopic,
      dlqCount: dlq.length,
    };
  }

  async drainOnce(): Promise<{
    processed: number;
    succeeded: number;
    retried: number;
    deadLettered: number;
  }> {
    if (this.draining || this.handlers.size === 0) {
      return { processed: 0, succeeded: 0, retried: 0, deadLettered: 0 };
    }
    this.draining = true;

    let processed = 0;
    let succeeded = 0;
    let retried = 0;
    let deadLettered = 0;

    try {
      const availableSlots = Math.max(0, this.maxConcurrency - this.inFlight.size);
      if (availableSlots === 0) {
        return { processed: 0, succeeded: 0, retried: 0, deadLettered: 0 };
      }

      const nowMs = this.nowFn();
      const allJobs = await this.db.list(this.jobsCollection);
      const dueJobs = allJobs
        .filter((j) => {
          if (!this.handlers.has(j.topic)) return false;
          if (this.inFlight.has(j.id)) return false;
          if (j.status === 'queued') {
            return Date.parse(j.nextRunAt) <= nowMs;
          }
          // Crash recovery: reclaim expired processing leases
          if (j.status === 'processing' && j.leaseExpiresAt) {
            return Date.parse(j.leaseExpiresAt) <= nowMs;
          }
          return false;
        })
        .sort((a, b) => {
          const prioDiff = (PRIORITY_WEIGHT[a.priority] ?? 1) - (PRIORITY_WEIGHT[b.priority] ?? 1);
          if (prioDiff !== 0) return prioDiff;
          return a.nextRunAt.localeCompare(b.nextRunAt);
        })
        .slice(0, availableSlots);

      const executions = dueJobs.map(async (job) => {
        const handler = this.handlers.get(job.topic);
        if (!handler) return;

        this.inFlight.add(job.id);
        processed += 1;

        const attemptNum = job.attempts + 1;
        const startMs = this.nowFn();
        const claimed: QueueJob = {
          ...job,
          status: 'processing',
          attempts: attemptNum,
          leaseExpiresAt: new Date(startMs + this.leaseMs).toISOString(),
          updatedAt: new Date(startMs).toISOString(),
        };
        await this.db.put(this.jobsCollection, claimed);

        try {
          const result = await handler(claimed);
          const doneIso = new Date(this.nowFn()).toISOString();
          await this.db.put(this.jobsCollection, {
            ...claimed,
            status: 'completed',
            result,
            leaseExpiresAt: undefined,
            completedAt: doneIso,
            updatedAt: doneIso,
          });
          succeeded += 1;
        } catch (err) {
          const failMs = this.nowFn();
          const failIso = new Date(failMs).toISOString();
          const message = err instanceof Error ? err.message : String(err ?? 'Unknown job error');
          const isNonRetryable =
            err instanceof NonRetryableJobError ||
            Boolean((err as { nonRetryable?: boolean })?.nonRetryable);

          if (isNonRetryable || attemptNum >= claimed.maxAttempts) {
            const dead: QueueJob = {
              ...claimed,
              status: 'dead_letter',
              leaseExpiresAt: undefined,
              lastError: message,
              deadLetteredAt: failIso,
              updatedAt: failIso,
              errorHistory: [
                ...(claimed.errorHistory || []),
                { attempt: attemptNum, error: message, failedAt: failIso },
              ],
            };
            await this.db.put(this.jobsCollection, dead);
            await this.dlqDb.put(this.dlqCollection, dead);
            deadLettered += 1;
            logError(this.serviceName, `queue_job_dead_lettered (${claimed.topic}:${claimed.id})`, err);
          } else {
            const delayMs = computeBackoffDelayMs({
              attempt: attemptNum,
              backoffBaseMs: claimed.backoffBaseMs,
              maxBackoffMs: claimed.maxBackoffMs,
              jitterRatio: claimed.jitterRatio,
              randomFn: this.randomFn,
            });
            const retryIso = new Date(failMs + delayMs).toISOString();
            const retryJob: QueueJob = {
              ...claimed,
              status: 'queued',
              leaseExpiresAt: undefined,
              nextRunAt: retryIso,
              lastError: message,
              updatedAt: failIso,
              errorHistory: [
                ...(claimed.errorHistory || []),
                {
                  attempt: attemptNum,
                  error: message,
                  failedAt: failIso,
                  retryScheduledAt: retryIso,
                },
              ],
            };
            await this.db.put(this.jobsCollection, retryJob);
            retried += 1;
            logInfo(this.serviceName, 'queue_job_retry_scheduled', {
              jobId: claimed.id,
              topic: claimed.topic,
              attempt: attemptNum,
              maxAttempts: claimed.maxAttempts,
              delayMs,
              error: message,
            });
          }
        } finally {
          this.inFlight.delete(job.id);
        }
      });

      await Promise.all(executions);
      return { processed, succeeded, retried, deadLettered };
    } finally {
      this.draining = false;
    }
  }

  startWorker(): void {
    // When running behind external GCP Cloud Pub/Sub push or AWS SQS consumers,
    // allow disabling local DB polling via QUEUE_DISABLE_LOCAL_POLLER=true
    if (String(process.env.QUEUE_DISABLE_LOCAL_POLLER || '').toLowerCase() === 'true') {
      logInfo(this.serviceName, 'queue_local_poller_disabled_for_cloud_broker', {
        provider: this.broker?.provider ?? resolveQueueProviderKind(),
      });
      return;
    }
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => {
      void this.drainOnce().catch((err) => logError(this.serviceName, 'queue_worker_tick_error', err));
    }, this.pollIntervalMs);
    if (typeof this.pollTimer.unref === 'function') {
      this.pollTimer.unref();
    }
    logInfo(this.serviceName, 'queue_worker_started', {
      pollIntervalMs: this.pollIntervalMs,
      maxConcurrency: this.maxConcurrency,
      topics: Array.from(this.handlers.keys()),
    });
  }

  stopWorker(): void {
    if (!this.pollTimer) return;
    clearInterval(this.pollTimer);
    this.pollTimer = null;
  }
}

export function createAsyncQueue(config: DurableAsyncQueueConfig): DurableAsyncQueue {
  return new DurableAsyncQueue(config);
}

/**
 * Mounts standardized queue observability, job status, DLQ inspection, and replay endpoints
 * on any microservice router or Express app.
 */
export function mountQueueAdminRoutes(
  target: Express | Router,
  basePath: string,
  queue: AsyncQueuePort,
  serviceName: string
): void {
  const prefix = basePath.replace(/\/+$/, '');
  const router = express.Router();

  router.get('/stats', async (_req: Request, res: Response) => {
    const stats = await queue.getStats();
    okResponse(res, serviceName, stats);
  });

  router.get('/jobs/:jobId', async (req: Request, res: Response) => {
    const job = await queue.getJob(String(req.params.jobId));
    if (!job) {
      res.status(404).json({ ok: false, service: serviceName, error: 'Queue job not found' });
      return;
    }
    okResponse(res, serviceName, { job });
  });

  router.get('/dlq', async (req: Request, res: Response) => {
    const topic = typeof req.query.topic === 'string' ? req.query.topic : undefined;
    const deadLetters = await queue.listDeadLetters(topic);
    okResponse(res, serviceName, { count: deadLetters.length, deadLetters });
  });

  router.post('/dlq/:jobId/replay', async (req: Request, res: Response) => {
    const replayed = await queue.replayDeadLetter(String(req.params.jobId));
    if (!replayed) {
      res.status(404).json({ ok: false, service: serviceName, error: 'Dead-letter job not found' });
      return;
    }
    okResponse(res, serviceName, { replayed: true, job: replayed });
  });

  router.post('/drain', async (_req: Request, res: Response) => {
    const summary = await queue.drainOnce();
    okResponse(res, serviceName, summary);
  });

  // Cloud-native push consumer endpoint for GCP Cloud Pub/Sub subscriptions
  router.post('/push/pubsub', async (req: Request, res: Response) => {
    const job = parseGcpPubSubPushBody(req.body);
    if (!job) {
      // 400 tells Pub/Sub this payload is malformed (do not infinite-retry)
      res.status(400).json({ ok: false, service: serviceName, error: 'Invalid Pub/Sub push envelope' });
      return;
    }
    const outcome = await queue.processExternalDelivery(job);
    if (outcome.ok || outcome.status === 'dead_letter') {
      // 200 ACK stops Pub/Sub retries (either completed or permanently dead-lettered)
      okResponse(res, serviceName, { provider: 'gcp_pubsub', ...outcome });
      return;
    }
    // 503 NACK triggers GCP Cloud Pub/Sub native exponential backoff retry & Dead-Letter Topic
    res.status(503).json({
      service: serviceName,
      provider: 'gcp_pubsub',
      status: outcome.status,
      error: outcome.error,
      ok: false,
    });
  });

  // Cloud-native consumer endpoint for AWS SQS batch events (EventBridge Pipes / Lambda / ECS bridge)
  router.post('/push/sqs', async (req: Request, res: Response) => {
    const jobs = parseAwsSqsEventBody(req.body);
    if (jobs.length === 0) {
      res.status(400).json({ ok: false, service: serviceName, error: 'No valid SQS job records found' });
      return;
    }
    const batchItemFailures: Array<{ itemIdentifier: string }> = [];
    const results: Array<{ jobId: string; status: JobStatus; ok: boolean }> = [];
    for (const job of jobs) {
      const outcome = await queue.processExternalDelivery(job);
      results.push({ jobId: job.id, status: outcome.status, ok: outcome.ok });
      if (!outcome.ok && outcome.status !== 'dead_letter') {
        batchItemFailures.push({ itemIdentifier: job.id });
      }
    }
    // Supports AWS SQS ReportBatchItemFailures partial-batch retry & RedrivePolicy DLQ
    const statusCode = batchItemFailures.length > 0 && batchItemFailures.length === jobs.length ? 503 : 200;
    res.status(statusCode).json({
      ok: batchItemFailures.length === 0,
      service: serviceName,
      provider: 'aws_sqs',
      results,
      batchItemFailures,
    });
  });

  (target as Router).use(prefix, router);
}
