import type { GenericSaltAlternative } from '@app/shared';
import type { HouseholdCalibration } from '@app/flywheel-core';
import {
  analyzePackSizeValue,
  analyzeStoreSplitFeeRisk as engineAnalyzeStoreSplitFeeRisk,
  buildBatchedGenericWhatsAppDraft as engineBuildBatchedGenericWhatsAppDraft,
  CHRONIC_SALT_GENERIC_CATALOG,
  collectBatchedGenericMatches as engineCollectBatchedGenericMatches,
  DEFAULT_STORE_POLICIES,
  formatRelativeAge,
  isGenericConfirmedForMember,
  isPriceFresh,
  mergeWithDefaultChronicGenerics,
  optimizeSplitCart,
  parseUnitPrice,
  resolveSwapPricePreview,
  type LandedCostPlan,
  type OptimizableCartLine,
  type PackArbitrageHint,
  type PlatformPriceQuote,
  type SmallBasketAlert,
  type StoreDeliveryPolicy,
  type SwapPricePreview,
  type UnitPriceInfo,
} from '@app/cost-engine';
import type { CartBasketItem } from '../context/HouseholdContext';

export {
  analyzePackSizeValue,
  CHRONIC_SALT_GENERIC_CATALOG,
  DEFAULT_STORE_POLICIES,
  formatRelativeAge,
  isGenericConfirmedForMember,
  isPriceFresh,
  mergeWithDefaultChronicGenerics,
  optimizeSplitCart,
  parseUnitPrice,
  resolveSwapPricePreview,
  type LandedCostPlan,
  type OptimizableCartLine,
  type PackArbitrageHint,
  type PlatformPriceQuote,
  type SmallBasketAlert,
  type StoreDeliveryPolicy,
  type SwapPricePreview,
  type UnitPriceInfo,
};

export interface BatchedGenericMatch {
  itemName?: string;
  medicineName?: string;
  alt: GenericSaltAlternative;
  isDoctorConfirmed?: boolean;
}

export function analyzeStoreSplitFeeRisk<S extends string>(
  grouped: Partial<Record<S, CartBasketItem[]>>,
  storeNames: Record<S, string>,
  minEfficientBasketInr = 99
): SmallBasketAlert[] {
  return engineAnalyzeStoreSplitFeeRisk(grouped, storeNames, minEfficientBasketInr);
}

export function collectBatchedGenericMatches(
  itemNames: string[],
  genericAlts: GenericSaltAlternative[],
  memberId?: string | null,
  calibration?: HouseholdCalibration | null
): BatchedGenericMatch[] {
  return engineCollectBatchedGenericMatches(itemNames, genericAlts, memberId, calibration);
}

export function buildBatchedGenericWhatsAppDraft(
  appName: string,
  targetMemberLabel: string,
  matches: BatchedGenericMatch[]
): string {
  return engineBuildBatchedGenericWhatsAppDraft(appName, targetMemberLabel, matches);
}
