import type { CatalogItemRecord } from '../../shared/src';

/**
 * Strict clinical identity signature for medicines: exact normalized
 * salt composition + strength + pack size (prevents conflating combination
 * drugs like "Telmisartan 40mg" vs "Telmisartan 40mg + Hydrochlorothiazide").
 */
export function buildMedicineSaltSignature(
  saltComposition: string | null | undefined,
  packSize: string | null | undefined
): string {
  const norm = (s: string | null | undefined) =>
    String(s || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  return `${norm(saltComposition)}|${norm(packSize)}`;
}

export function isExactSaltSwapMatch(item: CatalogItemRecord): boolean {
  if (item.category !== 'medicine' || !item.generic_alternative) return false;
  return (
    buildMedicineSaltSignature(item.salt_composition, item.pack_size) ===
    buildMedicineSaltSignature(
      item.generic_alternative.salt_composition,
      item.generic_alternative.pack_size
    )
  );
}

export function matchCatalogItem(
  items: CatalogItemRecord[],
  query: string,
  hintType?: CatalogItemRecord['category']
): CatalogItemRecord | null {
  const norm = query.trim().toLowerCase();
  if (!norm) return null;

  const exact = items.find(
    (item) =>
      (!hintType || item.category === hintType) &&
      (item.canonical_name.toLowerCase() === norm ||
        item.aliases.some((a) => a.toLowerCase() === norm))
  );
  if (exact) return exact;

  let best: { item: CatalogItemRecord; score: number } | null = null;
  for (const item of items) {
    if (hintType && item.category !== hintType) continue;
    for (const candidate of [item.canonical_name.toLowerCase(), ...item.aliases.map((a) => a.toLowerCase())]) {
      if (norm.includes(candidate) || candidate.includes(norm)) {
        const score = candidate.length;
        if (!best || score > best.score) {
          best = { item, score };
        }
      }
    }
  }
  return best?.item ?? null;
}

export function evaluateDietaryAndClinicalFlags(
  item: CatalogItemRecord | null,
  householdRules: string[] = [],
  activeConditions: string[] = []
): string[] {
  if (!item) return [];
  const flags: string[] = [];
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

  if (item.category === 'grocery') {
    if (hasLowIron && item.dietary_tags.includes('iron_rich')) {
      flags.push('Good pairing for Low Iron');
    }
    if (hasBp && (item.dietary_tags.includes('low_sodium') || item.dietary_tags.includes('bp_friendly'))) {
      flags.push('Matches BP / Low Sodium rule');
    }
    if (hasDiabetes && item.dietary_tags.includes('diabetic_friendly')) {
      flags.push('Diabetic-friendly pick');
    }
    if (hasCholesterol && (item.dietary_tags.includes('cholesterol_friendly') || item.dietary_tags.includes('heart_friendly'))) {
      flags.push('Supports heart & cholesterol care');
    }
  }

  if (item.category === 'medicine' && item.generic_alternative) {
    flags.push(
      `Same-salt alternative available (${item.generic_alternative.salt_composition}) — save ~₹${item.generic_alternative.savings_estimate_inr} (requires confirmation)`
    );
  }

  return flags;
}
