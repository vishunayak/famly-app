import type { GenericSaltAlternative, PantryGuardrail, SymptomLogEntry } from '@app/shared';
import type { HouseholdCalibration, IngredientTag, PromotedGlobalTagRule } from '@app/flywheel-core';
import {
  buildCareProfileSummary as brainBuildCareProfileSummary,
  buildCartContextReminders,
  evaluateItemCareFit as brainEvaluateItemCareFit,
  extractLabMarkerSignals,
  getActiveDrugPantryAlerts as brainGetActiveDrugPantryAlerts,
  INFORMATION_ONLY_DISCLAIMER,
  tagProductFromKnowledgeGraph,
  type BadgeIconKey,
  type CartContextReminder,
  type LabMarkerSignal,
} from '@app/care-brain';
import type {
  ActiveRule,
  FamilyMember,
  HealthMedicine,
  SavedPrescription,
} from '../context/HouseholdContext';

export {
  buildCartContextReminders,
  extractLabMarkerSignals,
  INFORMATION_ONLY_DISCLAIMER,
  tagProductFromKnowledgeGraph,
  type CartContextReminder,
  type IngredientTag,
  type LabMarkerSignal,
};

export interface CareBadge {
  tone: 'rose' | 'amber' | 'sky' | 'emerald' | 'teal';
  label: string;
  icon:
    | 'alert-circle'
    | 'medical'
    | 'time-outline'
    | 'swap-horizontal'
    | 'sparkles'
    | 'nutrition'
    | 'heart'
    | 'flask'
    | 'information-circle';
}

export interface CareSwapSuggestion {
  kind: 'exact_salt_doctor' | 'health_swap';
  tone: 'teal' | 'sky' | 'amber';
  label: string;
  targetName: string;
  searchQuery?: string;
  filterLabel: string;
  reason: string;
  disclaimer?: string;
  safetyProtected?: boolean;
  genericAlt?: GenericSaltAlternative;
}

export interface ItemCareFit {
  attributedTo?: string;
  badges: CareBadge[];
  detectedTags?: IngredientTag[];
  whyNote: string | null;
  disclaimer?: string;
  swapSuggestion: CareSwapSuggestion | null;
  priorityRank?: 1 | 2 | 3 | 4;
  collisionNote?: string | null;
  graphTrace?: string[];
  needsTagDiscovery?: boolean;
}

export interface CareProfileSummary {
  headline: string;
  targetName: string;
  chips: string[];
  activeRxCount: number;
  activeRulesCount: number;
  isHouseholdMode: boolean;
  priorityOrderLabel: string | null;
  disclaimer?: string;
}

export interface CareContext {
  targetName?: string;
  familyMembers: FamilyMember[];
  medicines: HealthMedicine[];
  rules: ActiveRule[];
  guardrails: PantryGuardrail[];
  genericAlts: GenericSaltAlternative[];
  symptoms?: SymptomLogEntry[];
  records?: SavedPrescription[];
  labMarkers?: LabMarkerSignal[];
  promotedTagRules?: PromotedGlobalTagRule[];
  calibration?: HouseholdCalibration | null;
}

const mapIconKey = (key: BadgeIconKey): CareBadge['icon'] => key;

export function getActiveDrugPantryAlerts(ctx: CareContext) {
  return brainGetActiveDrugPantryAlerts(ctx);
}

export function buildCareProfileSummary(ctx: CareContext): CareProfileSummary {
  return brainBuildCareProfileSummary(ctx);
}

export function evaluateItemCareFit(
  rawName: string,
  category: 'Medicine' | 'Grocery' | 'medicine' | 'grocery',
  ctx: CareContext
): ItemCareFit {
  const result = brainEvaluateItemCareFit(rawName, category, ctx);
  return {
    attributedTo: result.attributedTo,
    badges: result.badges.map((b) => ({
      tone: b.tone,
      label: b.label,
      icon: mapIconKey(b.iconKey),
    })),
    detectedTags: result.detectedTags,
    whyNote: result.whyNote,
    disclaimer: result.disclaimer,
    swapSuggestion: result.swapSuggestion
      ? {
          kind: result.swapSuggestion.kind,
          tone: result.swapSuggestion.tone,
          label: result.swapSuggestion.label,
          targetName: result.swapSuggestion.targetName,
          searchQuery: result.swapSuggestion.searchQuery,
          filterLabel: result.swapSuggestion.filterLabel,
          reason: result.swapSuggestion.reason,
          disclaimer: result.swapSuggestion.disclaimer,
          safetyProtected: result.swapSuggestion.safetyProtected,
          genericAlt: result.swapSuggestion.genericAlt as GenericSaltAlternative | undefined,
        }
      : null,
    priorityRank: result.priorityRank,
    collisionNote: result.collisionNote,
    graphTrace: result.graphTrace,
    needsTagDiscovery: result.needsTagDiscovery,
  };
}
