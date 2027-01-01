import { INFORMATION_ONLY_DISCLAIMER } from './types';

export interface ActiveMedSummary {
  id: string;
  name: string;
  dosage?: string;
  timing?: string;
}

export interface PillSaltCatalogEntry {
  salt: string;
  aliases: string[];
  classLabel: string;
  commonStrengthsMg: string[];
  typicalPackPriceInr?: number;
  infoNote?: string;
}

/**
 * Informational salt & active-ingredient lookup for chronic + OTC combo strips.
 * Strictly reference data — does NOT claim counterfeit verification or clinical clearance.
 */
export const KNOWN_SALT_CATALOG: PillSaltCatalogEntry[] = [
  {
    salt: 'Telmisartan',
    aliases: ['telma', 'telsar', 'telmikind', 'telvas', 'cresar', 'tazloc', 'sartel'],
    classLabel: 'Blood Pressure (ARB)',
    commonStrengthsMg: ['20', '40', '80'],
    typicalPackPriceInr: 185,
  },
  {
    salt: 'Telmisartan + Hydrochlorothiazide',
    aliases: ['telma h', 'telsar h', 'cresar h', 'telmikind h'],
    classLabel: 'BP Combination (ARB + Diuretic)',
    commonStrengthsMg: ['40', '80'],
    infoNote: 'Combo strip with diuretic ("H") — verify exact suffix against prescription.',
  },
  {
    salt: 'Telmisartan + Amlodipine',
    aliases: ['telma am', 'telsar a', 'cresar am', 'telmikind am'],
    classLabel: 'BP Combination (ARB + CCB)',
    commonStrengthsMg: ['40', '80'],
    infoNote: 'Dual-salt BP combo ("AM/A") — confirm whether single salt or combo was prescribed.',
  },
  {
    salt: 'Metformin',
    aliases: ['glycomet', 'glucophage', 'obimet', 'okamet', 'melmet'],
    classLabel: 'Blood Sugar (Metformin)',
    commonStrengthsMg: ['500', '850', '1000'],
    typicalPackPriceInr: 45,
  },
  {
    salt: 'Glimepiride + Metformin',
    aliases: ['amaryl m', 'glimy m', 'glycomet gp', 'gemer', 'glimestar m', 'azure m'],
    classLabel: 'Blood Sugar Combo',
    commonStrengthsMg: ['1', '2', '500', '1000'],
    infoNote: 'Contains two diabetes medicines together — check tablet strength carefully.',
  },
  {
    salt: 'Sitagliptin + Metformin',
    aliases: ['janumet', 'istamet', 'zita met'],
    classLabel: 'Blood Sugar Combo (DPP4 + Metformin)',
    commonStrengthsMg: ['50', '500', '1000'],
  },
  {
    salt: 'Atorvastatin',
    aliases: ['atorva', 'lipitor', 'tonact', 'atocor', 'storvas', 'atorlip'],
    classLabel: 'Cholesterol (Statin)',
    commonStrengthsMg: ['10', '20', '40'],
    typicalPackPriceInr: 95,
  },
  {
    salt: 'Rosuvastatin',
    aliases: ['rosuvas', 'rozavel', 'rosulip', 'crestore', 'novastat'],
    classLabel: 'Cholesterol (Statin)',
    commonStrengthsMg: ['5', '10', '20'],
    typicalPackPriceInr: 145,
  },
  {
    salt: 'Amlodipine',
    aliases: ['amlogard', 'amlong', 'stamlo', 'amlokind', 'amdepin'],
    classLabel: 'Blood Pressure (CCB)',
    commonStrengthsMg: ['2.5', '5', '10'],
    typicalPackPriceInr: 35,
  },
  {
    salt: 'Aspirin (Low Dose)',
    aliases: ['ecosprin', 'loprin', 'delisprin'],
    classLabel: 'Cardiac Antiplatelet',
    commonStrengthsMg: ['75', '150'],
    typicalPackPriceInr: 10,
  },
  {
    salt: 'Clopidogrel',
    aliases: ['clopilet', 'plavix', 'deplatt', 'clopivas'],
    classLabel: 'Cardiac Antiplatelet',
    commonStrengthsMg: ['75'],
    typicalPackPriceInr: 75,
  },
  {
    salt: 'Levothyroxine',
    aliases: ['thyronorm', 'eltroxin', 'thyrox', 'lethrox'],
    classLabel: 'Thyroid Hormone (mcg)',
    commonStrengthsMg: ['12.5', '25', '50', '75', '100', '125'],
    typicalPackPriceInr: 110,
  },
  {
    salt: 'Pantoprazole',
    aliases: ['pan 40', 'pantocid', 'pantop', 'pan d', 'pantocid dsr'],
    classLabel: 'Acidity / Gastric (PPI)',
    commonStrengthsMg: ['40'],
    typicalPackPriceInr: 120,
    infoNote: 'Watch for suffix "D/DSR" (adds Domperidone) vs plain Pantoprazole 40.',
  },
  {
    salt: 'Paracetamol',
    aliases: ['dolo', 'crocin', 'calpol', 'p 650', 'pacimol'],
    classLabel: 'Fever / Pain Relief',
    commonStrengthsMg: ['500', '650'],
    typicalPackPriceInr: 32,
  },
  {
    salt: 'Paracetamol + Phenylephrine + Chlorpheniramine',
    aliases: ['coldact', 'sinarest', 'dolo cold', 'vicks action 500', 'wikoryl', 'cheston cold', 'decold'],
    classLabel: 'Multi-Salt Cold/Flu (Decongestant Combo)',
    commonStrengthsMg: ['500'],
    infoNote: 'Multi-ingredient cold strip with decongestant — check BP suitability with a pharmacist.',
  },
  {
    salt: 'Ibuprofen + Paracetamol',
    aliases: ['combiflam', 'brufen', 'ibugesic plus', 'flexon'],
    classLabel: 'Painkiller (NSAID Combo)',
    commonStrengthsMg: ['400', '325'],
    infoNote: 'Contains an NSAID painkiller — verify stomach/BP/kidney suitability with doctor.',
  },
  {
    salt: 'Azithromycin',
    aliases: ['azithral', 'azee', 'zady', 'aziwok'],
    classLabel: 'Antibiotic',
    commonStrengthsMg: ['250', '500'],
  },
  {
    salt: 'Calcium + Vitamin D3',
    aliases: ['shelcal', 'cipcal', 'calcimax', 'gemcal', 'shelcal xt'],
    classLabel: 'Bone & Vitamin D',
    commonStrengthsMg: ['500'],
    typicalPackPriceInr: 132,
  },
  {
    salt: 'Vitamin B12 / Methylcobalamin',
    aliases: ['neurobion', 'methycobal', 'nurokind', 'meco'],
    classLabel: 'Nerve / B-Vitamin Supplement',
    commonStrengthsMg: ['500', '1500'],
  },
];

export type PillCheckVerdict =
  | 'exact_match'
  | 'same_salt_duplicate_risk'
  | 'strength_mismatch'
  | 'new_or_unknown';

export interface PillCheckResult {
  verdict: PillCheckVerdict;
  headline: string;
  explanation: string;
  detectedSalt: string | null;
  detectedStrength: string | null;
  matchedActiveMed: ActiveMedSummary | null;
  priceCheck: {
    observedPriceInr: number | null;
    baselinePriceInr: number | null;
    diffPct: number | null;
    notice: string | null;
  };
  safetyNote: string;
  disclaimer: string;
}

function extractStrength(text: string): string | null {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(?:mg|mcg)\b/i);
  if (m) return m[1];
  const bare = text.match(/\b(12\.5|25|40|50|75|80|100|125|500|650|850|1000)\b/);
  return bare ? bare[1] : null;
}

function extractPrice(text: string): number | null {
  const m =
    text.match(/(?:₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)/i) ||
    text.match(/mrp[:\s]*(\d+(?:\.\d+)?)/i);
  return m ? Math.round(Number(m[1])) : null;
}

function identifySalt(text: string): PillSaltCatalogEntry | null {
  const lower = text.toLowerCase();
  // Prefer longest/more specific alias match (e.g. "telma h" / "dolo cold" before "telma" / "dolo")
  const scored: Array<{ entry: PillSaltCatalogEntry; matchLen: number }> = [];
  for (const entry of KNOWN_SALT_CATALOG) {
    const saltToken = entry.salt.toLowerCase();
    if (lower.includes(saltToken)) {
      scored.push({ entry, matchLen: saltToken.length });
      continue;
    }
    for (const a of entry.aliases) {
      if (lower.includes(a)) {
        scored.push({ entry, matchLen: a.length });
      }
    }
  }
  if (scored.length === 0) return null;
  scored.sort((a, b) => b.matchLen - a.matchLen);
  return scored[0].entry;
}

export function checkPillStripAgainstMeds(
  inputText: string,
  activeMeds: ActiveMedSummary[],
  baselinePricesByMedId: Record<string, number> = {}
): PillCheckResult {
  const trimmed = inputText.trim();
  const detectedEntry = identifySalt(trimmed);
  const detectedStrength = extractStrength(trimmed);
  const observedPrice = extractPrice(trimmed);

  let matchedMed: ActiveMedSummary | null = null;
  let sameBrand = false;

  if (detectedEntry) {
    for (const med of activeMeds) {
      const medEntry = identifySalt(`${med.name} ${med.dosage || ''}`);
      if (
        medEntry &&
        (medEntry.salt === detectedEntry.salt ||
          detectedEntry.salt.startsWith(medEntry.salt) ||
          medEntry.salt.startsWith(detectedEntry.salt))
      ) {
        matchedMed = med;
        const inputFirst = trimmed.toLowerCase().split(/\s+/)[0];
        sameBrand = med.name.toLowerCase().includes(inputFirst) && inputFirst.length >= 3;
        break;
      }
    }
  }

  const baselinePrice =
    (matchedMed &&
      (baselinePricesByMedId[matchedMed.id] ??
        baselinePricesByMedId[matchedMed.name.toLowerCase()])) ||
    detectedEntry?.typicalPackPriceInr ||
    null;

  let diffPct: number | null = null;
  let priceNotice: string | null = null;
  if (observedPrice !== null && baselinePrice !== null && baselinePrice > 0) {
    diffPct = Math.round(((observedPrice - baselinePrice) / baselinePrice) * 100);
    if (diffPct >= 25) {
      priceNotice = `This bill/strip shows ₹${observedPrice}, which is ~${diffPct}% above their usual ₹${baselinePrice}. Check pack size or ask the pharmacy why the price jumped.`;
    } else if (diffPct <= -20) {
      priceNotice = `₹${observedPrice} is lower than the usual ₹${baselinePrice} — often due to a smaller strip size (e.g., 10 tabs vs 30 tabs). Check tablet count on the strip.`;
    } else {
      priceNotice = `Price ₹${observedPrice} looks close to the usual ₹${baselinePrice}.`;
    }
  }

  const baseNote = [
    detectedEntry?.infoNote || '',
    'Strictly informational salt & label reference only — not authenticity verification or medical advice. Keep strip packaging and confirm with your doctor or pharmacist if unsure.',
  ]
    .filter(Boolean)
    .join(' ');

  if (!matchedMed) {
    return {
      verdict: 'new_or_unknown',
      headline: detectedEntry
        ? `${detectedEntry.salt} detected — not in saved daily schedule`
        : 'Not matched against saved active medicines',
      explanation: detectedEntry
        ? `This appears to contain ${detectedEntry.salt} (${detectedEntry.classLabel}), which is not listed on the active schedule. Could be a new prescription or an extra strip — ask your doctor before starting.`
        : 'Could not read a known medicine name clearly. Share a clearer strip photo or add the salt name from the back of the strip.',
      detectedSalt: detectedEntry?.salt || null,
      detectedStrength,
      matchedActiveMed: null,
      priceCheck: {
        observedPriceInr: observedPrice,
        baselinePriceInr: baselinePrice,
        diffPct,
        notice: priceNotice,
      },
      safetyNote: baseNote,
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    };
  }

  const medStrength = extractStrength(`${matchedMed.name} ${matchedMed.dosage || ''}`);
  if (medStrength && detectedStrength && medStrength !== detectedStrength) {
    return {
      verdict: 'strength_mismatch',
      headline: `Different strength (${detectedStrength} vs ${medStrength}) — pause and check`,
      explanation: `Saved prescription lists ${matchedMed.name} (${medStrength}), while this strip reads ${detectedStrength}. Confirm with the prescribing doctor before taking.`,
      detectedSalt: detectedEntry?.salt || null,
      detectedStrength,
      matchedActiveMed: matchedMed,
      priceCheck: {
        observedPriceInr: observedPrice,
        baselinePriceInr: baselinePrice,
        diffPct,
        notice: priceNotice,
      },
      safetyNote: baseNote,
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    };
  }

  if (!sameBrand) {
    return {
      verdict: 'same_salt_duplicate_risk',
      headline: `Same salt (${detectedEntry?.salt}) as ${matchedMed.name} — do not take both together`,
      explanation: `Pharmacies sometimes substitute brands with identical active ingredient (${detectedEntry?.salt}). Taking both ${matchedMed.name} and this strip would double the dose — confirm which single strip to keep using.`,
      detectedSalt: detectedEntry?.salt || null,
      detectedStrength,
      matchedActiveMed: matchedMed,
      priceCheck: {
        observedPriceInr: observedPrice,
        baselinePriceInr: baselinePrice,
        diffPct,
        notice: priceNotice,
      },
      safetyNote: baseNote,
      disclaimer: INFORMATION_ONLY_DISCLAIMER,
    };
  }

  return {
    verdict: 'exact_match',
    headline: `Matches saved schedule: ${matchedMed.name}`,
    explanation: `Brand, salt (${detectedEntry?.salt}), and strength${detectedStrength ? ` (${detectedStrength})` : ''} align with the active medicine entry.`,
    detectedSalt: detectedEntry?.salt || null,
    detectedStrength,
    matchedActiveMed: matchedMed,
    priceCheck: {
      observedPriceInr: observedPrice,
      baselinePriceInr: baselinePrice,
      diffPct,
      notice: priceNotice,
    },
    safetyNote: baseNote,
    disclaimer: INFORMATION_ONLY_DISCLAIMER,
  };
}

export function buildPillCheckReplyText(params: {
  result: PillCheckResult;
  memberCallName: string;
  language?: string;
  appName?: string;
}): string {
  const { result, memberCallName, language = 'English', appName = 'Care App' } = params;
  const isHinglish = /hinglish|hindi/i.test(language);
  const prefix = isHinglish
    ? `${appName} jaankari (${memberCallName} ke liye — medical advice nahi):`
    : `${appName} info check for ${memberCallName} (for information only, not medical advice):`;

  const actionLine =
    result.verdict === 'same_salt_duplicate_risk'
      ? isHinglish
        ? 'Dono goli saath mat lijiyega — pehle doctor ya pharmacist se confirm karein.'
        : 'Please do not take both together — confirm with your doctor or pharmacist first.'
      : result.verdict === 'strength_mismatch'
      ? isHinglish
        ? 'Power (mg) alag lag raha hai — lene se pehle doctor se poochh lein.'
        : 'The strength looks different — please confirm with your doctor before taking it.'
      : isHinglish
      ? 'Koi bhi badlaav doctor ya pharmacist se confirm karein.'
      : 'Please confirm with your doctor or pharmacist if unsure.';

  return [
    prefix,
    result.headline,
    result.explanation,
    result.priceCheck.notice || '',
    actionLine,
  ]
    .filter(Boolean)
    .join('\n');
}
