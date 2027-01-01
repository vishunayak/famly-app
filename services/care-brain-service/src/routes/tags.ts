import { Router, Response } from 'express';
import { INFORMATION_ONLY_DISCLAIMER } from '@app/care-brain';
import {
  AuthedRequest,
  createAsyncQueue,
  idempotencyMiddleware,
  mountQueueAdminRoutes,
  NonRetryableJobError,
  okResponse,
  QUEUE_TOPICS,
  requireHouseholdAuth,
  runIdempotent,
} from '@app/service-core';
import {
  extractTagsWithGeminiOrFallback,
  loadBrainFlywheelContext,
} from '../services/contextLoader';

const FLYWHEEL_SERVICE_URL = process.env.FLYWHEEL_SERVICE_URL || 'http://localhost:8095';

interface TagExtractJobPayload {
  householdId: string;
  productName: string;
  category: 'medicine' | 'grocery';
  rawLabelText?: string;
}

export function createTagsRouter(serviceName: string): Router {
  const router = Router();
  const idem = idempotencyMiddleware({ serviceName });

  const brainQueue = createAsyncQueue({
    serviceName,
    jobsCollection: 'brain_queue_jobs',
    dlqCollection: 'brain_queue_dlq',
    maxConcurrency: 3,
    defaultMaxAttempts: 4,
    defaultBackoffBaseMs: 800,
  });

  brainQueue.registerHandler<TagExtractJobPayload, { provider: string; tags: string[] }>(
    QUEUE_TOPICS.BRAIN_TAG_EXTRACT,
    async (job) => {
      const p = job.payload;
      if (!p || !p.productName) {
        throw new NonRetryableJobError('Tag extraction job missing productName');
      }
      const normKey = `${p.category}_${p.productName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      const { result } = await runIdempotent({
        scopeKey: `brain_tag_${normKey}`,
        serviceName,
        householdId: p.householdId,
        fn: async () => {
          const fw = await loadBrainFlywheelContext(p.householdId);
          const { extraction, provider } = await extractTagsWithGeminiOrFallback(
            p.productName,
            p.category,
            p.rawLabelText,
            fw.promotedTagRules
          );

          // Forward extracted tags to flywheel-service asynchronously with deterministic Idempotency-Key
          await fetch(`${FLYWHEEL_SERVICE_URL}/v1/flywheel/events`, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-household-id': p.householdId,
              'idempotency-key': `fw_tag_${normKey}`,
            },
            body: JSON.stringify({
              eventType: 'llm_tag_extracted',
              clientEventId: `fw_tag_${normKey}`,
              payload: {
                productName: p.productName,
                category: p.category,
                suggestedTags: extraction.tags,
                confidence: extraction.confidence,
              },
            }),
          }).catch(() => undefined);

          return { provider, tags: extraction.tags };
        },
      });
      return result;
    }
  );
  brainQueue.startWorker();

  router.post('/extract-tags', requireHouseholdAuth, idem, async (req: AuthedRequest, res: Response) => {
    const householdId = req.householdId!;
    const body = (req.body || {}) as {
      productName?: string;
      category?: 'medicine' | 'grocery';
      rawLabelText?: string;
    };
    const productName = String(body.productName || '').trim();
    if (!productName) {
      res.status(400).json({ ok: false, service: serviceName, error: 'productName is required' });
      return;
    }
    const category = body.category === 'medicine' ? 'medicine' : 'grocery';

    if (String(req.query.async || '').toLowerCase() === 'true') {
      const normKey = `${category}_${productName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      const enq = await brainQueue.enqueue<TagExtractJobPayload>(
        QUEUE_TOPICS.BRAIN_TAG_EXTRACT,
        { householdId, productName, category, rawLabelText: body.rawLabelText },
        {
          householdId,
          idempotencyKey: req.header('idempotency-key') || normKey,
          priority: 'low',
          maxAttempts: 4,
        }
      );
      okResponse(
        res,
        serviceName,
        {
          jobId: enq.jobId,
          status: enq.status,
          deduplicated: enq.deduplicated,
          statusUrl: `/v1/brain/queue/jobs/${enq.jobId}`,
          disclaimer: INFORMATION_ONLY_DISCLAIMER,
        },
        202
      );
      return;
    }

    const fw = await loadBrainFlywheelContext(householdId);
    const { extraction, provider } = await extractTagsWithGeminiOrFallback(
      productName,
      category,
      body.rawLabelText,
      fw.promotedTagRules
    );

    okResponse(res, serviceName, {
      householdId,
      provider,
      extraction,
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    });
  });

  router.post('/extract-tags-async', requireHouseholdAuth, idem, async (req: AuthedRequest, res: Response) => {
    const householdId = req.householdId!;
    const body = (req.body || {}) as {
      productName?: string;
      category?: 'medicine' | 'grocery';
      rawLabelText?: string;
    };
    const productName = String(body.productName || '').trim();
    if (!productName) {
      res.status(400).json({ ok: false, service: serviceName, error: 'productName is required' });
      return;
    }
    const category = body.category === 'medicine' ? 'medicine' : 'grocery';
    const normKey = `${category}_${productName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    const enq = await brainQueue.enqueue<TagExtractJobPayload>(
      QUEUE_TOPICS.BRAIN_TAG_EXTRACT,
      { householdId, productName, category, rawLabelText: body.rawLabelText },
      {
        householdId,
        idempotencyKey: req.header('idempotency-key') || normKey,
        priority: 'low',
        maxAttempts: 4,
      }
    );
    okResponse(
      res,
      serviceName,
      {
        jobId: enq.jobId,
        status: enq.status,
        deduplicated: enq.deduplicated,
        statusUrl: `/v1/brain/queue/jobs/${enq.jobId}`,
        disclaimer: INFORMATION_ONLY_DISCLAIMER,
      },
      202
    );
  });

  mountQueueAdminRoutes(router, '/queue', brainQueue, serviceName);

  return router;
}
