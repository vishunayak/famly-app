import type { ItemCategory, PincodeCluster, PlatformKey, PlatformServiceabilityRecord } from './types';

export const PINCODE_CLUSTER_MAP: Record<string, PincodeCluster> = {
  '560066': 'blr-east',
  '576106': 'udupi-cluster',
  '576107': 'udupi-cluster',
};

export const SUPPORTED_PINCODES = Object.keys(PINCODE_CLUSTER_MAP);
export const SERVICEABILITY_TTL_DAYS = Number(process.env.SERVICEABILITY_TTL_DAYS || 7);

export function isValidIndianPincode(pincode: string): boolean {
  return /^[1-9]\d{5}$/.test(String(pincode || '').trim());
}

/**
 * Resolves any valid 6-digit Indian PIN code dynamically:
 *  - Known clusters share cached results (`blr-east`, `udupi-cluster`)
 *  - Any other valid 6-digit Indian PIN code gets its own dynamic key (`pin-<pincode>`)
 */
export function resolvePincodeCluster(pincode: string): PincodeCluster | null {
  const clean = String(pincode || '').trim();
  if (!isValidIndianPincode(clean)) return null;
  return PINCODE_CLUSTER_MAP[clean] ?? `pin-${clean}`;
}

export function getClusterPincode(cluster: PincodeCluster): string {
  const entry = Object.entries(PINCODE_CLUSTER_MAP).find(([, c]) => c === cluster);
  if (entry) return entry[0];
  if (cluster.startsWith('pin-')) return cluster.slice(4);
  return '560066';
}

export const PLATFORMS_BY_CATEGORY: Record<ItemCategory, PlatformKey[]> = {
  medicine: ['tata1mg', 'amazon_pharmacy'],
  grocery: ['blinkit', 'amazon_now', 'flipkart', 'firstclub', 'zepto'],
};

export const ALL_PLATFORMS: PlatformKey[] = [
  'tata1mg',
  'amazon_pharmacy',
  'amazon_now',
  'flipkart',
  'blinkit',
  'firstclub',
  'zepto',
];

export const PLATFORM_LABELS: Record<PlatformKey, string> = {
  tata1mg: 'Tata 1mg',
  amazon_pharmacy: 'Amazon Pharmacy',
  amazon_now: 'Amazon Now',
  flipkart: 'Flipkart',
  blinkit: 'Blinkit',
  firstclub: 'FirstClub',
  zepto: 'Zepto',
};

/**
 * Default seed serviceability rows written to Firestore `platform_serviceability`
 * ONLY when no record exists yet. Both the sync worker and search API read from
 * Firestore first so live probes and WebView verifications override these dynamically.
 *
 * Grounded on verified local availability + public HTTP probe results:
 *  - 560066 (Whitefield / BLR East): Tata 1mg, Amazon Pharmacy, Amazon Now, Blinkit, FirstClub active; Zepto marked not serviceable.
 *  - 576106 (Udupi): Tata 1mg & Amazon Pharmacy courier active; quick-commerce dark stores not serviceable.
 */
export function buildInitialServiceabilityRecords(now = new Date().toISOString()): PlatformServiceabilityRecord[] {
  return [
    // 560066 — blr-east
    {
      id: 'tata1mg__blr-east',
      platform: 'tata1mg',
      pincode_cluster: 'blr-east',
      pincode: '560066',
      status: 'serviceable',
      verification_source: 'household_confirmed',
      eta_label: 'Same day (6–9 PM)',
      http_status: 200,
      note: 'Public search gated by CAPTCHA for server bots; verify live in WebView.',
      last_checked_at: now,
    },
    {
      id: 'amazon_pharmacy__blr-east',
      platform: 'amazon_pharmacy',
      pincode_cluster: 'blr-east',
      pincode: '560066',
      status: 'serviceable',
      verification_source: 'household_confirmed',
      eta_label: 'Tomorrow',
      http_status: 200,
      note: 'Standard & pharmacy fulfillment active across Whitefield.',
      last_checked_at: now,
    },
    {
      id: 'amazon_now__blr-east',
      platform: 'amazon_now',
      pincode_cluster: 'blr-east',
      pincode: '560066',
      status: 'serviceable',
      verification_source: 'http_probe',
      eta_label: '15–30 mins',
      http_status: 200,
      note: 'Amazon Now storefront reachable (HTTP 200); confirm block in WebView.',
      last_checked_at: now,
    },
    {
      id: 'flipkart__blr-east',
      platform: 'flipkart',
      pincode_cluster: 'blr-east',
      pincode: '560066',
      status: 'serviceable',
      verification_source: 'household_confirmed',
      eta_label: '15–20 mins',
      http_status: 200,
      note: 'Flipkart Minutes & Grocery active across Whitefield (560066).',
      last_checked_at: now,
    },
    {
      id: 'blinkit__blr-east',
      platform: 'blinkit',
      pincode_cluster: 'blr-east',
      pincode: '560066',
      status: 'serviceable',
      verification_source: 'household_confirmed',
      eta_label: '12 mins',
      http_status: 403,
      note: 'Server-side probe blocked (HTTP 403); household confirmed active.',
      last_checked_at: now,
    },
    {
      id: 'firstclub__blr-east',
      platform: 'firstclub',
      pincode_cluster: 'blr-east',
      pincode: '560066',
      status: 'serviceable',
      verification_source: 'http_probe',
      eta_label: '30 mins',
      http_status: 200,
      note: 'firstclub.site reachable (HTTP 200); app-first storefront.',
      last_checked_at: now,
    },
    {
      id: 'zepto__blr-east',
      platform: 'zepto',
      pincode_cluster: 'blr-east',
      pincode: '560066',
      status: 'not_serviceable',
      verification_source: 'household_confirmed',
      eta_label: null,
      http_status: 202,
      note: 'Not delivering to this 560066 block yet (tap Verify in WebView if launched).',
      last_checked_at: now,
    },

    // 576106 / 576107 — udupi-cluster (Blinkit & Amazon Now confirmed live by user in 576107)
    {
      id: 'tata1mg__udupi-cluster',
      platform: 'tata1mg',
      pincode_cluster: 'udupi-cluster',
      pincode: '576107',
      status: 'serviceable',
      verification_source: 'household_confirmed',
      eta_label: '2–3 days (courier)',
      http_status: 200,
      note: 'National courier delivery; confirm prescription items in WebView.',
      last_checked_at: now,
    },
    {
      id: 'amazon_pharmacy__udupi-cluster',
      platform: 'amazon_pharmacy',
      pincode_cluster: 'udupi-cluster',
      pincode: '576107',
      status: 'serviceable',
      verification_source: 'household_confirmed',
      eta_label: '2–3 days (courier)',
      http_status: 200,
      note: 'Standard courier delivery active for 576106/576107.',
      last_checked_at: now,
    },
    {
      id: 'amazon_now__udupi-cluster',
      platform: 'amazon_now',
      pincode_cluster: 'udupi-cluster',
      pincode: '576107',
      status: 'serviceable',
      verification_source: 'household_confirmed',
      eta_label: '15–30 mins',
      http_status: 200,
      note: 'Confirmed live in 576107 via Amazon Now app.',
      last_checked_at: now,
    },
    {
      id: 'flipkart__udupi-cluster',
      platform: 'flipkart',
      pincode_cluster: 'udupi-cluster',
      pincode: '576107',
      status: 'unknown',
      verification_source: 'unverified',
      eta_label: null,
      http_status: null,
      note: 'Not verified in Udupi (576106/576107) yet — open in app to check live.',
      last_checked_at: now,
    },
    {
      id: 'blinkit__udupi-cluster',
      platform: 'blinkit',
      pincode_cluster: 'udupi-cluster',
      pincode: '576107',
      status: 'serviceable',
      verification_source: 'household_confirmed',
      eta_label: '15–25 mins',
      http_status: 403,
      note: 'Confirmed live in 576107 via Blinkit app (server probe blocked 403).',
      last_checked_at: now,
    },
    {
      id: 'firstclub__udupi-cluster',
      platform: 'firstclub',
      pincode_cluster: 'udupi-cluster',
      pincode: '576107',
      status: 'unknown',
      verification_source: 'unverified',
      eta_label: null,
      http_status: 200,
      note: 'Not verified in Udupi (576106/576107) yet — open in app to check live.',
      last_checked_at: now,
    },
    {
      id: 'zepto__udupi-cluster',
      platform: 'zepto',
      pincode_cluster: 'udupi-cluster',
      pincode: '576107',
      status: 'unknown',
      verification_source: 'unverified',
      eta_label: null,
      http_status: 202,
      note: 'Not verified in Udupi (576106/576107) yet — open in app to check live.',
      last_checked_at: now,
    },
  ];
}

export function buildFallbackSearchUrl(platform: PlatformKey, query: string): string {
  const q = encodeURIComponent(query.trim() || 'essentials');
  switch (platform) {
    case 'tata1mg':
      return `https://www.1mg.com/search/all?name=${q}`;
    case 'amazon_pharmacy':
      return `https://www.amazon.in/s?k=${q}`;
    case 'amazon_now':
      // Verified HTTP 200 public storefront (no dead 404 path)
      return `https://www.amazon.in/alm/storefront?almBrandId=ctnow`;
    case 'flipkart':
      return `https://www.flipkart.com/search?q=${q}`;
    case 'blinkit':
      return `https://blinkit.com/s/?q=${q}`;
    case 'zepto':
      return `https://www.zeptonow.com/search?query=${q}`;
    case 'firstclub':
      // Verified HTTP 200 live site (firstclub.co.in/search returned 404)
      return `https://www.firstclub.site/`;
  }
}

export function buildProbeUrl(platform: PlatformKey): string {
  switch (platform) {
    case 'tata1mg':
      return 'https://www.1mg.com/search/all?name=Telma+40';
    case 'amazon_pharmacy':
      return 'https://www.amazon.in/s?k=Telma+40';
    case 'amazon_now':
      return 'https://www.amazon.in/alm/storefront?almBrandId=ctnow';
    case 'flipkart':
      return 'https://www.flipkart.com/search?q=palak';
    case 'blinkit':
      return 'https://blinkit.com/s/?q=palak';
    case 'zepto':
      return 'https://www.zeptonow.com/search?query=palak';
    case 'firstclub':
      return 'https://www.firstclub.site/';
  }
}

export const COLLECTIONS = {
  CATALOG_ITEMS: 'catalog_items',
  CATALOG_OFFERS: 'catalog_offers',
  ADAPTER_HEALTH: 'adapter_health',
  DISCOVERY_QUEUE: 'discovery_queue',
  PLATFORM_SERVICEABILITY: 'platform_serviceability',
  PINCODE_SERVICEABILITY: 'pincode_serviceability',
  PRICE_HISTORY: 'price_history',
  PINCODES: 'pincodes',
  ACTIVE_CARTS: 'active_carts',
  ORDER_RECORDS: 'order_records',
} as const;

export const QUICK_COMMERCE_PLATFORMS: PlatformKey[] = ['blinkit', 'zepto', 'firstclub', 'flipkart'];
export const RECHECK_TTL_DAYS = Number(process.env.SERVICEABILITY_RECHECK_DAYS || 30);

export function computeRecheckAfterIso(baseMs = Date.now(), days = RECHECK_TTL_DAYS): string {
  return new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();
}

export function isRecheckExpired(recheckAfter: string | null | undefined, nowMs = Date.now()): boolean {
  if (!recheckAfter) return false;
  const ts = new Date(recheckAfter).getTime();
  if (Number.isNaN(ts)) return false;
  return nowMs > ts;
}

export const MEDICINE_STALE_HOURS = Number(process.env.MEDICINE_STALE_HOURS || 24);
export const GROCERY_STALE_HOURS = Number(process.env.GROCERY_STALE_HOURS || 12);
export const STOCK_CAP_TTL_MINUTES = Number(process.env.STOCK_CAP_TTL_MINUTES || 30);

export function isStockCapActive(observedAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!observedAt) return false;
  const ts = new Date(observedAt).getTime();
  if (Number.isNaN(ts)) return false;
  return nowMs - ts <= STOCK_CAP_TTL_MINUTES * 60 * 1000;
}
