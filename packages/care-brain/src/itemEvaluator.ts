import { normalizeGenericKey, normalizeSwapKey } from '@app/flywheel-core';
import { tagProductFromKnowledgeGraph } from './ingredientGraph';
import { attachProductToGraph, buildHouseholdCareGraph } from './knowledgeGraph';
import { extractLabMarkerSignals } from './labAndSymptomSignals';
import {
  INFORMATION_ONLY_DISCLAIMER,
  type BadgeTone,
  type CareBadge,
  type CareContext,
  type CareMemberInput,
  type CareProfileSummary,
  type CareSwapSuggestion,
  type ItemCareFit,
} from './types';

export interface DrugPantryAlertItem {
  id: string;
  title: string;
  itemLabel: string;
  medName: string;
  detail: string;
  tone: 'amber' | 'sky';
  badgeLabel: string;
  targetHint: string;
  disclaimer: string;
}

const HEALTH_PRIORITY_ORDER = 'Safety (#1) > Rx & Info (#2) > House Rules (#3) > Cost (#4)';

const resolveScopedMembers = (
  ctx: CareContext
): {
  scoped: CareMemberInput[];
  targetDisplay: string;
  isHouseholdMode: boolean;
  isExternalIndividual: boolean;
} => {
  const raw = (ctx.targetName || '').trim();
  if (!raw || /^everyone$/i.test(raw) || /^all$/i.test(raw) || /^family$/i.test(raw)) {
    return {
      scoped: ctx.familyMembers,
      targetDisplay: 'Everyone',
      isHouseholdMode: true,
      isExternalIndividual: false,
    };
  }

  const lower = raw.toLowerCase();
  const match = ctx.familyMembers.find(
    (m) =>
      m.id.toLowerCase() === lower ||
      m.callName.toLowerCase() === lower ||
      (m.fullName || '').toLowerCase() === lower ||
      (m.relationTag || '').toLowerCase() === lower
  );

  if (match) {
    return {
      scoped: [match],
      targetDisplay: match.callName,
      isHouseholdMode: false,
      isExternalIndividual: false,
    };
  }

  // Dedicated personal attribution (e.g., 'Myself', 'Arjun') NOT in elder member profiles:
  // Do NOT falsely bleed other household members' allergies/prescriptions onto personal items!
  return {
    scoped: [],
    targetDisplay: raw,
    isHouseholdMode: false,
    isExternalIndividual: true,
  };
};

const isRuleEnabled = (ctx: CareContext, key: string): boolean =>
  ctx.rules.some(
    (r) =>
      (r.key === key || r.label.toLowerCase().replace(/[^a-z0-9]+/g, '_') === key) &&
      Boolean(r.enabled ?? r.active)
  );

const parseAllergyTerms = (allergyText: string): string[] => {
  if (!allergyText || /none\s*known|nil|no\s*allerg/i.test(allergyText)) return [];
  return allergyText
    .split(/[,;/\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
};

const ALLERGY_SYNONYMS: Record<string, string[]> = {
  nsaid: [
    'ibuprofen',
    'brufen',
    'combiflam',
    'diclofenac',
    'voveran',
    'naproxen',
    'aceclofenac',
    'zerodol',
    'nimesulide',
    'painkiller',
  ],
  penicillin: ['amoxicillin', 'augmentin', 'ampicillin', 'amoxyclav', 'mox'],
  sulfa: ['septran', 'bactrim', 'sulfamethoxazole', 'sulfasalazine'],
  aspirin: ['ecosprin', 'disprin', 'aspirin'],
};

const matchesAllergyTerm = (
  itemLower: string,
  allergyPhrase: string,
  detectedTags: string[]
): boolean => {
  const clean = allergyPhrase.replace(/^avoid\s+/i, '').trim().toLowerCase();
  if (clean.length < 3) return false;
  if (itemLower.includes(clean)) return true;

  for (const [key, synonyms] of Object.entries(ALLERGY_SYNONYMS)) {
    const cleanStem = clean.replace(/s$/, '');
    if (clean.includes(key) || key.includes(cleanStem)) {
      if (key === 'nsaid' && detectedTags.includes('nsaid')) return true;
      if (synonyms.some((syn) => itemLower.includes(syn))) return true;
    }
  }
  return false;
};

const isSoftSwapDismissed = (
  ctx: CareContext,
  ruleKey: string,
  targetName: string,
  safetyProtected: boolean
): boolean => {
  if (safetyProtected || !ctx.calibration) return false;
  const k = normalizeSwapKey(ruleKey, targetName);
  return ctx.calibration.dismissedSoftSwapKeys.includes(k);
};

export function getActiveDrugPantryAlerts(ctx: CareContext): DrugPantryAlertItem[] {
  const { scoped } = resolveScopedMembers(ctx);
  if (scoped.length === 0) return [];

  const scopedIds = new Set(scoped.map((m) => m.id));
  const scopedMeds = ctx.medicines.filter((m) => scopedIds.has(m.memberId));
  const medText = (m: (typeof scopedMeds)[number]) =>
    `${m.name} ${m.condition || ''}`.toLowerCase();
  const memberName = (memberId: string) =>
    scoped.find((m) => m.id === memberId)?.callName || 'Member';

  const alerts: DrugPantryAlertItem[] = [];

  const arbMed = scopedMeds.find((m) =>
    /telma|telmisartan|losartan|olmesartan|ramipril|enalapril|lisinopril/.test(medText(m))
  );
  if (arbMed) {
    const mName = arbMed.shortLabel || arbMed.name;
    alerts.push({
      id: 'arb-potassium',
      title: `${memberName(arbMed.memberId)} takes ${mName} — confirm potassium salt substitutes (Salt Lite) with doctor`,
      itemLabel: 'Low-Sodium Salt (Salt Lite) / Potassium Foods',
      medName: mName,
      detail: `Saved record lists ${mName} (ARB/ACEi) — low-sodium salt labels note added potassium; confirm with your doctor (data reference only).`,
      tone: 'amber',
      badgeLabel: 'Ask doctor (potassium)',
      targetHint: 'Potassium salt substitutes & coconut water',
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    });
  }

  const bpMed = scopedMeds.find((m) =>
    /telma|telmisartan|amlodipine|losartan|olmesartan|atenolol|metoprolol|bp|hypertens/.test(
      medText(m)
    )
  );
  if (bpMed) {
    const mName = bpMed.shortLabel || bpMed.name;
    alerts.push({
      id: 'bp-decongestant',
      title: `${memberName(bpMed.memberId)} manages BP (${mName}) — check cold/flu decongestants (phenylephrine/pseudoephedrine) with pharmacist`,
      itemLabel: 'OTC Cold & Flu Decongestants',
      medName: mName,
      detail: `${memberName(bpMed.memberId)} takes ${mName} — decongestant combo cold strips carry BP label cautions; confirm with pharmacist.`,
      tone: 'amber',
      badgeLabel: 'Ask pharmacist (cold med)',
      targetHint: 'OTC cold & flu combo tablets',
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    });
  }

  const anticoagMed = scopedMeds.find((m) =>
    /warfarin|acitrom|nicoumalone/.test(medText(m))
  );
  if (anticoagMed) {
    const mName = anticoagMed.shortLabel || anticoagMed.name;
    alerts.push({
      id: 'warfarin-vitk',
      title: `${memberName(anticoagMed.memberId)} takes ${mName} — check sudden leafy-green intake shifts with doctor`,
      itemLabel: 'Vitamin-K Leafy Greens',
      medName: mName,
      detail: `${memberName(anticoagMed.memberId)} takes ${mName} — keep leafy-green portions steady and check changes with the doctor.`,
      tone: 'amber',
      badgeLabel: 'Ask doctor (leafy greens)',
      targetHint: 'Leafy greens (Vitamin K)',
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    });
  }

  const statinMed = scopedMeds.find((m) =>
    /atorva|atorvastatin|rosuva|rosuvastatin|simvastatin|amlodipine/.test(medText(m))
  );
  if (statinMed) {
    const mName = statinMed.shortLabel || statinMed.name;
    alerts.push({
      id: 'statin-grapefruit',
      title: `${memberName(statinMed.memberId)} takes ${mName} — check grapefruit/pomelo interactions with doctor`,
      itemLabel: 'Grapefruit / Pomelo',
      medName: mName,
      detail: `${memberName(statinMed.memberId)} takes ${mName} — grapefruit can interfere with how this medicine is processed.`,
      tone: 'amber',
      badgeLabel: 'Ask doctor (grapefruit)',
      targetHint: 'Grapefruit & pomelo',
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    });
  }

  const thyroidMed = scopedMeds.find((m) =>
    /thyronorm|eltroxin|levothyroxine/.test(medText(m))
  );
  if (thyroidMed) {
    const mName = thyroidMed.shortLabel || thyroidMed.name;
    alerts.push({
      id: 'thyroid-timing',
      title: `${memberName(thyroidMed.memberId)} takes ${mName} — keep calcium/antacids ~4 hrs apart`,
      itemLabel: 'Calcium & Antacids',
      medName: mName,
      detail: `Label timing guidance typically separates calcium/antacids ~4 hours from ${mName}.`,
      tone: 'sky',
      badgeLabel: 'Keep 4 hrs apart',
      targetHint: 'Calcium supplements & antacids',
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    });
  }

  const ironMed = scopedMeds.find((m) =>
    /autrin|fefol|orofer|dexorange|ferrous|iron/.test(medText(m))
  );
  if (ironMed) {
    const mName = ironMed.shortLabel || ironMed.name;
    alerts.push({
      id: 'iron-dairy-timing',
      title: `${memberName(ironMed.memberId)} takes ${mName} — keep milk/tea/antacids ~2 hrs apart`,
      itemLabel: 'Milk, Tea & Antacids',
      medName: mName,
      detail: `Dairy, tea/coffee, and antacids can reduce iron absorption — separate ~2 hours from ${mName}.`,
      tone: 'sky',
      badgeLabel: 'Keep 2 hrs apart',
      targetHint: 'Dairy, tea & antacids',
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    });
  }

  const painSensitiveMed = scopedMeds.find((m) =>
    /ecosprin|aspirin|clopidogrel|telma|telmisartan|losartan/.test(medText(m))
  );
  if (painSensitiveMed) {
    const mName = painSensitiveMed.shortLabel || painSensitiveMed.name;
    alerts.push({
      id: 'otc-nsaid',
      title: `${memberName(painSensitiveMed.memberId)} takes ${mName} — ask doctor before OTC painkillers (NSAIDs)`,
      itemLabel: 'OTC Painkillers (NSAIDs)',
      medName: mName,
      detail: `${memberName(painSensitiveMed.memberId)} takes ${mName} — confirm OTC NSAIDs (Ibuprofen/Diclofenac) with doctor first.`,
      tone: 'amber',
      badgeLabel: 'Ask doctor (painkiller)',
      targetHint: 'OTC painkillers',
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    });
  }

  return alerts;
}

export function buildCareProfileSummary(ctx: CareContext): CareProfileSummary {
  const { scoped, targetDisplay, isHouseholdMode, isExternalIndividual } = resolveScopedMembers(ctx);
  const scopedIds = new Set(scoped.map((m) => m.id));
  const scopedMeds = ctx.medicines.filter((m) => scopedIds.has(m.memberId));
  const activeRules = ctx.rules.filter((r) => Boolean(r.enabled ?? r.active));
  const activeGuardrails = (ctx.guardrails || []).filter(
    (g) => !g.dismissed && scopedIds.has(g.memberId)
  );
  const chips: string[] = [];

  if (isExternalIndividual) {
    chips.push(`For ${targetDisplay} only`);
  }

  for (const m of scoped) {
    const cond = (m.conditions || '').trim();
    if (/bp|hypertens/i.test(cond) && !chips.includes('BP Care')) chips.push('BP Care');
    if (/diabet|sugar|hba1c/i.test(cond) && !chips.includes('Diabetes')) chips.push('Diabetes');
    if (/thyroid|tsh/i.test(cond) && !chips.includes('Thyroid')) chips.push('Thyroid');
    if (/bone|osteo|vit\s*d/i.test(cond) && !chips.includes('Bone & Vit D'))
      chips.push('Bone & Vit D');

    const allergies = parseAllergyTerms(m.allergies || '');
    if (allergies.length > 0 && !chips.includes(`Allergy: ${allergies[0]}`)) {
      chips.push(`Allergy: ${allergies[0]}`);
    }
  }

  activeRules.forEach((r) => {
    if (
      ['bp_low_sodium', 'gluten_free', 'no_curd'].includes(r.key || '') &&
      !chips.includes(r.label)
    ) {
      chips.push(r.label);
    }
  });

  if (activeGuardrails.length > 0 && !chips.includes('Lab Reference')) {
    chips.push('Lab Reference');
  }

  const headline = isHouseholdMode
    ? `Checking against ${scoped.length} member${scoped.length === 1 ? '' : 's'}' care info`
    : isExternalIndividual
    ? `Personal basket (${targetDisplay}) — household rules kept separate`
    : `Checking against ${targetDisplay}'s saved care info`;

  return {
    headline,
    targetName: targetDisplay,
    chips: chips.slice(0, 6),
    activeRxCount: scopedMeds.length,
    activeRulesCount: activeRules.length,
    isHouseholdMode,
    priorityOrderLabel: !isExternalIndividual ? HEALTH_PRIORITY_ORDER : null,
    disclaimer: INFORMATION_ONLY_DISCLAIMER,
  };
}

export function evaluateItemCareFit(
  rawName: string,
  category: 'Medicine' | 'Grocery' | 'medicine' | 'grocery',
  ctx: CareContext
): ItemCareFit {
  const name = rawName.trim();
  const lower = name.toLowerCase();
  const isMed = category === 'Medicine' || category === 'medicine';
  const { scoped, targetDisplay } = resolveScopedMembers(ctx);
  const scopedIds = new Set(scoped.map((m) => m.id));
  const scopedMeds = ctx.medicines.filter((m) => scopedIds.has(m.memberId));
  const activeGuardrails = (ctx.guardrails || []).filter(
    (g) => !g.dismissed && scopedIds.has(g.memberId)
  );
  const labMarkers =
    ctx.labMarkers ||
    extractLabMarkerSignals({
      records: ctx.records,
      guardrails: activeGuardrails,
      members: scoped,
    });
  const scopedLabs = labMarkers.filter((l) => scopedIds.has(l.memberId));
  const scopedSymptoms = (ctx.symptoms || []).filter((s) => scopedIds.has(s.memberId));

  const tagResult = tagProductFromKnowledgeGraph(
    name,
    isMed ? 'medicine' : 'grocery',
    ctx.promotedTagRules || []
  );
  const tags = tagResult.tags;
  const hasTag = (t: string) => tags.includes(t as (typeof tags)[number]);

  const baseGraph = buildHouseholdCareGraph(ctx, scoped, scopedLabs);
  attachProductToGraph(baseGraph, name, tags);

  const memberName = (memberId: string) =>
    scoped.find((m) => m.id === memberId)?.callName || 'Member';
  const medJoined = (m: (typeof scopedMeds)[number]) =>
    `${m.name} ${m.condition || ''}`.toLowerCase();

  const arbMed = scopedMeds.find((m) =>
    /telma|telmisartan|losartan|olmesartan|ramipril|enalapril|lisinopril/.test(medJoined(m))
  );
  const bpMed = scopedMeds.find((m) =>
    /telma|telmisartan|amlodipine|losartan|olmesartan|atenolol|metoprolol|bp|hypertens/.test(
      medJoined(m)
    )
  );
  const anticoagulantMed = scopedMeds.find((m) => /warfarin|acitrom|nicoumalone/.test(medJoined(m)));
  const aspirinMed = scopedMeds.find((m) => /ecosprin|aspirin/.test(medJoined(m)));
  const thyroidMed = scopedMeds.find((m) => /thyronorm|eltroxin|levothyroxine/.test(medJoined(m)));
  const ironMed = scopedMeds.find((m) => /autrin|fefol|orofer|dexorange|ferrous|iron/.test(medJoined(m)));
  const statinMed = scopedMeds.find((m) => /atorva|atorvastatin|rosuva|rosuvastatin|simvastatin|amlodipine/.test(medJoined(m)));
  const diabetesMed = scopedMeds.find((m) => /metformin|glycomet|glimepiride|glipizide|accu-chek|diabet/.test(medJoined(m)));

  const hasLowSodiumRule =
    isRuleEnabled(ctx, 'bp_low_sodium') ||
    scoped.some((m) => /bp|hypertens/i.test(m.conditions || ''));
  const hasDiabetesRule =
    isRuleEnabled(ctx, 'diabetic') ||
    Boolean(diabetesMed) ||
    scoped.some((m) => /diabet|sugar|hba1c/i.test(m.conditions || '')) ||
    scopedLabs.some((l) => l.markerKey === 'hba1c');
  const hasGlutenFreeRule = isRuleEnabled(ctx, 'gluten_free');
  const hasNoCurdRule = isRuleEnabled(ctx, 'no_curd');
  const hasHighPotassiumLab = scopedLabs.some((l) => l.markerKey === 'potassium' || l.markerKey === 'egfr');
  const hasLowIronCare =
    Boolean(ironMed) ||
    scopedLabs.some((l) => l.markerKey === 'ferritin_iron') ||
    activeGuardrails.some((g) => /iron|ferritin/i.test(g.labFinding));

  const badges: CareBadge[] = [];
  const reasons: string[] = [];
  const graphTrace: string[] = [];
  let swapSuggestion: CareSwapSuggestion | null = null;
  let priorityRank: 1 | 2 | 3 | 4 | undefined;
  let collisionNote: string | null = null;

  const pushBadge = (tone: BadgeTone, label: string, iconKey: CareBadge['iconKey']) => {
    if (!badges.some((b) => b.label === label)) {
      badges.push({ tone, label, iconKey });
    }
  };

  // =========================================================================
  // PRIORITY #1 — KNOWN ALLERGIES & EXPLICIT AVOID TERMS (Highest, non-suppressible)
  // =========================================================================
  for (const m of scoped) {
    const terms = parseAllergyTerms(m.allergies || '');
    const matchedTerm = terms.find((t) => matchesAllergyTerm(lower, t, tags));
    if (matchedTerm) {
      priorityRank = 1;
      pushBadge('rose', `Avoid · ${m.callName}`, 'alert-circle');
      reasons.push(
        `Saved record match: ${m.callName}'s avoid/allergy list includes "${matchedTerm}". Highlighted from your household data for review — verify with your doctor.`
      );
      graphTrace.push(`${m.callName} -[HAS_ALLERGY]-> ${matchedTerm} <-> ${name}`);

      if (/nsaid/i.test(matchedTerm) || hasTag('nsaid')) {
        collisionNote =
          'Priority conflict: Allergy Safety first (#1). This category is listed on the avoid profile — confirm with your doctor before switching.';
      }
      break;
    }
  }

  // =========================================================================
  // PRIORITY #2 — DRUG x COMPOUND / SYMPTOM / LAB INTERACTION INFO
  // =========================================================================
  let hasRank2Warning = false;

  // OTC cold/flu decongestants + BP meds
  if (hasTag('decongestant') && (bpMed || hasLowSodiumRule)) {
    hasRank2Warning = true;
    const who = bpMed ? memberName(bpMed.memberId) : 'Family';
    const medLabel = bpMed ? bpMed.shortLabel || bpMed.name : 'BP care profile';
    pushBadge('amber', 'Ask pharmacist (BP & cold)', 'medical');
    reasons.push(
      `Data reference: ${who}'s saved list includes ${medLabel}. Cold/flu decongestants (phenylephrine/pseudoephedrine) commonly carry BP label cautions — check options with a pharmacist.`
    );
    graphTrace.push(`${who} -> ${medLabel} -> INTERACTS_WITH(decongestant) <- ${name}`);
    if (!swapSuggestion && priorityRank !== 1) {
      swapSuggestion = {
        kind: 'health_swap',
        tone: 'amber',
        label: 'Info Swap · Saline Spray / Plain Paracetamol',
        targetName: 'Otrivin Saline Nasal Spray',
        searchQuery: 'saline nasal spray',
        filterLabel: 'Decongestant-free option (ask pharmacist)',
        reason: `Highlighted against ${medLabel}. Saline spray avoids systemic decongestant ingredients on BP profiles.`,
        disclaimer: INFORMATION_ONLY_DISCLAIMER,
        safetyProtected: true,
      };
    }
  }

  // Potassium-heavy salt substitutes / produce vs ARB/ACEi or Potassium/eGFR labs
  const isSaltLite = /salt\s*lite|low\s*sodium\s*salt|losalt|tata\s*salt\s*lite/i.test(lower);
  if ((isSaltLite || (hasTag('high_potassium') && hasHighPotassiumLab)) && (arbMed || hasHighPotassiumLab)) {
    hasRank2Warning = true;
    const who = arbMed ? memberName(arbMed.memberId) : 'Member';
    const medLabel = arbMed ? arbMed.shortLabel || arbMed.name : 'Potassium/kidney lab note';
    pushBadge('amber', 'Ask doctor (potassium)', 'medical');
    reasons.push(
      `Data reference: ${who}'s saved profile notes ${medLabel}. ${
        isSaltLite
          ? 'Low-sodium salt labels contain added potassium — check with your doctor before routine use.'
          : 'Nutrition data shows higher potassium content — review against saved potassium/kidney records with your doctor.'
      }`
    );
    graphTrace.push(`${who} -> ${medLabel} -> INTERACTS_WITH(high_potassium) <- ${name}`);
  } else if (hasTag('high_potassium') && arbMed && /coconut\s*water|nariyal\s*pani/i.test(lower)) {
    hasRank2Warning = true;
    const who = memberName(arbMed.memberId);
    const medLabel = arbMed.shortLabel || arbMed.name;
    pushBadge('amber', 'Info · Potassium check', 'information-circle');
    reasons.push(
      `${who} takes ${medLabel}. Coconut water is naturally potassium-rich — ask your doctor about regular servings.`
    );
    graphTrace.push(`${who} -> ${medLabel} -> CHECK_TAG(high_potassium) <- ${name}`);
  }

  // Leafy greens (Vitamin K) -> ONLY flag if taking Warfarin / Acitrom (never Ecosprin!)
  if (hasTag('vitamin_k') && anticoagulantMed) {
    hasRank2Warning = true;
    const who = memberName(anticoagulantMed.memberId);
    const medLabel = anticoagulantMed.shortLabel || anticoagulantMed.name;
    pushBadge('amber', 'Ask doctor (leafy greens)', 'medical');
    reasons.push(
      `${who} takes ${medLabel} (Vitamin K anticoagulant). Ask your doctor about keeping Vitamin K leafy-green portions consistent.`
    );
    graphTrace.push(`${who} -> ${medLabel} -> INTERACTS_WITH(vitamin_k) <- ${name}`);
  } else if (hasTag('vitamin_k') && aspirinMed && hasLowIronCare) {
    const gr = activeGuardrails.find((g) => /iron|ferritin/i.test(g.labFinding));
    reasons.push(
      `Iron-rich greens match ${gr ? `${gr.memberCallName}'s` : 'saved'} low-iron/ferritin note. Pair with lemon or amla to help natural plant-iron absorption.`
    );
  }

  // Grapefruit/pomelo vs Statin / CCB
  if (hasTag('grapefruit_cyp3a4') && statinMed) {
    hasRank2Warning = true;
    const who = memberName(statinMed.memberId);
    const medLabel = statinMed.shortLabel || statinMed.name;
    pushBadge('amber', 'Ask doctor (statin)', 'medical');
    reasons.push(
      `${who} takes ${medLabel}. Grapefruit can interfere with how this medicine is processed — check with your doctor.`
    );
    graphTrace.push(`${who} -> ${medLabel} -> INTERACTS_WITH(cyp3a4_grapefruit) <- ${name}`);
  }

  // Thyroid med timing separation (Calcium / Antacid cation)
  if ((hasTag('antacid_cation') || hasTag('calcium_rich')) && thyroidMed) {
    const who = memberName(thyroidMed.memberId);
    const medLabel = thyroidMed.shortLabel || thyroidMed.name;
    pushBadge('sky', 'Keep 4 hrs from thyroid med', 'time-outline');
    reasons.push(
      `Timing tip: ${who} takes ${medLabel}. Antacids and calcium supplements can reduce thyroid absorption — label guidance typically keeps them ~4 hours apart.`
    );
    graphTrace.push(`${who} -> ${medLabel} -> TIMING_SEPARATION(4h) <- ${name}`);
  }

  // Iron med timing separation (Dairy / Caffeine / Antacid)
  if ((hasTag('dairy') || hasTag('caffeine') || hasTag('antacid_cation')) && ironMed) {
    const who = memberName(ironMed.memberId);
    const medLabel = ironMed.shortLabel || ironMed.name;
    pushBadge('sky', 'Keep 2 hrs from iron med', 'time-outline');
    reasons.push(
      `Label timing reference: ${who}'s saved list includes ${medLabel}. Product labels note dairy, tea/coffee, and antacids can lower iron absorption — typically spaced ~2 hours apart.`
    );
    graphTrace.push(`${who} -> ${medLabel} -> TIMING_SEPARATION(2h) <- ${name}`);
  }

  // OTC NSAID caution (even without allergy) on BP/Aspirin/Kidney notes
  if (
    hasTag('nsaid') &&
    priorityRank !== 1 &&
    (bpMed || aspirinMed || scopedLabs.some((l) => l.markerKey === 'egfr'))
  ) {
    hasRank2Warning = true;
    pushBadge('amber', 'Ask doctor (painkiller)', 'medical');
    reasons.push(
      `Info note: ${
        aspirinMed ? `${memberName(aspirinMed.memberId)} takes ${aspirinMed.shortLabel || aspirinMed.name}` : 'Saved BP/kidney care profile'
      } — ask a doctor before using OTC NSAID painkillers alongside routine medicines.`
    );
    graphTrace.push(`Profile -> INTERACTS_WITH(nsaid) <- ${name}`);
  }

  // Symptom log note alongside BP medicine refill (Priority 4 info hook)
  const isBpMedItem = isMed && /telma|telmisartan|amlodipine|losartan/i.test(lower);
  if (isBpMedItem && scopedSymptoms.some((s) => /dizz|chakkar/i.test(s.symptomTag))) {
    const count = scopedSymptoms.filter((s) => /dizz|chakkar/i.test(s.symptomTag)).length;
    pushBadge('sky', `${count} dizziness note${count === 1 ? '' : 's'} logged`, 'information-circle');
    reasons.push(
      `Household note: ${count} morning dizziness WhatsApp log${count === 1 ? '' : 's'} recorded recently — share with the prescribing doctor at the next review.`
    );
    graphTrace.push(`SymptomLogs(${count}) -> CONTEXT_NOTE -> ${name}`);
  }

  if (priorityRank === undefined && (hasRank2Warning || badges.some((b) => b.tone === 'sky'))) {
    priorityRank = 2;
  }

  // =========================================================================
  // PRIORITY #3 — HOUSEHOLD DIETARY RULES & LABEL ALTERNATIVES
  // =========================================================================
  let hasDietaryConflictOrFit = false;
  let hasGlutenCollision = false;

  const isLowSodiumSalt = isSaltLite;
  const isRegularSaltOrSalty =
    !isLowSodiumSalt && hasTag('high_sodium');
  if (isRegularSaltOrSalty && hasLowSodiumRule) {
    hasDietaryConflictOrFit = true;
    const isMasalaOrSnack = /pickle|achar|papad|bhujia|namkeen|chips|noodles|maggi/i.test(lower);
    pushBadge('amber', 'High Sodium Note', 'swap-horizontal');
    reasons.push(
      isMasalaOrSnack
        ? 'Contains higher sodium ingredients — noted against the household Low Sodium preference.'
        : 'Matched against active BP / Low Sodium preference.'
    );
    if (!isMasalaOrSnack && priorityRank !== 1 && !swapSuggestion) {
      const target = 'Tata Salt Lite (Low Sodium)';
      if (!isSoftSwapDismissed(ctx, 'bp_low_sodium', target, arbMed !== undefined)) {
        swapSuggestion = {
          kind: 'health_swap',
          tone: 'amber',
          label: 'Preference Swap · Tata Salt Lite (~₹45)',
          targetName: target,
          searchQuery: 'Tata Salt Lite Low Sodium',
          filterLabel: 'Low-sodium household preference',
          reason: arbMed
            ? `Matches the Low Sodium preference. Note: because ${arbMed.shortLabel || arbMed.name} is active, confirm potassium salt substitutes with your doctor first.`
            : 'Fits your household Low Sodium preference (approx. ₹45/1kg — check live price in stores).',
          disclaimer: INFORMATION_ONLY_DISCLAIMER,
          safetyProtected: Boolean(arbMed),
        };
      }
    }
    if (arbMed && swapSuggestion?.targetName === 'Tata Salt Lite (Low Sodium)') {
      collisionNote =
        'Preference swap suggested, but ask your doctor before using potassium-based Salt Lite alongside BP medicines.';
    }
  } else if (isLowSodiumSalt && !arbMed && !hasHighPotassiumLab) {
    hasDietaryConflictOrFit = true;
    pushBadge('emerald', 'BP-friendly', 'heart');
    reasons.push('Low-sodium label option aligned with household low-sodium preferences.');
  }

  const isWholeWheatGrain =
    hasTag('gluten') &&
    !/gluten[-\s]?free|ragi|jowar|bajra|khapli/i.test(lower) &&
    !/rice|poha|suji/i.test(lower);
  const isKhapli = /khapli|emmer\s*wheat/i.test(lower);

  if (isWholeWheatGrain && hasGlutenFreeRule) {
    hasDietaryConflictOrFit = true;
    hasGlutenCollision = true;
    pushBadge('amber', 'Contains Gluten', 'swap-horizontal');
    reasons.push('Conflicts with the active Gluten-Free household preference.');
    if (priorityRank !== 1 && !swapSuggestion) {
      const target = 'Multigrain Gluten-Free Atta';
      if (!isSoftSwapDismissed(ctx, 'gluten_free', target, false)) {
        swapSuggestion = {
          kind: 'health_swap',
          tone: 'amber',
          label: 'Preference Swap · Gluten-Free Atta (~₹195)',
          targetName: target,
          searchQuery: 'Gluten Free Atta',
          filterLabel: 'Gluten-Free household preference',
          reason: 'Replaces wheat gluten with a gluten-free grain blend matching household rules.',
          disclaimer: INFORMATION_ONLY_DISCLAIMER,
          safetyProtected: false,
        };
      }
    }
  } else if (isWholeWheatGrain && hasDiabetesRule && !hasGlutenFreeRule) {
    hasDietaryConflictOrFit = true;
    pushBadge('sky', 'High-GI swap option', 'swap-horizontal');
    reasons.push('Higher-GI staple relative to low-GI household notes.');
    if (priorityRank !== 1 && !swapSuggestion) {
      const target = 'Khapli Wheat Atta (Emmer Low-GI)';
      if (!isSoftSwapDismissed(ctx, 'diabetic', target, false)) {
        swapSuggestion = {
          kind: 'health_swap',
          tone: 'sky',
          label: 'Preference Option · Khapli Low-GI Atta (~₹240)',
          targetName: target,
          searchQuery: 'Khapli Wheat Atta',
          filterLabel: 'Low-GI / high-fiber household preference',
          reason:
            'Higher-fiber Emmer wheat option aligned with diabetes-friendly household food preferences (for label info only).',
          disclaimer: INFORMATION_ONLY_DISCLAIMER,
          safetyProtected: false,
        };
      }
    }
  } else if (isKhapli && hasGlutenFreeRule) {
    hasDietaryConflictOrFit = true;
    hasGlutenCollision = true;
    pushBadge('amber', 'Khapli has gluten', 'swap-horizontal');
    reasons.push('Note: Khapli/Emmer wheat still contains natural wheat gluten.');
    if (priorityRank !== 1 && !swapSuggestion) {
      swapSuggestion = {
        kind: 'health_swap',
        tone: 'amber',
        label: 'Preference Swap · Multigrain Gluten-Free Atta',
        targetName: 'Multigrain Gluten-Free Atta',
        searchQuery: 'Gluten Free Atta',
        filterLabel: 'Gluten-Free household preference',
        reason: 'Swaps to certified gluten-free flour while keeping higher fiber.',
        disclaimer: INFORMATION_ONLY_DISCLAIMER,
        safetyProtected: false,
      };
    }
  } else if (/gluten[-\s]?free|ragi|jowar|bajra/i.test(lower) && hasGlutenFreeRule) {
    hasDietaryConflictOrFit = true;
    pushBadge('emerald', 'Gluten-Free', 'nutrition');
    reasons.push('Matches your household Gluten-Free preference.');
  } else if (isKhapli && hasDiabetesRule && !hasGlutenFreeRule) {
    hasDietaryConflictOrFit = true;
    pushBadge('emerald', 'Low-GI pick', 'nutrition');
    reasons.push('Traditional low-GI higher-fiber wheat matching household diabetes preference.');
  }

  // Dairy & No Curd preference
  if (/curd|dahi|yogurt|lassi|chaas|buttermilk/i.test(lower) && !/almond|soy|dairy[-\s]?free|vegan/i.test(lower)) {
    if (hasNoCurdRule) {
      hasDietaryConflictOrFit = true;
      pushBadge('amber', 'Contains Curd', 'swap-horizontal');
      reasons.push('Conflicts with the active No Curd preference.');
      if (priorityRank !== 1 && !swapSuggestion) {
        const target = 'Unsweetened Almond Yogurt';
        if (!isSoftSwapDismissed(ctx, 'no_curd', target, false)) {
          swapSuggestion = {
            kind: 'health_swap',
            tone: 'amber',
            label: 'Preference Swap · Unsweetened Almond Yogurt (~₹180)',
            targetName: target,
            searchQuery: 'Unsweetened Almond Yogurt',
            filterLabel: 'Dairy-free / No Curd preference',
            reason: 'Dairy-free fermented yogurt alternative matching No Curd & lower-sugar notes.',
            disclaimer: INFORMATION_ONLY_DISCLAIMER,
            safetyProtected: false,
          };
        }
      }
    }
  } else if (/almond\s*(unsweetened\s*)?yogurt|dairy[-\s]?free\s*curd/i.test(lower) && hasNoCurdRule) {
    hasDietaryConflictOrFit = true;
    pushBadge('emerald', 'No-Curd match', 'nutrition');
    reasons.push('Dairy-free option matching the household No Curd preference.');
  }

  // Refined Sugar & High GI snacks/staples
  if ((hasTag('refined_sugar') || (hasTag('high_gi') && !isWholeWheatGrain)) && !/sugar[-\s]?free/i.test(lower) && hasDiabetesRule) {
    hasDietaryConflictOrFit = true;
    pushBadge('amber', 'High-GI / Sugar note', 'swap-horizontal');
    reasons.push('Label check: higher sugar or glycemic carbohydrate food — flagged against diabetes/HbA1c household note.');
    if (priorityRank !== 1 && !swapSuggestion && /biscuit|cookie|rusk|namkeen|snack/i.test(lower)) {
      const target = 'Sugar-Free Multigrain Biscuits';
      if (!isSoftSwapDismissed(ctx, 'diabetic', target, false)) {
        swapSuggestion = {
          kind: 'health_swap',
          tone: 'sky',
          label: 'Preference Option · Sugar-Free Multigrain (~₹95)',
          targetName: target,
          searchQuery: 'Sugar Free Multigrain Biscuits',
          filterLabel: 'Lower-sugar household option',
          reason: 'Replaces refined-sugar snacks with sugar-free multigrain crackers.',
          disclaimer: INFORMATION_ONLY_DISCLAIMER,
          safetyProtected: false,
        };
      }
    } else if (priorityRank !== 1 && !swapSuggestion && /white\s*rice|sona\s*masoori|kolam/i.test(lower)) {
      swapSuggestion = {
        kind: 'health_swap',
        tone: 'sky',
        label: 'Preference Option · Brown / Hand-Pounded Rice',
        targetName: 'Organic Brown Rice (1 kg)',
        searchQuery: 'Organic Brown Rice',
        filterLabel: 'Higher-fiber rice alternative',
        reason: 'Higher fiber grain alternative compared to polished white rice.',
        disclaimer: INFORMATION_ONLY_DISCLAIMER,
        safetyProtected: false,
      };
    }
  } else if (/sugar[-\s]?free|stevia|diabetic/i.test(lower) && hasDiabetesRule) {
    hasDietaryConflictOrFit = true;
    pushBadge('emerald', 'Lower-sugar pick', 'nutrition');
    reasons.push('Aligns with household sugar/HbA1c reference.');
  }

  // Iron-rich Lab Guardrail positive match
  if (hasTag('iron_rich') && hasLowIronCare) {
    hasDietaryConflictOrFit = true;
    const gr = activeGuardrails.find((g) => /iron|ferritin/i.test(g.labFinding));
    pushBadge('emerald', 'Low Iron match', 'nutrition');
    reasons.push(
      gr
        ? `Matches ${gr.memberCallName}'s ${gr.labFinding} pantry note.`
        : 'Iron-rich ingredient aligned with saved Ferritin/Iron lab reference.'
    );
  }

  if (hasGlutenCollision && hasDiabetesRule && !isMed && swapSuggestion?.targetName === 'Multigrain Gluten-Free Atta') {
    collisionNote =
      'Multiple preferences active: Gluten-Free + Diabetes/Low-GI. Rule #3 wins — gluten-free stays mandatory while seeking higher fiber.';
  }

  if (priorityRank === undefined && hasDietaryConflictOrFit) {
    priorityRank = 3;
  }

  // =========================================================================
  // PRIORITY #4 — EXACT-SALT COST COMPARISON INFO (Never auto-swapped)
  // =========================================================================
  if (isMed) {
    const matchedAlt = ctx.genericAlts.find((g) => {
      const gFirst = g.brandedName.toLowerCase().split(/\s+/)[0];
      return gFirst.length >= 3 && lower.includes(gFirst);
    });
    if (matchedAlt && matchedAlt.savingsInr > 0) {
      const saltKey = normalizeGenericKey(matchedAlt.saltComposition);
      const targetMemId = scoped.length === 1 ? scoped[0].id : 'household';
      const confirmedForMember =
        (ctx.calibration?.confirmedGenericsByMember[targetMemId] || []).includes(saltKey) ||
        (ctx.calibration?.confirmedGenericsByMember['household'] || []).includes(saltKey);

      if (confirmedForMember) {
        pushBadge('teal', `Doctor-confirmed generic`, 'sparkles');
      } else {
        pushBadge('emerald', `Save ~₹${matchedAlt.savingsInr} (Ask doctor)`, 'sparkles');
      }

      if (priorityRank === undefined) priorityRank = 4;
      if (!swapSuggestion && priorityRank !== 1) {
        swapSuggestion = {
          kind: 'exact_salt_doctor',
          tone: 'teal',
          label: confirmedForMember
            ? `Confirmed same-salt option · ~₹${matchedAlt.genericPriceInr}`
            : `Exact-salt info · Save ~₹${matchedAlt.savingsInr}`,
          targetName: matchedAlt.genericName,
          searchQuery: matchedAlt.genericName,
          filterLabel: `Exact salt info (${matchedAlt.saltComposition})`,
          reason: confirmedForMember
            ? `Recorded as doctor-confirmed (${matchedAlt.saltComposition}). Never auto-swapped — keep verifying strip strength at delivery.`
            : `Same salt composition (${matchedAlt.saltComposition}) approx. ₹${matchedAlt.genericPriceInr}. Never auto-swapped — confirm with the prescribing doctor first.`,
          disclaimer: INFORMATION_ONLY_DISCLAIMER,
          safetyProtected: true,
          genericAlt: matchedAlt,
        };
      }
      reasons.push(
        `Cost reference: Generic ${matchedAlt.saltComposition} (${matchedAlt.genericName}) is ~₹${matchedAlt.genericPriceInr}. Ask your doctor before changing brands.`
      );
      graphTrace.push(`Medicine(${name}) -[EXACT_SALT_OF]-> ${matchedAlt.saltComposition}`);
    }
  }

  return {
    attributedTo: targetDisplay,
    badges,
    detectedTags: tags,
    whyNote: reasons.length > 0 ? reasons.join(' ') : null,
    disclaimer: INFORMATION_ONLY_DISCLAIMER,
    swapSuggestion,
    priorityRank,
    collisionNote,
    graphTrace,
    needsTagDiscovery: tagResult.needsTagDiscovery,
  };
}
