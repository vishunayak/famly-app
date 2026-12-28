import express, { Request, Response } from 'express';
import { executeCatalogSearch, getHealthSnapshot } from './engine/searchEngine';
import { clearSearchCache } from './store/catalogStore';
import type { SearchRequest } from './types';

const PORT = Number(process.env.PORT || 8092);
const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

// Minimal CORS headers for local React Native / Web testing (zero extra dependencies)
app.use((req: Request, res: Response, next) => {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.get('/api/v1/health', (_req: Request, res: Response) => {
  const health = getHealthSnapshot();
  res.status(200).json({
    ok: true,
    service: 'catalog-search-service',
    timestamp: new Date().toISOString(),
    ...health,
  });
});

app.post('/api/v1/search', async (req: Request, res: Response) => {
  const body = (req.body || {}) as Partial<SearchRequest>;
  if (!body.rawQuery || typeof body.rawQuery !== 'string' || !body.rawQuery.trim()) {
    res.status(400).json({
      ok: false,
      error: 'rawQuery is required and must be a non-empty string.',
    });
    return;
  }
  const pincode = typeof body.pincode === 'string' && body.pincode.trim() ? body.pincode.trim() : '560038';

  try {
    const result = await executeCatalogSearch({
      rawQuery: body.rawQuery,
      pincode,
      householdRules: Array.isArray(body.householdRules) ? body.householdRules : [],
      activeConditions: Array.isArray(body.activeConditions) ? body.activeConditions : [],
      bypassCache: Boolean(body.bypassCache),
    });
    res.status(200).json({ ok: true, data: result });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Search resolution failed.',
    });
  }
});

app.delete('/api/v1/cache', async (_req: Request, res: Response) => {
  try {
    const cleared = await clearSearchCache();
    res.status(200).json({ ok: true, cleared });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed clearing cache.',
    });
  }
});

app.listen(PORT, () => {
  console.log(
    JSON.stringify({
      severity: 'INFO',
      service: 'catalog-search-service',
      port: PORT,
      adapterMode: process.env.ADAPTER_MODE || 'mock',
      simulatedFailure: process.env.SIMULATE_FAILURE || null,
      time: new Date().toISOString(),
    })
  );
});
