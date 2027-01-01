import {
  ALLOWED_INGREDIENT_TAGS,
  type FeeCalibrationRecord,
  type FeeSample,
  type GlobalTagPromotionCandidate,
  type IngredientTag,
  type PromotedGlobalTagRule,
} from './types';

export function normalizeProductKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function filterAllowedIngredientTags(rawTags: unknown[]): IngredientTag[] {
  const seen = new Set<IngredientTag>();
  for (const t of rawTags) {
    if (typeof t !== 'string') continue;
    const norm = t.trim().toLowerCase() as IngredientTag;
    if (ALLOWED_INGREDIENT_TAGS.has(norm)) {
      seen.add(norm);
    }
  }
  return Array.from(seen);
}

export interface PromotionGateOptions {
  minDistinctHouseholds?: number;
  minConfidence?: number;
  /**
   * High-bar safety gate: automatic promotion only applies if explicitly enabled AND
   * never for high-risk medicine compound tags without review.
   */
  allowAutoPromoteSafeGrocery?: boolean;
  autoPromoteMinHouseholds?: number;
}

const RESTRICTED_REVIEW_ONLY_TAGS: ReadonlySet<IngredientTag> = new Set<IngredientTag>([
  'nsaid',
  'decongestant',
  'antacid_cation',
  'vitamin_k',
  'grapefruit_cyp3a4',
]);

export function upsertTagPromotionCandidate(
  existing: GlobalTagPromotionCandidate | null,
  input: {
    householdId: string;
    productName: string;
    category: 'medicine' | 'grocery';
    suggestedTags: unknown[];
    source: 'llm_extractor' | 'search_discovery' | 'coordinator_flag';
    confidence: number;
    timestamp: string;
  },
  options: PromotionGateOptions = {}
): GlobalTagPromotionCandidate {
  const normName = normalizeProductKey(input.productName);
  const validTags = filterAllowedIngredientTags(input.suggestedTags);
  const baseId = existing?.id || `cand_${normName.replace(/\s+/g, '_')}`;
  const households = new Set<string>(existing?.distinctHouseholdIds || []);
  if (input.householdId.trim()) households.add(input.householdId.trim());

  const mergedTags = Array.from(
    new Set<IngredientTag>([...(existing?.suggestedTags || []), ...validTags])
  );
  const mergedAliases = Array.from(
    new Set<string>([...(existing?.aliases || []), input.productName.trim(), normName].filter(Boolean))
  );

  const supportCount = (existing?.supportCount || 0) + 1;
  const clampedConf = Math.max(0.1, Math.min(0.99, Number(input.confidence) || 0.5));
  const avgConfidence = existing
    ? Number(((existing.confidence * existing.supportCount + clampedConf) / supportCount).toFixed(3))
    : Number(clampedConf.toFixed(3));

  const minVotes = options.minDistinctHouseholds ?? 3;
  const minConf = options.minConfidence ?? 0.78;
  const hasRestrictedTag = mergedTags.some((t) => RESTRICTED_REVIEW_ONLY_TAGS.has(t));
  const canAutoPromote =
    Boolean(options.allowAutoPromoteSafeGrocery) &&
    input.category === 'grocery' &&
    !hasRestrictedTag &&
    households.size >= (options.autoPromoteMinHouseholds ?? 5) &&
    avgConfidence >= minConf &&
    mergedTags.length > 0;

  let status: GlobalTagPromotionCandidate['status'] = existing?.status || 'pending_review';
  if (status !== 'rejected') {
    if (canAutoPromote) {
      status = 'approved_active';
    } else if (households.size >= minVotes && avgConfidence >= minConf) {
      // Eligible & ready in curated queue
      status = status === 'approved_active' ? 'approved_active' : 'pending_review';
    }
  }

  return {
    id: baseId,
    normalizedProductName: normName,
    category: input.category,
    aliases: mergedAliases,
    suggestedTags: mergedTags,
    source: input.source,
    distinctHouseholdIds: Array.from(households),
    supportCount,
    confidence: avgConfidence,
    status,
    reviewedBy: canAutoPromote ? 'auto-gate' : existing?.reviewedBy,
    reviewNote: existing?.reviewNote,
    createdAt: existing?.createdAt || input.timestamp,
    updatedAt: input.timestamp,
  };
}

export function candidateToPromotedRule(
  candidate: GlobalTagPromotionCandidate,
  approvedBy = 'curator',
  approvedAt = new Date().toISOString()
): { candidate: GlobalTagPromotionCandidate; rule: PromotedGlobalTagRule } {
  const updated: GlobalTagPromotionCandidate = {
    ...candidate,
    status: 'approved_active',
    reviewedBy: approvedBy,
    updatedAt: approvedAt,
  };
  const rule: PromotedGlobalTagRule = {
    id: `rule_${candidate.normalizedProductName.replace(/\s+/g, '_')}`,
    normalizedProductName: candidate.normalizedProductName,
    category: candidate.category,
    aliases: candidate.aliases,
    tags: candidate.suggestedTags,
    confidence: candidate.confidence,
    approvedAt,
    approvedBy,
  };
  return { candidate: updated, rule };
}

export function rejectPromotionCandidate(
  candidate: GlobalTagPromotionCandidate,
  reviewedBy = 'curator',
  reviewNote = 'Rejected in hybrid review gate',
  rejectedAt = new Date().toISOString()
): GlobalTagPromotionCandidate {
  return {
    ...candidate,
    status: 'rejected',
    reviewedBy,
    reviewNote,
    updatedAt: rejectedAt,
  };
}

/**
 * Outlier-resistant delivery fee calibration from real household observations.
 * Requires >=3 valid observations and trims extreme outliers using IQR bounds.
 */
export function calibrateStoreFeeSamples(
  storeKey: string,
  samples: FeeSample[]
): FeeCalibrationRecord | null {
  const valid = samples
    .filter((s) => Number.isFinite(s.observedFeeInr) && s.observedFeeInr >= 0 && s.observedFeeInr <= 300)
    .sort((a, b) => a.observedFeeInr - b.observedFeeInr);
  if (valid.length < 3) return null;

  const fees = valid.map((s) => s.observedFeeInr);
  const rawMid = Math.floor(fees.length / 2);
  const rawMedian =
    fees.length % 2 === 1 ? fees[rawMid] : (fees[rawMid - 1] + fees[rawMid]) / 2;
  const absDevs = fees.map((f) => Math.abs(f - rawMedian)).sort((a, b) => a - b);
  const madMid = Math.floor(absDevs.length / 2);
  const mad =
    absDevs.length % 2 === 1 ? absDevs[madMid] : (absDevs[madMid - 1] + absDevs[madMid]) / 2;
  const maxAllowedDev = Math.max(15, 3.5 * mad);
  const filtered = fees.filter((f) => Math.abs(f - rawMedian) <= maxAllowedDev);
  const pool = filtered.length > 0 ? filtered : fees;
  const mid = Math.floor(pool.length / 2);
  const medianFeeInr =
    pool.length % 2 === 1 ? pool[mid] : Math.round((pool[mid - 1] + pool[mid]) / 2);

  const thresholds = valid
    .map((s) => s.freeThresholdObservedInr)
    .filter((t): t is number => typeof t === 'number' && Number.isFinite(t) && t > 0)
    .sort((a, b) => a - b);
  const freeThresholdInr =
    thresholds.length >= 2 ? thresholds[Math.floor(thresholds.length / 2)] : null;

  const latest = valid.reduce(
    (maxTs, s) => (s.observedAt > maxTs ? s.observedAt : maxTs),
    valid[0].observedAt
  );

  return {
    storeKey,
    sampleCount: valid.length,
    medianFeeInr,
    freeThresholdInr,
    lastObservedAt: latest,
  };
}
