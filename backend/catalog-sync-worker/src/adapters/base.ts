import type {
  AdapterMode,
  CatalogItemRecord,
  ItemCategory,
  PincodeCluster,
  PlatformKey,
} from '../../../shared/src';

export interface SyncFetchResult {
  statusCode: number;
  storeUrl: string;
  packLabel?: string;
  availableQty?: number | null;
  maxOrderQty?: number | null;
  lastSeenPrice: number | null;
  mrpPrice: number | null;
  inStock: boolean | null;
  etaLabel: string;
}

export interface SyncAdapter {
  readonly platform: PlatformKey;
  readonly supportedCategory: ItemCategory;
  fetchOffer(
    item: CatalogItemRecord,
    pincode: string,
    cluster: PincodeCluster,
    mode: AdapterMode
  ): Promise<SyncFetchResult>;
}

export class AdapterHttpError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = 'AdapterHttpError';
  }
}

export function isSimulatedFailure(platform: PlatformKey): boolean {
  const raw = process.env.SIMULATE_FAILURE || '';
  if (!raw.trim()) return false;
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .includes(platform.toLowerCase());
}

export function randomJitterMs(): number {
  const min = Number(process.env.SYNC_JITTER_MIN_MS ?? 1500);
  const max = Number(process.env.SYNC_JITTER_MAX_MS ?? 4000);
  if (max <= min) return Math.max(0, min);
  return Math.floor(min + Math.random() * (max - min));
}

export function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const BASE_MOCK_PRICES: Record<string, { price: number; mrp: number; urlSlug: string }> = {
  'med-telma-40': { price: 476, mrp: 530, urlSlug: 'telma-40-tablet-69630' },
  'med-ecosprin-75': { price: 6, mrp: 7, urlSlug: 'ecosprin-75-tablet-25894' },
  'med-dolo-650': { price: 30, mrp: 34, urlSlug: 'dolo-650-tablet-74467' },
  'med-glycomet-gp1': { price: 132, mrp: 152, urlSlug: 'glycomet-gp-1-tablet-pr-133015' },
  'med-shelcal-500': { price: 138, mrp: 155, urlSlug: 'shelcal-500-tablet-otc101500' },
  'groc-spinach': { price: 42, mrp: 55, urlSlug: 'fresh+spinach+palak' },
  'groc-flaxseeds': { price: 95, mrp: 120, urlSlug: 'flaxseeds+200g' },
  'groc-amul-milk': { price: 56, mrp: 58, urlSlug: 'Amul+Taaza+Toned+Milk+1L' },
  'groc-rolled-oats': { price: 165, mrp: 199, urlSlug: 'rolled+oats+500g' },
  'groc-lite-salt': { price: 45, mrp: 52, urlSlug: 'Tata+Salt+Lite+1kg' },
};

export function clusterPriceDelta(_cluster: PincodeCluster, _platformDelta: number): number {
  // Never fabricate regional price differences; real prices come from WebView snapshots or official feeds.
  return 0;
}
