import type {
  PackArbitrageHint,
  SwapPricePreview,
  UnitPriceInfo,
} from './types';

export function parseUnitPrice(
  itemName: string,
  packLabel: string | null | undefined,
  price: number | null | undefined,
  priceVerified?: boolean
): UnitPriceInfo | null {
  if (!priceVerified || typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
    return null;
  }
  const source = `${packLabel || ''} ${itemName || ''}`.toLowerCase();

  const tabMatch =
    source.match(/strip\s+of\s+(\d+)/) ||
    source.match(/\b(\d+)\s*(?:tab|tabs|tablet|tablets|cap|caps|capsule|capsules)\b/);
  if (tabMatch) {
    const count = Number(tabMatch[1]);
    if (count > 1 && count <= 500) {
      const perUnit = price / count;
      return {
        valueInr: perUnit,
        unitLabel: 'tab',
        display: `₹${perUnit >= 10 ? Math.round(perUnit) : perUnit.toFixed(1)}/tab`,
      };
    }
  }

  const stripMatch =
    source.match(/box\s+of\s+(\d+)\s*strips?/) ||
    source.match(/\b(\d+)\s*strips?\b/);
  if (stripMatch) {
    const count = Number(stripMatch[1]);
    if (count > 1 && count <= 500) {
      const perUnit = price / count;
      return {
        valueInr: perUnit,
        unitLabel: 'strip',
        display: `₹${perUnit >= 10 ? Math.round(perUnit) : perUnit.toFixed(1)}/strip`,
      };
    }
  }

  const kgMatch = source.match(/(\d+(?:\.\d+)?)\s*kg\b/);
  if (kgMatch) {
    const kg = Number(kgMatch[1]);
    if (kg > 0 && kg <= 100) {
      const perKg = price / kg;
      return {
        valueInr: perKg,
        unitLabel: 'kg',
        display: `₹${perKg >= 10 ? Math.round(perKg) : perKg.toFixed(1)}/kg`,
      };
    }
  }

  const gMatch = source.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gms|grams)\b/);
  if (gMatch) {
    const g = Number(gMatch[1]);
    if (g > 0 && g <= 10000) {
      const per100g = (price / g) * 100;
      return {
        valueInr: per100g,
        unitLabel: '100g',
        display: `₹${per100g >= 10 ? Math.round(per100g) : per100g.toFixed(1)}/100g`,
      };
    }
  }

  const lMatch = source.match(/(\d+(?:\.\d+)?)\s*(?:l|ltr|litre|liter|litres|liters)\b/);
  if (lMatch) {
    const l = Number(lMatch[1]);
    if (l > 0 && l <= 50) {
      const perL = price / l;
      return {
        valueInr: perL,
        unitLabel: 'L',
        display: `₹${perL >= 10 ? Math.round(perL) : perL.toFixed(1)}/L`,
      };
    }
  }

  const mlMatch = source.match(/(\d+(?:\.\d+)?)\s*ml\b/);
  if (mlMatch) {
    const ml = Number(mlMatch[1]);
    if (ml > 0 && ml <= 10000) {
      const per100ml = (price / ml) * 100;
      return {
        valueInr: per100ml,
        unitLabel: '100ml',
        display: `₹${per100ml >= 10 ? Math.round(per100ml) : per100ml.toFixed(1)}/100ml`,
      };
    }
  }

  return null;
}

const CHRONIC_PACK_VALUE_TARGETS: Array<{
  pattern: RegExp;
  recommendedPack: string;
  typicalSavingsPct: number;
}> = [
  { pattern: /telma|telmisartan|losartan|amlodipine/i, recommendedPack: 'Strip of 30', typicalSavingsPct: 14 },
  { pattern: /metformin|glycomet|glimepiride|amaryl/i, recommendedPack: 'Strip of 30', typicalSavingsPct: 16 },
  { pattern: /atorva|rosuva|ecosprin|aspirin/i, recommendedPack: 'Strip of 30', typicalSavingsPct: 12 },
  { pattern: /thyronorm|eltroxin|levothyroxine/i, recommendedPack: 'Bottle of 100/120', typicalSavingsPct: 15 },
];

export function analyzePackSizeValue(
  itemName: string,
  packLabel: string | null | undefined,
  price: number | null | undefined,
  priceVerified?: boolean
): PackArbitrageHint | null {
  const unit = parseUnitPrice(itemName, packLabel, price, priceVerified);
  if (!unit || unit.unitLabel !== 'tab') return null;

  const packSource = `${packLabel || ''} ${itemName}`.toLowerCase();
  const countMatch =
    packSource.match(/strip\s+of\s+(\d+)/) ||
    packSource.match(/\b(\d+)\s*(?:tab|tabs|tablet|tablets)\b/);
  const currentCount = countMatch ? Number(countMatch[1]) : 0;
  if (currentCount <= 0 || currentCount >= 28) return null;

  const rule = CHRONIC_PACK_VALUE_TARGETS.find((r) => r.pattern.test(itemName));
  if (!rule) return null;

  return {
    itemName,
    currentUnitDisplay: unit.display,
    recommendedPackLabel: rule.recommendedPack,
    estimatedMonthlySavingsPct: rule.typicalSavingsPct,
    note: `${unit.display} on ${currentCount}-tab pack · Buying ${rule.recommendedPack} for monthly chronic refills often lowers unit cost ~${rule.typicalSavingsPct}% (check live price).`,
  };
}

const REFERENCE_SWAP_PRICES: Array<{ pattern: RegExp; priceInr: number; mrpInr: number }> = [
  { pattern: /tata\s*salt\s*lite/i, priceInr: 45, mrpInr: 52 },
  { pattern: /khapli/i, priceInr: 240, mrpInr: 280 },
  { pattern: /multigrain\s*gluten[-\s]?free|gluten\s*free\s*atta/i, priceInr: 195, mrpInr: 225 },
  { pattern: /almond\s*(unsweetened\s*)?yogurt/i, priceInr: 180, mrpInr: 210 },
  { pattern: /sugar[-\s]?free\s*multigrain\s*biscuit/i, priceInr: 95, mrpInr: 110 },
  { pattern: /organic\s*brown\s*rice/i, priceInr: 145, mrpInr: 170 },
  { pattern: /saline\s*nasal\s*spray|otrivin\s*saline/i, priceInr: 72, mrpInr: 85 },
];

export function resolveSwapPricePreview(input: {
  originalPrice: number;
  targetName: string;
  cachedCatalogOffers?: Array<{ itemName: string; price: number; mrp?: number; verified?: boolean }>;
}): SwapPricePreview {
  const targetLower = input.targetName.trim().toLowerCase();
  const cached = (input.cachedCatalogOffers || []).find(
    (o) =>
      o.price > 0 &&
      (o.itemName.toLowerCase() === targetLower ||
        o.itemName.toLowerCase().includes(targetLower) ||
        targetLower.includes(o.itemName.toLowerCase()))
  );

  if (cached) {
    const delta = input.originalPrice > 0 ? cached.price - input.originalPrice : null;
    return {
      targetPriceInr: cached.price,
      targetMrpInr: cached.mrp ?? cached.price,
      targetPriceVerified: Boolean(cached.verified),
      deltaInr: delta,
      deltaLabel:
        delta === null
          ? `~₹${cached.price}`
          : delta > 0
          ? `+₹${delta} vs current`
          : delta < 0
          ? `-₹${Math.abs(delta)} savings`
          : 'Same price',
    };
  }

  const ref = REFERENCE_SWAP_PRICES.find((r) => r.pattern.test(input.targetName));
  if (ref) {
    const delta = input.originalPrice > 0 ? ref.priceInr - input.originalPrice : null;
    return {
      targetPriceInr: ref.priceInr,
      targetMrpInr: ref.mrpInr,
      targetPriceVerified: false,
      deltaInr: delta,
      deltaLabel:
        delta === null
          ? `Ref ~₹${ref.priceInr}`
          : delta > 0
          ? `Ref ~+₹${delta}`
          : delta < 0
          ? `Ref ~-₹${Math.abs(delta)}`
          : `Ref ~₹${ref.priceInr}`,
    };
  }

  return {
    targetPriceInr: null,
    targetMrpInr: null,
    targetPriceVerified: false,
    deltaInr: null,
    deltaLabel: null,
  };
}
