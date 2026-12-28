import { Request, Response } from 'express';
import {
  createDatabaseAdapter,
  createServiceApp,
  okResponse,
  startService,
} from '@famly/service-core';
import { getBrandConfig, type StoreKey } from '@famly/shared';

const brand = getBrandConfig();
const SERVICE_NAME = `${brand.servicePrefix}-catalog-service`;
const PORT = Number(process.env.PORT || 8084);
const PROJECT_ID = process.env.GCP_PROJECT_ID || `${brand.appSlug}-app-2026`;

export type SearchMode = 'cached' | 'direct' | 'hybrid';

export interface PlatformCapability {
  id: string;
  key: StoreKey | 'blinkit' | 'zepto';
  displayName: string;
  categories: Array<'Medicine' | 'Grocery'>;
  subPlatforms?: string[];
  searchMode: SearchMode;
  cacheTtlSeconds: number;
  supportsPrescriptionUpload: boolean;
  supportsAutoCartLink: boolean;
  enabled: boolean;
}

export interface CatalogProduct {
  id: string;
  platform: StoreKey | 'blinkit' | 'zepto';
  name: string;
  category: 'Medicine' | 'Grocery';
  priceInr: number;
  mrpInr: number;
  inStock: boolean;
  source: 'cache' | 'direct';
}

const platformDb = createDatabaseAdapter<PlatformCapability>();
const productDb = createDatabaseAdapter<CatalogProduct>();

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.get('/v1/catalog/platforms', async (_req: Request, res: Response) => {
  const all = await platformDb.list('platforms');
  okResponse(res, SERVICE_NAME, { platforms: all.filter((p) => p.enabled) });
});

app.get('/v1/catalog/search', async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const platformFilter = typeof req.query.platform === 'string' ? req.query.platform : undefined;

  const all = await productDb.list('catalog_products', platformFilter ? { platform: platformFilter } : undefined);
  const results = all.filter(
    (item) => !q || item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)
  );

  okResponse(res, SERVICE_NAME, {
    query: q,
    platform: platformFilter || 'all',
    count: results.length,
    results,
  });
});

app.post('/v1/catalog/compare', async (req: Request, res: Response) => {
  const query = String(req.body?.query || '').trim().toLowerCase();
  const all = await productDb.list('catalog_products');
  const matches = all.filter((p) => !query || p.name.toLowerCase().includes(query));
  const best = [...matches].sort((a, b) => a.priceInr - b.priceInr)[0] || null;
  okResponse(res, SERVICE_NAME, { query, best, options: matches });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
