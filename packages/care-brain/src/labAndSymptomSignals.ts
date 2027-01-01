import {
  INFORMATION_ONLY_DISCLAIMER,
  type CareGuardrailInput,
  type CareMedicalRecordInput,
  type CareMedicineInput,
  type CareSymptomInput,
  type CartContextReminder,
  type LabMarkerSignal,
} from './types';

/**
 * Extracts structured lab marker signals deterministically from saved Lab Reports,
 * conditions, and pantry guardrails without making diagnostic claims.
 */
export function extractLabMarkerSignals(input: {
  records?: CareMedicalRecordInput[];
  guardrails?: CareGuardrailInput[];
  members?: Array<{ id: string; conditions?: string }>;
}): LabMarkerSignal[] {
  const signals: LabMarkerSignal[] = [];
  const seenKey = new Set<string>();

  const pushSignal = (sig: LabMarkerSignal) => {
    const dedupKey = `${sig.memberId}::${sig.markerKey}`;
    if (seenKey.has(dedupKey)) return;
    seenKey.add(dedupKey);
    signals.push(sig);
  };

  for (const r of input.records || []) {
    if (r.status && r.status !== 'active') continue;
    const text = `${r.title} ${r.specialty || ''} ${r.overrideNote || ''} ${r.summary || ''}`.toLowerCase();
    if (!text.trim()) continue;

    const hba1cMatch = text.match(/hba1c[^\d]*(\d+(?:\.\d+)?)/i);
    if (text.includes('hba1c') || text.includes('glucose') || (r.category === 'Lab Report' && text.includes('diabet'))) {
      pushSignal({
        id: `lab-hba1c-${r.memberId}`,
        memberId: r.memberId,
        markerKey: 'hba1c',
        label: hba1cMatch ? `HbA1c ${hba1cMatch[1]}% noted` : 'HbA1c report noted',
        sourceTitle: r.title,
        sourceDate: r.date,
        numericValue: hba1cMatch ? Number(hba1cMatch[1]) : null,
        unit: '%',
        flaggedHighOrLow: hba1cMatch && Number(hba1cMatch[1]) >= 6.5 ? 'high' : 'watch',
        infoNote: 'Recent blood sugar / HbA1c record saved — highlights sugar & refined-carb label notes.',
      });
    }

    if (text.includes('lipid') || text.includes('cholesterol') || text.includes('ldl')) {
      pushSignal({
        id: `lab-ldl-${r.memberId}`,
        memberId: r.memberId,
        markerKey: 'ldl_lipid',
        label: 'Lipid / Cholesterol report noted',
        sourceTitle: r.title,
        sourceDate: r.date,
        flaggedHighOrLow: 'watch',
        infoNote: 'Lipid report noted — surfaces oil/fat and refined snack comparison info.',
      });
    }

    const kMatch = text.match(/(?:potassium|k\+)[^\d]*(\d+(?:\.\d+)?)/i);
    if (text.includes('potassium') || text.includes('hyperkalemia') || (kMatch && Number(kMatch[1]) >= 5.0)) {
      pushSignal({
        id: `lab-k-${r.memberId}`,
        memberId: r.memberId,
        markerKey: 'potassium',
        label: kMatch ? `Serum K+ ${kMatch[1]} noted` : 'Potassium lab note',
        sourceTitle: r.title,
        sourceDate: r.date,
        numericValue: kMatch ? Number(kMatch[1]) : null,
        unit: 'mEq/L',
        flaggedHighOrLow: 'high',
        infoNote: 'Potassium lab note found — highlights high-potassium produce & low-sodium salt labels.',
      });
    }

    const egfrMatch = text.match(/egfr[^\d]*(\d+(?:\.\d+)?)/i);
    if (text.includes('egfr') || text.includes('creatinine') || text.includes('kidney') || text.includes('renal')) {
      pushSignal({
        id: `lab-egfr-${r.memberId}`,
        memberId: r.memberId,
        markerKey: 'egfr',
        label: egfrMatch ? `eGFR ${egfrMatch[1]} noted` : 'Kidney function lab noted',
        sourceTitle: r.title,
        sourceDate: r.date,
        numericValue: egfrMatch ? Number(egfrMatch[1]) : null,
        flaggedHighOrLow: egfrMatch && Number(egfrMatch[1]) < 60 ? 'low' : 'watch',
        infoNote: 'Kidney marker record noted — highlights NSAID painkillers and potassium label notes.',
      });
    }

    if (text.includes('ferritin') || text.includes('low iron') || text.includes('hemoglobin') || text.includes('anemia')) {
      pushSignal({
        id: `lab-iron-${r.memberId}`,
        memberId: r.memberId,
        markerKey: 'ferritin_iron',
        label: 'Low Iron / Ferritin noted',
        sourceTitle: r.title,
        sourceDate: r.date,
        flaggedHighOrLow: 'low',
        infoNote: 'Iron/ferritin record noted — highlights iron-rich greens & Vitamin C food pairings.',
      });
    }

    if (text.includes('tsh') || text.includes('thyroid')) {
      pushSignal({
        id: `lab-tsh-${r.memberId}`,
        memberId: r.memberId,
        markerKey: 'tsh_thyroid',
        label: 'Thyroid / TSH lab noted',
        sourceTitle: r.title,
        sourceDate: r.date,
        flaggedHighOrLow: 'watch',
        infoNote: 'Thyroid report noted — reminds to separate antacids/calcium from thyroid dose timing.',
      });
    }
  }

  for (const g of input.guardrails || []) {
    if (g.dismissed) continue;
    const text = `${g.labFinding} ${g.message}`.toLowerCase();
    if (text.includes('iron') || text.includes('ferritin')) {
      pushSignal({
        id: `lab-guard-iron-${g.memberId}`,
        memberId: g.memberId,
        markerKey: 'ferritin_iron',
        label: g.labFinding,
        sourceTitle: 'Saved Pantry Reference',
        sourceDate: g.sourceLabDate || '',
        flaggedHighOrLow: 'low',
        infoNote: g.message,
      });
    }
    if (text.includes('potassium') || text.includes('egfr')) {
      pushSignal({
        id: `lab-guard-k-${g.memberId}`,
        memberId: g.memberId,
        markerKey: 'potassium',
        label: g.labFinding,
        sourceTitle: 'Saved Pantry Reference',
        sourceDate: g.sourceLabDate || '',
        flaggedHighOrLow: 'high',
        infoNote: g.message,
      });
    }
  }

  for (const m of input.members || []) {
    const cond = (m.conditions || '').toLowerCase();
    const hba1c = cond.match(/hba1c[^\d]*(\d+(?:\.\d+)?)/i);
    if (hba1c) {
      pushSignal({
        id: `lab-cond-hba1c-${m.id}`,
        memberId: m.id,
        markerKey: 'hba1c',
        label: `HbA1c ${hba1c[1]}% in profile`,
        sourceTitle: 'Member Profile',
        sourceDate: '',
        numericValue: Number(hba1c[1]),
        unit: '%',
        flaggedHighOrLow: Number(hba1c[1]) >= 6.5 ? 'high' : 'watch',
        infoNote: 'Profile notes HbA1c — surfaces sugar & high-GI label reminders.',
      });
    }
  }

  return signals;
}

/**
 * Surfaces calm, non-diagnostic household reminders combining recent WhatsApp
 * symptoms & saved lab signals alongside current basket items.
 */
export function buildCartContextReminders(input: {
  symptoms?: CareSymptomInput[];
  labMarkers?: LabMarkerSignal[];
  medicines: CareMedicineInput[];
  memberIdsInScope: Set<string>;
  cartItemNames: string[];
}): CartContextReminder[] {
  const reminders: CartContextReminder[] = [];
  const seenIds = new Set<string>();
  const pushReminder = (rem: CartContextReminder) => {
    if (seenIds.has(rem.id)) return;
    seenIds.add(rem.id);
    reminders.push(rem);
  };
  const joinedItems = input.cartItemNames.join(' | ').toLowerCase();

  // 1. Symptom clustering per member (e.g., repeated morning dizziness alongside BP meds)
  const symptomGroups = new Map<string, CareSymptomInput[]>();
  for (const sym of input.symptoms || []) {
    if (!input.memberIdsInScope.has(sym.memberId)) continue;
    const key = `${sym.memberId}::${sym.symptomTag.toLowerCase()}`;
    const arr = symptomGroups.get(key) || [];
    arr.push(sym);
    symptomGroups.set(key, arr);
  }

  for (const [, entries] of symptomGroups.entries()) {
    const latest = entries[0];
    const tagLower = latest.symptomTag.toLowerCase();
    const memberMeds = input.medicines.filter((m) => m.memberId === latest.memberId);
    const hasBpMed = memberMeds.some((m) =>
      /telma|telmisartan|amlodipine|bp|hypertens/i.test(`${m.name} ${m.condition || ''}`)
    );
    const bpInCart = /telma|telmisartan|amlodipine|bp/i.test(joinedItems);

    if ((tagLower.includes('dizz') || tagLower.includes('chakkar')) && (entries.length >= 2 || bpInCart || hasBpMed)) {
      const bpDoc = memberMeds.find((m) => /telma|bp/i.test(`${m.name} ${m.condition || ''}`))?.sourceDoctor;
      pushReminder({
        id: `ctx-sym-${latest.memberId}-dizziness`,
        tone: 'amber',
        memberId: latest.memberId,
        memberName: latest.memberCallName,
        badgeLabel: `${entries.length} dizziness logs`,
        title: `${latest.memberCallName} logged "${latest.symptomTag}" ${entries.length} time${entries.length === 1 ? '' : 's'} recently`,
        detail: bpDoc
          ? `Share these WhatsApp notes with ${bpDoc} during your next review${bpInCart ? ' alongside the BP refill' : ''}.`
          : `Mention these symptom notes at the next doctor visit${bpInCart ? ' when discussing BP refills' : ''}.`,
        disclaimer: INFORMATION_ONLY_DISCLAIMER,
      });
    } else if (latest.severity === 'urgent' || entries.length >= 3) {
      pushReminder({
        id: `ctx-sym-${latest.memberId}-${latest.symptomTag.replace(/\s+/g, '_')}`,
        tone: 'sky',
        memberId: latest.memberId,
        memberName: latest.memberCallName,
        badgeLabel: `${entries.length}x ${latest.symptomTag}`,
        title: `${latest.memberCallName} logged "${latest.symptomTag}" (${entries.length}x)`,
        detail: 'Saved automatically from WhatsApp so your family remembers to share this at the clinic visit.',
        disclaimer: INFORMATION_ONLY_DISCLAIMER,
      });
    }
  }

  // 2. Lab marker companion hints (information only)
  for (const lab of input.labMarkers || []) {
    if (!input.memberIdsInScope.has(lab.memberId)) continue;
    if (lab.markerKey === 'ferritin_iron' && /spinach|palak|methi|beetroot|pomegranate|iron/i.test(joinedItems)) {
      pushReminder({
        id: `ctx-lab-iron-${lab.memberId}`,
        tone: 'emerald',
        memberId: lab.memberId,
        memberName: 'Household',
        badgeLabel: 'Lab reference · Iron pairing',
        title: 'Plant-iron greens in basket alongside Iron/Ferritin note',
        detail: 'Many families pair Vitamin C foods (lemon or amla) with leafy greens at meals for better absorption.',
        disclaimer: INFORMATION_ONLY_DISCLAIMER,
      });
    }
    if ((lab.markerKey === 'potassium' || lab.markerKey === 'egfr') && /salt lite|coconut water|nariyal|banana/i.test(joinedItems)) {
      pushReminder({
        id: `ctx-lab-${lab.markerKey}-${lab.memberId}`,
        tone: 'amber',
        memberId: lab.memberId,
        memberName: 'Lab note',
        badgeLabel: `Lab note · ${lab.label}`,
        title: `${lab.label} + potassium-containing item in basket`,
        detail: 'Check nutrition/potassium content on the pack and confirm suitability with your doctor.',
        disclaimer: INFORMATION_ONLY_DISCLAIMER,
      });
    }
  }

  return reminders;
}
