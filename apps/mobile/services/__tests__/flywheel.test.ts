import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyEventToCalibration,
  calibrateStoreFeeSamples,
  candidateToPromotedRule,
  createDefaultHouseholdCalibration,
  recomputeCalibrationFromEvents,
  rejectPromotionCandidate,
  toTrainingGraphEdge,
  upsertTagPromotionCandidate,
  type FlywheelEvent,
} from '@app/flywheel-core';

test('Immediate per-household calibration suppresses soft nudges only and NEVER suppresses safety-protected alerts', () => {
  let cal = createDefaultHouseholdCalibration('hh_demo');

  // Dismissing a soft grocery preference swap twice suppresses that soft nudge
  for (let i = 0; i < 2; i++) {
    cal = applyEventToCalibration(cal, {
      id: `ev-soft-${i}`,
      householdId: 'hh_demo',
      eventType: 'swap_dismissed',
      timestamp: `2026-12-30T10:0${i}:00Z`,
      payload: { ruleKey: 'diabetic', targetName: 'Khapli Wheat Atta (Emmer Low-GI)', safetyProtected: false },
    });
  }
  assert.ok(cal.dismissedSoftSwapKeys.some((k) => k.includes('khapli_wheat_atta')));

  // Dismissing a safety-protected decongestant / ARB alert 3 times MUST NOT suppress it
  for (let i = 0; i < 3; i++) {
    cal = applyEventToCalibration(cal, {
      id: `ev-safe-${i}`,
      householdId: 'hh_demo',
      eventType: 'swap_dismissed',
      timestamp: `2026-12-30T11:0${i}:00Z`,
      payload: { ruleKey: 'bp_decongestant', targetName: 'Otrivin Saline Nasal Spray', safetyProtected: true },
    });
  }
  assert.equal(
    cal.dismissedSoftSwapKeys.some((k) => k.includes('saline')),
    false
  );
});

test('Household calibration adapts split threshold, doctor-confirmed generics, store reliability, and emits graph edges', () => {
  const events: FlywheelEvent[] = [
    {
      id: 'e1',
      householdId: 'hh_1',
      eventType: 'single_store_chosen',
      timestamp: '2026-12-28T09:00:00Z',
      payload: { chosenStore: 'tata_1mg', missedSplitSavingsInr: 42 },
    },
    {
      id: 'e2',
      householdId: 'hh_1',
      memberId: 'fam_papa',
      eventType: 'generic_confirmed',
      timestamp: '2026-12-28T09:05:00Z',
      payload: { saltComposition: 'Telmisartan 40mg', genericName: 'Zeelab Telmisartan 40mg' },
    },
    {
      id: 'e3',
      householdId: 'hh_1',
      eventType: 'stock_outcome',
      timestamp: '2026-12-28T09:10:00Z',
      payload: { storeKey: 'amazon_now', inStock: false },
    },
  ];

  const cal = recomputeCalibrationFromEvents('hh_1', events);
  assert.ok(cal.splitSavingsThresholdInr > 25, `Expected threshold > 25, got ${cal.splitSavingsThresholdInr}`);
  assert.ok((cal.confirmedGenericsByMember['fam_papa'] || []).includes('telmisartan 40mg'));
  assert.ok((cal.storeReliabilityBias['amazon_now']?.score ?? 1) < 1);

  const edge = toTrainingGraphEdge(events[1]);
  assert.equal(edge?.edgeType, 'MEMBER_CONFIRMED_SALT');
  assert.equal(edge?.reward, 1);
});

test('Hybrid promotion gate blocks auto-promoting medicine compound tags and supports curated approval/rejection', () => {
  let medCand = null;
  for (let i = 1; i <= 6; i++) {
    medCand = upsertTagPromotionCandidate(
      medCand,
      {
        householdId: `hh_${i}`,
        productName: 'NewCold Plus Tab',
        category: 'medicine',
        suggestedTags: ['decongestant', 'not_a_real_tag'],
        source: 'llm_extractor',
        confidence: 0.92,
        timestamp: `2026-12-2${i}T00:00:00Z`,
      },
      { allowAutoPromoteSafeGrocery: true, autoPromoteMinHouseholds: 5 }
    );
  }
  assert.ok(medCand);
  assert.deepEqual(medCand.suggestedTags, ['decongestant']);
  assert.equal(medCand.status, 'pending_review'); // MUST stay pending curator review for restricted tags

  const approved = candidateToPromotedRule(medCand, 'pharmacist_reviewer');
  assert.equal(approved.candidate.status, 'approved_active');
  assert.equal(approved.rule.tags[0], 'decongestant');

  const rejected = rejectPromotionCandidate(medCand, 'curator', 'Duplicate entry');
  assert.equal(rejected.status, 'rejected');
});

test('calibrateStoreFeeSamples resists extreme fee outliers using IQR median smoothing', () => {
  const rec = calibrateStoreFeeSamples('amazon_now', [
    { storeKey: 'amazon_now', observedFeeInr: 25, basketSubtotalInr: 120, freeThresholdObservedInr: 199, observedAt: '2026-12-25T10:00:00Z' },
    { storeKey: 'amazon_now', observedFeeInr: 29, basketSubtotalInr: 150, freeThresholdObservedInr: 199, observedAt: '2026-12-26T10:00:00Z' },
    { storeKey: 'amazon_now', observedFeeInr: 25, basketSubtotalInr: 110, freeThresholdObservedInr: 199, observedAt: '2026-12-27T10:00:00Z' },
    { storeKey: 'amazon_now', observedFeeInr: 250, basketSubtotalInr: 90, freeThresholdObservedInr: null, observedAt: '2026-12-28T10:00:00Z' },
  ]);
  assert.ok(rec);
  assert.equal(rec.medianFeeInr, 25);
  assert.equal(rec.freeThresholdInr, 199);
});
