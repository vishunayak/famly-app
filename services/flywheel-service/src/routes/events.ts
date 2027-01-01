import { Router, Response } from 'express';
import {
  AuthedRequest,
  createAsyncQueue,
  generateId,
  idempotencyMiddleware,
  mountQueueAdminRoutes,
  NonRetryableJobError,
  okResponse,
  QUEUE_TOPICS,
  requireHouseholdAuth,
  runIdempotent,
} from '@app/service-core';
import type { FlywheelEvent, FlywheelEventType } from '@app/flywheel-core';
import { ingestFlywheelEvent } from '../store';

export function createEventsRouter(serviceName: string): Router {
  const router = Router();
  const queue = createAsyncQueue({
    serviceName,
    jobsCollection: 'flywheel_queue_jobs',
    dlqCollection: 'flywheel_queue_dlq',
    maxConcurrency: 6,
    defaultMaxAttempts: 5,
    defaultBackoffBaseMs: 400,
  });

  queue.registerHandler<{ event: FlywheelEvent }, { eventId: string; eventCount: number }>(
    QUEUE_TOPICS.FLYWHEEL_EVENT_INGEST,
    async (job) => {
      const ev = job.payload?.event;
      if (!ev || !ev.eventType || !ev.householdId) {
        throw new NonRetryableJobError('Invalid flywheel event payload');
      }
      const { result } = await runIdempotent({
        scopeKey: `fw_ingest_${job.idempotencyKey || ev.id}`,
        serviceName,
        householdId: ev.householdId,
        fn: async () => {
          const ingested = await ingestFlywheelEvent(ev);
          return {
            eventId: ev.id,
            eventCount: ingested.calibration.eventCount,
          };
        },
      });
      return result;
    }
  );
  queue.startWorker();

  const idem = idempotencyMiddleware({ serviceName });

  router.post('/events', requireHouseholdAuth, idem, async (req: AuthedRequest, res: Response) => {
    const householdId = req.householdId!;
    const body = (req.body || {}) as {
      eventType?: FlywheelEventType;
      clientEventId?: string;
      memberId?: string | null;
      payload?: Record<string, unknown>;
      events?: Array<{
        eventType: FlywheelEventType;
        clientEventId?: string;
        memberId?: string | null;
        payload?: Record<string, unknown>;
      }>;
    };

    const incoming = Array.isArray(body.events)
      ? body.events
      : body.eventType
      ? [
          {
            eventType: body.eventType,
            clientEventId: body.clientEventId,
            memberId: body.memberId ?? null,
            payload: body.payload || {},
          },
        ]
      : [];

    if (incoming.length === 0) {
      res.status(400).json({ ok: false, service: serviceName, error: 'eventType or events[] is required' });
      return;
    }

    const forceSync = String(req.query.sync || '').toLowerCase() === 'true';

    if (forceSync) {
      let latestCalibration = null;
      const processed: Array<{ eventId: string; eventType: string }> = [];
      for (const item of incoming.slice(0, 25)) {
        const ev: FlywheelEvent = {
          id: item.clientEventId || generateId('fw'),
          householdId,
          memberId: item.memberId ?? null,
          eventType: item.eventType,
          timestamp: new Date().toISOString(),
          payload: item.payload || {},
        };
        const result = await ingestFlywheelEvent(ev);
        latestCalibration = result.calibration;
        processed.push({ eventId: ev.id, eventType: ev.eventType });
      }
      okResponse(res, serviceName, {
        householdId,
        mode: 'sync',
        processedCount: processed.length,
        processed,
        calibration: latestCalibration,
      });
      return;
    }

    // Default: non-blocking async queue ingestion with deduplication, retries & DLQ
    const reqIdemKey = req.header('idempotency-key') || req.header('x-idempotency-key') || undefined;
    const queuedJobs: Array<{ jobId: string; eventId: string; eventType: string; deduplicated: boolean }> = [];
    let deduplicatedCount = 0;

    for (let idx = 0; idx < Math.min(incoming.length, 25); idx += 1) {
      const item = incoming[idx];
      const eventId = item.clientEventId || generateId('fw');
      const ev: FlywheelEvent = {
        id: eventId,
        householdId,
        memberId: item.memberId ?? null,
        eventType: item.eventType,
        timestamp: new Date().toISOString(),
        payload: item.payload || {},
      };
      const itemIdemKey = item.clientEventId || (reqIdemKey ? `${reqIdemKey}_${idx}` : undefined);
      const enq = await queue.enqueue(
        QUEUE_TOPICS.FLYWHEEL_EVENT_INGEST,
        { event: ev },
        {
          householdId,
          idempotencyKey: itemIdemKey,
          priority: item.eventType === 'generic_confirmed' ? 'high' : 'normal',
          maxAttempts: 5,
        }
      );
      if (enq.deduplicated) deduplicatedCount += 1;
      queuedJobs.push({
        jobId: enq.jobId,
        eventId: ev.id,
        eventType: ev.eventType,
        deduplicated: enq.deduplicated,
      });
    }

    okResponse(
      res,
      serviceName,
      {
        householdId,
        mode: 'async_queued',
        queuedCount: queuedJobs.length - deduplicatedCount,
        deduplicatedCount,
        jobs: queuedJobs,
      },
      202
    );
  });

  mountQueueAdminRoutes(router, '/queue', queue, serviceName);

  return router;
}
