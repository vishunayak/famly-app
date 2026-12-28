import type { GenericSaltAlternative, PantryGuardrail } from '@famly/shared';
import type { ActiveRule, FamilyMember, HealthMedicine } from '../context/FamlyV1Context';

export type CareBadgeTone = 'emerald' | 'teal' | 'sky' | 'amber' | 'rose';
export type CareBadgeIcon =
  | 'checkmark-circle'
  | 'medkit'
  | 'bulb-outline'
  | 'warning'
  | 'alert-circle'
  | 'sparkles'
  | 'leaf-outline';

export interface CareBadge {
  label: string;
  tone: CareBadgeTone;
  icon: CareBadgeIcon;
}

export interface CareSwapSuggestion {
  kind: 'exact_salt_doctor' | 'health_swap';
  tone: 'teal' | 'sky' | 'amber';
  label: string;
  targetName: string;
  searchQuery?: string;
  filterLabel: string;
  reason: string;
  genericAlt?: GenericSaltAlternative;
}

export interface ItemCareFit {
  badges: CareBadge[];
  whyNote: string | null;
  swapSuggestion: CareSwapSuggestion | null;
  priorityRank?: 1 | 2 | 3 | 4;
  collisionNote?: string | null;
}

export interface CareProfileSummary {
  headline: string;
  targetName: string;
  chips: string[];
  activeRxCount: number;
  activeRulesCount: number;
  isHouseholdMode: boolean;
  priorityOrderLabel: string | null;
}

interface CareContext {
  targetName?: string;
  familyMembers: FamilyMember[];
  medicines: HealthMedicine[];
  rules: ActiveRule[];
  guardrails: PantryGuardrail[];
  genericAlts: GenericSaltAlternative[];
}

function getScopedMembers(ctx: CareContext): {
  mode: 'everyone' | 'myself' | 'member';
  members: FamilyMember[];
  target?: FamilyMember;
} {
  const raw = (ctx.targetName || 'Everyone').trim();
  if (raw === 'Everyone') {
    return { mode: 'everyone', members: ctx.familyMembers };
  }
  if (raw === 'Myself') {
    return { mode: 'myself', members: [] };
  }
  const found = ctx.familyMembers.find((m) => m.callName.toLowerCase() === raw.toLowerCase());
  return { mode: 'member', members: found ? [found] : [], target: found };
}

function memberNamesMatching(members: FamilyMember[], regex: RegExp, field: 'conditions' | 'allergies'): string {
  const names = members
    .filter((m) => regex.test((m[field] || '').toLowerCase()))
    .map((m) => m.callName);
  return names.join(' & ');
}

export function buildCareProfileSummary(ctx: CareContext): CareProfileSummary {
  const scope = getScopedMembers(ctx);
  const relevantMeds =
    scope.mode === 'everyone'
      ? ctx.medicines
      : scope.target
      ? ctx.medicines.filter((m) => m.memberId === scope.target!.id)
      : [];

  const chips: string[] = [];
  const seen = new Set<string>();
  const pushChip = (label: string) => {
    const clean = label.trim();
    if (!clean || seen.has(clean.toLowerCase())) return;
    seen.add(clean.toLowerCase());
    chips.push(clean);
  };

  scope.members.forEach((m) => {
    (m.conditions || '')
      .split(/[,;]+/)
      .map((c) => c.trim())
      .filter(Boolean)
      .forEach(pushChip);
    if (m.allergies && !/^none/i.test(m.allergies.trim())) {
      pushChip(`Allergy: ${m.allergies.trim()}`);
    }
  });

  ctx.guardrails.forEach((g) => {
    if (scope.mode === 'everyone' || (scope.target && g.memberId === scope.target.id)) {
      pushChip(g.labFinding.replace(/\([^)]*\)/g, '').trim());
    }
  });

  const enabledRules = ctx.rules.filter((r) => r.enabled);
  enabledRules.forEach((r) => pushChip(r.label));

  if (relevantMeds.length > 0) {
    pushChip(`${relevantMeds.length} active Rx`);
  }

  if (scope.mode === 'everyone') {
    const names = [...ctx.familyMembers.map((m) => m.callName), 'Myself'];
    return {
      headline: `All family rules active (${names.join(', ')})`,
      targetName: 'Everyone',
      chips: chips.slice(0, 6),
      activeRxCount: relevantMeds.length,
      activeRulesCount: enabledRules.length,
      isHouseholdMode: true,
      priorityOrderLabel: 'Safety > Medical > Dietary > Tips',
    };
  }

  if (scope.mode === 'myself') {
    return {
      headline: enabledRules.length > 0 ? 'Checked against household preferences' : 'No personal health restrictions set',
      targetName: 'Myself',
      chips: chips.slice(0, 6),
      activeRxCount: 0,
      activeRulesCount: enabledRules.length,
      isHouseholdMode: false,
      priorityOrderLabel: null,
    };
  }

  const targetName = scope.target?.callName || ctx.targetName || 'Family';
  return {
    headline: `Checked against ${targetName}'s health profile`,
    targetName,
    chips: chips.slice(0, 6),
    activeRxCount: relevantMeds.length,
    activeRulesCount: enabledRules.length,
    isHouseholdMode: false,
    priorityOrderLabel: null,
  };
}

export function evaluateItemCareFit(
  itemName: string,
  category: 'Medicine' | 'Grocery' | 'medicine' | 'grocery',
  ctx: CareContext
): ItemCareFit {
  const lower = (itemName || '').toLowerCase();
  const isMed = category === 'Medicine' || category === 'medicine';
  const badges: CareBadge[] = [];
  let whyNote: string | null = null;
  let swapSuggestion: CareSwapSuggestion | null = null;
  let priorityRank: 1 | 2 | 3 | 4 | undefined;
  let collisionNote: string | null = null;

  const scope = getScopedMembers(ctx);
  const isEveryone = scope.mode === 'everyone';
  const isRuleOn = (key: ActiveRule['key']) => ctx.rules.some((r) => r.key === key && r.enabled);
  const scopedConditions = scope.members.map((m) => (m.conditions || '').toLowerCase()).join(' ');
  const scopedMeds =
    scope.mode === 'everyone'
      ? ctx.medicines
      : scope.target
      ? ctx.medicines.filter((m) => m.memberId === scope.target!.id)
      : [];

  const bpOwners = memberNamesMatching(scope.members, /hypertension|\bbp\b/i, 'conditions');
  const diabOwners = memberNamesMatching(scope.members, /diabet|hba1c|sugar/i, 'conditions');
  const nsaidAllergyOwners = memberNamesMatching(scope.members, /nsaid/i, 'allergies');
  const hasBp = Boolean(bpOwners) || (isEveryone || scope.mode === 'myself' ? isRuleOn('bp_low_sodium') : false);
  const hasDiabetes = Boolean(diabOwners);
  const hasLowIron = ctx.guardrails.some(
    (g) =>
      g.labFinding.toLowerCase().includes('iron') &&
      (scope.mode === 'everyone' || (scope.target && g.memberId === scope.target.id))
  );
  const hasVitD = /vitamin\s*d|osteopenia/.test(scopedConditions);

  if (isMed) {
    // Rank 1: Drug Allergy Safety Check (non-Rx OTC NSAIDs)
    const isOtcNsaid = /ibuprofen|combiflam|brufen|diclofenac|aceclofenac|naproxen|meftal/.test(lower);
    if (isOtcNsaid && nsaidAllergyOwners) {
      priorityRank = 1;
      badges.push({ label: `Avoid · ${nsaidAllergyOwners}`, tone: 'rose', icon: 'alert-circle' });
      whyNote = `${nsaidAllergyOwners} has an NSAID allergy on file — do not give this medicine.`;
      collisionNote = isEveryone
        ? `Safety first (#1): blocked for ${nsaidAllergyOwners}'s NSAID allergy — consider Paracetamol after checking with doctor.`
        : null;
      return { badges, whyNote, swapSuggestion, priorityRank, collisionNote };
    }

    const matchedMed = scopedMeds.find((m) => {
      const first = m.name.toLowerCase().split(/\s+/)[0];
      return first.length >= 3 && lower.includes(first);
    });
    if (matchedMed) {
      priorityRank = 2;
      const owner = ctx.familyMembers.find((m) => m.id === matchedMed.memberId);
      badges.push({
        label: `Active Rx${owner ? ` · ${owner.callName}` : ''}`,
        tone: 'teal',
        icon: 'medkit',
      });
      whyNote = `${matchedMed.sourceDoctor || 'Prescribed'} · ${matchedMed.timing} (${matchedMed.condition})`;
    }

    const generic = ctx.genericAlts.find((g) => {
      const first = g.brandedName.toLowerCase().split(/\s+/)[0];
      return first.length >= 3 && lower.includes(first);
    });
    if (generic) {
      badges.push({ label: 'Exact-salt option', tone: 'emerald', icon: 'sparkles' });
      swapSuggestion = {
        kind: 'exact_salt_doctor',
        tone: 'teal',
        label: 'Cheaper same-salt option · Ask doctor',
        targetName: generic.genericName,
        filterLabel: `Exact salt: ${generic.saltComposition}`,
        reason: `Never auto-swapped. Confirm with your doctor on WhatsApp before switching from ${generic.brandedName}.`,
        genericAlt: generic,
      };
    }

    if ((lower.includes('dolo') || lower.includes('paracetamol')) && nsaidAllergyOwners) {
      priorityRank = 1;
      badges.push({ label: 'NSAID-safe', tone: 'emerald', icon: 'checkmark-circle' });
      if (isEveryone) {
        collisionNote = `Safety first (#1): matches ${nsaidAllergyOwners}'s "Avoid NSAIDs" allergy for a shared household pack.`;
      }
    }

    if (lower.includes('shelcal') && hasVitD) {
      priorityRank = priorityRank ?? 2;
      badges.push({ label: 'Bone / Vit D match', tone: 'teal', icon: 'medkit' });
    }

    return { badges, whyNote, swapSuggestion, priorityRank, collisionNote };
  }

  // Grocery care-fit evaluation (zero invented prices!)
  if (lower.includes('spinach') || lower.includes('palak')) {
    if (hasLowIron) {
      priorityRank = 2;
      badges.push({ label: 'Low Iron match', tone: 'emerald', icon: 'checkmark-circle' });
      whyNote = 'Recommended from lab history (Low Iron) — rich in natural iron & folate.';
    }
    if (hasBp) badges.push({ label: 'BP-friendly', tone: 'emerald', icon: 'checkmark-circle' });
    if (hasDiabetes) badges.push({ label: 'Low GI', tone: 'emerald', icon: 'leaf-outline' });
  } else if (lower.includes('flax') || lower.includes('alsi')) {
    if (hasLowIron || hasBp || hasDiabetes) {
      priorityRank = 2;
      badges.push({ label: 'Heart & Low GI', tone: 'emerald', icon: 'checkmark-circle' });
      whyNote = 'Supports BP, sugar control & iron absorption goals.';
    }
  } else if (lower.includes('oats') && (lower.includes('biscuit') || lower.includes('cookie'))) {
    badges.push({ label: 'Lighter snack', tone: 'emerald', icon: 'checkmark-circle' });
    whyNote = 'Lower sodium and higher fiber than regular salted snacks.';
  } else if (lower.includes('oats')) {
    if (hasDiabetes || hasBp) {
      priorityRank = 2;
      badges.push({ label: 'High-fiber · Low GI', tone: 'emerald', icon: 'checkmark-circle' });
      whyNote = 'Steady glucose & cholesterol-friendly breakfast choice.';
    }
  } else if (lower.includes('almond') && (lower.includes('yogurt') || lower.includes('curd'))) {
    badges.push({ label: 'No Curd safe', tone: 'emerald', icon: 'checkmark-circle' });
    whyNote = 'Dairy-free, unsweetened probiotic option matching your No Curd rule.';
  } else if (lower.includes('dahi') || lower.includes('curd')) {
    if (isRuleOn('no_curd')) {
      priorityRank = 3;
      badges.push({ label: 'No Curd flag', tone: 'amber', icon: 'warning' });
      whyNote = 'Your family has the "No Curd" preference switched on.';
      if (hasDiabetes || hasBp) {
        collisionNote = `Rule #3 wins: "No Curd" overrides the "Plain, no sugar" tip (${[bpOwners, diabOwners].filter(Boolean).join(', ') || 'family care'}) — dairy-free keeps everyone safe.`;
      }
      swapSuggestion = {
        kind: 'health_swap',
        tone: 'amber',
        label: 'Swap → Almond Yogurt',
        targetName: 'Unsweetened Almond Yogurt',
        searchQuery: 'unsweetened almond yogurt',
        filterLabel: 'No Curd preference',
        reason: 'Dairy-free, probiotic alternative that respects your No Curd rule.',
      };
    } else if (hasDiabetes || hasBp) {
      priorityRank = 4;
      badges.push({ label: 'Plain, no sugar', tone: 'sky', icon: 'bulb-outline' });
      whyNote = 'Choose plain, low-fat curd with no added sugar for BP & sugar care.';
      if (isEveryone) {
        collisionNote = `For Everyone: applied ${[bpOwners, diabOwners].filter(Boolean).join(' & ') || 'household'} care tip over regular sweetened curd.`;
      }
    }
  } else if (lower.includes('gluten-free') && lower.includes('atta')) {
    badges.push({ label: 'Gluten-free match', tone: 'emerald', icon: 'checkmark-circle' });
    whyNote = 'Jowar, bajra & ragi blend — matches your Gluten-Free rule.';
  } else if (lower.includes('khapli') || lower.includes('multigrain')) {
    badges.push({ label: 'Lower-GI choice', tone: 'emerald', icon: 'checkmark-circle' });
    whyNote = 'Higher fiber flour for gentler post-meal blood sugar response.';
  } else if (lower.includes('atta') || lower.includes('wheat')) {
    if (isRuleOn('gluten_free')) {
      priorityRank = 3;
      badges.push({ label: 'Gluten warning', tone: 'amber', icon: 'warning' });
      whyNote = 'Regular wheat contains gluten (Gluten-Free rule is active).';
      if (hasDiabetes) {
        collisionNote = `Rule #3 wins: Gluten-Free overrides regular wheat & ${diabOwners || 'Diabetes'} fiber tip (Khapli still has gluten) — choose 0% wheat for everyone.`;
      }
      swapSuggestion = {
        kind: 'health_swap',
        tone: 'amber',
        label: 'Swap → Gluten-Free Atta',
        targetName: 'Multigrain Gluten-Free Atta',
        searchQuery: 'gluten free multigrain atta',
        filterLabel: 'Gluten-Free preference',
        reason: 'Jowar, bajra & ragi blend (0% wheat) — higher fiber & easier on blood sugar.',
      };
    } else if (hasDiabetes) {
      priorityRank = 2;
      badges.push({ label: 'Better-for-sugar tip', tone: 'sky', icon: 'bulb-outline' });
      whyNote = 'Multigrain / khapli atta has more fiber and slows post-meal sugar spikes vs regular wheat flour.';
      if (isEveryone) {
        collisionNote = `For Everyone: prioritized ${diabOwners || 'Diabetes'} blood-sugar care (#2) over regular wheat.`;
      }
      swapSuggestion = {
        kind: 'health_swap',
        tone: 'sky',
        label: 'Swap → Khapli / Multigrain Atta',
        targetName: 'Khapli / Multigrain Atta',
        searchQuery: 'multigrain khapli atta',
        filterLabel: 'Blood sugar care',
        reason: 'Higher fiber and lower glycemic impact for mild diabetes management.',
      };
    }
  } else if (lower.includes('salt') && !lower.includes('lite') && !lower.includes('low')) {
    if (hasBp) {
      priorityRank = 2;
      badges.push({ label: 'High sodium', tone: 'amber', icon: 'warning' });
      whyNote = 'Low-sodium salt is safer when managing BP / Hypertension.';
      if (isEveryone) {
        collisionNote = `For Everyone: prioritized ${bpOwners || 'BP / Low Sodium'} care (#2) over regular table salt.`;
      }
      swapSuggestion = {
        kind: 'health_swap',
        tone: 'amber',
        label: 'Swap → Tata Salt Lite',
        targetName: 'Tata Salt Lite Low Sodium Salt',
        searchQuery: 'tata salt lite low sodium',
        filterLabel: 'BP / Hypertension',
        reason: '~15% lower sodium than regular iodised salt.',
      };
    }
  } else if (lower.includes('salt lite') || lower.includes('low sodium')) {
    badges.push({ label: 'BP-friendly', tone: 'emerald', icon: 'checkmark-circle' });
    whyNote = 'Lower sodium choice aligned with BP management.';
  } else if (lower.includes('biscuit') || lower.includes('namkeen') || lower.includes('salted')) {
    if (hasBp || hasDiabetes) {
      priorityRank = 2;
      badges.push({ label: 'Sodium / carb check', tone: 'amber', icon: 'warning' });
      whyNote = 'Packaged savoury snacks are typically high in sodium & refined flour.';
      if (isEveryone) {
        collisionNote = `For Everyone: prioritized ${[bpOwners, diabOwners].filter(Boolean).join(' & ') || 'household health'} care (#2) over regular salty snacks.`;
      }
      swapSuggestion = {
        kind: 'health_swap',
        tone: 'amber',
        label: 'Swap → Low-Sodium Oats Biscuits',
        targetName: 'Low-Sodium Oats Biscuits',
        searchQuery: 'low sodium oats biscuits',
        filterLabel: hasBp ? 'BP / Low Sodium' : 'Mild Diabetes',
        reason: 'Lower salt & refined maida for safer evening tea snacking.',
      };
    }
  }

  return { badges, whyNote, swapSuggestion, priorityRank, collisionNote };
}
