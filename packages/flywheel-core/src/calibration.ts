import type {
  FlywheelEvent,
  GraphTrainingEdge,
  HouseholdCalibration,
} from './types';

export const DEFAULT_SPLIT_SAVINGS_THRESHOLD_INR = 25;
export const MIN_SPLIT_THRESHOLD_INR = 15;
export const MAX_SPLIT_THRESHOLD_INR = 80;

export function createDefaultHouseholdCalibration(householdId: string): HouseholdCalibration {
  return {
    householdId,
    updatedAt: new Date(0).toISOString(),
    swapAffinity: {},
    dismissedSoftSwapKeys: [],
    splitSavingsThresholdInr: DEFAULT_SPLIT_SAVINGS_THRESHOLD_INR,
    confirmedGenericsByMember: {},
    declinedGenericsByMember: {},
    storeReliabilityBias: {},
    eventCount: 0,
  };
}

export function normalizeSwapKey(ruleOrReason: string, targetName: string): string {
  const clean = (v: string) => v.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return `${clean(ruleOrReason || 'swap')}::${clean(targetName || 'unknown')}`;
}

export function normalizeGenericKey(saltOrGenericId: string): string {
  return saltOrGenericId.trim().toLowerCase().replace(/\s+/g, ' ');
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function applyEventToCalibration(
  prev: HouseholdCalibration,
  event: FlywheelEvent
): HouseholdCalibration {
  const next: HouseholdCalibration = {
    ...prev,
    updatedAt: event.timestamp || new Date().toISOString(),
    swapAffinity: { ...prev.swapAffinity },
    dismissedSoftSwapKeys: [...prev.dismissedSoftSwapKeys],
    confirmedGenericsByMember: { ...prev.confirmedGenericsByMember },
    declinedGenericsByMember: { ...prev.declinedGenericsByMember },
    storeReliabilityBias: { ...prev.storeReliabilityBias },
    eventCount: prev.eventCount + 1,
  };

  const p = event.payload || {};
  const memberKey = String(event.memberId || p.memberId || 'household').trim() || 'household';

  switch (event.eventType) {
    case 'swap_accepted': {
      const key = normalizeSwapKey(String(p.ruleKey || p.filterLabel || 'swap'), String(p.targetName || ''));
      next.swapAffinity[key] = clamp((next.swapAffinity[key] ?? 0) + 1, -5, 5);
      next.dismissedSoftSwapKeys = next.dismissedSoftSwapKeys.filter((k) => k !== key);
      break;
    }

    case 'swap_dismissed':
    case 'swap_undone': {
      const key = normalizeSwapKey(String(p.ruleKey || p.filterLabel || 'swap'), String(p.targetName || ''));
      const safetyProtected = Boolean(p.safetyProtected);
      const updatedScore = clamp((next.swapAffinity[key] ?? 0) - 1.5, -5, 5);
      next.swapAffinity[key] = updatedScore;
      // Never suppress safety/allergy/interaction alerts even if dismissed.
      if (!safetyProtected && updatedScore <= -2 && !next.dismissedSoftSwapKeys.includes(key)) {
        next.dismissedSoftSwapKeys.push(key);
      }
      break;
    }

    case 'single_store_chosen': {
      const missedSavings = Number(p.missedSplitSavingsInr ?? 0);
      if (Number.isFinite(missedSavings) && missedSavings > 0) {
        const candidateTarget = clamp(Math.round(missedSavings + 8), MIN_SPLIT_THRESHOLD_INR, MAX_SPLIT_THRESHOLD_INR);
        next.splitSavingsThresholdInr = clamp(
          Math.round(next.splitSavingsThresholdInr * 0.65 + candidateTarget * 0.35),
          MIN_SPLIT_THRESHOLD_INR,
          MAX_SPLIT_THRESHOLD_INR
        );
      }
      break;
    }

    case 'split_chosen': {
      const realizedSavings = Number(p.netSavingsInr ?? 0);
      if (Number.isFinite(realizedSavings) && realizedSavings > 0) {
        const target = clamp(Math.round(realizedSavings), MIN_SPLIT_THRESHOLD_INR, MAX_SPLIT_THRESHOLD_INR);
        next.splitSavingsThresholdInr = clamp(
          Math.round(next.splitSavingsThresholdInr * 0.7 + target * 0.3),
          MIN_SPLIT_THRESHOLD_INR,
          MAX_SPLIT_THRESHOLD_INR
        );
      }
      break;
    }

    case 'generic_confirmed': {
      const gKey = normalizeGenericKey(String(p.saltComposition || p.genericId || p.genericName || ''));
      if (gKey) {
        const existingConfirmed = next.confirmedGenericsByMember[memberKey] || [];
        if (!existingConfirmed.includes(gKey)) {
          next.confirmedGenericsByMember[memberKey] = [...existingConfirmed, gKey];
        }
        const existingDeclined = next.declinedGenericsByMember[memberKey] || [];
        next.declinedGenericsByMember[memberKey] = existingDeclined.filter((x) => x !== gKey);
      }
      break;
    }

    case 'generic_declined': {
      const gKey = normalizeGenericKey(String(p.saltComposition || p.genericId || p.genericName || ''));
      if (gKey) {
        const existingDeclined = next.declinedGenericsByMember[memberKey] || [];
        if (!existingDeclined.includes(gKey)) {
          next.declinedGenericsByMember[memberKey] = [...existingDeclined, gKey];
        }
        const existingConfirmed = next.confirmedGenericsByMember[memberKey] || [];
        next.confirmedGenericsByMember[memberKey] = existingConfirmed.filter((x) => x !== gKey);
      }
      break;
    }

    case 'stock_outcome': {
      const store = String(p.storeKey || p.platform || '').trim();
      if (store) {
        const cur = next.storeReliabilityBias[store] || { successCount: 0, oosCount: 0, score: 1 };
        const inStock = p.inStock !== false;
        const successCount = cur.successCount + (inStock ? 1 : 0);
        const oosCount = cur.oosCount + (inStock ? 0 : 1);
        next.storeReliabilityBias[store] = {
          successCount,
          oosCount,
          score: Number(((successCount + 2) / (successCount + oosCount + 2)).toFixed(3)),
        };
      }
      break;
    }

    default:
      break;
  }

  return next;
}

export function recomputeCalibrationFromEvents(
  householdId: string,
  events: FlywheelEvent[]
): HouseholdCalibration {
  const ordered = [...events].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  return ordered.reduce(
    (acc, ev) => applyEventToCalibration(acc, ev),
    createDefaultHouseholdCalibration(householdId)
  );
}

/**
 * Emits graph-ready feedback triples so future ranking / GNN experiments can train
 * on anonymized interaction edges without needing schema migrations.
 */
export function toTrainingGraphEdge(event: FlywheelEvent): GraphTrainingEdge | null {
  const p = event.payload || {};
  switch (event.eventType) {
    case 'swap_accepted':
      return {
        edgeType: 'HOUSEHOLD_PREFERS_SWAP',
        sourceNode: `household:${event.householdId}`,
        targetNode: `swap:${String(p.targetName || 'unknown').toLowerCase()}`,
        reward: 1,
        metadata: { ruleKey: p.ruleKey || null, fromName: p.fromName || null },
        timestamp: event.timestamp,
      };
    case 'swap_dismissed':
    case 'swap_undone':
      return {
        edgeType: 'HOUSEHOLD_PREFERS_SWAP',
        sourceNode: `household:${event.householdId}`,
        targetNode: `swap:${String(p.targetName || 'unknown').toLowerCase()}`,
        reward: -1,
        metadata: { ruleKey: p.ruleKey || null, safetyProtected: Boolean(p.safetyProtected) },
        timestamp: event.timestamp,
      };
    case 'generic_confirmed':
      return {
        edgeType: 'MEMBER_CONFIRMED_SALT',
        sourceNode: `member:${event.memberId || 'household'}`,
        targetNode: `salt:${String(p.saltComposition || 'unknown').toLowerCase()}`,
        reward: 1,
        metadata: { genericName: p.genericName || null },
        timestamp: event.timestamp,
      };
    case 'split_chosen':
      return {
        edgeType: 'HOUSEHOLD_ACCEPTS_SPLIT',
        sourceNode: `household:${event.householdId}`,
        targetNode: `stores:${String(p.storeCount || 2)}`,
        reward: 1,
        metadata: { netSavingsInr: p.netSavingsInr ?? 0 },
        timestamp: event.timestamp,
      };
    case 'single_store_chosen':
      return {
        edgeType: 'HOUSEHOLD_ACCEPTS_SPLIT',
        sourceNode: `household:${event.householdId}`,
        targetNode: `store:${String(p.chosenStore || 'single')}`,
        reward: -0.5,
        metadata: { missedSplitSavingsInr: p.missedSplitSavingsInr ?? 0 },
        timestamp: event.timestamp,
      };
    default:
      return null;
  }
}
