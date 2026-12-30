import type { BillActionType, BillCategory } from '@famly/shared';
import { BILL_PROVIDERS, matchProviderByText } from './billProviders';

export interface ParsedBillDraft {
  category: BillCategory;
  providerKey: string | null;
  provider: string;
  title: string;
  idLabel: string;
  consumerNumber: string | null;
  amountInr: number | null;
  dueDate: string | null;
  bookingPhone: string | null;
  officialPortalUrl: string | null;
  actions: BillActionType[];
  confidence: 'high' | 'medium' | 'low';
  extractedFields: string[];
}

export interface BillCategoryMeta {
  key: BillCategory;
  label: string;
  shortTitle: string;
  defaultBookingPhone?: string;
  consumerLabel: string;
  paymentHint: string;
}

export const BILL_CATEGORY_META: Record<BillCategory, BillCategoryMeta> = {
  electricity: {
    key: 'electricity',
    label: 'Electricity',
    shortTitle: 'Electricity Bill',
    consumerLabel: 'Consumer / Account No.',
    paymentHint: 'Copy number and pay on your own PhonePe, GPay, Paytm, or Amazon Pay.',
  },
  gas: {
    key: 'gas',
    label: 'LPG Gas',
    shortTitle: 'LPG Gas Booking',
    defaultBookingPhone: '',
    consumerLabel: 'LPG ID / Consumer No.',
    paymentHint: 'Book via official gas WhatsApp/IVR and pay with your own UPI or COD.',
  },
  broadband: {
    key: 'broadband',
    label: 'Broadband / WiFi',
    shortTitle: 'Broadband Bill',
    consumerLabel: 'Account / Landline ID',
    paymentHint: 'Pay directly via provider app or your own UPI app.',
  },
  mobile: {
    key: 'mobile',
    label: 'Mobile / Phone',
    shortTitle: 'Mobile Bill / Recharge',
    consumerLabel: 'Mobile Number',
    paymentHint: 'Recharge or pay postpaid directly on your own UPI app.',
  },
  water: {
    key: 'water',
    label: 'Water',
    shortTitle: 'Water Bill',
    consumerLabel: 'RR / Consumer No.',
    paymentHint: 'Copy number and pay via your municipal portal or UPI app.',
  },
  society: {
    key: 'society',
    label: 'Society / Maintenance',
    shortTitle: 'Society Maintenance',
    consumerLabel: 'Flat / Unit No.',
    paymentHint: 'Transfer via your own bank/UPI or society app.',
  },
  dth: {
    key: 'dth',
    label: 'DTH / TV',
    shortTitle: 'DTH Recharge',
    consumerLabel: 'Subscriber ID',
    paymentHint: 'Recharge via your own UPI app.',
  },
  other: {
    key: 'other',
    label: 'Other Home Bill',
    shortTitle: 'Home Bill',
    consumerLabel: 'Account / Reference No.',
    paymentHint: 'Pay directly via your own UPI or bank app — never through FamlyNest.',
  },
};

export interface OfficialGasBotPreset {
  provider: string;
  bookingPhone: string;
  whatsappText: string;
}

export const OFFICIAL_LPG_PRESETS: OfficialGasBotPreset[] = BILL_PROVIDERS.filter(
  (p) => p.category === 'gas' && Boolean(p.bookingPhone)
).map((p) => ({
  provider: p.name,
  bookingPhone: p.bookingPhone!,
  whatsappText: p.whatsappText || 'REFILL',
}));

const GENERIC_CATEGORY_PATTERNS: Array<{ pattern: RegExp; category: BillCategory; provider: string }> = [
  { pattern: /\belectric(?:ity)?\b|\bbijli\b|\bpower\s+bill\b/i, category: 'electricity', provider: 'Electricity Board' },
  { pattern: /\blpg\b|\bgas\s*(?:cylinder|booking|bill)\b|\bcylinder\b/i, category: 'gas', provider: 'LPG Gas' },
  { pattern: /\bbroadband\b|\bwifi\b|\bwi-fi\b|\binternet\b/i, category: 'broadband', provider: 'Broadband' },
  { pattern: /\brecharge\b|\bmobile\s*bill\b|\bpostpaid\b/i, category: 'mobile', provider: 'Mobile' },
  { pattern: /\bwater\s*bill\b|\bjal\s*board\b|\bmunicipal\s*water\b/i, category: 'water', provider: 'Water Board' },
  { pattern: /\bmygate\b|\bnobrokerhood\b|\bsociety\b|\bmaintenance\b/i, category: 'society', provider: 'Society Maintenance' },
  { pattern: /\bdish\s*tv\b|\bd2h\b|\bdth\b/i, category: 'dth', provider: 'DTH' },
];

/**
 * Pure parser for utility bill SMS or OCR text extracted from a WhatsApp bill photo.
 * Always produces a draft for mandatory human verification before saving.
 */
export function parseBillTextOrOcr(rawText: string): ParsedBillDraft {
  const clean = (rawText || '').replace(/\s+/g, ' ').trim();

  const matchedProvider = matchProviderByText(clean);
  let category: BillCategory = matchedProvider?.category ?? 'other';
  let providerKey: string | null = matchedProvider?.key ?? null;
  let provider = matchedProvider ? matchedProvider.shortName : 'Home Bill';
  if (matchedProvider?.category === 'gas') {
    provider = matchedProvider.name;
  }

  if (!matchedProvider) {
    for (const rule of GENERIC_CATEGORY_PATTERNS) {
      if (rule.pattern.test(clean)) {
        category = rule.category;
        provider = rule.provider;
        break;
      }
    }
  }

  // Amount: prioritize "Rs. / INR / ₹" patterns near bill/amount/due keywords
  let amountInr: number | null = null;
  const amountMatches = [
    clean.match(/(?:amt|amount|bill\s*of|pay|total|due)[^₹0-9]{0,16}(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i),
    clean.match(/(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i),
  ];
  for (const m of amountMatches) {
    if (!m?.[1]) continue;
    const parsed = Number(m[1].replace(/,/g, ''));
    if (Number.isFinite(parsed) && parsed > 0 && parsed < 500000) {
      amountInr = Math.round(parsed);
      break;
    }
  }

  // Consumer / Account / LPG / Subscriber ID
  let consumerNumber: string | null = null;
  const idMatch = clean.match(
    /(?:consumer\s*(?:no|number|id)|acct?\s*(?:no|number|id)|account\s*(?:no|number|id)|rr\s*(?:no|number)|lpg\s*id|subscriber\s*id|ca\s*(?:no|number)|flat\s*(?:no)?)[\s.:#-]*([A-Z0-9-]{4,20})/i
  );
  if (idMatch?.[1]) {
    consumerNumber = idMatch[1].trim();
  }

  // Due date (e.g., "05 Jan 2027", "05/01/2027", "05-01-27", "15 Jan")
  let dueDate: string | null = null;
  const datePatterns = [
    /(?:due\s*(?:date|on|by)?|pay\s*by|before)[\s.:-]*([0-3]?\d\s+[A-Za-z]{3,9}(?:\s+\d{2,4})?)/i,
    /(?:due\s*(?:date|on|by)?|pay\s*by|before)[\s.:-]*([0-3]?\d[/-][0-1]?\d[/-]\d{2,4})/i,
    /\b([0-3]?\d\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*(?:\s+\d{4})?)\b/i,
  ];
  for (const re of datePatterns) {
    const m = clean.match(re);
    if (m?.[1]) {
      dueDate = m[1].trim();
      break;
    }
  }

  // Official LPG WhatsApp booking number preset if applicable
  let bookingPhone: string | null = matchedProvider?.bookingPhone ?? null;
  if (!bookingPhone && category === 'gas') {
    const preset = OFFICIAL_LPG_PRESETS.find(
      (p) => p.provider.toLowerCase() === provider.toLowerCase()
    );
    bookingPhone = preset?.bookingPhone ?? null;
  }

  const extractedFields: string[] = [];
  if (category !== 'other') extractedFields.push('category');
  if (consumerNumber) extractedFields.push('consumerNumber');
  if (amountInr !== null) extractedFields.push('amount');
  if (dueDate) extractedFields.push('dueDate');

  const confidence: ParsedBillDraft['confidence'] =
    extractedFields.length >= 3 ? 'high' : extractedFields.length >= 2 ? 'medium' : 'low';

  const title =
    provider !== 'Home Bill'
      ? provider
      : BILL_CATEGORY_META[category].shortTitle;

  const actions: BillActionType[] = matchedProvider?.actions ?? ['copy_id', 'upi_handoff'];

  return {
    category,
    providerKey,
    provider,
    title,
    idLabel: matchedProvider?.idLabel ?? BILL_CATEGORY_META[category].consumerLabel,
    consumerNumber,
    amountInr,
    dueDate,
    bookingPhone,
    officialPortalUrl: matchedProvider?.officialPortalUrl ?? null,
    actions,
    confidence,
    extractedFields,
  };
}

/**
 * Formats a calm WhatsApp update when a coordinator claims or pays a bill.
 */
export function buildBillWhatsAppUpdate(params: {
  action: 'claimed' | 'paid';
  actorName: string;
  title: string;
  amountInr?: number | null;
  appName: string;
}): string {
  if (params.action === 'paid') {
    const amt =
      typeof params.amountInr === 'number' && params.amountInr > 0
        ? ` (₹${params.amountInr})`
        : '';
    return `${params.actorName} paid ${params.title}${amt} directly via their own UPI/bank app — logged on ${params.appName} so no one else pays it.`;
  }
  return `${params.actorName} is handling ${params.title} on ${params.appName} — no need for anyone else to pay/book it.`;
}

export interface PluggableBillExtractor {
  extract(input: { text?: string; imageBase64?: string; mimeType?: string }): Promise<ParsedBillDraft | null>;
}

/**
 * Pluggable OCR / Gemini Vision entry point for WhatsApp bill photos.
 * Falls back cleanly to deterministic SMS/text parsing when no vision extractor is wired.
 */
export async function parseBillWithExtractor(
  input: { text?: string; imageBase64?: string; mimeType?: string },
  extractor?: PluggableBillExtractor | null
): Promise<{ draft: ParsedBillDraft; source: 'vision_ai' | 'text_parser' }> {
  if (extractor) {
    try {
      const extracted = await extractor.extract(input);
      if (extracted) return { draft: extracted, source: 'vision_ai' };
    } catch {
      // fall through to deterministic parser
    }
  }
  return {
    draft: parseBillTextOrOcr(input.text || ''),
    source: 'text_parser',
  };
}
