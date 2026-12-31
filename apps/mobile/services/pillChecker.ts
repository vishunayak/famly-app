/**
 * Pure, parent-safe Pill Strip & Pharmacy Bill Checker.
 * Helps families spot same-salt different-brand duplicate strips, strength differences,
 * and unusual pharmacy unit-price jumps. Never claims counterfeit detection or clinical clearance.
 */

export interface ActiveMedRef {
  id: string;
  name: string;
  dosage: string;
  timing?: string;
  expectedUnitPriceInr?: number | null;
}

export interface PillSaltEntry {
  saltKey: string;
  displaySalt: string;
  knownBrands: RegExp;
  defaultUnit?: string;
}

const KNOWN_SALT_CATALOG: PillSaltEntry[] = [
  {
    saltKey: 'telmisartan',
    displaySalt: 'Telmisartan',
    knownBrands: /\b(telma|telsar|telpres|telmikind|cresar|telvas|telmisartan)\b/i,
  },
  {
    saltKey: 'aspirin',
    displaySalt: 'Aspirin (Acetylsalicylic Acid)',
    knownBrands: /\b(ecosprin|disprin|aspirin|loprin|delisprin)\b/i,
  },
  {
    saltKey: 'metformin',
    displaySalt: 'Metformin',
    knownBrands: /\b(glycomet|glucophage|cetapin|okamet|metformin)\b/i,
  },
  {
    saltKey: 'atorvastatin',
    displaySalt: 'Atorvastatin',
    knownBrands: /\b(atorva|lipitor|storvas|tonact|atorvastatin)\b/i,
  },
  {
    saltKey: 'amlodipine',
    displaySalt: 'Amlodipine',
    knownBrands: /\b(amlong|amlokind|stamlo|amlovas|amlodipine)\b/i,
  },
  {
    saltKey: 'paracetamol',
    displaySalt: 'Paracetamol',
    knownBrands: /\b(dolo|crocin|calpol|pacimol|paracetamol|acetaminophen)\b/i,
  },
  {
    saltKey: 'levothyroxine',
    displaySalt: 'Levothyroxine',
    knownBrands: /\b(thyronorm|eltroxin|thyrox|levothyroxine)\b/i,
  },
  {
    saltKey: 'calcium_d3',
    displaySalt: 'Calcium + Vitamin D3',
    knownBrands: /\b(shelcal|cipcal|gemcal|calcimax|calcium)\b/i,
  },
];

export type PillCheckVerdict =
  | 'exact_match'
  | 'same_salt_duplicate_risk'
  | 'strength_mismatch'
  | 'no_match_in_list';

export interface PillCheckResult {
  verdict: PillCheckVerdict;
  headline: string;
  explanation: string;
  detectedSalt: string | null;
  detectedStrengthMg: number | null;
  matchedActiveMed: ActiveMedRef | null;
  safetyNote: string;
  priceCheck: {
    billedAmountInr: number | null;
    referencePriceInr: number | null;
    diffPct: number | null;
    notice: string | null;
  };
}

function extractStrengthMg(text: string): number | null {
  const m = text.match(/\b(\d{1,4})\s*(?:mg|mcg|iu)?\b/i);
  if (!m?.[1]) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 && n <= 2000 ? n : null;
}

function detectSalt(text: string): PillSaltEntry | null {
  for (const entry of KNOWN_SALT_CATALOG) {
    if (entry.knownBrands.test(text)) return entry;
  }
  return null;
}

function extractInrAmount(text: string): number | null {
  const m = text.match(/(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
  if (!m?.[1]) return null;
  const n = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 && n < 100000 ? Math.round(n) : null;
}

export function checkPillStripAgainstMeds(
  rawText: string,
  memberMeds: ActiveMedRef[],
  referencePricesInr?: Record<string, number>
): PillCheckResult {
  const clean = (rawText || '').replace(/\s+/g, ' ').trim();
  const safetyNote =
    'Salt/strength helper only — never confirms authenticity or replaces advice. Please check with your doctor or pharmacist before starting or stopping any tablet.';

  const scannedSalt = detectSalt(clean);
  const scannedStrength = extractStrengthMg(clean);
  const billedAmountInr = extractInrAmount(clean);

  if (!scannedSalt) {
    return {
      verdict: 'no_match_in_list',
      headline: 'Not matched to current medicines',
      explanation:
        'Could not match this strip label to a known salt in the current list. Show the photo to your pharmacist or doctor to confirm.',
      detectedSalt: null,
      detectedStrengthMg: scannedStrength,
      matchedActiveMed: null,
      safetyNote,
      priceCheck: {
        billedAmountInr,
        referencePriceInr: null,
        diffPct: null,
        notice: null,
      },
    };
  }

  const matchedMed =
    memberMeds.find((m) => detectSalt(`${m.name} ${m.dosage}`)?.saltKey === scannedSalt.saltKey) ||
    null;

  const refKey = matchedMed?.name.toLowerCase() || '';
  const refPrice =
    (referencePricesInr && matchedMed && (referencePricesInr[matchedMed.id] ?? referencePricesInr[refKey])) ??
    matchedMed?.expectedUnitPriceInr ??
    null;

  let diffPct: number | null = null;
  let priceNotice: string | null = null;
  if (billedAmountInr && refPrice && refPrice > 0) {
    diffPct = Math.round(((billedAmountInr - refPrice) / refPrice) * 100);
    if (diffPct >= 15) {
      priceNotice = `This bill (₹${billedAmountInr}) looks ${diffPct}% higher than the usual cached price (₹${refPrice}). Worth checking pack size or alternate pharmacies.`;
    } else if (diffPct <= -10) {
      priceNotice = `Good price: ₹${billedAmountInr} is ${Math.abs(diffPct)}% lower than usual (₹${refPrice}).`;
    }
  }

  if (!matchedMed) {
    return {
      verdict: 'no_match_in_list',
      headline: `${scannedSalt.displaySalt}${scannedStrength ? ` ${scannedStrength}mg` : ''} — new medicine`,
      explanation: `This contains ${scannedSalt.displaySalt}, which is not on the member's active medicine list yet. Confirm whether it was newly prescribed.`,
      detectedSalt: scannedSalt.displaySalt,
      detectedStrengthMg: scannedStrength,
      matchedActiveMed: null,
      safetyNote,
      priceCheck: { billedAmountInr, referencePriceInr: null, diffPct: null, notice: priceNotice },
    };
  }

  const activeStrength = extractStrengthMg(`${matchedMed.name} ${matchedMed.dosage}`);
  const activeBrandFirst = matchedMed.name.split(/\s+/)[0]?.toLowerCase() || '';
  const sameBrand = activeBrandFirst.length >= 3 && clean.toLowerCase().includes(activeBrandFirst);

  if (scannedStrength && activeStrength && scannedStrength !== activeStrength) {
    return {
      verdict: 'strength_mismatch',
      headline: `Strength differs from ${matchedMed.name}`,
      explanation: `This strip reads ${scannedStrength}mg of ${scannedSalt.displaySalt}, while the saved prescription lists ${activeStrength}mg (${matchedMed.name}). Do not switch doses without checking with the doctor.`,
      detectedSalt: scannedSalt.displaySalt,
      detectedStrengthMg: scannedStrength,
      matchedActiveMed: matchedMed,
      safetyNote,
      priceCheck: { billedAmountInr, referencePriceInr: refPrice, diffPct, notice: priceNotice },
    };
  }

  if (!sameBrand) {
    return {
      verdict: 'same_salt_duplicate_risk',
      headline: `Same salt as ${matchedMed.name} — do not take both`,
      explanation: `Even though the brand name looks different, this strip contains ${scannedSalt.displaySalt}${scannedStrength ? ` ${scannedStrength}mg` : ''} — the same ingredient as ${matchedMed.name}. Taking both together could double the dose.`,
      detectedSalt: scannedSalt.displaySalt,
      detectedStrengthMg: scannedStrength,
      matchedActiveMed: matchedMed,
      safetyNote,
      priceCheck: { billedAmountInr, referencePriceInr: refPrice, diffPct, notice: priceNotice },
    };
  }

  return {
    verdict: 'exact_match',
    headline: `Matches ${matchedMed.name}`,
    explanation: `This strip matches the saved brand and salt (${scannedSalt.displaySalt}${scannedStrength ? ` ${scannedStrength}mg` : ''}) on file.${priceNotice ? ` ${priceNotice}` : ''}`,
    detectedSalt: scannedSalt.displaySalt,
    detectedStrengthMg: scannedStrength,
    matchedActiveMed: matchedMed,
    safetyNote,
    priceCheck: { billedAmountInr, referencePriceInr: refPrice, diffPct, notice: priceNotice },
  };
}

/**
 * Formats a plain, reassuring WhatsApp reply in the member's preferred language style.
 */
export function buildPillCheckReplyText(params: {
  result: PillCheckResult;
  memberCallName: string;
  language?: string;
  appName: string;
}): string {
  const { result, memberCallName, language = 'English', appName } = params;
  const isHinglish = /hindi|hinglish/i.test(language);

  const prefix = isHinglish
    ? `${memberCallName} ke liye ${appName} check:`
    : `${appName} check for ${memberCallName}:`;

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
