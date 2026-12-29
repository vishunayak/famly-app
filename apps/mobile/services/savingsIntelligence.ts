import type { GenericSaltAlternative } from '@famly/shared';
import type { CartBasketItem } from '../context/FamlyV1Context';

export interface UnitPriceInfo {
  unitPrice: number;
  unitLabel: string;
  display: string;
}

export interface SmallBasketAlert {
  storeKey: CartBasketItem['store'];
  storeName: string;
  itemCount: number;
  subtotal: number;
  suggestedTargetStoreName: string;
  message: string;
}

export interface BatchedGenericMatch {
  medicineName: string;
  alt: GenericSaltAlternative;
}

/**
 * Computes unit price strictly from real parsed pack count/weight and real
 * selling price. Returns null when pack size is ambiguous or price is unverified.
 */
export function parseUnitPrice(
  name: string,
  packLabel: string | undefined,
  price: number,
  priceVerified?: boolean
): UnitPriceInfo | null {
  if (priceVerified === false || !Number.isFinite(price) || price <= 0) return null;
  const hay = `${packLabel || ''} ${name || ''}`.toLowerCase();

  // Weight: kg / g / gm
  const kgMatch = hay.match(/\b(\d+(?:\.\d+)?)\s*kg\b/);
  if (kgMatch) {
    const qty = parseFloat(kgMatch[1]);
    if (qty > 0 && qty <= 50) {
      const perKg = price / qty;
      return { unitPrice: perKg, unitLabel: 'kg', display: `₹${Math.round(perKg)}/kg` };
    }
  }
  const gMatch = hay.match(/\b(\d+(?:\.\d+)?)\s*(?:gm|gms|g)\b/);
  if (gMatch) {
    const grams = parseFloat(gMatch[1]);
    if (grams >= 10 && grams <= 10000) {
      const per100g = (price / grams) * 100;
      return {
        unitPrice: per100g,
        unitLabel: '100g',
        display: `₹${per100g < 10 ? per100g.toFixed(1) : Math.round(per100g)}/100g`,
      };
    }
  }

  // Volume: L / ml
  const lMatch = hay.match(/\b(\d+(?:\.\d+)?)\s*(?:ltr|litre|liters|l)\b/);
  if (lMatch) {
    const liters = parseFloat(lMatch[1]);
    if (liters > 0 && liters <= 25) {
      const perL = price / liters;
      return { unitPrice: perL, unitLabel: 'L', display: `₹${Math.round(perL)}/L` };
    }
  }
  const mlMatch = hay.match(/\b(\d+(?:\.\d+)?)\s*ml\b/);
  if (mlMatch) {
    const ml = parseFloat(mlMatch[1]);
    if (ml >= 20 && ml <= 10000) {
      const per100ml = (price / ml) * 100;
      return {
        unitPrice: per100ml,
        unitLabel: '100ml',
        display: `₹${per100ml < 10 ? per100ml.toFixed(1) : Math.round(per100ml)}/100ml`,
      };
    }
  }

  // Test strips (e.g. "Box of 50 strips", "50 strips")
  const stripCountMatch = hay.match(/\b(\d+)\s*strips?\b/);
  if (stripCountMatch) {
    const count = parseInt(stripCountMatch[1], 10);
    if (count >= 5 && count <= 500) {
      const perStrip = price / count;
      return {
        unitPrice: perStrip,
        unitLabel: 'strip',
        display: `₹${perStrip < 10 ? perStrip.toFixed(1) : Math.round(perStrip)}/strip`,
      };
    }
  }

  // Tablets / capsules (e.g. "Strip of 30", "30 tablets", "15 tabs")
  const tabMatch =
    hay.match(/strip\s+of\s+(\d+)/) ||
    hay.match(/\b(\d+)\s*(?:tablets?|tabs?|capsules?|caps?)\b/);
  if (tabMatch) {
    const count = parseInt(tabMatch[1], 10);
    if (count >= 2 && count <= 500) {
      const perTab = price / count;
      return {
        unitPrice: perTab,
        unitLabel: 'tab',
        display: `₹${perTab < 10 ? perTab.toFixed(1) : Math.round(perTab)}/tab`,
      };
    }
  }

  return null;
}

/**
 * Flags tiny split baskets when ordering across 2+ stores so users don't
 * lose savings to extra delivery/handling fees. Never invents exact store fees.
 */
export function analyzeStoreSplitFeeRisk(
  grouped: Record<CartBasketItem['store'], CartBasketItem[]>,
  storeNames: Record<CartBasketItem['store'], string>,
  thresholdInr = 199
): SmallBasketAlert[] {
  const activeStores = (Object.keys(grouped) as CartBasketItem['store'][]).filter(
    (k) => grouped[k].length > 0
  );
  if (activeStores.length < 2) return [];

  const totals = activeStores.map((k) => {
    const items = grouped[k];
    const verified = items.filter((i) => i.priceVerified !== false && i.price > 0);
    const subtotal = verified.reduce((sum, i) => {
      const u = i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
      return sum + u * i.qty;
    }, 0);
    return { key: k, items, verifiedCount: verified.length, subtotal };
  });

  const largest = [...totals].sort((a, b) => b.subtotal - a.subtotal)[0];
  const alerts: SmallBasketAlert[] = [];

  for (const t of totals) {
    if (t.key === largest.key) continue;
    if (t.verifiedCount > 0 && t.subtotal > 0 && t.subtotal < thresholdInr) {
      alerts.push({
        storeKey: t.key,
        storeName: storeNames[t.key],
        itemCount: t.items.length,
        subtotal: t.subtotal,
        suggestedTargetStoreName: storeNames[largest.key],
        message: `Small ₹${t.subtotal} basket (${t.items.length} item${t.items.length === 1 ? '' : 's'}) — extra delivery fee may wipe out savings. Consider consolidating.`,
      });
    }
  }

  return alerts;
}

/**
 * Matches active medicines against known exact-salt generic alternatives.
 * Never auto-swaps — strictly prepares doctor-confirmation questions.
 */
export function collectBatchedGenericMatches(
  medicineNames: string[],
  genericAlts: GenericSaltAlternative[]
): BatchedGenericMatch[] {
  const seenIds = new Set<string>();
  const matches: BatchedGenericMatch[] = [];
  for (const name of medicineNames) {
    const lower = (name || '').toLowerCase();
    const hit = genericAlts.find((g) => {
      const first = g.brandedName.toLowerCase().split(/\s+/)[0];
      return first.length >= 3 && lower.includes(first);
    });
    if (hit && !seenIds.has(hit.id)) {
      seenIds.add(hit.id);
      matches.push({ medicineName: name, alt: hit });
    }
  }
  return matches;
}

export function buildBatchedGenericWhatsAppDraft(
  appName: string,
  memberLabel: string,
  matches: BatchedGenericMatch[]
): string {
  const totalSavings = matches.reduce((sum, m) => sum + Math.max(0, m.alt.savingsInr), 0);
  const lines = [
    `Hi Doctor, checking via ${appName} for ${memberLabel}:`,
    `Are these exact same-salt alternatives safe to switch to?`,
    '',
    ...matches.map(
      (m, idx) =>
        `${idx + 1}. ${m.alt.brandedName} (₹${m.alt.brandedPriceInr}) → ${m.alt.genericName} [${m.alt.saltComposition}] (₹${m.alt.genericPriceInr}, save ~₹${m.alt.savingsInr})`
    ),
    '',
    `Total est. savings: ~₹${totalSavings}/pack. We will never switch without your confirmation.`,
  ];
  return lines.join('\n');
}

export function formatRelativeAge(isoTimestamp?: string | null): string | null {
  if (!isoTimestamp) return null;
  const ms = Date.parse(isoTimestamp);
  if (Number.isNaN(ms)) return null;
  const diffMin = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (diffMin < 2) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.round(diffHr / 24);
  return `${diffDays}d ago`;
}

export function isPriceFresh(isoTimestamp?: string | null, maxHours = 24): boolean {
  if (!isoTimestamp) return false;
  const ms = Date.parse(isoTimestamp);
  if (Number.isNaN(ms)) return false;
  return Date.now() - ms <= maxHours * 3600 * 1000;
}
