export type CatalogPlatformKey =
  | 'tata1mg'
  | 'amazon_pharmacy'
  | 'amazon_now'
  | 'flipkart'
  | 'blinkit'
  | 'firstclub'
  | 'zepto';

export interface CatalogPlatformServiceability {
  id: string;
  platform: CatalogPlatformKey;
  pincode_cluster: string;
  pincode: string;
  status: 'serviceable' | 'not_serviceable' | 'unknown' | 'unverified_blocked';
  verification_source:
    | 'http_probe'
    | 'webview_auto'
    | 'webview_verified'
    | 'household_confirmed'
    | 'cluster_default'
    | 'unverified';
  eta_label: string | null;
  http_status: number | null;
  note: string | null;
  last_checked_at: string;
}

export interface CatalogPlatformResult {
  platform: CatalogPlatformKey;
  status:
    | 'ok'
    | 'empty'
    | 'unavailable'
    | 'degraded'
    | 'out_of_coverage'
    | 'not_serviceable'
    | 'unknown';
  circuitState: 'closed' | 'degraded';
  storeUrl: string | null;
  fallbackSearchUrl: string;
  packLabel?: string | null;
  recommendedQty?: number | null;
  requestedPacks?: number | null;
  maxOrderQty?: number | null;
  availableQty?: number | null;
  isPartialFulfillment?: boolean;
  isLiveStockVerified?: boolean;
  stockCapExpiresAt?: string | null;
  totalRecommendedPrice?: number | null;
  totalRecommendedMrp?: number | null;
  quantityNote?: string | null;
  lastSeenPrice: number | null;
  mrpPrice: number | null;
  inStock: boolean | null;
  priceVerified?: boolean;
  subStore?: string | null;
  confirmedPin?: string | null;
  historySummary?: {
    samples: number;
    avgPrice: number | null;
    minPrice: number | null;
    inStockRate: number | null;
    lastVerifiedAt: string;
  } | null;
  etaLabel: string | null;
  lastSyncedAt: string | null;
  isStale: boolean;
  ageHours: number | null;
  verificationSource?:
    | 'http_probe'
    | 'webview_auto'
    | 'webview_verified'
    | 'household_confirmed'
    | 'cluster_default'
    | 'unverified'
    | null;
  freshnessSource?: 'webview_snapshot' | 'sync_worker' | 'seed' | null;
  serviceable?: boolean | null;
  confidence?: 'verified_webview' | 'household_confirmed' | 'http_probe' | 'unverified' | null;
  recheckAfter?: string | null;
  error?: string;
}

export interface CatalogSmartSwapSuggestion {
  brandedName: string;
  genericName: string;
  saltComposition: string;
  manufacturer: string;
  packSize: string;
  genericPriceInr: number;
  savingsEstimateInr: number;
  inStock: boolean;
  requiresConfirmation: true;
}

export interface CatalogSearchGroup {
  intent: {
    raw: string;
    type: 'medicine' | 'grocery';
    canonicalQuery: string;
    qty: string;
  };
  matched: boolean;
  catalogItem: {
    id: string;
    canonicalName: string;
    category: 'medicine' | 'grocery';
    saltComposition: string | null;
    packSize: string;
    dietaryTags: string[];
  } | null;
  smartSwapSuggestion: CatalogSmartSwapSuggestion | null;
  dietaryFlags: string[];
  fulfillmentWarning?: string | null;
  platformResults: CatalogPlatformResult[];
  fallbackSearchUrls: Record<string, string>;
  needsDiscovery: boolean;
}

export interface CatalogSearchResult {
  request: {
    rawQuery: string;
    pincode: string;
    pincodeCluster: string | null;
    inCoverage: boolean;
    householdRules: string[];
    activeConditions: string[];
    adapterMode: 'mock' | 'live';
  };
  results: CatalogSearchGroup[];
  summary: {
    totalIntents: number;
    catalogHits: number;
    catalogMisses: number;
    degradedPlatforms: CatalogPlatformKey[];
    staleOffers: number;
    outOfCoverage: boolean;
    kiranaFallbackRecommended?: boolean;
    kiranaShareText?: string | null;
    totalLatencyMs: number;
  };
  source: 'backend' | 'offline_mock';
}

export interface CatalogAdapterHealth {
  platform: CatalogPlatformKey;
  supported_categories: Array<'medicine' | 'grocery'>;
  state: 'closed' | 'degraded';
  consecutive_failures: number;
  last_status_code: number | null;
  last_error: string | null;
  degraded_until: string | null;
  last_success_at: string | null;
  last_synced_by_cluster: Record<string, string>;
  updated_at: string;
}

export interface CatalogHealthResult {
  ok: boolean;
  status: 'ok' | 'degraded';
  service: string;
  adapterMode: 'mock' | 'live';
  supportedPincodes: Record<string, string>;
  lastSyncedByPincode: Record<string, string | null>;
  serviceabilityByPincode?: Record<string, CatalogPlatformServiceability[]>;
  adapters: CatalogAdapterHealth[];
  timestamp: string;
  reachable: boolean;
}

function deriveCatalogBaseUrl(): string {
  const explicit =
    process.env.EXPO_PUBLIC_CATALOG_API_URL || process.env.CATALOG_API_URL;
  if (explicit) return explicit;
  const apiBase = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (apiBase) {
    try {
      const parsed = new URL(apiBase);
      return `${parsed.protocol}//${parsed.hostname}:4010`;
    } catch {
      // fall through
    }
  }
  return 'http://localhost:4010';
}

export const CATALOG_API_URL = deriveCatalogBaseUrl();

/**
 * Generates a deterministic, reusable catalog slug ID matching the backend
 * (never ephemeral `swap-<timestamp>` or undefined), so live-verified prices
 * persist cleanly for newly discovered items and health/diet swaps alike.
 */
export function toCanonicalSlugId(
  category: 'medicine' | 'grocery',
  name: string
): string {
  const prefix = category === 'medicine' ? 'med' : 'groc';
  const core = String(name || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44);
  return `${prefix}-${core || 'item'}`;
}

function buildFallbackUrl(platform: CatalogPlatformKey, query: string): string {
  const q = encodeURIComponent(query.trim() || 'essentials');
  switch (platform) {
    case 'tata1mg':
      return `https://www.1mg.com/search/all?name=${q}`;
    case 'amazon_pharmacy':
      return `https://www.amazon.in/s?k=${q}`;
    case 'amazon_now':
      return `https://www.amazon.in/alm/storefront?almBrandId=ctnow`;
    case 'flipkart':
      return `https://www.flipkart.com/search?q=${q}`;
    case 'blinkit':
      return `https://blinkit.com/s/?q=${q}`;
    case 'zepto':
      return `https://www.zeptonow.com/search?query=${q}`;
    case 'firstclub':
      return `https://www.firstclub.site/`;
  }
}

function splitOfflineQueryItems(rawQuery: string): string[] {
  const cleaned = rawQuery
    .replace(/\b(please|pls|mangwa\s+do|bhej\s+dena|la\s+dena|bhej\s+do|de\s+dena|chahiye|shaam\s+tak|send|order|get)\b/gi, ' ')
    .replace(/[.!?]+$/g, '')
    .trim();

  const parts = cleaned
    .split(/[,;\n&]+|\s+\b(?:and|aur|plus|bhi)\b\s+/i)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 2);

  return parts.length > 0 ? parts : [rawQuery.trim()];
}

function buildOfflineMockSearch(payload: {
  rawQuery: string;
  pincode: string;
  householdRules?: string[];
  activeConditions?: string[];
}): CatalogSearchResult {
  const chunks = splitOfflineQueryItems(payload.rawQuery);
  const medKeywords = [
    'telma', 'ecosprin', 'dolo', 'glycomet', 'shelcal', 'bp', 'goli', 'tablet',
    'tab', 'capsule', 'syrup', 'insulin', 'thyronorm', 'ibuprofen', 'combiflam',
    'sugar test', 'strips', 'medicine', 'dawai', 'strip', 'pan ', 'crocin',
  ];

  const results: CatalogSearchGroup[] = chunks.map((chunk) => {
    const lower = chunk.toLowerCase();
    const isMed = medKeywords.some((k) => lower.includes(k));
    const platforms: CatalogPlatformKey[] = isMed
      ? ['tata1mg', 'amazon_pharmacy']
      : ['amazon_now', 'blinkit', 'flipkart', 'firstclub', 'zepto'];
    const fallbackSearchUrls: Record<string, string> = {};
    const platformResults: CatalogPlatformResult[] = platforms.map((p) => {
      const url = buildFallbackUrl(p, chunk);
      fallbackSearchUrls[p] = url;
      return {
        platform: p,
        status: 'empty',
        circuitState: 'closed',
        storeUrl: null,
        fallbackSearchUrl: url,
        lastSeenPrice: null,
        mrpPrice: null,
        inStock: null,
        etaLabel: null,
        lastSyncedAt: null,
        isStale: true,
        ageHours: null,
      };
    });

    return {
      intent: {
        raw: chunk,
        type: isMed ? 'medicine' : 'grocery',
        canonicalQuery: chunk,
        qty: '1',
      },
      matched: false,
      catalogItem: null,
      smartSwapSuggestion: null,
      dietaryFlags: [],
      platformResults,
      fallbackSearchUrls,
      needsDiscovery: false,
    };
  });

  return {
    request: {
      rawQuery: payload.rawQuery,
      pincode: payload.pincode,
      pincodeCluster:
        payload.pincode === '560066'
          ? 'blr-east'
          : payload.pincode === '576106' || payload.pincode === '576107'
          ? 'udupi-cluster'
          : null,
      inCoverage:
        payload.pincode === '560066' ||
        payload.pincode === '576106' ||
        payload.pincode === '576107',
      householdRules: payload.householdRules || [],
      activeConditions: payload.activeConditions || [],
      adapterMode: 'mock',
    },
    results,
    summary: {
      totalIntents: results.length,
      catalogHits: 0,
      catalogMisses: results.length,
      degradedPlatforms: [],
      staleOffers: 0,
      outOfCoverage: !(
        payload.pincode === '560066' ||
        payload.pincode === '576106' ||
        payload.pincode === '576107'
      ),
      totalLatencyMs: 0,
    },
    source: 'offline_mock',
  };
}

export const catalogApi = {
  baseUrl: CATALOG_API_URL,

  async search(payload: {
    rawQuery: string;
    pincode: string;
    householdRules?: string[];
    activeConditions?: string[];
  }): Promise<CatalogSearchResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(`${CATALOG_API_URL}/api/v1/search`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { ok: boolean; data: Omit<CatalogSearchResult, 'source'> };
      return { ...json.data, source: 'backend' };
    } catch {
      return buildOfflineMockSearch(payload);
    } finally {
      clearTimeout(timer);
    }
  },

  async health(): Promise<CatalogHealthResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch(`${CATALOG_API_URL}/api/v1/health`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as Omit<CatalogHealthResult, 'reachable'>;
      return { ...json, reachable: true };
    } catch {
      return {
        ok: false,
        status: 'degraded',
        service: 'catalog-search-service',
        adapterMode: 'mock',
        supportedPincodes: { '560066': 'blr-east', '576106': 'udupi-cluster' },
        lastSyncedByPincode: { '560066': null, '576106': null },
        adapters: [],
        timestamp: new Date().toISOString(),
        reachable: false,
      };
    } finally {
      clearTimeout(timer);
    }
  },

  discover(payload: {
    rawQuery: string;
    categoryHint: 'medicine' | 'grocery';
    pincode: string;
  }): void {
    // Non-blocking fire-and-forget discovery hook
    fetch(`${CATALOG_API_URL}/api/v1/sync/discover`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => undefined);
  },

  submitSnapshot(payload: {
    canonicalId?: string;
    itemName?: string;
    category?: 'medicine' | 'grocery';
    aliases?: string[];
    platform: CatalogPlatformKey;
    subStore?: string | null;
    packLabel?: string | null;
    confirmedPin?: string | null;
    pincode?: string;
    pincodeCluster?: string;
    serviceable?: boolean;
    availableQty?: number | null;
    maxOrderQty?: number | null;
    price?: number;
    mrpPrice?: number;
    inStock?: boolean;
    sourceUrl?: string;
    observedAt?: string;
  }): void {
    // Tier 1 freshness & 30-day TTL serviceability seam
    fetch(`${CATALOG_API_URL}/api/v1/catalog/snapshot`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        observedAt: payload.observedAt || new Date().toISOString(),
      }),
    }).catch(() => undefined);
  },

  async submitServiceabilitySnapshot(payload: {
    platform: CatalogPlatformKey;
    pincode: string;
    serviceable: boolean;
    observedAt?: string;
  }): Promise<{ recheckAfter: string | null; confidence: string } | null> {
    try {
      const res = await fetch(`${CATALOG_API_URL}/api/v1/catalog/snapshot`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          platform: payload.platform,
          pincode: payload.pincode,
          serviceable: payload.serviceable,
          observedAt: payload.observedAt || new Date().toISOString(),
        }),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        ok: boolean;
        data?: { serviceability?: { recheckAfter: string | null; confidence: string } };
      };
      return json.data?.serviceability ?? null;
    } catch {
      return null;
    }
  },

  async getServiceability(pincode: string): Promise<{
    ok: boolean;
    pincode: string;
    kiranaFallbackRecommended: boolean;
    kiranaShareText: string | null;
    records: Array<{
      platform: CatalogPlatformKey;
      status: 'serviceable' | 'not_serviceable' | 'unknown';
      serviceable: boolean | null;
      confidence: string;
      recheckAfter: string | null;
    }>;
  } | null> {
    try {
      const res = await fetch(`${CATALOG_API_URL}/api/v1/serviceability/${encodeURIComponent(pincode)}`);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  async updateServiceability(payload: {
    platform: CatalogPlatformKey;
    pincode: string;
    status: 'serviceable' | 'not_serviceable' | 'unknown';
    etaLabel?: string | null;
    note?: string | null;
    verificationSource?: 'webview_auto' | 'webview_verified' | 'household_confirmed';
  }): Promise<CatalogPlatformServiceability | null> {
    try {
      const res = await fetch(`${CATALOG_API_URL}/api/v1/serviceability`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          verificationSource: payload.verificationSource || 'webview_verified',
        }),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { ok: boolean; data: CatalogPlatformServiceability };
      return json.data;
    } catch {
      return null;
    }
  },

  async getOverview(pincode?: string): Promise<CatalogOverviewResult | null> {
    try {
      const q = pincode ? `?pincode=${encodeURIComponent(pincode)}` : '';
      const res = await fetch(`${CATALOG_API_URL}/api/v1/catalog/overview${q}`);
      if (!res.ok) return null;
      const json = (await res.json()) as { ok: boolean; data: CatalogOverviewResult };
      return json.ok ? json.data : null;
    } catch {
      return null;
    }
  },

  async getItemHistory(
    itemId: string,
    pincode: string
  ): Promise<CatalogItemHistoryResult | null> {
    try {
      const res = await fetch(
        `${CATALOG_API_URL}/api/v1/catalog/history/${encodeURIComponent(itemId)}?pincode=${encodeURIComponent(pincode)}`
      );
      if (!res.ok) return null;
      const json = (await res.json()) as { ok: boolean; data: CatalogItemHistoryResult };
      return json.ok ? json.data : null;
    } catch {
      return null;
    }
  },

  async getCart(householdKey = 'default'): Promise<PersistedCartItemPayload[] | null> {
    try {
      const res = await fetch(`${CATALOG_API_URL}/api/v1/cart?householdKey=${encodeURIComponent(householdKey)}`);
      if (!res.ok) return null;
      const json = (await res.json()) as { ok: boolean; data?: { items?: PersistedCartItemPayload[] } };
      return json.ok && Array.isArray(json.data?.items) ? json.data!.items! : [];
    } catch {
      return null;
    }
  },

  async saveCart(items: PersistedCartItemPayload[], householdKey = 'default'): Promise<boolean> {
    try {
      const res = await fetch(`${CATALOG_API_URL}/api/v1/cart`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ householdKey, items }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async listOrders(householdKey = 'default'): Promise<PersistedOrderPayload[] | null> {
    try {
      const res = await fetch(`${CATALOG_API_URL}/api/v1/orders?householdKey=${encodeURIComponent(householdKey)}`);
      if (!res.ok) return null;
      const json = (await res.json()) as { ok: boolean; data?: { orders?: PersistedOrderPayload[] } };
      return json.ok && Array.isArray(json.data?.orders) ? json.data!.orders! : [];
    } catch {
      return null;
    }
  },

  async createOrder(order: PersistedOrderPayload, householdKey = 'default'): Promise<PersistedOrderPayload | null> {
    try {
      const res = await fetch(`${CATALOG_API_URL}/api/v1/orders`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...order, householdKey }),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { ok: boolean; data: PersistedOrderPayload };
      return json.ok ? json.data : null;
    } catch {
      return null;
    }
  },
};

export interface PincodeSummaryRecord {
  pincode: string;
  pincode_cluster: string;
  area_label: string;
  verified_platforms: CatalogPlatformKey[];
  last_active_at: string;
  last_verified_at: string | null;
}

export interface PriceHistoryEntry {
  id: string;
  item_id: string;
  platform: CatalogPlatformKey;
  sub_store: string | null;
  pincode: string;
  pincode_cluster: string;
  pack_label: string | null;
  price: number | null;
  mrp_price: number | null;
  in_stock: boolean | null;
  available_qty: number | null;
  max_order_qty: number | null;
  source_url: string | null;
  observed_at: string;
}

export interface CatalogOverviewResult {
  itemsCount: number;
  pincodes: PincodeSummaryRecord[];
  verifiedOffersCount: number;
  verifiedOffers: Array<{
    id: string;
    item_id: string;
    platform: CatalogPlatformKey;
    sub_store?: string | null;
    confirmed_pin?: string | null;
    pincode: string;
    pack_label?: string | null;
    last_seen_price: number | null;
    mrp_price: number | null;
    last_synced_at: string;
  }>;
  historyCount: number;
  recentHistory: PriceHistoryEntry[];
  pendingDiscoveryCount: number;
  discoveryQueue: Array<{ id: string; raw_query: string; pincode: string; requested_count: number }>;
  items: Array<{ id: string; canonicalName: string; category: 'medicine' | 'grocery'; packSize: string; saltComposition: string | null }>;
}

export interface CatalogItemHistoryResult {
  itemId: string;
  pincode: string;
  pincodeCluster: string;
  verifiedOffers: Array<{
    id: string;
    platform: CatalogPlatformKey;
    sub_store?: string | null;
    pack_label?: string | null;
    last_seen_price: number | null;
    mrp_price: number | null;
    in_stock: boolean | null;
    eta_label?: string | null;
    last_synced_at: string;
  }>;
  history: PriceHistoryEntry[];
}

export interface PersistedCartItemPayload {
  id: string;
  canonicalId?: string;
  sourceNoteId?: string;
  category: 'Medicine' | 'Grocery';
  name: string;
  shortLabel: string;
  originalSpoken?: string;
  packLabel: string;
  store: string;
  subStoreLabel?: string | null;
  confirmedPin?: string | null;
  price: number;
  mrp: number;
  priceVerified: boolean;
  qty: number;
  whySuggested: string;
  routingBadge?: string;
  status: 'active' | 'swapped' | 'skipped';
  conflictRule?: string;
  conflictMessage?: string;
  swapApplied?: boolean;
  swapOptionName?: string;
  swapOptionPrice?: number;
  linkedHealthMedId?: string;
  url: string;
  verifiedAt?: string | null;
  ownerCoordinatorId?: string | null;
  ownerName?: string | null;
}

export interface PersistedOrderPayload {
  id: string;
  title: string;
  store_key: string;
  stores: string[];
  total: number;
  saved: number;
  item_count: number;
  external_order_id?: string | null;
  confirmed_via?: string | null;
  pincode?: string | null;
  handled_by?: string | null;
  placed_by_coordinator_id?: string | null;
  date: string;
  month_key: string;
  items: PersistedCartItemPayload[];
  created_at: string;
}
