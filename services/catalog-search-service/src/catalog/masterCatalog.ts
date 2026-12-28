import type { CatalogItem, ItemType } from '../types';

/**
 * Compact 10-item canonical validation catalog:
 *   5 Medicines + 5 Groceries
 * Designed to validate exact-salt generic swaps, dietary/health tags,
 * Hinglish alias resolution, and unknown-item fallback links.
 */
export const MASTER_CATALOG: CatalogItem[] = [
  // -------------------- 5 MEDICINES --------------------
  {
    id: 'med-telma-40',
    type: 'medicine',
    canonicalName: 'Telma 40',
    aliases: ['telma 40', 'telma40', 'telma', 'telmisartan 40', 'bp wali goli', 'bp tablet', 'bp tablets'],
    saltComposition: 'Telmisartan 40mg',
    packSize: 'Strip of 30',
    category: 'Cardiology / BP',
    isOtc: false,
    storeRefs: {
      tata1mg: { sku: '1mg-telma-40-30', url: 'https://www.1mg.com/drugs/telma-40-tablet-69630', priceInr: 476, mrpInr: 530 },
      amazon_pharmacy: { sku: 'amz-telma-40-30', url: 'https://www.amazon.in/s?k=Telma+40+Strip+of+30', priceInr: 468, mrpInr: 530 },
    },
    genericAlternative: {
      name: 'Telmisartan 40mg Generic',
      saltComposition: 'Telmisartan 40mg',
      manufacturer: 'Zeelab / Jan Aushadhi',
      priceInr: 136,
      packSize: 'Strip of 30',
      savingsEstimateInr: 340,
      inStock: true,
    },
  },
  {
    id: 'med-ecosprin-75',
    type: 'medicine',
    canonicalName: 'Ecosprin 75',
    aliases: ['ecosprin 75', 'ecosprin75', 'ecosprin', 'aspirin 75', 'blood thinner'],
    saltComposition: 'Aspirin 75mg',
    packSize: 'Strip of 14',
    category: 'Cardiology / Chronic Care',
    isOtc: false,
    storeRefs: {
      tata1mg: { sku: '1mg-ecosprin-75-14', url: 'https://www.1mg.com/drugs/ecosprin-75-tablet-25894', priceInr: 6, mrpInr: 7 },
      amazon_pharmacy: { sku: 'amz-ecosprin-75-14', url: 'https://www.amazon.in/s?k=Ecosprin+75+Tablet', priceInr: 6, mrpInr: 7 },
    },
  },
  {
    id: 'med-dolo-650',
    type: 'medicine',
    canonicalName: 'Dolo 650',
    aliases: ['dolo 650', 'dolo650', 'dolo', 'paracetamol 650', 'fever tablet', 'bukhar ki goli'],
    saltComposition: 'Paracetamol 650mg',
    packSize: 'Strip of 15',
    category: 'OTC / Fever & Pain',
    isOtc: true,
    storeRefs: {
      tata1mg: { sku: '1mg-dolo-650-15', url: 'https://www.1mg.com/drugs/dolo-650-tablet-74467', priceInr: 30, mrpInr: 34 },
      amazon_pharmacy: { sku: 'amz-dolo-650-15', url: 'https://www.amazon.in/s?k=Dolo+650+Tablet', priceInr: 29, mrpInr: 34 },
    },
  },
  {
    id: 'med-glycomet-gp1',
    type: 'medicine',
    canonicalName: 'Glycomet-GP 1',
    aliases: ['glycomet-gp 1', 'glycomet gp 1', 'glycomet gp1', 'glycomet', 'sugar wali goli', 'diabetes tablet'],
    saltComposition: 'Glimepiride 1mg + Metformin 500mg',
    packSize: 'Strip of 15',
    category: 'Diabetes Care',
    isOtc: false,
    storeRefs: {
      tata1mg: { sku: '1mg-glycomet-gp1-15', url: 'https://www.1mg.com/drugs/glycomet-gp-1-tablet-pr-133015', priceInr: 132, mrpInr: 152 },
      amazon_pharmacy: { sku: 'amz-glycomet-gp1-15', url: 'https://www.amazon.in/s?k=Glycomet+GP+1', priceInr: 129, mrpInr: 152 },
    },
  },
  {
    id: 'med-shelcal-500',
    type: 'medicine',
    canonicalName: 'Shelcal 500',
    aliases: ['shelcal 500', 'shelcal500', 'shelcal', 'calcium tablet', 'vitamin d3'],
    saltComposition: 'Elemental Calcium 500mg + Vitamin D3',
    packSize: 'Strip of 15',
    category: 'Supplement / Bone Care',
    isOtc: true,
    storeRefs: {
      tata1mg: { sku: '1mg-shelcal-500-15', url: 'https://www.1mg.com/otc/shelcal-500-tablet-otc101500', priceInr: 138, mrpInr: 155 },
      amazon_pharmacy: { sku: 'amz-shelcal-500-15', url: 'https://www.amazon.in/s?k=Shelcal+500+Tablet', priceInr: 132, mrpInr: 155 },
    },
  },

  // -------------------- 5 GROCERIES --------------------
  {
    id: 'groc-spinach',
    type: 'grocery',
    canonicalName: 'Fresh Spinach (Palak)',
    aliases: ['fresh spinach', 'spinach', 'palak', 'paalak', 'hara palak'],
    unit: '250g / 500g',
    dietaryTags: ['iron_rich', 'low_sodium', 'diabetic_friendly'],
    storeRefs: {
      blinkit: { sku: 'blk-palak-500', url: 'https://blinkit.com/s/?q=fresh+spinach+palak', priceInr: 42, mrpInr: 55 },
      zepto: { sku: 'zpt-palak-500', url: 'https://www.zeptonow.com/search?query=fresh+spinach+palak', priceInr: 44, mrpInr: 55 },
      firstclub: { sku: 'fc-palak-500', url: 'https://www.firstclub.co.in/search?q=spinach', priceInr: 48, mrpInr: 55 },
    },
  },
  {
    id: 'groc-flaxseeds',
    type: 'grocery',
    canonicalName: 'Flaxseeds (Alsi)',
    aliases: ['flaxseeds', 'flaxseed', 'flax seeds', 'alsi', 'alsi seeds'],
    unit: '200g',
    dietaryTags: ['omega_3', 'heart_friendly', 'diabetic_friendly'],
    storeRefs: {
      blinkit: { sku: 'blk-flax-200', url: 'https://blinkit.com/s/?q=flaxseeds+200g', priceInr: 95, mrpInr: 120 },
      zepto: { sku: 'zpt-flax-200', url: 'https://www.zeptonow.com/search?query=flaxseeds+200g', priceInr: 99, mrpInr: 120 },
      firstclub: { sku: 'fc-flax-200', url: 'https://www.firstclub.co.in/search?q=flaxseeds', priceInr: 92, mrpInr: 120 },
    },
  },
  {
    id: 'groc-amul-milk',
    type: 'grocery',
    canonicalName: 'Amul Taaza Toned Milk',
    aliases: ['amul taaza', 'amul milk', 'toned milk', 'milk', 'doodh', 'dudh'],
    unit: '1L',
    dietaryTags: ['everyday_staple'],
    storeRefs: {
      blinkit: { sku: 'blk-amul-taaza-1l', url: 'https://blinkit.com/s/?q=Amul+Taaza+Toned+Milk+1L', priceInr: 56, mrpInr: 58 },
      zepto: { sku: 'zpt-amul-taaza-1l', url: 'https://www.zeptonow.com/search?query=Amul+Taaza+Toned+Milk+1L', priceInr: 57, mrpInr: 58 },
      firstclub: { sku: 'fc-amul-taaza-1l', url: 'https://www.firstclub.co.in/search?q=Amul+Taaza+Milk', priceInr: 56, mrpInr: 58 },
    },
  },
  {
    id: 'groc-rolled-oats',
    type: 'grocery',
    canonicalName: 'Rolled Oats',
    aliases: ['rolled oats', 'oats', 'plain oats'],
    unit: '500g',
    dietaryTags: ['high_fiber', 'cholesterol_friendly'],
    storeRefs: {
      blinkit: { sku: 'blk-oats-500', url: 'https://blinkit.com/s/?q=rolled+oats+500g', priceInr: 165, mrpInr: 199 },
      zepto: { sku: 'zpt-oats-500', url: 'https://www.zeptonow.com/search?query=rolled+oats+500g', priceInr: 169, mrpInr: 199 },
      firstclub: { sku: 'fc-oats-500', url: 'https://www.firstclub.co.in/search?q=rolled+oats', priceInr: 158, mrpInr: 199 },
    },
  },
  {
    id: 'groc-lite-salt',
    type: 'grocery',
    canonicalName: 'Low-Sodium Lite Salt (Tata Salt Lite)',
    aliases: ['tata salt lite', 'lite salt', 'low sodium salt', 'low-sodium lite salt', 'bp salt', 'namak', 'salt'],
    unit: '1kg',
    dietaryTags: ['low_sodium', 'bp_friendly'],
    storeRefs: {
      blinkit: { sku: 'blk-salt-lite-1kg', url: 'https://blinkit.com/s/?q=Tata+Salt+Lite+1kg', priceInr: 45, mrpInr: 52 },
      zepto: { sku: 'zpt-salt-lite-1kg', url: 'https://www.zeptonow.com/search?query=Tata+Salt+Lite+1kg', priceInr: 46, mrpInr: 52 },
      firstclub: { sku: 'fc-salt-lite-1kg', url: 'https://www.firstclub.co.in/search?q=Tata+Salt+Lite', priceInr: 44, mrpInr: 52 },
    },
  },
];

export function lookupCatalogItem(query: string, hintType?: ItemType): CatalogItem | undefined {
  const norm = query.trim().toLowerCase();
  if (!norm) return undefined;

  // 1. Exact canonical name or alias match
  const exact = MASTER_CATALOG.find(
    (item) =>
      (!hintType || item.type === hintType) &&
      (item.canonicalName.toLowerCase() === norm || item.aliases.some((a) => a === norm))
  );
  if (exact) return exact;

  // 2. Longest substring alias match (so "telma 40" beats "telma")
  let bestMatch: { item: CatalogItem; score: number } | null = null;
  for (const item of MASTER_CATALOG) {
    if (hintType && item.type !== hintType) continue;
    for (const alias of [item.canonicalName.toLowerCase(), ...item.aliases]) {
      if (norm.includes(alias) || alias.includes(norm)) {
        const score = alias.length;
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { item, score };
        }
      }
    }
  }
  return bestMatch?.item;
}

export function evaluateHealthAndRuleFlags(
  item: CatalogItem | undefined,
  householdRules: string[] = [],
  activeConditions: string[] = []
): string[] {
  const flags: string[] = [];
  if (!item) return flags;

  const rulesLower = householdRules.map((r) => r.toLowerCase());
  const condLower = activeConditions.map((c) => c.toLowerCase());

  const hasLowIron = condLower.some((c) => c.includes('iron') || c.includes('anemia') || c.includes('ferritin'));
  const hasBp =
    condLower.some((c) => c.includes('bp') || c.includes('hypertension')) ||
    rulesLower.some((r) => r.includes('low_sodium') || r.includes('low sodium') || r.includes('bp'));
  const hasDiabetes =
    condLower.some((c) => c.includes('diabet') || c.includes('sugar') || c.includes('hba1c')) ||
    rulesLower.some((r) => r.includes('diabet') || r.includes('sugar'));
  const hasCholesterol = condLower.some((c) => c.includes('cholesterol') || c.includes('lipid') || c.includes('heart'));

  if (item.type === 'grocery') {
    if (hasLowIron && item.dietaryTags.includes('iron_rich')) {
      flags.push('Good pairing for Low Iron');
    }
    if (hasBp && (item.dietaryTags.includes('low_sodium') || item.dietaryTags.includes('bp_friendly'))) {
      flags.push('Matches BP / Low Sodium rule');
    }
    if (hasDiabetes && item.dietaryTags.includes('diabetic_friendly')) {
      flags.push('Diabetic-friendly pick');
    }
    if (hasCholesterol && (item.dietaryTags.includes('cholesterol_friendly') || item.dietaryTags.includes('heart_friendly'))) {
      flags.push('Supports heart & cholesterol care');
    }
  }

  if (item.type === 'medicine' && item.genericAlternative) {
    flags.push(
      `Same-salt generic available (${item.genericAlternative.saltComposition}) — save ~₹${item.genericAlternative.savingsEstimateInr} after doctor confirmation`
    );
  }

  return flags;
}
