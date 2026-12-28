export type PlatformKey =
  | 'tata1mg'
  | 'amazon_pharmacy'
  | 'blinkit'
  | 'zepto'
  | 'firstclub';

export type ItemType = 'medicine' | 'grocery';

export type AdapterMode = 'mock' | 'live';

export type CircuitState = 'closed' | 'open' | 'degraded';

export interface ParsedIntent {
  raw: string;
  type: ItemType;
  canonicalQuery: string;
  qty: string;
}

export interface GenericAlternative {
  name: string;
  saltComposition: string;
  manufacturer: string;
  priceInr: number;
  packSize: string;
  savingsEstimateInr: number;
  inStock: boolean;
}

export interface CatalogMedicine {
  id: string;
  type: 'medicine';
  canonicalName: string;
  aliases: string[];
  saltComposition: string;
  packSize: string;
  category: string;
  isOtc: boolean;
  storeRefs: Partial<Record<'tata1mg' | 'amazon_pharmacy', { sku: string; url: string; priceInr: number; mrpInr: number }>>;
  genericAlternative?: GenericAlternative;
}

export interface CatalogGrocery {
  id: string;
  type: 'grocery';
  canonicalName: string;
  aliases: string[];
  unit: string;
  dietaryTags: string[];
  storeRefs: Partial<Record<'blinkit' | 'zepto' | 'firstclub', { sku: string; url: string; priceInr: number; mrpInr: number }>>;
}

export type CatalogItem = CatalogMedicine | CatalogGrocery;

export interface PlatformProductMatch {
  platform: PlatformKey;
  title: string;
  packSize: string;
  priceInr: number;
  mrpInr: number;
  inStock: boolean;
  eta: string;
  url: string;
  saltComposition?: string;
  dietaryTags?: string[];
  confidence: number;
}

export interface AdapterSearchOptions {
  mode: AdapterMode;
  timeoutMs: number;
  canonicalItem?: CatalogItem;
  qty?: string;
}

export interface AdapterSearchResult {
  platform: PlatformKey;
  status: 'ok' | 'empty' | 'unavailable';
  items: PlatformProductMatch[];
  latencyMs: number;
  fallbackSearchUrl?: string;
  circuitState: CircuitState;
  error?: string;
}

export interface PlatformAdapter {
  readonly key: PlatformKey;
  readonly supportedTypes: ItemType[];
  buildFallbackSearchUrl(query: string): string;
  search(query: string, pincode: string, options: AdapterSearchOptions): Promise<AdapterSearchResult>;
  getCircuitStatus(): CircuitStatusSnapshot;
  resetCircuit(): void;
}

export interface CircuitStatusSnapshot {
  platform: PlatformKey;
  supportedTypes: ItemType[];
  state: CircuitState;
  consecutiveFailures: number;
  degradedUntil: string | null;
  lastError: string | null;
}

export interface SearchRequest {
  rawQuery: string;
  pincode: string;
  householdRules?: string[];
  activeConditions?: string[];
  bypassCache?: boolean;
}

export interface ItemSearchGroup {
  intent: ParsedIntent;
  catalogMatch: {
    found: boolean;
    id?: string;
    canonicalName?: string;
    saltComposition?: string;
    packOrUnit?: string;
    dietaryTags?: string[];
  };
  smartSwapSuggestion?: GenericAlternative;
  healthAndRuleFlags: string[];
  platformResults: AdapterSearchResult[];
  fallbackSearchUrls: Record<string, string>;
  cacheStatus?: 'hit' | 'miss' | 'bypass';
  cacheAgeSeconds?: number;
}

export interface SearchResponse {
  request: {
    rawQuery: string;
    pincode: string;
    householdRules: string[];
    activeConditions: string[];
    adapterMode: AdapterMode;
  };
  results: ItemSearchGroup[];
  summary: {
    totalIntents: number;
    catalogHits: number;
    catalogMisses: number;
    cacheHits: number;
    cacheMisses: number;
    dataSource: 'firestore' | 'memory';
    cacheTtlSeconds: number;
    degradedPlatforms: PlatformKey[];
    totalLatencyMs: number;
  };
}
