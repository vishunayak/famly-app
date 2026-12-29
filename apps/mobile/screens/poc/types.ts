import { Linking, Platform } from 'react-native';

export type PoCPlatformKey = 'tata_1mg' | 'amazon_pharmacy';

export type CoPilotStatus =
  | 'Loading'
  | 'Ready to Add'
  | 'Adding...'
  | 'Added'
  | 'Manual Tap Needed';

export type OrderConfirmSource =
  | 'thankyou_url'
  | 'upi_return_prompt'
  | 'manual_confirm';

export interface PoCMatchSpec {
  /** Each inner array is an OR group; ALL groups must match (e.g., [['paediatric', 'pediatric']]). */
  requiredGroups: string[][];
  /** Optional dosage form tokens (e.g., ['lozenge', 'strip']). */
  formTerms?: string[];
  /** Conflicting dosage forms to reject (e.g., ['syrup', 'spray']). */
  wrongFormTerms?: string[];
  /** Expected pack size token (e.g., ['10', '10ml']). */
  packTerms: string[];
  /** Hard negative keywords that immediately block Auto-Add. */
  forbiddenTerms: string[];
}

export interface PoCFixtureItem {
  id: string;
  platform: PoCPlatformKey;
  label: string;
  shortLabel: string;
  defaultUrl: string;
  expectedPrice: number;
  mrp: number;
  priceNote: string;
  matchSpec: PoCMatchSpec;
  suggestedAsinUrl?: string;
}

export interface PoCPlatformConfig {
  key: PoCPlatformKey;
  displayName: string;
  shortName: string;
  accentColor: string;
  accentBg: string;
  defaultCartUrl: string;
  launchButtonLabel: string;
  windowName: string;
  items: PoCFixtureItem[];
}

export interface PoCTelemetryRecord {
  platform: PoCPlatformKey;
  exactUrlTested: string[];
  sessionPersistedAfterRestart: boolean;
  pinCodeMatched: boolean;
  autoAddAttempted: boolean;
  autoAddAttempts: number;
  autoAddMatched: boolean;
  autoAddMatches: number;
  manualFallbackUsed: boolean;
  manualFallbacks: number;
  upiIntentIntercepted: boolean;
  upiSchemePrefixes: string[];
  totalSecondsToCart: number | null;
  orderConfirmed: boolean;
  orderId: string | null;
  orderConfirmedVia: OrderConfirmSource | null;
  lastUpdatedAt: string | null;
}

export const DEFAULT_PARENT_PIN = '560001';

export const UPI_INTENT_SCHEMES = [
  'upi://',
  'intent://',
  'tez://',
  'phonepe://',
  'paytmmp://',
] as const;

export const AMAZON_PHARMACY_STOREFRONT_URL = 'https://www.amazon.in/pharmacy';

export const POC_PLATFORMS: Record<PoCPlatformKey, PoCPlatformConfig> = {
  tata_1mg: {
    key: 'tata_1mg',
    displayName: 'Tata 1mg',
    shortName: '1mg',
    accentColor: '#0F766E',
    accentBg: '#E6F7F4',
    defaultCartUrl: 'https://www.1mg.com/cart',
    launchButtonLabel: 'Open Tata 1mg & Add Items',
    windowName: 'famly_live_tata1mg',
    items: [
      {
        id: '1mg_cofsils_orange',
        platform: 'tata_1mg',
        label: 'Cofsils Orange (Strip of 10)',
        shortLabel: 'Cofsils Orange (10)',
        defaultUrl: 'https://www.1mg.com/search/all?name=Cofsils%20Orange%2010',
        expectedPrice: 33,
        mrp: 39,
        priceNote: 'Single strip of 10 only (₹31–₹35) — avoid ₹69 combo pack',
        matchSpec: {
          requiredGroups: [['cofsils'], ['orange']],
          formTerms: ['lozenge', 'strip', 'tablet'],
          wrongFormTerms: ['syrup', 'drop', 'spray', 'liquigel'],
          packTerms: ['10'],
          forbiddenTerms: [
            'combo',
            'assorted',
            'pack of 2',
            'pack of 3',
            'twin pack',
            'value pack',
            'buy 1 get 1',
            'lemon',
            'ginger',
            'honey',
            'mint',
          ],
        },
      },
    ],
  },
  amazon_pharmacy: {
    key: 'amazon_pharmacy',
    displayName: 'Amazon Pharmacy',
    shortName: 'Amazon',
    accentColor: '#B45309',
    accentBg: '#FEF3C7',
    defaultCartUrl: 'https://www.amazon.in/gp/cart/view.html',
    launchButtonLabel: 'Open Amazon & Add Items',
    windowName: 'famly_live_amazon',
    items: [
      {
        id: 'amz_otrivin_paed_oxy',
        platform: 'amazon_pharmacy',
        label: 'Otrivin Paediatric Oxy 10 ml',
        shortLabel: 'Otrivin Paediatric Oxy 10ml',
        defaultUrl: 'https://www.amazon.in/s?k=Otrivin+Paediatric+Oxy+10+ml',
        expectedPrice: 82,
        mrp: 92,
        priceNote: 'Batch MRP ₹82–₹92',
        matchSpec: {
          requiredGroups: [
            ['otrivin'],
            ['paediatric', 'pediatric', 'baby', 'kids'],
            ['oxy'],
          ],
          formTerms: ['drop', 'nasal', 'spray'],
          wrongFormTerms: ['tablet', 'syrup', 'balm'],
          packTerms: ['10 ml', '10ml', '10'],
          forbiddenTerms: [
            'combo',
            'assorted',
            'pack of 2',
            'pack of 3',
            'twin pack',
            'value pack',
            'buy 1 get 1',
            'adult',
            '20 ml',
            '20ml',
          ],
        },
      },
    ],
  },
};

/**
 * Extracts a 10-character Amazon ASIN from a `/dp/ASIN`, `/gp/product/ASIN`,
 * or bare ASIN input string. Returns null for search URLs (`/s?k=...`).
 */
export const extractAmazonAsin = (urlOrAsin: string): string | null => {
  const input = (urlOrAsin || '').trim();
  if (!input) return null;

  const bare = input.match(/^([A-Z0-9]{10})$/i);
  if (bare) return bare[1].toUpperCase();

  const pathMatch = input.match(
    /(?:\/dp\/|\/gp\/product\/|\/product\/|\/ASIN\/)([A-Z0-9]{10})(?:[/?#&]|$)/i
  );
  if (pathMatch) return pathMatch[1].toUpperCase();

  const queryMatch = input.match(/[?&]ASIN\.?\d*=([A-Z0-9]{10})(?:[&#]|$)/i);
  if (queryMatch) return queryMatch[1].toUpperCase();

  return null;
};

/**
 * Builds Amazon India's official direct Cart Add URL supporting multiple ASINs.
 * Example: https://www.amazon.in/gp/aws/cart/add.html?ASIN.1=B0D61FR1PK&Quantity.1=1
 */
export const buildAmazonBulkCartUrl = (
  entries: Array<{ asin: string; qty: number }>
): string | null => {
  const valid = entries.filter((e) => e.asin && e.qty > 0);
  if (valid.length === 0) return null;
  const params = valid
    .map(
      (e, idx) =>
        `ASIN.${idx + 1}=${encodeURIComponent(e.asin)}&Quantity.${idx + 1}=${Math.max(
          1,
          Math.floor(e.qty)
        )}`
    )
    .join('&');
  return `https://www.amazon.in/gp/aws/cart/add.html?${params}`;
};

/**
 * Opens a live retailer URL. On desktop/mobile web, reuses a named popup/tab
 * synchronously inside the click handler so browsers do not block it.
 */
export const openLiveUrl = (url: string, windowName = 'famly_live_store'): void => {
  if (!url) return;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.open) {
    window.open(url, windowName, 'noopener,noreferrer');
    return;
  }
  Linking.openURL(url).catch(() => {});
};

export const createEmptyTelemetry = (
  platform: PoCPlatformKey
): PoCTelemetryRecord => ({
  platform,
  exactUrlTested: [],
  sessionPersistedAfterRestart: false,
  pinCodeMatched: false,
  autoAddAttempted: false,
  autoAddAttempts: 0,
  autoAddMatched: false,
  autoAddMatches: 0,
  manualFallbackUsed: false,
  manualFallbacks: 0,
  upiIntentIntercepted: false,
  upiSchemePrefixes: [],
  totalSecondsToCart: null,
  orderConfirmed: false,
  orderId: null,
  orderConfirmedVia: null,
  lastUpdatedAt: null,
});

/**
 * Returns true ONLY for single product detail pages (PDPs) where clicking
 * "Add to cart" unambiguously adds the single intended SKU.
 * Never returns true on search/listing/cart pages.
 */
export const isSingleProductUrl = (
  platform: PoCPlatformKey,
  url: string
): boolean => {
  const u = (url || '').toLowerCase();
  if (!u.startsWith('http://') && !u.startsWith('https://')) return false;
  if (platform === 'amazon_pharmacy') {
    if (u.includes('/s?') || u.includes('/s/') || u.includes('/gp/cart')) return false;
    return u.includes('/dp/') || u.includes('/gp/product/');
  }
  if (u.includes('/search/') || u.includes('/search?') || u.includes('/cart')) return false;
  return u.includes('/drugs/') || u.includes('/otc/') || u.includes('/product/');
};

/**
 * Checks whether a loaded merchant URL indicates a completed order thank-you screen.
 * Safe URL-only inspection — never reads payment fields or cookies.
 */
export const isOrderThankYouUrl = (
  platform: PoCPlatformKey,
  url: string
): boolean => {
  const u = (url || '').toLowerCase();
  if (!u.startsWith('http://') && !u.startsWith('https://')) return false;
  if (platform === 'tata_1mg') {
    return (
      u.includes('1mg.com/order-confirmation') ||
      u.includes('1mg.com/thank-you') ||
      u.includes('1mg.com/thankyou') ||
      u.includes('1mg.com/checkout/success') ||
      u.includes('1mg.com/order-placed')
    );
  }
  return (
    u.includes('amazon.in/gp/buy/thankyou') ||
    u.includes('amazon.in/gp/css/order-history') ||
    u.includes('amazon.in/your-orders/order-details') ||
    (u.includes('amazon.in') && u.includes('/thankyou'))
  );
};

export const formatSpikeReport = (
  pinCode: string,
  records: Record<PoCPlatformKey, PoCTelemetryRecord>
): string => {
  const lines: string[] = [
    'FamlyNest Split-Cart Co-Pilot PoC — Spike Report',
    `Timestamp: ${new Date().toLocaleString()}`,
    `Parent Pin Code: ${pinCode || DEFAULT_PARENT_PIN}`,
    '---',
  ];

  (['tata_1mg', 'amazon_pharmacy'] as PoCPlatformKey[]).forEach((key) => {
    const r = records[key];
    const name = POC_PLATFORMS[key].displayName;
    lines.push(`[${name}] platform=${r.platform}`);
    lines.push(
      `  exactUrlTested: ${
        r.exactUrlTested.length > 0 ? r.exactUrlTested.join(' | ') : '(not run yet)'
      }`
    );
    lines.push(
      `  sessionPersistedAfterRestart: ${r.sessionPersistedAfterRestart ? 'YES' : 'NO'}`
    );
    lines.push(`  pinCodeMatched: ${r.pinCodeMatched ? 'YES' : 'NO'}`);
    lines.push(
      `  autoAddAttempted: ${r.autoAddAttempted ? `YES (${r.autoAddAttempts})` : 'NO'}`
    );
    lines.push(
      `  autoAddMatched: ${r.autoAddMatched ? `YES (${r.autoAddMatches})` : 'NO'}`
    );
    lines.push(
      `  manualFallbackUsed: ${r.manualFallbackUsed ? `YES (${r.manualFallbacks})` : 'NO'}`
    );
    lines.push(
      `  upiIntentIntercepted: ${
        r.upiIntentIntercepted
          ? `YES (${r.upiSchemePrefixes.join(', ')})`
          : 'NO'
      }`
    );
    lines.push(
      `  totalSecondsToCart: ${
        r.totalSecondsToCart !== null ? `${r.totalSecondsToCart}s` : 'N/A'
      }`
    );
    lines.push(
      `  orderConfirmed: ${
        r.orderConfirmed
          ? `YES (${r.orderConfirmedVia || 'confirmed'}${
              r.orderId ? `, #${r.orderId}` : ''
            })`
          : 'NO'
      }`
    );
    lines.push('');
  });

  lines.push('Known Spike Findings:');
  lines.push('  - amazon.in/gp/aws/cart/add.html: REJECTED/UNRELIABLE without AssociateTag (redirects via /associates/addtocart; leaves cart empty). Use in-app WebView #add-to-cart-button instead.');
  lines.push('  - Amazon Pharmacy (amazon.in/pharmacy) shares the main amazon.in/gp/cart/view.html checkout cart (no separate pharmacy cart URL).');
  lines.push('Security note: Zero payment credentials or cookies read/stored.');
  return lines.join('\n').trim();
};
