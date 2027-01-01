import type { FeeCalibrationRecord, HouseholdCalibration } from '@app/flywheel-core';

export interface StoreDeliveryPolicy {
  storeKey: string;
  label: string;
  baseDeliveryFeeInr: number;
  freeDeliveryThresholdInr: number;
  handlingFeeInr: number;
  source: 'default' | 'flywheel_calibrated';
}

export interface PlatformPriceQuote {
  storeKey: string;
  priceInr: number;
  mrpInr?: number;
  inStock: boolean;
  priceVerified?: boolean;
  packLabel?: string;
}

export interface OptimizableCartLine {
  itemId: string;
  name: string;
  qty: number;
  currentStore?: string;
  quotes: Record<string, PlatformPriceQuote | undefined>;
}

export interface StoreSplitAllocation {
  storeKey: string;
  storeLabel: string;
  items: Array<{
    itemId: string;
    name: string;
    qty: number;
    unitPriceInr: number;
    lineTotalInr: number;
  }>;
  itemsSubtotalInr: number;
  estimatedDeliveryFeeInr: number;
  estimatedHandlingFeeInr: number;
  landedTotalInr: number;
  freeDeliveryGapInr: number;
}

export interface SingleStoreSummary {
  storeKey: string;
  storeLabel: string;
  coveredCount: number;
  totalCount: number;
  itemsSubtotalInr: number;
  estimatedDeliveryFeeInr: number;
  estimatedHandlingFeeInr: number;
  landedTotalInr: number;
  missingItemNames: string[];
}

export interface LandedCostPlan {
  recommendedMode: 'single_store' | 'split_cart' | 'partial';
  recommendedStoreCount: number;
  minSplitSavingsThresholdInr: number;
  bestSingleStore: SingleStoreSummary | null;
  allSingleStores: SingleStoreSummary[];
  optimalSplit: {
    storeCount: number;
    buckets: StoreSplitAllocation[];
    itemsSubtotalInr: number;
    totalDeliveryFeesInr: number;
    landedTotalInr: number;
  };
  netSavingsVsBestSingleInr: number;
  headline: string;
  reason: string;
  disclaimer: string;
}

export interface UnitPriceInfo {
  valueInr: number;
  unitLabel: string;
  display: string;
}

export interface PackArbitrageHint {
  itemName: string;
  currentUnitDisplay: string;
  recommendedPackLabel: string;
  estimatedMonthlySavingsPct: number;
  note: string;
}

export interface SwapPricePreview {
  targetPriceInr: number | null;
  targetMrpInr: number | null;
  targetPriceVerified: boolean;
  deltaInr: number | null;
  deltaLabel: string | null;
}

export interface CostOptimizeOptions {
  minSplitSavingsThresholdInr?: number;
  calibration?: HouseholdCalibration | null;
  feeCalibrations?: FeeCalibrationRecord[];
  customPolicies?: Record<string, StoreDeliveryPolicy>;
}
