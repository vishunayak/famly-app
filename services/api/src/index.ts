import { Request, Response } from 'express';
import {
  createServiceApp,
  logError,
  okResponse,
  startService,
} from '@famly/service-core';
import { getBrandConfig } from '@famly/shared';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-api-gateway`;
const PORT = Number(process.env.PORT || 8080);
const PROJECT_ID = process.env.GCP_PROJECT_ID || `${brand.appSlug}-app-2026`;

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
};

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.get('/v1/config', (_req: Request, res: Response) => {
  okResponse(res, SERVICE_NAME, {
    brand,
    region: process.env.GCP_REGION || 'asia-south1',
    services: Object.keys(UPSTREAMS),
  });
});

async function proxyRequest(targetBase: string, req: Request, res: Response, overridePath?: string) {
  const url = `${targetBase}${overridePath ?? req.originalUrl}`;
  const headers: Record<string, string> = {
    'content-type': 'application/json',
  };

  const auth = req.header('authorization');
  if (auth) headers['authorization'] = auth;
  const household = req.header('x-household-id');
  if (household) headers['x-household-id'] = household;
  const coordId = req.header('x-coordinator-id');
  if (coordId) headers['x-coordinator-id'] = coordId;
  const coordName = req.header('x-coordinator-name');
  if (coordName) headers['x-coordinator-name'] = coordName;

  try {
    const response = await fetch(url, {
      method: req.method,
      headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : JSON.stringify(req.body ?? {}),
    });
    const text = await response.text();
    res.status(response.status);
    res.setHeader('content-type', response.headers.get('content-type') || 'application/json');
    res.send(text);
  } catch (err) {
    logError(SERVICE_NAME, `Upstream request failed: ${url}`, err);
    res.status(502).json({
      ok: false,
      service: SERVICE_NAME,
      error: `Upstream service unavailable (${targetBase}). Ensure the target microservice is running.`,
    });
  }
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
app.use('/webhooks/whatsapp', (req: Request, res: Response) => void proxyRequest(UPSTREAMS.aiCart, req, res));

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
