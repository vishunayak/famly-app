import { Request, Response } from 'express';
import {
  AuthedRequest,
  createServiceApp,
  logError,
  logInfo,
  okResponse,
  startService,
} from '@app/service-core';
import { getBrandConfig } from '@app/shared';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-api-gateway`;
const PORT = Number(process.env.PORT || 8080);
const PROJECT_ID = process.env.GCP_PROJECT_ID || `${brand.appSlug}-app-2026`;
const UPSTREAM_TIMEOUT_MS = Number(process.env.UPSTREAM_TIMEOUT_MS || 15_000);
const GATEWAY_MAX_RETRIES = Number(process.env.GATEWAY_MAX_RETRIES || 2);

const UPSTREAMS = {
  family: process.env.FAMILY_SERVICE_URL || 'http://localhost:8091',
  medical: process.env.MEDICAL_SERVICE_URL || 'http://localhost:8082',
  aiCart: process.env.AI_CART_SERVICE_URL || 'http://localhost:8083',
  catalog: process.env.CATALOG_SERVICE_URL || 'http://localhost:8084',
  onboarding: process.env.ONBOARDING_SERVICE_URL || 'http://localhost:8085',
  recommendation: process.env.RECOMMENDATION_SERVICE_URL || 'http://localhost:8086',
  comparison: process.env.COMPARISON_SERVICE_URL || 'http://localhost:8087',
  notification: process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:8088',
  catalogSearch: process.env.CATALOG_SEARCH_SERVICE_URL || 'http://localhost:8092',
  careBrain: process.env.CARE_BRAIN_SERVICE_URL || 'http://localhost:8093',
  costEngine: process.env.COST_ENGINE_SERVICE_URL || 'http://localhost:8094',
  flywheel: process.env.FLYWHEEL_SERVICE_URL || 'http://localhost:8095',
};

const QUEUE_STAT_TARGETS = [
  { name: 'flywheel', url: `${UPSTREAMS.flywheel}/v1/flywheel/queue/stats` },
  { name: 'aiCart', url: `${UPSTREAMS.aiCart}/v1/voice-notes/queue/stats` },
  { name: 'medical', url: `${UPSTREAMS.medical}/v1/records/queue/stats` },
  { name: 'notification', url: `${UPSTREAMS.notification}/v1/notifications/queue/stats` },
  { name: 'careBrain', url: `${UPSTREAMS.careBrain}/v1/brain/queue/stats` },
];

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.get('/v1/config', (_req: Request, res: Response) => {
  okResponse(res, SERVICE_NAME, {
    brand,
    region: process.env.GCP_REGION || 'asia-south1',
    services: Object.keys(UPSTREAMS),
    resilience: {
      idempotencyHeader: 'Idempotency-Key',
      gatewaySafeRetries: GATEWAY_MAX_RETRIES,
      upstreamTimeoutMs: UPSTREAM_TIMEOUT_MS,
      queueHealthEndpoint: '/v1/queues/health',
    },
  });
});

app.get('/v1/queues/health', async (_req: Request, res: Response) => {
  const results = await Promise.all(
    QUEUE_STAT_TARGETS.map(async (target) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3000);
      try {
        const r = await fetch(target.url, { signal: ctrl.signal });
        if (!r.ok) return { service: target.name, reachable: false, status: r.status, stats: null };
        const json = (await r.json()) as { data?: Record<string, unknown> };
        return { service: target.name, reachable: true, status: r.status, stats: json.data ?? null };
      } catch {
        return { service: target.name, reachable: false, status: 502, stats: null };
      } finally {
        clearTimeout(timer);
      }
    })
  );

  const totals = { queued: 0, processing: 0, completed: 0, dead_letter: 0, dlqCount: 0 };
  for (const r of results) {
    const counts = (r.stats as { counts?: Record<string, number>; dlqCount?: number } | null)?.counts;
    if (counts) {
      totals.queued += counts.queued || 0;
      totals.processing += counts.processing || 0;
      totals.completed += counts.completed || 0;
      totals.dead_letter += counts.dead_letter || 0;
    }
    const dlq = (r.stats as { dlqCount?: number } | null)?.dlqCount;
    if (typeof dlq === 'number') totals.dlqCount += dlq;
  }

  okResponse(res, SERVICE_NAME, {
    totals,
    queues: results,
  });
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function proxyRequest(targetBase: string, req: AuthedRequest, res: Response, overridePath?: string) {
  const url = `${targetBase}${overridePath ?? req.originalUrl}`;
  const headers: Record<string, string> = {
    'content-type': 'application/json',
  };

  const forwardHeaderNames = [
    'authorization',
    'x-household-id',
    'x-coordinator-id',
    'x-coordinator-name',
    'idempotency-key',
    'x-idempotency-key',
    'x-request-id',
    'x-correlation-id',
  ];
  for (const name of forwardHeaderNames) {
    const val = req.header(name);
    if (val) headers[name] = val;
  }
  if (!headers['x-request-id'] && req.requestId) {
    headers['x-request-id'] = req.requestId;
  }

  const method = req.method.toUpperCase();
  const hasIdempotencyKey = Boolean(headers['idempotency-key'] || headers['x-idempotency-key']);
  // Only automatically retry safely idempotent reads OR writes guarded by an explicit Idempotency-Key
  const canSafelyRetry = ['GET', 'HEAD', 'OPTIONS'].includes(method) || hasIdempotencyKey;
  const maxAttempts = canSafelyRetry ? Math.max(1, GATEWAY_MAX_RETRIES) : 1;
  const bodyPayload = ['GET', 'HEAD'].includes(method) ? undefined : JSON.stringify(req.body ?? {});

  let lastErr: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method,
        headers,
        body: bodyPayload,
        signal: ctrl.signal,
      });

      // Retry transient 502/503/504 errors when safe to retry
      if (canSafelyRetry && attempt < maxAttempts && [502, 503, 504].includes(response.status)) {
        const delayMs = 150 * attempt + Math.floor(Math.random() * 100);
        logInfo(SERVICE_NAME, 'gateway_upstream_retry', {
          url,
          method,
          attempt,
          status: response.status,
          delayMs,
        });
        await sleep(delayMs);
        continue;
      }

      const text = await response.text();
      res.status(response.status);
      res.setHeader('content-type', response.headers.get('content-type') || 'application/json');
      for (const respHeader of ['idempotency-key', 'idempotency-replayed', 'retry-after', 'x-request-id']) {
        const val = response.headers.get(respHeader);
        if (val) res.setHeader(respHeader, val);
      }
      res.send(text);
      return;
    } catch (err) {
      lastErr = err;
      if (canSafelyRetry && attempt < maxAttempts) {
        const delayMs = 150 * attempt + Math.floor(Math.random() * 100);
        logInfo(SERVICE_NAME, 'gateway_network_retry', { url, method, attempt, delayMs });
        await sleep(delayMs);
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  logError(SERVICE_NAME, `Upstream request failed: ${url}`, lastErr);
  res.status(502).json({
    ok: false,
    service: SERVICE_NAME,
    error: `Upstream service unavailable (${targetBase}). Ensure the target microservice is running.`,
  });
}

app.use('/v1/family', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.family, req, res));
app.use('/v1/coordinators', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.family, req, res));
app.use('/v1/bills', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.family, req, res));
app.use('/v1/shares', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.family, req, res));
app.use('/v1/public/shares', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.family, req, res));
app.use('/v1/rules', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.family, req, res));
app.use('/v1/records', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.medical, req, res));
app.use('/v1/voice-notes', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.aiCart, req, res));
app.use('/v1/carts', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.aiCart, req, res));
app.use('/v1/orders', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.aiCart, req, res));
app.get('/v1/catalog-search/health', (req: Request, res: Response) =>
  void proxyRequest(UPSTREAMS.catalogSearch, req, res, '/api/v1/health')
);
app.post('/v1/catalog-search', (req: Request, res: Response) =>
  void proxyRequest(UPSTREAMS.catalogSearch, req, res, '/api/v1/search')
);
app.delete('/v1/catalog-search/cache', (req: Request, res: Response) =>
  void proxyRequest(UPSTREAMS.catalogSearch, req, res, '/api/v1/cache')
);
app.use('/v1/catalog', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.catalog, req, res));
app.use('/v1/onboarding', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.onboarding, req, res));
app.use('/v1/recommendations', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.recommendation, req, res));
app.use('/v1/compare', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.comparison, req, res));
app.use('/v1/notifications', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.notification, req, res));
app.use('/v1/brain', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.careBrain, req, res));
app.use('/v1/cost', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.costEngine, req, res));
app.use('/v1/flywheel', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.flywheel, req, res));
app.use('/webhooks/whatsapp', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.aiCart, req, res));

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
