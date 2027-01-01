import type { FeeCalibrationRecord } from '@app/flywheel-core';
import type { StoreDeliveryPolicy } from './types';

export const DEFAULT_STORE_POLICIES: Record<string, StoreDeliveryPolicy> = {
  tata_1mg: {
    storeKey: 'tata_1mg',
    label: 'Tata 1mg',
    baseDeliveryFeeInr: 49,
    freeDeliveryThresholdInr: 499,
    handlingFeeInr: 0,
    source: 'default',
  },
  tata1mg: {
    storeKey: 'tata1mg',
    label: 'Tata 1mg',
    baseDeliveryFeeInr: 49,
    freeDeliveryThresholdInr: 499,
    handlingFeeInr: 0,
    source: 'default',
  },
  amazon_pharmacy: {
    storeKey: 'amazon_pharmacy',
    label: 'Amazon Pharmacy',
    baseDeliveryFeeInr: 40,
    freeDeliveryThresholdInr: 399,
    handlingFeeInr: 0,
    source: 'default',
  },
  amazon_now: {
    storeKey: 'amazon_now',
    label: 'Amazon Now',
    baseDeliveryFeeInr: 29,
    freeDeliveryThresholdInr: 199,
    handlingFeeInr: 0,
    source: 'default',
  },
  firstclub: {
    storeKey: 'firstclub',
    label: 'FirstClub',
    baseDeliveryFeeInr: 25,
    freeDeliveryThresholdInr: 299,
    handlingFeeInr: 0,
    source: 'default',
  },
  blinkit: {
    storeKey: 'blinkit',
    label: 'Blinkit',
    baseDeliveryFeeInr: 25,
    freeDeliveryThresholdInr: 199,
    handlingFeeInr: 4,
    source: 'default',
  },
  zepto: {
    storeKey: 'zepto',
    label: 'Zepto',
    baseDeliveryFeeInr: 25,
    freeDeliveryThresholdInr: 199,
    handlingFeeInr: 5,
    source: 'default',
  },
  flipkart: {
    storeKey: 'flipkart',
    label: 'Flipkart',
    baseDeliveryFeeInr: 35,
    freeDeliveryThresholdInr: 399,
    handlingFeeInr: 0,
    source: 'default',
  },
};

export function normalizeStoreKey(raw: string): string {
  if (raw === 'tata1mg') return 'tata_1mg';
  return raw;
}

export function buildEffectiveStorePolicies(
  feeCalibrations: FeeCalibrationRecord[] = [],
  customPolicies: Record<string, StoreDeliveryPolicy> = {}
): Record<string, StoreDeliveryPolicy> {
  const merged: Record<string, StoreDeliveryPolicy> = {
    ...DEFAULT_STORE_POLICIES,
    ...customPolicies,
  };

  for (const cal of feeCalibrations) {
    if (cal.sampleCount < 3) continue;
    const base = merged[cal.storeKey] || {
      storeKey: cal.storeKey,
      label: cal.storeKey,
      baseDeliveryFeeInr: cal.medianFeeInr,
      freeDeliveryThresholdInr: cal.freeThresholdInr ?? 299,
      handlingFeeInr: 0,
      source: 'default' as const,
    };
    merged[cal.storeKey] = {
      ...base,
      baseDeliveryFeeInr: cal.medianFeeInr,
      freeDeliveryThresholdInr: cal.freeThresholdInr ?? base.freeDeliveryThresholdInr,
      source: 'flywheel_calibrated',
    };
  }

  return merged;
}

export function computeStoreFees(
  storeKey: string,
  itemsSubtotalInr: number,
  policies: Record<string, StoreDeliveryPolicy>
): { deliveryFeeInr: number; handlingFeeInr: number; freeDeliveryGapInr: number; label: string } {
  const policy = policies[storeKey] || policies[normalizeStoreKey(storeKey)] || {
    storeKey,
    label: storeKey,
    baseDeliveryFeeInr: 35,
    freeDeliveryThresholdInr: 299,
    handlingFeeInr: 0,
    source: 'default' as const,
  };

  if (itemsSubtotalInr <= 0) {
    return {
      deliveryFeeInr: 0,
      handlingFeeInr: 0,
      freeDeliveryGapInr: policy.freeDeliveryThresholdInr,
      label: policy.label,
    };
  }

  const free = itemsSubtotalInr >= policy.freeDeliveryThresholdInr;
  return {
    deliveryFeeInr: free ? 0 : policy.baseDeliveryFeeInr,
    handlingFeeInr: policy.handlingFeeInr,
    freeDeliveryGapInr: free ? 0 : Math.max(0, policy.freeDeliveryThresholdInr - itemsSubtotalInr),
    label: policy.label,
  };
}
