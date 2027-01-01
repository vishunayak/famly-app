import { DEFAULT_SPLIT_SAVINGS_THRESHOLD_INR } from '@app/flywheel-core';
import {
  buildEffectiveStorePolicies,
  computeStoreFees,
} from './storePolicies';
import type {
  CostOptimizeOptions,
  LandedCostPlan,
  OptimizableCartLine,
  SingleStoreSummary,
  StoreDeliveryPolicy,
  StoreSplitAllocation,
} from './types';

export interface SmallBasketAlert {
  storeKey: string;
  storeName: string;
  itemCount: number;
  subtotal: number;
  suggestedTargetStoreKey: string;
  suggestedTargetStoreName: string;
  message: string;
}

export interface BasketItemLike {
  price: number;
  qty: number;
  priceVerified?: boolean;
}

export function analyzeStoreSplitFeeRisk<S extends string>(
  grouped: Partial<Record<S, BasketItemLike[]>>,
  storeNames: Record<S, string>,
  minEfficientBasketInr = 99
): SmallBasketAlert[] {
  const nonEmptyEntries = (Object.entries(grouped) as Array<[S, BasketItemLike[]]>)
    .filter(([, list]) => Array.isArray(list) && list.length > 0);
  if (nonEmptyEntries.length <= 1) return [];

  const totals = nonEmptyEntries
    .map(([storeKey, list]) => {
      const subtotal = list.reduce(
        (sum, item) =>
          sum + (item.priceVerified !== false && item.price > 0 ? item.price * item.qty : 0),
        0
      );
      return { storeKey, list, subtotal };
    })
    .sort((a, b) => b.subtotal - a.subtotal);

  const primaryStore = totals[0];
  const alerts: SmallBasketAlert[] = [];

  for (let i = 1; i < totals.length; i++) {
    const entry = totals[i];
    if (entry.subtotal > 0 && entry.subtotal < minEfficientBasketInr) {
      const sName = storeNames[entry.storeKey] || entry.storeKey;
      const pName = storeNames[primaryStore.storeKey] || primaryStore.storeKey;
      alerts.push({
        storeKey: entry.storeKey,
        storeName: sName,
        itemCount: entry.list.length,
        subtotal: entry.subtotal,
        suggestedTargetStoreKey: primaryStore.storeKey,
        suggestedTargetStoreName: pName,
        message: `Small ₹${entry.subtotal} basket on ${sName} may trigger an extra delivery fee — compare adding it to ${pName}.`,
      });
    }
  }
  return alerts;
}

function buildAllocations(
  assignment: Record<string, string>,
  items: OptimizableCartLine[],
  policies: Record<string, StoreDeliveryPolicy>
): {
  buckets: StoreSplitAllocation[];
  itemsSubtotalInr: number;
  totalDeliveryFeesInr: number;
  landedTotalInr: number;
} {
  const grouped = new Map<string, StoreSplitAllocation['items']>();

  for (const item of items) {
    const chosenStore = assignment[item.itemId];
    if (!chosenStore) continue;
    const quote = item.quotes[chosenStore];
    if (!quote || quote.priceInr <= 0 || !quote.inStock) continue;
    const qty = Math.max(1, item.qty);
    const list = grouped.get(chosenStore) || [];
    list.push({
      itemId: item.itemId,
      name: item.name,
      qty,
      unitPriceInr: quote.priceInr,
      lineTotalInr: quote.priceInr * qty,
    });
    grouped.set(chosenStore, list);
  }

  const buckets: StoreSplitAllocation[] = [];
  let itemsSubtotalInr = 0;
  let totalDeliveryFeesInr = 0;

  for (const [storeKey, lineItems] of grouped.entries()) {
    const sub = lineItems.reduce((s, x) => s + x.lineTotalInr, 0);
    const feeInfo = computeStoreFees(storeKey, sub, policies);
    const fees = feeInfo.deliveryFeeInr + feeInfo.handlingFeeInr;
    itemsSubtotalInr += sub;
    totalDeliveryFeesInr += fees;
    buckets.push({
      storeKey,
      storeLabel: feeInfo.label,
      items: lineItems,
      itemsSubtotalInr: sub,
      estimatedDeliveryFeeInr: feeInfo.deliveryFeeInr,
      estimatedHandlingFeeInr: feeInfo.handlingFeeInr,
      landedTotalInr: sub + fees,
      freeDeliveryGapInr: feeInfo.freeDeliveryGapInr,
    });
  }

  buckets.sort((a, b) => b.landedTotalInr - a.landedTotalInr);
  return {
    buckets,
    itemsSubtotalInr,
    totalDeliveryFeesInr,
    landedTotalInr: itemsSubtotalInr + totalDeliveryFeesInr,
  };
}

/**
 * Compares consolidated Best Single Store vs Total-Landed-Cost Optimal Split Cart
 * (including estimated delivery/handling fees + household-calibrated split threshold).
 */
export function optimizeSplitCart(
  items: OptimizableCartLine[],
  options: CostOptimizeOptions = {}
): LandedCostPlan {
  const policies = buildEffectiveStorePolicies(
    options.feeCalibrations || [],
    options.customPolicies || {}
  );
  const threshold =
    options.minSplitSavingsThresholdInr ??
    options.calibration?.splitSavingsThresholdInr ??
    DEFAULT_SPLIT_SAVINGS_THRESHOLD_INR;

  const candidateStores = new Set<string>();
  for (const item of items) {
    for (const [sk, quote] of Object.entries(item.quotes)) {
      if (quote && quote.inStock && quote.priceInr > 0) {
        candidateStores.add(sk);
      }
    }
  }

  // 1. Evaluate all single-store consolidated plans
  const allSingleStores: SingleStoreSummary[] = [];
  for (const storeKey of candidateStores) {
    let sub = 0;
    let coveredCount = 0;
    const missingItemNames: string[] = [];

    for (const item of items) {
      const q = item.quotes[storeKey];
      if (q && q.inStock && q.priceInr > 0) {
        sub += q.priceInr * Math.max(1, item.qty);
        coveredCount += 1;
      } else {
        missingItemNames.push(item.name);
      }
    }

    const fees = computeStoreFees(storeKey, sub, policies);
    allSingleStores.push({
      storeKey,
      storeLabel: fees.label,
      coveredCount,
      totalCount: items.length,
      itemsSubtotalInr: sub,
      estimatedDeliveryFeeInr: fees.deliveryFeeInr,
      estimatedHandlingFeeInr: fees.handlingFeeInr,
      landedTotalInr: sub + fees.deliveryFeeInr + fees.handlingFeeInr,
      missingItemNames,
    });
  }

  allSingleStores.sort((a, b) => {
    if (b.coveredCount !== a.coveredCount) return b.coveredCount - a.coveredCount;
    return a.landedTotalInr - b.landedTotalInr;
  });

  const fullSingleStores = allSingleStores.filter(
    (s) => items.length > 0 && s.coveredCount === items.length
  );
  const bestSingleStore = fullSingleStores[0] || null;

  // 2. Greedy item-minimum split assignment (weighted mildly by flywheel store reliability if equal)
  const reliability = options.calibration?.storeReliabilityBias || {};
  const minSplitAssignment: Record<string, string> = {};
  for (const item of items) {
    const valid = Object.entries(item.quotes)
      .filter(([, q]) => q && q.inStock && q.priceInr > 0)
      .map(([sk, q]) => ({
        sk,
        total: q!.priceInr * Math.max(1, item.qty),
        rel: reliability[sk]?.score ?? 1,
      }))
      .sort((a, b) => a.total - b.total || b.rel - a.rel);

    if (valid.length > 0) {
      minSplitAssignment[item.itemId] = valid[0].sk;
    }
  }

  let bestSplit = buildAllocations(minSplitAssignment, items, policies);

  // 3. Coalesce step: try merging smaller store buckets into the largest bucket
  //    whenever removing an extra store eliminates more delivery fee than item price delta.
  if (bestSplit.buckets.length > 1) {
    let improved = true;
    let currentAssign = { ...minSplitAssignment };
    while (improved) {
      improved = false;
      const currentEval = buildAllocations(currentAssign, items, policies);
      if (currentEval.buckets.length <= 1) break;

      for (const targetBucket of currentEval.buckets) {
        for (const sourceBucket of currentEval.buckets) {
          if (sourceBucket.storeKey === targetBucket.storeKey) continue;
          const canMoveAll = sourceBucket.items.every((si) => {
            const line = items.find((i) => i.itemId === si.itemId);
            const q = line?.quotes[targetBucket.storeKey];
            return Boolean(q && q.inStock && q.priceInr > 0);
          });
          if (!canMoveAll) continue;

          const trialAssign = { ...currentAssign };
          sourceBucket.items.forEach((si) => {
            trialAssign[si.itemId] = targetBucket.storeKey;
          });
          const trialEval = buildAllocations(trialAssign, items, policies);
          if (trialEval.landedTotalInr < bestSplit.landedTotalInr) {
            bestSplit = trialEval;
            currentAssign = trialAssign;
            improved = true;
            break;
          }
        }
        if (improved) break;
      }
    }
  }

  if (items.length === 0 || candidateStores.size === 0) {
    return {
      recommendedMode: 'single_store',
      recommendedStoreCount: 0,
      minSplitSavingsThresholdInr: threshold,
      bestSingleStore: null,
      allSingleStores: [],
      optimalSplit: {
        storeCount: 0,
        buckets: [],
        itemsSubtotalInr: 0,
        totalDeliveryFeesInr: 0,
        landedTotalInr: 0,
      },
      netSavingsVsBestSingleInr: 0,
      headline: 'Add verified prices to compare store totals',
      reason: 'Verify live prices in stores to compare single-store vs split landed cost.',
      disclaimer: 'Delivery fees are estimates based on standard thresholds — verify at checkout.',
    };
  }

  const optimalSplit = {
    storeCount: bestSplit.buckets.length,
    buckets: bestSplit.buckets,
    itemsSubtotalInr: bestSplit.itemsSubtotalInr,
    totalDeliveryFeesInr: bestSplit.totalDeliveryFeesInr,
    landedTotalInr: bestSplit.landedTotalInr,
  };

  if (bestSingleStore) {
    const netSavings = bestSingleStore.landedTotalInr - optimalSplit.landedTotalInr;
    if (optimalSplit.storeCount > 1 && netSavings >= threshold) {
      return {
        recommendedMode: 'split_cart',
        recommendedStoreCount: optimalSplit.storeCount,
        minSplitSavingsThresholdInr: threshold,
        bestSingleStore,
        allSingleStores,
        optimalSplit,
        netSavingsVsBestSingleInr: netSavings,
        headline: `Split across ${optimalSplit.storeCount} stores · Save ₹${netSavings} net`,
        reason: `Splitting saves ₹${netSavings} vs buying all on ${bestSingleStore.storeLabel} (₹${optimalSplit.landedTotalInr} vs ₹${bestSingleStore.landedTotalInr} including est. delivery).`,
        disclaimer: 'Delivery fees are estimates based on standard thresholds — verify at checkout.',
      };
    }

    return {
      recommendedMode: 'single_store',
      recommendedStoreCount: 1,
      minSplitSavingsThresholdInr: threshold,
      bestSingleStore,
      allSingleStores,
      optimalSplit,
      netSavingsVsBestSingleInr: Math.max(0, netSavings),
      headline: `One store wins · ${bestSingleStore.storeLabel} (₹${bestSingleStore.landedTotalInr})`,
      reason:
        netSavings <= 0
          ? `Consolidating on ${bestSingleStore.storeLabel} avoids extra delivery fees and beats splitting.`
          : `Single-store checkout keeps delivery simple (splitting only saves ₹${netSavings}, below your ₹${threshold} threshold).`,
      disclaimer: 'Delivery fees are estimates based on standard thresholds — verify at checkout.',
    };
  }

  return {
    recommendedMode: optimalSplit.storeCount > 1 ? 'split_cart' : 'partial',
    recommendedStoreCount: optimalSplit.storeCount,
    minSplitSavingsThresholdInr: threshold,
    bestSingleStore: null,
    allSingleStores,
    optimalSplit,
    netSavingsVsBestSingleInr: 0,
    headline: `Optimal split across ${optimalSplit.storeCount} store${optimalSplit.storeCount === 1 ? '' : 's'} (₹${optimalSplit.landedTotalInr})`,
    reason: 'No single store stocks all priced items in stock — split picks lowest landed total.',
    disclaimer: 'Delivery fees are estimates based on standard thresholds — verify at checkout.',
  };
}
