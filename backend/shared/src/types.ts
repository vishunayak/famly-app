export type PlatformKey =
  | 'tata1mg'
  | 'amazon_pharmacy'
  | 'amazon_now'
  | 'flipkart'
  | 'blinkit'
  | 'zepto'
  | 'firstclub';

export type ItemCategory = 'medicine' | 'grocery';

export type AdapterMode = 'mock' | 'live';

export type CircuitState = 'closed' | 'degraded';

export type PincodeCluster = string;

export type ServiceabilityStatus =
  | 'serviceable'
  | 'not_serviceable'
  | 'unknown'
  | 'unverified_blocked';

export type ServiceabilitySource =
  | 'http_probe'
  | 'webview_auto'
  | 'webview_verified'
  | 'household_confirmed'
  | 'cluster_default'
  | 'unverified';

export type ServiceabilityConfidence =
  | 'verified_webview'
  | 'household_confirmed'
  | 'http_probe'
  | 'unverified';

export interface PincodeServiceabilityRecord {
  id: string; // `${platform}__${pincode}`
  platform: PlatformKey;
  pincode: string;
  pincode_cluster: PincodeCluster;
  serviceable: boolean | null; // null = unknown
  confidence: ServiceabilityConfidence;
  recheckAfter: string | null; // ISO timestamp (+30 days when serviceable === false)
  activeUserCount: number;
  etaLabel: string | null;
  note: string | null;
  lastCheckedAt: string;
}

export interface PlatformServiceabilityRecord {
  id: string; // `${platform}__${pincodeCluster}`
  platform: PlatformKey;
  pincode_cluster: PincodeCluster;
  pincode: string;
  status: ServiceabilityStatus;
  verification_source: ServiceabilitySource;
  eta_label: string | null;
  http_status: number | null;
  note: string | null;
  last_checked_at: string;
}

export interface GenericAlternative {
  name: string;
  salt_composition: string;
  manufacturer: string;
  price_inr: number;
  pack_size: string;
  savings_estimate_inr: number;
  in_stock: boolean;
  requires_confirmation: true;
}

/**
 * Raw factual catalog metadata only (data-hygiene compliant:
 * NO descriptions, custom images, or user reviews).
 */
export interface CatalogItemRecord {
  id: string;
  canonical_name: string;
  category: ItemCategory;
  aliases: string[];
  salt_composition: string | null;
  pack_size: string;
  dietary_tags: string[];
  compound_tags?: string[];
  nutrient_tags?: string[];
  is_otc?: boolean;
  origin?: 'curated' | 'discovered';
  generic_alternative?: GenericAlternative | null;
  last_synced_at: string;
}

export type FreshnessSource = 'webview_snapshot' | 'sync_worker' | 'seed';

export interface CatalogOfferRecord {
  id: string; // `${itemId}__${platform}__${pincodeCluster}`
  item_id: string;
  platform: PlatformKey;
  pincode: string;
  pincode_cluster: PincodeCluster;
  store_url: string;
  pack_label?: string | null;
  sub_store?: string | null;
  confirmed_pin?: string | null;
  available_qty?: number | null;
  max_order_qty?: number | null;
  stock_cap_observed_at?: string | null;
  last_seen_price: number | null;
  mrp_price: number | null;
  in_stock: boolean | null;
  eta_label: string;
  freshness_source?: FreshnessSource;
  last_synced_at: string;
}

/**
 * Lightweight factual snapshot sent back by the client WebView (Tier 1 freshness).
 * Strictly no descriptions, images, or user PII.
 */
export interface CatalogSnapshotPayload {
  canonicalId?: string;
  itemName?: string;
  category?: ItemCategory;
  aliases?: string[];
  platform: PlatformKey;
  subStore?: string | null;
  packLabel?: string | null;
  confirmedPin?: string | null;
  pincode?: string;
  pincodeCluster?: PincodeCluster;
  serviceable?: boolean;
  price?: number;
  mrpPrice?: number;
  inStock?: boolean;
  availableQty?: number | null;
  maxOrderQty?: number | null;
  sourceUrl?: string;
  observedAt?: string;
}

/**
 * Append-only factual observation log used to rank recommended stores from real history.
 * Strictly zero descriptions, images, or user PII.
 */
export interface PriceHistoryRecord {
  id: string;
  item_id: string;
  platform: PlatformKey;
  sub_store: string | null;
  pincode: string;
  pincode_cluster: PincodeCluster;
  pack_label: string | null;
  price: number | null;
  mrp_price: number | null;
  in_stock: boolean | null;
  available_qty: number | null;
  max_order_qty: number | null;
  source_url: string | null;
  observed_at: string;
}

export interface PlatformHistorySummary {
  samples: number;
  avgPrice: number | null;
  minPrice: number | null;
  inStockRate: number | null; // 0..1
  lastVerifiedAt: string;
}

export interface PincodeRecord {
  pincode: string;
  pincode_cluster: PincodeCluster;
  area_label: string;
  verified_platforms: PlatformKey[];
  last_active_at: string;
  last_verified_at: string | null;
}

export interface PersistedCartItem {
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
  conflictAction?: 'swap' | 'skip';
  conflictMessage?: string;
  swapApplied?: boolean;
  swapOptionName?: string;
  swapOptionPrice?: number;
  linkedHealthMedId?: string;
  url: string;
  verifiedAt?: string | null;
}

export interface ActiveCartRecord {
  household_key: string;
  items: PersistedCartItem[];
  updated_at: string;
}

export interface PlacedOrderRecord {
  id: string;
  household_key: string;
  title: string;
  store_key: string;
  stores: string[];
  total: number;
  saved: number;
  item_count: number;
  external_order_id?: string | null;
  confirmed_via?: string | null;
  pincode?: string | null;
  date: string;
  month_key: string;
  items: PersistedCartItem[];
  created_at: string;
}

export interface AdapterHealthRecord {
  platform: PlatformKey;
  supported_categories: ItemCategory[];
  state: CircuitState;
  consecutive_failures: number;
  last_status_code: number | null;
  last_error: string | null;
  degraded_until: string | null;
  last_success_at: string | null;
  last_synced_by_cluster: Partial<Record<PincodeCluster, string>>;
  updated_at: string;
}

export interface DiscoveryQueueRecord {
  id: string;
  raw_query: string;
  normalized_query: string;
  category_hint: ItemCategory;
  pincode: string;
  pincode_cluster: PincodeCluster | null;
  requested_count: number;
  status: 'pending' | 'resolved' | 'ignored';
  first_seen_at: string;
  last_seen_at: string;
}

export interface ParsedIntent {
  raw: string;
  type: ItemCategory;
  canonicalQuery: string;
  qty: string;
}

export interface SearchPlatformResult {
  platform: PlatformKey;
  status:
    | 'ok'
    | 'empty'
    | 'unavailable'
    | 'degraded'
    | 'out_of_coverage'
    | 'not_serviceable'
    | 'unknown';
  circuitState: CircuitState;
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
  historySummary?: PlatformHistorySummary | null;
  etaLabel: string | null;
  lastSyncedAt: string | null;
  isStale: boolean;
  ageHours: number | null;
  verificationSource?: ServiceabilitySource | null;
  freshnessSource?: FreshnessSource | null;
  serviceable?: boolean | null;
  confidence?: ServiceabilityConfidence | null;
  recheckAfter?: string | null;
  error?: string;
}

export interface SmartSwapSuggestion {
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

export interface SearchItemGroup {
  intent: ParsedIntent;
  matched: boolean;
  catalogItem: {
    id: string;
    canonicalName: string;
    category: ItemCategory;
    saltComposition: string | null;
    packSize: string;
    dietaryTags: string[];
  } | null;
  smartSwapSuggestion: SmartSwapSuggestion | null;
  dietaryFlags: string[];
  fulfillmentWarning?: string | null;
  platformResults: SearchPlatformResult[];
  fallbackSearchUrls: Record<string, string>;
  needsDiscovery: boolean;
}

export interface SearchRequestPayload {
  rawQuery: string;
  pincode: string;
  householdRules?: string[];
  activeConditions?: string[];
}

export interface SearchResponsePayload {
  request: {
    rawQuery: string;
    pincode: string;
    pincodeCluster: PincodeCluster | null;
    inCoverage: boolean;
    householdRules: string[];
    activeConditions: string[];
    adapterMode: AdapterMode;
  };
  results: SearchItemGroup[];
  summary: {
    totalIntents: number;
    catalogHits: number;
    catalogMisses: number;
    degradedPlatforms: PlatformKey[];
    staleOffers: number;
    outOfCoverage: boolean;
    kiranaFallbackRecommended?: boolean;
    kiranaShareText?: string | null;
    totalLatencyMs: number;
  };
}

export interface HealthResponsePayload {
  ok: boolean;
  status: 'ok' | 'degraded';
  service: string;
  adapterMode: AdapterMode;
  supportedPincodes: Record<string, PincodeCluster>;
  lastSyncedByPincode: Record<string, string | null>;
  serviceabilityByPincode: Record<string, PlatformServiceabilityRecord[]>;
  adapters: AdapterHealthRecord[];
  timestamp: string;
}
