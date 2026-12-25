import { PoCMatchSpec, PoCPlatformKey } from './types';

export type CatalogPlatformKey = PoCPlatformKey | 'apollo' | 'blinkit';

export type ParentFit = 'recommended' | 'caution' | 'avoid';

export interface CatalogPlatformMeta {
  key: CatalogPlatformKey;
  name: string;
  shortName: string;
  accent: string;
  bg: string;
  supportsLiveCoPilot: boolean;
}

export const CATALOG_PLATFORMS: Record<CatalogPlatformKey, CatalogPlatformMeta> = {
  tata_1mg: {
    key: 'tata_1mg',
    name: 'Tata 1mg',
    shortName: '1mg',
    accent: '#0F766E',
    bg: '#E6F7F4',
    supportsLiveCoPilot: true,
  },
  amazon_pharmacy: {
    key: 'amazon_pharmacy',
    name: 'Amazon Pharmacy',
    shortName: 'Amazon',
    accent: '#B45309',
    bg: '#FEF3C7',
    supportsLiveCoPilot: true,
  },
  apollo: {
    key: 'apollo',
    name: 'Apollo 24|7',
    shortName: 'Apollo',
    accent: '#0369A1',
    bg: '#E0F2FE',
    supportsLiveCoPilot: false,
  },
  blinkit: {
    key: 'blinkit',
    name: 'Blinkit',
    shortName: 'Blinkit',
    accent: '#6D28D9',
    bg: '#F4F0FE',
    supportsLiveCoPilot: false,
  },
};

export interface CatalogOffer {
  platform: CatalogPlatformKey;
  price: number;
  mrp: number;
  eta: string;
  exactUrl: string;
  inStock: boolean;
}

export interface CanonicalSku {
  id: string;
  canonicalName: string;
  shortLabel: string;
  category: 'Medicine' | 'OTC' | 'Monitoring' | 'Grocery';
  packSize: string;
  dosageForm: string;
  keywords: string[];
  isCombo?: boolean;
  isVeg: boolean;
  isDiabeticSafe: boolean;
  isBpSafe: boolean;
  requiresRx?: boolean;
  defaultQty?: number;
  parentFit: ParentFit;
  parentFitLabel: string;
  intelligenceNote: string;
  forMemberHint: string;
  smartAltId?: string;
  smartAltLabel?: string;
  matchSpec: PoCMatchSpec;
  offers: CatalogOffer[];
}

export const QUICK_SEARCH_CHIPS = [
  'Cofsils',
  'Otrivin',
  'Telma',
  'Shelcal',
  'Accu-Chek',
  'Atta',
] as const;

export const MEDICINE_QUICK_CHIPS = [
  'Telma',
  'Cofsils',
  'Otrivin',
  'Shelcal',
  'Accu-Chek',
] as const;

export const GROCERY_QUICK_CHIPS = ['Atta', 'Oats', 'Milk', 'Paneer'] as const;

export const CANONICAL_CATALOG: CanonicalSku[] = [
  {
    id: 'sku_cofsils_orange_10',
    canonicalName: 'Cofsils Lozenges — Orange',
    shortLabel: 'Cofsils Orange (10)',
    category: 'OTC',
    packSize: 'Strip of 10',
    dosageForm: 'Lozenge',
    keywords: ['cofsils', 'copsil', 'orange', 'throat', 'lozenge', 'cough', 'sore'],
    isVeg: true,
    isDiabeticSafe: false,
    isBpSafe: true,
    parentFit: 'caution',
    parentFitLabel: 'Check sugar (HbA1c 7.1%)',
    intelligenceNote:
      'Regular Cofsils Orange contains sugar. Fine occasionally, but consider Sugar-Free for Appa (HbA1c 7.1%).',
    forMemberHint: 'Amma OK • Appa: check sugar',
    smartAltId: 'sku_cofsils_sf_10',
    smartAltLabel: 'Switch to Sugar-Free (HbA1c-safe)',
    matchSpec: {
      requiredGroups: [['cofsils'], ['orange']],
      formTerms: ['lozenge', 'strip', 'tablet'],
      wrongFormTerms: ['syrup', 'drop', 'spray'],
      packTerms: ['10'],
      forbiddenTerms: [
        'combo',
        'assorted',
        'pack of 2',
        'pack of 3',
        'lemon',
        'ginger',
        'honey',
      ],
    },
    offers: [
      {
        platform: 'tata_1mg',
        price: 33,
        mrp: 39,
        eta: 'Tomorrow',
        exactUrl:
          'https://www.1mg.com/search/all?name=Cofsils%20Lozenges%20Orange%20Strip%20of%2010',
        inStock: true,
      },
      {
        platform: 'apollo',
        price: 36,
        mrp: 39,
        eta: 'Same day',
        exactUrl:
          'https://www.apollopharmacy.in/search-medicines/Cofsils%20Lozenges%20Orange%2010',
        inStock: true,
      },
      {
        platform: 'amazon_pharmacy',
        price: 38,
        mrp: 39,
        eta: '1–2 days',
        exactUrl:
          'https://www.amazon.in/s?k=Cofsils+Lozenges+Orange+Strip+of+10',
        inStock: true,
      },
      {
        platform: 'blinkit',
        price: 39,
        mrp: 39,
        eta: '12 mins',
        exactUrl:
          'https://blinkit.com/s/?q=Cofsils%20Lozenges%20Orange%2010',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_cofsils_sf_10',
    canonicalName: 'Cofsils Sugar-Free Lozenges',
    shortLabel: 'Cofsils Sugar-Free (10)',
    category: 'OTC',
    packSize: 'Strip of 10',
    dosageForm: 'Lozenge',
    keywords: ['cofsils', 'copsil', 'sugar', 'free', 'diabetic', 'lozenge', 'orange', 'throat'],
    isVeg: true,
    isDiabeticSafe: true,
    isBpSafe: true,
    parentFit: 'recommended',
    parentFitLabel: 'Diabetic & BP Safe',
    intelligenceNote:
      'Recommended over regular Cofsils Orange for Appa’s HbA1c 7.1% — zero added sugar.',
    forMemberHint: 'Safe for both Amma & Appa',
    matchSpec: {
      requiredGroups: [['cofsils'], ['sugar free', 'sugar-free', 'sf']],
      formTerms: ['lozenge', 'strip'],
      wrongFormTerms: ['syrup', 'spray'],
      packTerms: ['10'],
      forbiddenTerms: ['combo', 'assorted', 'pack of 2'],
    },
    offers: [
      {
        platform: 'tata_1mg',
        price: 39,
        mrp: 45,
        eta: 'Tomorrow',
        exactUrl:
          'https://www.1mg.com/search/all?name=Cofsils%20Sugar%20Free%20Orange%20Lozenges%20Strip%20of%2010',
        inStock: true,
      },
      {
        platform: 'apollo',
        price: 42,
        mrp: 45,
        eta: 'Same day',
        exactUrl:
          'https://www.apollopharmacy.in/search-medicines/Cofsils%20Sugar%20Free%20Lozenges%2010',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_cofsils_combo',
    canonicalName: 'Cofsils Orange + Lemon Combo',
    shortLabel: 'Cofsils Combo (20)',
    category: 'OTC',
    packSize: 'Pack of 2 (20 Lozenges)',
    dosageForm: 'Combo Pack',
    keywords: ['cofsils', 'copsil', 'orange', 'lemon', 'combo', 'throat'],
    isCombo: true,
    isVeg: true,
    isDiabeticSafe: false,
    isBpSafe: true,
    parentFit: 'avoid',
    parentFitLabel: 'Combo Pack (2× Price)',
    intelligenceNote:
      'Auto-deprioritized because it is a 2-flavour combo pack (₹69.30 vs ₹33 single strip).',
    forMemberHint: 'Filtered out by Hide Combos',
    matchSpec: {
      requiredGroups: [['cofsils'], ['orange'], ['lemon']],
      packTerms: ['20', '2'],
      forbiddenTerms: [],
    },
    offers: [
      {
        platform: 'tata_1mg',
        price: 69.3,
        mrp: 78,
        eta: 'Tomorrow',
        exactUrl: 'https://www.1mg.com/search/all?name=Cofsils%20Orange%20Lemon%20Combo',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_cofsils_lemon_10',
    canonicalName: 'Cofsils Lozenges — Lemon',
    shortLabel: 'Cofsils Lemon (10)',
    category: 'OTC',
    packSize: 'Strip of 10',
    dosageForm: 'Lozenge',
    keywords: ['cofsils', 'copsil', 'lemon', 'ginger', 'throat', 'lozenge', 'cough'],
    isVeg: true,
    isDiabeticSafe: false,
    isBpSafe: true,
    parentFit: 'caution',
    parentFitLabel: 'Single Strip • Check Sugar',
    intelligenceNote:
      'Single strip of 10 (Lemon flavour). Contains sugar — consider Sugar-Free for Appa (HbA1c 7.1%).',
    forMemberHint: 'Amma OK • Appa: check sugar',
    smartAltId: 'sku_cofsils_sf_10',
    smartAltLabel: 'Switch to Sugar-Free (HbA1c-safe)',
    matchSpec: {
      requiredGroups: [['cofsils'], ['lemon']],
      formTerms: ['lozenge', 'strip', 'tablet'],
      wrongFormTerms: ['syrup', 'spray'],
      packTerms: ['10'],
      forbiddenTerms: ['combo', 'assorted', 'pack of 2', 'orange'],
    },
    offers: [
      {
        platform: 'tata_1mg',
        price: 33,
        mrp: 39,
        eta: 'Tomorrow',
        exactUrl:
          'https://www.1mg.com/search/all?name=Cofsils%20Lozenges%20Lemon%20Strip%20of%2010',
        inStock: true,
      },
      {
        platform: 'amazon_pharmacy',
        price: 38,
        mrp: 39,
        eta: '1–2 days',
        exactUrl:
          'https://www.amazon.in/s?k=Cofsils+Lozenges+Lemon+Strip+of+10',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_otrivin_baby_saline_10',
    canonicalName: 'Otrivin Baby Saline Nasal Drops',
    shortLabel: 'Otrivin Baby Saline 10ml',
    category: 'OTC',
    packSize: '10 ml Bottle (Non-medicated)',
    dosageForm: 'Saline Drops',
    keywords: ['otrivin', 'otrivine', 'baby', 'saline', 'paediatric', 'pediatric', 'nasal', 'drops'],
    isVeg: true,
    isDiabeticSafe: true,
    isBpSafe: true,
    parentFit: 'recommended',
    parentFitLabel: 'Gentle Saline • BP Safe',
    intelligenceNote:
      'Non-medicated isotonic saline (0% oxymetazoline) — safe alternative if BP caution applies.',
    forMemberHint: 'No BP interaction • All ages',
    matchSpec: {
      requiredGroups: [['otrivin'], ['saline']],
      formTerms: ['drop', 'nasal', 'saline'],
      packTerms: ['10 ml', '10ml', '10'],
      forbiddenTerms: ['combo', 'pack of 2', 'adult'],
    },
    offers: [
      {
        platform: 'tata_1mg',
        price: 62,
        mrp: 72,
        eta: 'Tomorrow',
        exactUrl:
          'https://www.1mg.com/search/all?name=Otrivin%20Baby%20Saline%20Nasal%20Drops%2010ml',
        inStock: true,
      },
      {
        platform: 'amazon_pharmacy',
        price: 64,
        mrp: 72,
        eta: '1–2 days',
        exactUrl:
          'https://www.amazon.in/s?k=Otrivin+Baby+Saline+Nasal+Drops+10+ml',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_otrivin_paed_10',
    canonicalName: 'Otrivin Oxy Paediatric Nasal Drops',
    shortLabel: 'Otrivin Paediatric Oxy 10ml',
    category: 'Medicine',
    packSize: '10 ml Bottle (0.025%)',
    dosageForm: 'Nasal Drops',
    keywords: ['otrivin', 'otrivine', 'paediatric', 'pediatric', 'oxy', 'nasal', 'drops', 'nose', 'cold'],
    isVeg: true,
    isDiabeticSafe: true,
    isBpSafe: false,
    parentFit: 'caution',
    parentFitLabel: 'Paediatric 0.025% • BP Caution',
    intelligenceNote:
      'Child strength (0.025% oxymetazoline). Decongestants can raise BP — check doctor if used for Appa (on Telmisartan 40mg).',
    forMemberHint: 'Verify patient age & BP',
    matchSpec: {
      requiredGroups: [['otrivin'], ['paediatric', 'pediatric', 'baby', 'kids'], ['oxy']],
      formTerms: ['drop', 'nasal', 'spray'],
      wrongFormTerms: ['tablet', 'syrup'],
      packTerms: ['10 ml', '10ml', '10'],
      forbiddenTerms: ['combo', 'pack of 2', 'adult', '20 ml', '20ml'],
    },
    offers: [
      {
        platform: 'tata_1mg',
        price: 79,
        mrp: 92,
        eta: 'Tomorrow',
        exactUrl:
          'https://www.1mg.com/search/all?name=Otrivin%20Oxy%20Fast%20Relief%20Paediatric%20Nasal%20Drops%2010ml',
        inStock: true,
      },
      {
        platform: 'amazon_pharmacy',
        price: 82,
        mrp: 92,
        eta: '1–2 days',
        exactUrl:
          'https://www.amazon.in/s?k=Otrivin+Oxy+Fast+Relief+Paediatric+Nasal+Drops+0.025%25+10+ml',
        inStock: true,
      },
      {
        platform: 'apollo',
        price: 85,
        mrp: 92,
        eta: 'Same day',
        exactUrl:
          'https://www.apollopharmacy.in/search-medicines/Otrivin%20Oxy%20Paediatric%20Nasal%20Drops%2010ml',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_otrivin_adult_10',
    canonicalName: 'Otrivin Oxy Fast Relief (Adult)',
    shortLabel: 'Otrivin Oxy Adult 10ml',
    category: 'Medicine',
    packSize: '10 ml Spray (0.05%)',
    dosageForm: 'Nasal Spray',
    keywords: ['otrivin', 'otrivine', 'oxy', 'adult', 'spray', 'nasal', 'nose'],
    isVeg: true,
    isDiabeticSafe: true,
    isBpSafe: false,
    parentFit: 'avoid',
    parentFitLabel: 'Adult 0.05% • BP Caution',
    intelligenceNote:
      'Higher adult strength (0.05%). Different SKU from Paediatric 0.025% and flagged for Appa’s blood pressure.',
    forMemberHint: 'Consult doctor before BP use',
    matchSpec: {
      requiredGroups: [['otrivin'], ['oxy']],
      formTerms: ['spray', 'nasal'],
      packTerms: ['10 ml', '10ml', '10'],
      forbiddenTerms: ['paediatric', 'pediatric', 'combo', 'pack of 2'],
    },
    offers: [
      {
        platform: 'tata_1mg',
        price: 98,
        mrp: 112,
        eta: 'Tomorrow',
        exactUrl:
          'https://www.1mg.com/search/all?name=Otrivin%20Oxy%20Fast%20Relief%20Adult%20Nasal%20Spray%2010ml',
        inStock: true,
      },
      {
        platform: 'amazon_pharmacy',
        price: 108,
        mrp: 112,
        eta: 'Tomorrow',
        exactUrl:
          'https://www.amazon.in/s?k=Otrivin+Oxy+Fast+Relief+Adult+Nasal+Spray+0.05%25+10+ml',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_telma_40_15',
    canonicalName: 'Telma 40 Tablet (Brand)',
    shortLabel: 'Telma 40 (15 Tabs)',
    category: 'Medicine',
    packSize: 'Strip of 15 Tablets',
    dosageForm: 'Tablet',
    keywords: ['telma', 'telmisartan', '40', 'bp', 'blood pressure'],
    isVeg: true,
    isDiabeticSafe: true,
    isBpSafe: true,
    requiresRx: true,
    defaultQty: 2,
    parentFit: 'recommended',
    parentFitLabel: 'Matches Appa’s Rx',
    intelligenceNote:
      'Matches Appa’s active BP prescription. Generic Telmisartan 40mg IP saves ₹145/strip with the same molecule.',
    forMemberHint: 'Appa • Morning BP dose',
    smartAltId: 'sku_telmisartan_generic_15',
    smartAltLabel: 'Save ₹145 with Generic',
    matchSpec: {
      requiredGroups: [['telma'], ['40']],
      formTerms: ['tablet', 'strip'],
      packTerms: ['15', '30'],
      forbiddenTerms: ['combo', 'h ', 'am ', '80'],
    },
    offers: [
      {
        platform: 'tata_1mg',
        price: 238,
        mrp: 265,
        eta: 'Tomorrow',
        exactUrl: 'https://www.1mg.com/drugs/telma-40-tablet-340679',
        inStock: true,
      },
      {
        platform: 'apollo',
        price: 249,
        mrp: 265,
        eta: 'Same day',
        exactUrl: 'https://www.apollopharmacy.in/search-medicines/telma%2040',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_telmisartan_generic_15',
    canonicalName: 'Telmisartan 40mg IP (Generic)',
    shortLabel: 'Telmisartan 40mg Generic',
    category: 'Medicine',
    packSize: 'Strip of 15 Tablets',
    dosageForm: 'Tablet',
    keywords: ['telma', 'telmisartan', '40', 'generic', 'bp', 'cipla'],
    isVeg: true,
    isDiabeticSafe: true,
    isBpSafe: true,
    requiresRx: true,
    defaultQty: 2,
    parentFit: 'recommended',
    parentFitLabel: 'Save ₹145 • CDSCO Match',
    intelligenceNote:
      'Exact same active salt (Telmisartan 40mg IP), WHO-GMP approved — saves 61% vs Telma 40 brand.',
    forMemberHint: 'Appa • Confirm switch w/ doctor',
    matchSpec: {
      requiredGroups: [['telmisartan'], ['40']],
      formTerms: ['tablet', 'strip'],
      packTerms: ['15', '10'],
      forbiddenTerms: ['combo', '80', 'amlodipine'],
    },
    offers: [
      {
        platform: 'tata_1mg',
        price: 93,
        mrp: 110,
        eta: 'Tomorrow',
        exactUrl: 'https://www.1mg.com/search/all?name=Telmisartan%2040mg',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_shelcal_500',
    canonicalName: 'Shelcal 500 Calcium + Vit D3',
    shortLabel: 'Shelcal 500mg',
    category: 'OTC',
    packSize: '15 Tabs × Pack of 6 (verified)',
    dosageForm: 'Tablet',
    keywords: ['shelcal', '500', 'calcium', 'vitamin', 'd3', 'bone'],
    isVeg: true,
    isDiabeticSafe: true,
    isBpSafe: true,
    parentFit: 'recommended',
    parentFitLabel: 'Matches Amma’s Vit D Care',
    intelligenceNote:
      'Verified single Amazon ASIN (B0D61FR1PK). Supports Amma’s bone & Vitamin D regimen.',
    forMemberHint: 'Amma • After lunch',
    matchSpec: {
      requiredGroups: [['shelcal'], ['500']],
      formTerms: ['tablet'],
      packTerms: ['500'],
      forbiddenTerms: ['hd', 'xt', 'syrup'],
    },
    offers: [
      {
        platform: 'amazon_pharmacy',
        price: 689,
        mrp: 810,
        eta: '1–2 days',
        exactUrl:
          'https://www.amazon.in/Shelcal-Calcium-Tablets-Vitamin-Muscles/dp/B0D61FR1PK',
        inStock: true,
      },
      {
        platform: 'tata_1mg',
        price: 702,
        mrp: 810,
        eta: 'Tomorrow',
        exactUrl: 'https://www.1mg.com/search/all?name=Shelcal%20500',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_accuchek_50',
    canonicalName: 'Accu-Chek Active Test Strips',
    shortLabel: 'Accu-Chek Active 50 Strips',
    category: 'Monitoring',
    packSize: 'Box of 50 Strips',
    dosageForm: 'Test Strips',
    keywords: ['accu', 'chek', 'accuchek', 'active', 'strip', 'sugar', 'glucose', 'diabetes'],
    isVeg: true,
    isDiabeticSafe: true,
    isBpSafe: true,
    parentFit: 'recommended',
    parentFitLabel: 'Diabetes Tracking Match',
    intelligenceNote:
      'Verified live Amazon ASIN (B0DQYH6ZL7). Essential for Appa’s weekly fasting glucose log.',
    forMemberHint: 'Appa • HbA1c 7.1% monitoring',
    matchSpec: {
      requiredGroups: [['accu'], ['active'], ['50']],
      formTerms: ['strip'],
      packTerms: ['50'],
      forbiddenTerms: ['instant', 'guide', '100'],
    },
    offers: [
      {
        platform: 'tata_1mg',
        price: 975,
        mrp: 1115,
        eta: 'Tomorrow',
        exactUrl: 'https://www.1mg.com/search/all?name=Accu-Chek%20Active%2050',
        inStock: true,
      },
      {
        platform: 'amazon_pharmacy',
        price: 986,
        mrp: 1115,
        eta: '1–2 days',
        exactUrl:
          'https://www.amazon.in/Accu-Chek-Active-Test-Strips-Glucometer/dp/B0DQYH6ZL7',
        inStock: true,
      },
      {
        platform: 'apollo',
        price: 1020,
        mrp: 1115,
        eta: 'Same day',
        exactUrl: 'https://www.apollopharmacy.in/search-medicines/accu-chek%20active%2050',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_khapli_atta_5kg',
    canonicalName: 'Low-GI Khapli Whole Wheat Atta',
    shortLabel: 'Khapli Atta 5kg',
    category: 'Grocery',
    packSize: '5 kg Bag',
    dosageForm: 'Flour',
    keywords: ['atta', 'flour', 'wheat', 'khapli', 'diabetic', 'low', 'gi', 'roti'],
    isVeg: true,
    isDiabeticSafe: true,
    isBpSafe: true,
    parentFit: 'recommended',
    parentFitLabel: 'Low-GI • BP & Jain Safe',
    intelligenceNote:
      'Lower glycemic index than regular chakki atta — recommended for Appa’s HbA1c 7.1% & Pure Veg kitchen.',
    forMemberHint: 'Whole household staple',
    matchSpec: {
      requiredGroups: [['khapli', 'atta']],
      packTerms: ['5'],
      forbiddenTerms: ['combo', 'maida', 'salted'],
    },
    offers: [
      {
        platform: 'amazon_pharmacy',
        price: 465,
        mrp: 540,
        eta: 'Same day',
        exactUrl: 'https://www.amazon.in/s?k=Khapli+Atta+5+kg',
        inStock: true,
      },
      {
        platform: 'blinkit',
        price: 489,
        mrp: 540,
        eta: '14 mins',
        exactUrl: 'https://blinkit.com/s/?q=khapli%20atta%205kg',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_steel_cut_oats_1kg',
    canonicalName: 'Plain Steel-Cut Oats',
    shortLabel: 'Steel-Cut Oats 1kg',
    category: 'Grocery',
    packSize: '1 kg Pack',
    dosageForm: 'Whole Grain',
    keywords: ['oats', 'breakfast', 'diabetic', 'low', 'gi', 'jain', 'plain', 'healthy'],
    isVeg: true,
    isDiabeticSafe: true,
    isBpSafe: true,
    parentFit: 'recommended',
    parentFitLabel: 'Low-GI • No Garlic',
    intelligenceNote:
      'Replaces flavoured masala oats (no garlic/excess sodium) — ideal for Appa’s HbA1c 7.1%.',
    forMemberHint: 'Breakfast staple • Jain-safe',
    matchSpec: {
      requiredGroups: [['oats']],
      packTerms: ['1', '1kg'],
      forbiddenTerms: ['masala', 'combo', 'garlic'],
    },
    offers: [
      {
        platform: 'amazon_pharmacy',
        price: 279,
        mrp: 340,
        eta: 'Same day',
        exactUrl: 'https://www.amazon.in/s?k=Plain+Steel+Cut+Oats+1kg',
        inStock: true,
      },
      {
        platform: 'blinkit',
        price: 299,
        mrp: 340,
        eta: '12 mins',
        exactUrl: 'https://blinkit.com/s/?q=steel%20cut%20oats%201kg',
        inStock: true,
      },
    ],
  },
  {
    id: 'sku_a2_milk_paneer',
    canonicalName: 'A2 Milk + Low-Sodium Paneer',
    shortLabel: 'A2 Milk & Paneer',
    category: 'Grocery',
    packSize: '1 L + 200 g',
    dosageForm: 'Fresh Dairy',
    keywords: ['milk', 'paneer', 'dairy', 'a2', 'protein', 'fresh', 'veg'],
    isVeg: true,
    isDiabeticSafe: true,
    isBpSafe: true,
    parentFit: 'recommended',
    parentFitLabel: 'Pure Veg • Low Sodium',
    intelligenceNote:
      'Gentle high-protein dairy option for Amma & Appa with zero added salt.',
    forMemberHint: 'Fresh daily / weekly',
    matchSpec: {
      requiredGroups: [['milk', 'paneer']],
      packTerms: ['1', '200'],
      forbiddenTerms: ['flavoured', 'sweetened'],
    },
    offers: [
      {
        platform: 'blinkit',
        price: 185,
        mrp: 205,
        eta: '12 mins',
        exactUrl: 'https://blinkit.com/s/?q=A2%20milk%20paneer',
        inStock: true,
      },
      {
        platform: 'amazon_pharmacy',
        price: 195,
        mrp: 205,
        eta: 'Same day',
        exactUrl: 'https://www.amazon.in/s?k=A2+milk+paneer',
        inStock: true,
      },
    ],
  },
];
