import { Request, Response } from 'express';
import {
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
  platform: StoreKey;
  name: string;
  category: 'Medicine' | 'Grocery';
  priceInr: number;
  mrpInr: number;
  inStock: boolean;
  source: 'cache' | 'direct';
}

const PLATFORMS: PlatformCapability[] = [
  {
    key: 'tata_1mg',
    displayName: 'Tata 1mg',
    categories: ['Medicine'],
    searchMode: (process.env.TATA_1MG_SEARCH_MODE as SearchMode) || 'hybrid',
    cacheTtlSeconds: Number(process.env.TATA_1MG_CACHE_TTL || 3600),
    supportsPrescriptionUpload: true,
    supportsAutoCartLink: true,
    enabled: true,
  },
  {
    key: 'amazon_pharmacy',
    displayName: 'Amazon',
    categories: ['Medicine', 'Grocery'],
    subPlatforms: ['Pharmacy', 'Fresh', 'Daily'],
    searchMode: (process.env.AMAZON_PHARMACY_SEARCH_MODE as SearchMode) || 'direct',
    cacheTtlSeconds: Number(process.env.AMAZON_PHARMACY_CACHE_TTL || 900),
    supportsPrescriptionUpload: true,
    supportsAutoCartLink: true,
    enabled: true,
  },
  {
    key: 'firstclub',
    displayName: 'FirstClub',
    categories: ['Grocery'],
    searchMode: (process.env.FIRSTCLUB_SEARCH_MODE as SearchMode) || 'cached',
    cacheTtlSeconds: Number(process.env.FIRSTCLUB_CACHE_TTL || 1800),
    supportsPrescriptionUpload: false,
    supportsAutoCartLink: true,
    enabled: true,
  },
  {
    key: 'blinkit',
    displayName: 'Blinkit',
    categories: ['Grocery'],
    searchMode: (process.env.BLINKIT_SEARCH_MODE as SearchMode) || 'direct',
    cacheTtlSeconds: Number(process.env.BLINKIT_CACHE_TTL || 600),
    supportsPrescriptionUpload: false,
    supportsAutoCartLink: true,
    enabled: true,
  },
  {
    key: 'zepto',
    displayName: 'Zepto',
    categories: ['Grocery'],
    searchMode: (process.env.ZEPTO_SEARCH_MODE as SearchMode) || 'direct',
    cacheTtlSeconds: Number(process.env.ZEPTO_CACHE_TTL || 600),
    supportsPrescriptionUpload: false,
    supportsAutoCartLink: true,
    enabled: true,
  },
];

// Starter cached catalog (replace with Firestore/Memorystore when scaling)
const CACHED_PRODUCTS: CatalogProduct[] = [
  { id: 'p_telma_1mg', platform: 'tata_1mg', name: 'Telmisartan 40mg (Strip of 15)', category: 'Medicine', priceInr: 185, mrpInr: 220, inStock: true, source: 'cache' },
  { id: 'p_telma_amz', platform: 'amazon_pharmacy', name: 'Telmisartan 40mg (Strip of 15)', category: 'Medicine', priceInr: 179, mrpInr: 220, inStock: true, source: 'direct' },
  { id: 'p_metformin_amz', platform: 'amazon_pharmacy', name: 'Metformin 500mg (Strip of 15)', category: 'Medicine', priceInr: 42, mrpInr: 55, inStock: true, source: 'direct' },
  { id: 'p_accu_amz', platform: 'amazon_pharmacy', name: 'Accu-Chek Active Test Strips (50)', category: 'Medicine', priceInr: 890, mrpInr: 1099, inStock: true, source: 'direct' },
  { id: 'p_milk_fc', platform: 'firstclub', name: 'Double Toned Low-Fat Milk (1L)', category: 'Grocery', priceInr: 68, mrpInr: 72, inStock: true, source: 'cache' },
  { id: 'p_salt_fc', platform: 'firstclub', name: 'Tata Salt Lite (Low Sodium, 1kg)', category: 'Grocery', priceInr: 45, mrpInr: 50, inStock: true, source: 'cache' },
  { id: 'p_bisc_fc', platform: 'firstclub', name: 'Sugar-Free Multigrain Biscuits', category: 'Grocery', priceInr: 95, mrpInr: 110, inStock: true, source: 'cache' },
];

const app = createServiceApp({ serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });

app.get('/v1/catalog/platforms', (_req: Request, res: Response) => {
  okResponse(res, SERVICE_NAME, { platforms: PLATFORMS.filter((p) => p.enabled) });
});

app.get('/v1/catalog/search', (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const platformFilter = typeof req.query.platform === 'string' ? req.query.platform : undefined;

  const results = CACHED_PRODUCTS.filter((item) => {
    const matchesPlatform = !platformFilter || item.platform === platformFilter;
    const matchesQuery = !q || item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
    return matchesPlatform && matchesQuery;
  });

  okResponse(res, SERVICE_NAME, {
    query: q,
    platform: platformFilter || 'all',
    count: results.length,
    results,
  });
});

app.post('/v1/catalog/compare', (req: Request, res: Response) => {
  const query = String(req.body?.query || '').trim().toLowerCase();
  const matches = CACHED_PRODUCTS.filter((p) => !query || p.name.toLowerCase().includes(query));
  const best = [...matches].sort((a, b) => a.priceInr - b.priceInr)[0] || null;
  okResponse(res, SERVICE_NAME, { query, best, options: matches });
});

startService(app, { serviceName: SERVICE_NAME, port: PORT, projectId: PROJECT_ID });
