import test from 'node:test';
import assert from 'node:assert/strict';
import type { GenericSaltAlternative, PantryGuardrail } from '@app/shared';
import type { ActiveRule, FamilyMember, HealthMedicine } from '../../context/HouseholdContext';
import {
  buildCareProfileSummary,
  evaluateItemCareFit,
  getActiveDrugPantryAlerts,
} from '../careIntelligence';

const PAPA: FamilyMember = {
  id: 'fam_papa',
  callName: 'Papa',
  fullName: 'Ramesh Deshmukh',
  relationTag: 'Dad',
  phone: '+91 98201 44121',
  age: '68 yrs',
  bloodGroup: 'B+',
  pinCode: '576107',
  conditions: 'Hypertension (BP), Mild Diabetes (HbA1c 7.1%)',
  allergies: 'Penicillin, Avoid NSAIDs',
  whatsappLinked: true,
};

const AMMA: FamilyMember = {
  id: 'fam_amma',
  callName: 'Amma',
  fullName: 'Sunita Deshmukh',
  relationTag: 'Mom',
  phone: '+91 98201 44120',
  age: '64 yrs',
  bloodGroup: 'O+',
  pinCode: '576107',
  conditions: 'Mild Osteopenia, Vitamin D deficiency',
  allergies: 'None known',
  whatsappLinked: true,
};

const makeMed = (overrides: Partial<HealthMedicine>): HealthMedicine => ({
  id: `med-${Math.random().toString(36).slice(2, 7)}`,
  memberId: 'fam_papa',
  name: 'Telma 40 Tablet',
  shortLabel: 'Telma 40',
  dosage: '40 mg',
  timing: 'Morning',
  condition: 'BP',
  store: 'tata_1mg',
  defaultUrl: 'https://www.1mg.com',
  price: 476,
  mrp: 530,
  refillInDays: 5,
  packLabel: 'Strip of 30',
  matchSpec: { requiredGroups: [['telma']], formTerms: ['tablet'], packTerms: ['30'], forbiddenTerms: [] },
  ...overrides,
});

const RULES_OFF: ActiveRule[] = [
  { key: 'bp_low_sodium', label: 'BP / Low Sodium', description: '', enabled: false },
  { key: 'gluten_free', label: 'Gluten-Free', description: '', enabled: false },
  { key: 'no_curd', label: 'No Curd', description: '', enabled: false },
  { key: 'fresh_firstclub', label: 'Fresh → FirstClub', description: '', enabled: false },
];

const GENERICS: GenericSaltAlternative[] = [
  {
    id: 'gen-telma',
    brandedName: 'Telma 40',
    brandedStore: 'tata_1mg',
    saltComposition: 'Telmisartan 40mg',
    genericName: 'Telmisartan 40mg Generic',
    genericManufacturer: 'Jan Aushadhi',
    brandedPriceInr: 476,
    genericPriceInr: 136,
    savingsInr: 340,
    packLabel: 'Strip of 30',
    inStock: true,
    requiresDoctorConfirm: true,
  },
];

const GUARDRAILS: PantryGuardrail[] = [
  {
    id: 'gr-iron',
    householdId: 'demo',
    memberId: 'fam_papa',
    memberCallName: 'Papa',
    labFinding: 'Low Iron (Ferritin)',
    sourceLabDate: '2026-12-01',
    message: 'Natural iron support',
    suggestedItemName: 'Fresh Spinach',
    suggestedPackLabel: '500 g',
    suggestedPriceInr: 45,
    suggestedMrpInr: 55,
    store: 'firstclub',
  },
];

const baseMeds: HealthMedicine[] = [
  makeMed({ id: 'med_telma40', memberId: 'fam_papa', name: 'Telma 40 Tablet' }),
  makeMed({ id: 'med_ecosprin75', memberId: 'fam_papa', name: 'Ecosprin 75 Tablet', condition: 'Cardiac' }),
  makeMed({ id: 'med_shelcal500', memberId: 'fam_amma', name: 'Shelcal 500mg', condition: 'Bone' }),
];

test('Salt Lite x Telma 40 replaces green BP-friendly with amber potassium caution', () => {
  const papaFit = evaluateItemCareFit('Tata Salt Lite Low Sodium', 'Grocery', {
    targetName: 'Papa',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: RULES_OFF,
    guardrails: GUARDRAILS,
    genericAlts: GENERICS,
  });
  assert.equal(papaFit.badges[0].label, 'Ask doctor (potassium)');
  assert.equal(papaFit.badges[0].tone, 'amber');
  assert.match(papaFit.whyNote || '', /Telma 40/);

  // Amma has no ARB/ACE -> stays BP-friendly
  const ammaFit = evaluateItemCareFit('Tata Salt Lite Low Sodium', 'Grocery', {
    targetName: 'Amma',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: RULES_OFF,
    guardrails: [],
    genericAlts: GENERICS,
  });
  assert.equal(ammaFit.badges[0].label, 'BP-friendly');
  assert.equal(ammaFit.badges[0].tone, 'emerald');
});

test('Leafy greens warn on Warfarin but NOT on Ecosprin 75 (clinical honesty)', () => {
  const aspirinOnly = evaluateItemCareFit('Fresh Spinach (Palak)', 'Grocery', {
    targetName: 'Papa',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: RULES_OFF,
    guardrails: GUARDRAILS,
    genericAlts: GENERICS,
  });
  assert.ok(!aspirinOnly.badges.some((b) => /leafy greens|vitamin k/i.test(b.label)));
  assert.ok(aspirinOnly.badges.some((b) => b.label === 'Low Iron match'));

  const withWarfarin = evaluateItemCareFit('Fresh Spinach (Palak)', 'Grocery', {
    targetName: 'Amma',
    familyMembers: [PAPA, AMMA],
    medicines: [...baseMeds, makeMed({ id: 'm-warf', memberId: 'fam_amma', name: 'Warfarin 5mg' })],
    rules: RULES_OFF,
    guardrails: [],
    genericAlts: GENERICS,
  });
  assert.ok(withWarfarin.badges.some((b) => b.label === 'Ask doctor (leafy greens)' && b.tone === 'amber'));
});

test('Remaining Drug x Pantry interactions trigger accurately', () => {
  const extraMeds = [
    ...baseMeds,
    makeMed({ id: 'm-statin', memberId: 'fam_amma', name: 'Atorva 10 Tablet' }),
    makeMed({ id: 'm-thy', memberId: 'fam_amma', name: 'Thyronorm 50 Tablet' }),
    makeMed({ id: 'm-iron', memberId: 'fam_amma', name: 'Autrin Iron Capsule' }),
    makeMed({ id: 'm-eco-amma', memberId: 'fam_amma', name: 'Ecosprin 75 Tablet' }),
  ];
  const ctx = {
    targetName: 'Amma',
    familyMembers: [PAPA, AMMA],
    medicines: extraMeds,
    rules: RULES_OFF,
    guardrails: [],
    genericAlts: GENERICS,
  };

  const grapefruit = evaluateItemCareFit('Fresh Grapefruit', 'Grocery', ctx);
  assert.ok(grapefruit.badges.some((b) => b.label === 'Ask doctor (statin)' && b.tone === 'amber'));

  const shelcal = evaluateItemCareFit('Shelcal 500mg', 'Medicine', ctx);
  assert.ok(shelcal.badges.some((b) => b.label === 'Keep 4 hrs from thyroid med' && b.tone === 'sky'));

  const milk = evaluateItemCareFit('Fresh Milk', 'Grocery', ctx);
  assert.ok(milk.badges.some((b) => b.label === 'Keep 2 hrs from iron med' && b.tone === 'sky'));

  const nsaidNoAllergy = evaluateItemCareFit('Ibuprofen 400mg', 'Medicine', ctx);
  assert.ok(nsaidNoAllergy.badges.some((b) => b.label === 'Ask doctor (painkiller)' && b.tone === 'amber'));
  assert.equal(nsaidNoAllergy.priorityRank, 2);
});

test('Allergy safety (#1) blocks OTC NSAIDs before Rank #2 drug check', () => {
  const fit = evaluateItemCareFit('Ibuprofen 400mg', 'Medicine', {
    targetName: 'Everyone',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: RULES_OFF,
    guardrails: GUARDRAILS,
    genericAlts: GENERICS,
  });
  assert.equal(fit.priorityRank, 1);
  assert.equal(fit.badges[0].label, 'Avoid · Papa');
  assert.equal(fit.badges[0].tone, 'rose');
  assert.match(fit.collisionNote || '', /Safety first \(#1\)/);
});

test('Dietary preference collisions resolve in strict priority order', () => {
  const rulesOn = RULES_OFF.map((r) =>
    r.key === 'gluten_free' || r.key === 'no_curd' ? { ...r, enabled: true } : r
  );
  const ctx = {
    targetName: 'Everyone',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: rulesOn,
    guardrails: GUARDRAILS,
    genericAlts: GENERICS,
  };

  const atta = evaluateItemCareFit('Whole Wheat Atta', 'Grocery', ctx);
  assert.equal(atta.priorityRank, 3);
  assert.equal(atta.swapSuggestion?.targetName, 'Multigrain Gluten-Free Atta');
  assert.match(atta.collisionNote || '', /Rule #3 wins/);

  const dahi = evaluateItemCareFit('Fresh Curd (Dahi)', 'Grocery', ctx);
  assert.equal(dahi.priorityRank, 3);
  assert.equal(dahi.swapSuggestion?.targetName, 'Unsweetened Almond Yogurt');
});

test('Exact-salt generic suggestion never auto-swaps and summary scopes correctly', () => {
  const telma = evaluateItemCareFit('Telma 40 Tablet', 'Medicine', {
    targetName: 'Papa',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: RULES_OFF,
    guardrails: GUARDRAILS,
    genericAlts: GENERICS,
  });
  assert.equal(telma.swapSuggestion?.kind, 'exact_salt_doctor');
  assert.match(telma.swapSuggestion?.reason || '', /Never auto-swapped/i);

  const summaryAll = buildCareProfileSummary({
    targetName: 'Everyone',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: RULES_OFF,
    guardrails: GUARDRAILS,
    genericAlts: GENERICS,
  });
  assert.equal(summaryAll.isHouseholdMode, true);
  assert.equal(summaryAll.activeRxCount, 3);

  const ammaAlerts = getActiveDrugPantryAlerts({
    targetName: 'Amma',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: RULES_OFF,
    guardrails: [],
    genericAlts: GENERICS,
  });
  assert.equal(ammaAlerts.length, 0);

  const papaAlerts = getActiveDrugPantryAlerts({
    targetName: 'Papa',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: RULES_OFF,
    guardrails: [],
    genericAlts: GENERICS,
  });
  assert.ok(papaAlerts.some((a) => a.badgeLabel === 'Ask doctor (potassium)'));
  assert.ok(papaAlerts.some((a) => a.badgeLabel === 'Ask doctor (painkiller)'));
  assert.ok(papaAlerts.some((a) => a.badgeLabel === 'Ask pharmacist (cold med)'));
});

test('Priority 1: Per-member isolation prevents Papa rules from flagging coordinator personal items', () => {
  const personalCombiflam = evaluateItemCareFit('Combiflam Ibuprofen', 'Medicine', {
    targetName: 'Myself',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: RULES_OFF,
    guardrails: GUARDRAILS,
    genericAlts: GENERICS,
  });
  assert.equal(personalCombiflam.attributedTo, 'Myself');
  assert.equal(personalCombiflam.badges.length, 0);
  assert.equal(personalCombiflam.priorityRank, undefined);

  const papaCombiflam = evaluateItemCareFit('Combiflam Ibuprofen', 'Medicine', {
    targetName: 'Papa',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: RULES_OFF,
    guardrails: GUARDRAILS,
    genericAlts: GENERICS,
  });
  assert.equal(papaCombiflam.priorityRank, 1);
  assert.equal(papaCombiflam.badges[0].label, 'Avoid · Papa');
  assert.match(papaCombiflam.disclaimer || '', /information only/i);
});

test('Priority 2 & Flywheel: OTC decongestant, antacid, potassium produce, and promoted global tags work deterministically', () => {
  const coldactForPapa = evaluateItemCareFit('Coldact Cold & Flu', 'Medicine', {
    targetName: 'Papa',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: RULES_OFF,
    guardrails: [],
    genericAlts: GENERICS,
  });
  assert.ok(coldactForPapa.badges.some((b) => b.label === 'Ask pharmacist (BP & cold)'));
  assert.equal(coldactForPapa.swapSuggestion?.targetName, 'Otrivin Saline Nasal Spray');
  assert.ok((coldactForPapa.graphTrace || []).length >= 1);

  const digeneForThyroid = evaluateItemCareFit('Digene Antacid Tablet', 'Medicine', {
    targetName: 'Amma',
    familyMembers: [PAPA, AMMA],
    medicines: [...baseMeds, makeMed({ id: 'm-thy-2', memberId: 'fam_amma', name: 'Thyronorm 50mcg' })],
    rules: RULES_OFF,
    guardrails: [],
    genericAlts: GENERICS,
  });
  assert.ok(digeneForThyroid.badges.some((b) => b.label === 'Keep 4 hrs from thyroid med'));

  const promotedHit = evaluateItemCareFit('MTR Special Mango Achar Jar', 'Grocery', {
    targetName: 'Papa',
    familyMembers: [PAPA, AMMA],
    medicines: baseMeds,
    rules: RULES_OFF.map((r) => (r.key === 'bp_low_sodium' ? { ...r, enabled: true } : r)),
    guardrails: [],
    genericAlts: GENERICS,
    promotedTagRules: [
      {
        id: 'rule_mtr_mango',
        normalizedProductName: 'mtr special mango',
        category: 'grocery',
        aliases: ['mtr special mango'],
        tags: ['high_sodium'],
        confidence: 0.9,
        approvedAt: '2026-12-30T00:00:00Z',
        approvedBy: 'curator',
      },
    ],
  });
  assert.ok(promotedHit.badges.some((b) => b.label === 'High Sodium Note'));
});

test('Priority 4: Symptom logs and Lab Reports surface strictly informational cart context reminders', async () => {
  const { buildCartContextReminders, extractLabMarkerSignals } = await import('../careIntelligence');
  const labs = extractLabMarkerSignals({
    records: [
      {
        id: 'lab-1',
        memberId: 'fam_papa',
        category: 'Lab Report',
        title: 'Renal & Potassium Panel (eGFR 54, K+ 5.3)',
        date: '2026-12-20',
        status: 'active',
      },
    ],
    guardrails: GUARDRAILS,
    members: [PAPA],
  });
  assert.ok(labs.some((l) => l.markerKey === 'potassium'));
  assert.ok(labs.some((l) => l.markerKey === 'egfr'));
  assert.ok(labs.some((l) => l.markerKey === 'ferritin_iron'));

  const reminders = buildCartContextReminders({
    symptoms: [
      {
        id: 's1',
        householdId: 'demo',
        memberId: 'fam_papa',
        memberCallName: 'Papa',
        symptomTag: 'Morning Dizziness',
        originalMessage: 'chakkar',
        source: 'whatsapp_voice',
        severity: 'mild',
        loggedAt: '2026-12-27T08:00:00Z',
        displayTime: 'Yesterday',
      },
      {
        id: 's2',
        householdId: 'demo',
        memberId: 'fam_papa',
        memberCallName: 'Papa',
        symptomTag: 'Morning Dizziness',
        originalMessage: 'chakkar again',
        source: 'whatsapp_voice',
        severity: 'mild',
        loggedAt: '2026-12-21T08:00:00Z',
        displayTime: '21 Dec',
      },
    ],
    labMarkers: labs,
    medicines: baseMeds,
    memberIdsInScope: new Set(['fam_papa']),
    cartItemNames: ['Telma 40 Tablet', 'Fresh Spinach (Palak)', 'Coconut Water'],
  });

  assert.ok(reminders.some((r) => /dizziness/i.test(r.title)));
  assert.ok(reminders.some((r) => /Vitamin C|iron/i.test(r.detail)));
  assert.ok(reminders.some((r) => /potassium/i.test(r.title)));
  assert.ok(reminders.every((r) => /information only/i.test(r.disclaimer)));
});
