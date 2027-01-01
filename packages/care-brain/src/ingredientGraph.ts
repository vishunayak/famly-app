import type { IngredientTag, PromotedGlobalTagRule } from '@app/flywheel-core';
import type { ProductTagResult } from './types';

interface DictionaryRule {
  pattern: RegExp;
  tags: IngredientTag[];
  label: string;
}

const PRODUCT_DICTIONARY: DictionaryRule[] = [
  // Sodium & Salty Condiments
  {
    pattern: /salt\s*lite|low\s*sodium\s*salt|losalt|tata\s*salt\s*lite|potassium\s*salt/i,
    tags: ['high_potassium'],
    label: 'potassium_salt_substitute',
  },
  {
    pattern: /\bsalt\b|namak|sendha|pickle|achar|papad|bhujia|namkeen|\bsev\b|mixture\s*namkeen|soy\s*sauce|instant\s*noodles|maggi|soup\s*packet|salted\s*butter/i,
    tags: ['high_sodium'],
    label: 'sodium_rich_food',
  },
  {
    pattern: /\bpotato\s*chips|\bchips\b|\bkurkure|\blays\b/i,
    tags: ['high_sodium', 'high_gi'],
    label: 'salty_refined_snack',
  },

  // High Potassium Produce & Drinks
  {
    pattern: /coconut\s*water|nariyal\s*pani|tender\s*coconut|banana|kela|\bpotato\b|aloo|sweet\s*potato|shakarkand|orange\s*juice/i,
    tags: ['high_potassium'],
    label: 'potassium_rich_produce',
  },

  // Gluten & Refined Wheat vs Low-GI / GF Alternatives
  {
    pattern: /gluten[-\s]?free|multigrain\s*gluten|ragi\s*atta|nachni|jowar|bajra/i,
    tags: ['high_fiber'],
    label: 'gluten_free_grain',
  },
  {
    pattern: /khapli|emmer\s*wheat/i,
    tags: ['gluten', 'high_fiber'],
    label: 'ancient_wheat_high_fiber',
  },
  {
    pattern: /\bwhole\s*wheat|\batta\b|chakki|wheat\s*flour|maida|suji|rava|semolina|white\s*bread|\bpasta\b|noodles/i,
    tags: ['gluten', 'high_gi'],
    label: 'wheat_gluten_grain',
  },

  // Refined Sugar & High GI
  {
    pattern: /sugar[-\s]?free|stevia|diabetic\s*friendly\s*biscuit|oats\s*cracker|roasted\s*makhana/i,
    tags: ['high_fiber'],
    label: 'low_sugar_snack',
  },
  {
    pattern: /biscuit|cookie|rusk|\bcake\b|khari|gulab\s*jamun|mithai|rasgulla|\bjam\b|jaggery|\bgur\b|sugar|cheeni|white\s*rice|sona\s*masoori|kolam|mango|\baam\b|sweetened\s*juice|\bcola\b/i,
    tags: ['high_gi', 'refined_sugar'],
    label: 'high_gi_or_sweet',
  },

  // Dairy vs Dairy-free
  {
    pattern: /almond\s*(unsweetened\s*)?yogurt|unsweetened\s*almond|dairy[-\s]?free|lactose[-\s]?free|soy\s*milk|oat\s*milk/i,
    tags: [],
    label: 'dairy_free_alt',
  },
  {
    pattern: /curd|dahi|yogurt|thayir|mosaru|lassi|chaas|buttermilk|paneer|cheese|\bmilk\b|doodh|\bghee\b|butter/i,
    tags: ['dairy', 'calcium_rich'],
    label: 'dairy_product',
  },

  // Vitamin K & Iron-rich Produce
  {
    pattern: /spinach|palak|fenugreek|\bmethi\b|\bkale\b|broccoli|cabbage|patta\s*gobhi|sarson/i,
    tags: ['vitamin_k', 'iron_rich', 'high_fiber'],
    label: 'leafy_greens',
  },
  {
    pattern: /beetroot|chukandar|pomegranate|\banar\b|dates|khajoor/i,
    tags: ['iron_rich', 'high_fiber'],
    label: 'iron_rich_produce',
  },
  {
    pattern: /green\s*tea|matcha/i,
    tags: ['vitamin_k', 'caffeine'],
    label: 'green_tea',
  },
  {
    pattern: /coffee|nescafe|\bbru\b|espresso|energy\s*drink|red\s*bull/i,
    tags: ['caffeine'],
    label: 'caffeinated_drink',
  },
  {
    pattern: /flax|alsi|chia|walnut|akhrot|almond|badam|amla|lemon|nimbu/i,
    tags: ['high_fiber', 'omega_3'],
    label: 'whole_nut_seed_vitc',
  },

  // CYP3A4 Grapefruit
  {
    pattern: /grapefruit|chakotra|pomelo/i,
    tags: ['grapefruit_cyp3a4'],
    label: 'grapefruit_cyp3a4',
  },

  // OTC Drugs & Active Compound Classes
  {
    pattern: /coldact|sinarest|dolo\s*cold|vicks\s*action|wikoryl|cheston\s*cold|decold|otrivin|phenylephrine|pseudoephedrine|oxymetazoline|nasal\s*decongestant|cold\s*&\s*flu/i,
    tags: ['decongestant'],
    label: 'otc_decongestant',
  },
  {
    pattern: /ibuprofen|brufen|combiflam|diclofenac|voveran|aceclofenac|zerodol|naproxen|nimesulide|nsaid|painkiller/i,
    tags: ['nsaid'],
    label: 'otc_nsaid',
  },
  {
    pattern: /digene|gelusil|\beno\b|mucaine|sucralfate|antacid|magnesium\s*hydroxide|aluminium\s*hydroxide/i,
    tags: ['antacid_cation'],
    label: 'otc_antacid_cation',
  },
  {
    pattern: /shelcal|calcimax|cipcal|calcium\s*500|calcium\s*\+\s*vit/i,
    tags: ['calcium_rich'],
    label: 'calcium_supplement',
  },
];

export function tagProductFromKnowledgeGraph(
  productName: string,
  _category: string,
  promotedRules: PromotedGlobalTagRule[] = []
): ProductTagResult {
  const normalized = productName.trim().toLowerCase();
  const tags = new Set<IngredientTag>();
  const matchedSources: string[] = [];

  for (const rule of PRODUCT_DICTIONARY) {
    if (rule.pattern.test(normalized)) {
      rule.tags.forEach((t) => tags.add(t));
      matchedSources.push(`dict:${rule.label}`);
    }
  }

  for (const pRule of promotedRules) {
    const aliasMatch =
      normalized.includes(pRule.normalizedProductName) ||
      pRule.aliases.some((a) => a && normalized.includes(a.toLowerCase()));
    if (aliasMatch) {
      pRule.tags.forEach((t) => tags.add(t));
      matchedSources.push(`flywheel:${pRule.id}`);
    }
  }

  return {
    normalizedName: normalized,
    tags: Array.from(tags),
    matchedSources,
    needsTagDiscovery: matchedSources.length === 0 && normalized.length >= 3,
  };
}
