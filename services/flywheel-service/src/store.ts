import {
  applyEventToCalibration,
  calibrateStoreFeeSamples,
  createDefaultHouseholdCalibration,
  toTrainingGraphEdge,
  upsertTagPromotionCandidate,
  type FeeCalibrationRecord,
  type FeeSample,
  type FlywheelEvent,
  type GlobalTagPromotionCandidate,
  type GraphTrainingEdge,
  type HouseholdCalibration,
  type PromotedGlobalTagRule,
} from '@app/flywheel-core';
import { createDatabaseAdapter, generateId } from '@app/service-core';

export type StoredCalibrationDoc = HouseholdCalibration & { id: string };
export type StoredFeeSampleDoc = FeeSample & { id: string };
export type StoredFeeCalDoc = FeeCalibrationRecord & { id: string };
export type StoredEdgeDoc = GraphTrainingEdge & { id: string };

export const eventDb = createDatabaseAdapter<FlywheelEvent>();
export const calibrationDb = createDatabaseAdapter<StoredCalibrationDoc>();
export const candidateDb = createDatabaseAdapter<GlobalTagPromotionCandidate>();
export const promotedRuleDb = createDatabaseAdapter<PromotedGlobalTagRule>();
export const feeSampleDb = createDatabaseAdapter<StoredFeeSampleDoc>();
export const feeCalDb = createDatabaseAdapter<StoredFeeCalDoc>();
export const graphEdgeDb = createDatabaseAdapter<StoredEdgeDoc>();

export const eventsCol = (householdId: string) => `households/${householdId}/flywheel_events`;
export const calibrationCol = (householdId: string) => `households/${householdId}/flywheel_calibration`;
export const CANDIDATES_COL = 'flywheel_tag_candidates';
export const PROMOTED_RULES_COL = 'flywheel_promoted_tags';
export const FEE_SAMPLES_COL = 'flywheel_fee_samples';
export const FEE_CAL_COL = 'flywheel_fee_calibrations';
export const GRAPH_EDGES_COL = 'flywheel_graph_edges';

export async function getOrInitHouseholdCalibration(householdId: string): Promise<StoredCalibrationDoc> {
  const existing = await calibrationDb.getById(calibrationCol(householdId), 'default');
  if (existing) return existing;
  const fresh: StoredCalibrationDoc = {
    id: 'default',
    ...createDefaultHouseholdCalibration(householdId),
  };
  await calibrationDb.put(calibrationCol(householdId), fresh);
  return fresh;
}

export async function ingestFlywheelEvent(
  event: FlywheelEvent
): Promise<{
  event: FlywheelEvent;
  calibration: StoredCalibrationDoc;
  candidateUpdated: GlobalTagPromotionCandidate | null;
  feeCalUpdated: FeeCalibrationRecord | null;
  trainingEdge: GraphTrainingEdge | null;
}> {
  await eventDb.put(eventsCol(event.householdId), event);

  const curCal = await getOrInitHouseholdCalibration(event.householdId);
  const nextCal: StoredCalibrationDoc = {
    id: 'default',
    ...applyEventToCalibration(curCal, event),
  };
  await calibrationDb.put(calibrationCol(event.householdId), nextCal);

  const edge = toTrainingGraphEdge(event);
  if (edge) {
    await graphEdgeDb.put(GRAPH_EDGES_COL, {
      id: generateId('edge'),
      ...edge,
    });
  }

  let candidateUpdated: GlobalTagPromotionCandidate | null = null;
  if (
    (event.eventType === 'unknown_item_searched' || event.eventType === 'llm_tag_extracted') &&
    typeof event.payload.productName === 'string' &&
    event.payload.productName.trim().length >= 2
  ) {
    const productName = event.payload.productName.trim();
    const existingList = await candidateDb.list(CANDIDATES_COL);
    const norm = productName.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const existing = existingList.find((c) => c.normalizedProductName === norm) || null;
    candidateUpdated = upsertTagPromotionCandidate(
      existing,
      {
        householdId: event.householdId,
        productName,
        category: event.payload.category === 'medicine' ? 'medicine' : 'grocery',
        suggestedTags: Array.isArray(event.payload.suggestedTags)
          ? event.payload.suggestedTags
          : [],
        source: event.eventType === 'llm_tag_extracted' ? 'llm_extractor' : 'search_discovery',
        confidence: Number(event.payload.confidence ?? 0.72),
        timestamp: event.timestamp,
      },
      {
        minDistinctHouseholds: 3,
        minConfidence: 0.78,
        allowAutoPromoteSafeGrocery: true,
        autoPromoteMinHouseholds: 5,
      }
    );
    await candidateDb.put(CANDIDATES_COL, candidateUpdated);
  }

  let feeCalUpdated: FeeCalibrationRecord | null = null;
  if (
    event.eventType === 'fee_observed' &&
    typeof event.payload.storeKey === 'string' &&
    Number.isFinite(Number(event.payload.observedFeeInr))
  ) {
    const storeKey = String(event.payload.storeKey);
    await feeSampleDb.put(FEE_SAMPLES_COL, {
      id: generateId('fee'),
      storeKey,
      observedFeeInr: Number(event.payload.observedFeeInr),
      basketSubtotalInr: Number(event.payload.basketSubtotalInr ?? 0),
      freeThresholdObservedInr:
        event.payload.freeThresholdObservedInr != null
          ? Number(event.payload.freeThresholdObservedInr)
          : null,
      observedAt: event.timestamp,
    });
    const allSamples = await feeSampleDb.list(FEE_SAMPLES_COL);
    const storeSamples = allSamples.filter((s) => s.storeKey === storeKey);
    feeCalUpdated = calibrateStoreFeeSamples(storeKey, storeSamples);
    if (feeCalUpdated) {
      await feeCalDb.put(FEE_CAL_COL, {
        id: storeKey,
        ...feeCalUpdated,
      });
    }
  }

  return {
    event,
    calibration: nextCal,
    candidateUpdated,
    feeCalUpdated,
    trainingEdge: edge,
  };
}
