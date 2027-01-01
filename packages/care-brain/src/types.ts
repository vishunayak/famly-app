import type {
  HouseholdCalibration,
  IngredientTag,
  PromotedGlobalTagRule,
} from '@app/flywheel-core';

export const INFORMATION_ONLY_DISCLAIMER =
  'Data-backed information only (from your saved records & product labels) — not medical advice or expert guidance. Always verify with your doctor or pharmacist.';

export type BadgeTone = 'rose' | 'amber' | 'sky' | 'emerald' | 'teal';

export type BadgeIconKey =
  | 'alert-circle'
  | 'medical'
  | 'time-outline'
  | 'swap-horizontal'
  | 'sparkles'
  | 'nutrition'
  | 'heart'
  | 'flask'
  | 'information-circle';

export interface CareMemberInput {
  id: string;
  callName: string;
  fullName?: string;
  relationTag?: string;
  age?: string;
  conditions?: string;
  allergies?: string;
}

export interface CareMedicineInput {
  id: string;
  memberId: string;
  name: string;
  shortLabel?: string;
  dosage?: string;
  condition?: string;
  price?: number;
  refillInDays?: number;
  sourceDoctor?: string;
}

export interface CareRuleInput {
  key?: string;
  label: string;
  description?: string;
  enabled?: boolean;
  active?: boolean;
}

export interface CareGuardrailInput {
  id: string;
  memberId: string;
  memberCallName: string;
  labFinding: string;
  sourceLabDate?: string;
  message: string;
  suggestedItemName?: string;
  dismissed?: boolean;
}

export interface CareGenericAltInput {
  id: string;
  brandedName: string;
  brandedStore?: string;
  saltComposition: string;
  genericName: string;
  genericManufacturer: string;
  brandedPriceInr: number;
  genericPriceInr: number;
  savingsInr: number;
  packLabel: string;
  inStock: boolean;
  requiresDoctorConfirm: boolean;
}

export interface CareSymptomInput {
  id: string;
  householdId?: string;
  memberId: string;
  memberCallName: string;
  symptomTag: string;
  originalMessage: string;
  source?: string;
  severity: 'mild' | 'moderate' | 'urgent';
  loggedAt: string;
  displayTime: string;
}

export interface CareMedicalRecordInput {
  id: string;
  memberId: string;
  category: string;
  title: string;
  doctor?: string;
  specialty?: string;
  date: string;
  status?: string;
  overrideNote?: string;
  summary?: string;
}

export interface LabMarkerSignal {
  id: string;
  memberId: string;
  markerKey: 'hba1c' | 'egfr' | 'potassium' | 'ferritin_iron' | 'ldl_lipid' | 'tsh_thyroid';
  label: string;
  sourceTitle: string;
  sourceDate: string;
  numericValue?: number | null;
  unit?: string;
  flaggedHighOrLow?: 'high' | 'low' | 'watch';
  infoNote: string;
}

export interface CartContextReminder {
  id: string;
  tone: 'amber' | 'sky' | 'emerald';
  memberId: string;
  memberName: string;
  badgeLabel: string;
  title: string;
  detail: string;
  disclaimer: string;
}

export interface CareBadge {
  tone: BadgeTone;
  label: string;
  iconKey: BadgeIconKey;
}

export interface CareSwapSuggestion {
  kind: 'exact_salt_doctor' | 'health_swap';
  tone: 'teal' | 'sky' | 'amber';
  label: string;
  targetName: string;
  searchQuery?: string;
  filterLabel: string;
  reason: string;
  disclaimer: string;
  safetyProtected?: boolean;
  genericAlt?: CareGenericAltInput;
}

export interface ItemCareFit {
  attributedTo: string;
  badges: CareBadge[];
  detectedTags: IngredientTag[];
  whyNote: string | null;
  disclaimer: string;
  swapSuggestion: CareSwapSuggestion | null;
  priorityRank?: 1 | 2 | 3 | 4;
  collisionNote?: string | null;
  graphTrace: string[];
  needsTagDiscovery: boolean;
}

export interface CareProfileSummary {
  headline: string;
  targetName: string;
  chips: string[];
  activeRxCount: number;
  activeRulesCount: number;
  isHouseholdMode: boolean;
  priorityOrderLabel: string | null;
  disclaimer: string;
}

export interface CareContext {
  targetName?: string;
  familyMembers: CareMemberInput[];
  medicines: CareMedicineInput[];
  rules: CareRuleInput[];
  guardrails: CareGuardrailInput[];
  genericAlts: CareGenericAltInput[];
  symptoms?: CareSymptomInput[];
  records?: CareMedicalRecordInput[];
  labMarkers?: LabMarkerSignal[];
  promotedTagRules?: PromotedGlobalTagRule[];
  calibration?: HouseholdCalibration | null;
}

export interface ProductTagResult {
  normalizedName: string;
  tags: IngredientTag[];
  matchedSources: string[];
  needsTagDiscovery: boolean;
}

export interface ProductTagExtraction {
  productName: string;
  category: 'medicine' | 'grocery';
  tags: IngredientTag[];
  activeIngredients: string[];
  confidence: number;
  reasoning: string;
}

export interface LlmProductTagExtractor {
  extract(productName: string, rawLabelText?: string): Promise<ProductTagExtraction>;
}

export interface GraphNode {
  id: string;
  type:
    | 'member'
    | 'medication'
    | 'allergy'
    | 'condition'
    | 'rule'
    | 'symptom'
    | 'lab_marker'
    | 'product'
    | 'compound';
  label: string;
}

export interface GraphEdge {
  from: string;
  type:
    | 'HAS_ALLERGY'
    | 'TAKES_MED'
    | 'HAS_CONDITION'
    | 'HAS_RULE'
    | 'HAS_SYMPTOM'
    | 'HAS_LAB_MARKER'
    | 'CONTAINS_TAG'
    | 'INTERACTS_WITH'
    | 'TIMING_SEPARATION'
    | 'EXACT_SALT_OF';
  to: string;
  note?: string;
}

export interface HouseholdCareGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}
