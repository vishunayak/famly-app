export type IngredientTag =
  | 'high_sodium'
  | 'high_potassium'
  | 'high_gi'
  | 'refined_sugar'
  | 'gluten'
  | 'dairy'
  | 'vitamin_k'
  | 'grapefruit_cyp3a4'
  | 'nsaid'
  | 'decongestant'
  | 'caffeine'
  | 'antacid_cation'
  | 'iron_rich'
  | 'high_fiber'
  | 'calcium_rich'
  | 'omega_3';

export const ALLOWED_INGREDIENT_TAGS: ReadonlySet<IngredientTag> = new Set<IngredientTag>([
  'high_sodium',
  'high_potassium',
  'high_gi',
  'refined_sugar',
  'gluten',
  'dairy',
  'vitamin_k',
  'grapefruit_cyp3a4',
  'nsaid',
  'decongestant',
  'caffeine',
  'antacid_cation',
  'iron_rich',
  'high_fiber',
  'calcium_rich',
  'omega_3',
]);

export type FlywheelEventType =
  | 'swap_accepted'
  | 'swap_dismissed'
  | 'swap_undone'
  | 'split_chosen'
  | 'single_store_chosen'
  | 'generic_confirmed'
  | 'generic_declined'
  | 'unknown_item_searched'
  | 'llm_tag_extracted'
  | 'fee_observed'
  | 'stock_outcome';

export interface FlywheelEvent {
  id: string;
  householdId: string;
  memberId?: string | null;
  eventType: FlywheelEventType;
  timestamp: string;
  payload: Record<string, unknown>;
}

export interface StoreReliabilityStats {
  successCount: number;
  oosCount: number;
  score: number;
}

export interface HouseholdCalibration {
  householdId: string;
  updatedAt: string;
  swapAffinity: Record<string, number>;
  /**
   * Only soft preference nudges may be suppressed after repeated dismissal.
   * Safety/allergy/interaction notes are flagged safetyProtected=true and NEVER suppressed.
   */
  dismissedSoftSwapKeys: string[];
  splitSavingsThresholdInr: number;
  confirmedGenericsByMember: Record<string, string[]>;
  declinedGenericsByMember: Record<string, string[]>;
  storeReliabilityBias: Record<string, StoreReliabilityStats>;
  eventCount: number;
}

export interface GlobalTagPromotionCandidate {
  id: string;
  normalizedProductName: string;
  category: 'medicine' | 'grocery';
  aliases: string[];
  suggestedTags: IngredientTag[];
  source: 'llm_extractor' | 'search_discovery' | 'coordinator_flag';
  distinctHouseholdIds: string[];
  supportCount: number;
  confidence: number;
  status: 'pending_review' | 'approved_active' | 'rejected';
  reviewNote?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PromotedGlobalTagRule {
  id: string;
  normalizedProductName: string;
  category: 'medicine' | 'grocery';
  aliases: string[];
  tags: IngredientTag[];
  confidence: number;
  approvedAt: string;
  approvedBy: string;
}

export interface FeeSample {
  storeKey: string;
  observedFeeInr: number;
  basketSubtotalInr: number;
  freeThresholdObservedInr?: number | null;
  observedAt: string;
}

export interface FeeCalibrationRecord {
  storeKey: string;
  sampleCount: number;
  medianFeeInr: number;
  freeThresholdInr: number | null;
  lastObservedAt: string;
}

export interface GraphTrainingEdge {
  edgeType: string;
  sourceNode: string;
  targetNode: string;
  reward: number;
  metadata: Record<string, unknown>;
  timestamp: string;
}
