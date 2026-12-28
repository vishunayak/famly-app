import express, { Request, Response } from 'express';
import cron from 'node-cron';
import {
  getEmulatorFirestore,
  FirestoreCatalogRepository,
  resolvePincodeCluster,
  type ItemCategory,
} from '../../shared/src';
import { runCatalogSync } from './syncRunner';

const PORT = Number(process.env.SYNC_WORKER_PORT || 4011);
const MED_CRON = process.env.MED_SYNC_CRON || '0 3 * * *';       // Every 24h
const GROC_CRON = process.env.GROC_SYNC_CRON || '0 6,18 * * *';  // 2x daily
const META_CRON = process.env.META_SYNC_CRON || '0 2 * * 0';     // Weekly

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

app.use((req: Request, res: Response, next) => {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.get('/api/v1/health', async (_req: Request, res: Response) => {
  const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
  const adapters = await repo.listAdapterHealth();
  res.status(200).json({
    ok: true,
    service: 'catalog-sync-worker',
    schedules: { medicines: MED_CRON, groceries: GROC_CRON, metadata: META_CRON },
    adapters,
  });
});

app.post('/api/v1/sync/discover', async (req: Request, res: Response) => {
  const body = (req.body || {}) as {
    rawQuery?: string;
    categoryHint?: ItemCategory;
    pincode?: string;
  };
  const rawQuery = String(body.rawQuery || '').trim();
  if (!rawQuery) {
    res.status(400).json({ ok: false, error: 'rawQuery is required' });
    return;
  }
  const pincode = String(body.pincode || '560066').trim();
  const repo = new FirestoreCatalogRepository(getEmulatorFirestore());
  const queued = await repo.enqueueDiscovery({
    rawQuery,
    normalizedQuery: rawQuery.toLowerCase(),
    categoryHint: body.categoryHint === 'medicine' ? 'medicine' : 'grocery',
    pincode,
    pincodeCluster: resolvePincodeCluster(pincode),
  });
  res.status(202).json({ ok: true, data: queued });
});

app.post('/api/v1/sync/run', async (req: Request, res: Response) => {
  const body = (req.body || {}) as { category?: ItemCategory; pincodes?: string[]; applyJitter?: boolean };
  const summary = await runCatalogSync({
    category: body.category,
    pincodes: body.pincodes,
    applyJitter: body.applyJitter,
  });
  res.status(200).json({ ok: true, data: summary });
});

// Tiered cron schedules
cron.schedule(MED_CRON, () => {
  void runCatalogSync({ category: 'medicine' }).catch((e) =>
    console.error('[catalog-sync-worker] Medicine sync error:', e)
  );
});
cron.schedule(GROC_CRON, () => {
  void runCatalogSync({ category: 'grocery' }).catch((e) =>
    console.error('[catalog-sync-worker] Grocery sync error:', e)
  );
});
cron.schedule(META_CRON, () => {
  void runCatalogSync().catch((e) =>
    console.error('[catalog-sync-worker] Weekly metadata sync error:', e)
  );
});

app.listen(PORT, () => {
  console.log(
    JSON.stringify({
      severity: 'INFO',
      service: 'catalog-sync-worker',
      port: PORT,
      emulatorHost: process.env.FIRESTORE_EMULATOR_HOST,
      schedules: { medicines: MED_CRON, groceries: GROC_CRON, metadata: META_CRON },
    })
  );
});
