import type { BillActionType, BillCategory, UtilityAccount } from '@famly/shared';

export interface BillProviderDef {
  key: string;
  name: string;
  shortName: string;
  category: BillCategory;
  /** Indian PIN prefixes (2-3 digits) prioritized when suggesting local providers. Empty = nationwide. */
  pinPrefixes: string[];
  regionLabel: string;
  idLabel: string;
  idHint: string;
  /** Lightweight format check (only applied when user enters a non-empty consumer ID). */
  idPattern?: RegExp;
  keywords: RegExp;
  defaultCycleDays: number;
  actions: BillActionType[];
  bookingPhone?: string;
  whatsappText?: string;
  officialPortalUrl?: string;
  paymentNote: string;
}

/**
 * Shared, data-driven registry for Indian utility providers & LPG booking bots.
 * Powers both manual Save-Once setup (PIN-aware suggestions) and SMS/Photo OCR parsing.
 * Intentionally excludes payment processing, scraping, and BBPS APIs — strictly safe handoffs.
 */
export const BILL_PROVIDERS: BillProviderDef[] = [
  // --- Electricity Boards ---
  {
    key: 'bescom',
    name: 'BESCOM',
    shortName: 'BESCOM',
    category: 'electricity',
    pinPrefixes: ['560', '561', '562', '563', '572'],
    regionLabel: 'Bengaluru & Karnataka East',
    idLabel: 'Account ID (10 digits)',
    idHint: '10-digit Account ID on your bill',
    idPattern: /^\d{10}$/,
    keywords: /\bbescom\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://www.bescom.co.in/',
    paymentNote: 'Copy Account ID and pay via PhonePe, GPay, Paytm, or BESCOM portal.',
  },
  {
    key: 'mescom',
    name: 'MESCOM',
    shortName: 'MESCOM',
    category: 'electricity',
    pinPrefixes: ['574', '575', '576', '577'],
    regionLabel: 'Mangaluru, Udupi & Coastal KA',
    idLabel: 'Account ID',
    idHint: '7–12 character Account / RR No.',
    idPattern: /^[A-Z0-9-]{6,15}$/i,
    keywords: /\bmescom\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://www.mescom.karnataka.gov.in/',
    paymentNote: 'Copy Account ID and pay via your own UPI app or MESCOM portal.',
  },
  {
    key: 'hescom',
    name: 'HESCOM',
    shortName: 'HESCOM',
    category: 'electricity',
    pinPrefixes: ['580', '581', '582', '583', '586', '587', '590', '591'],
    regionLabel: 'Hubballi, Belagavi & North KA',
    idLabel: 'Account ID',
    idHint: '10-digit Account ID',
    idPattern: /^[A-Z0-9-]{6,15}$/i,
    keywords: /\bhescom\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://hescom.karnataka.gov.in/',
    paymentNote: 'Copy Account ID and pay via your own UPI app.',
  },
  {
    key: 'msedcl',
    name: 'MSEDCL (Mahavitaran)',
    shortName: 'MSEDCL',
    category: 'electricity',
    pinPrefixes: ['40', '41', '42', '43', '44'],
    regionLabel: 'Maharashtra',
    idLabel: 'Consumer No. (12 digits)',
    idHint: '12-digit Mahavitaran Consumer No.',
    idPattern: /^\d{12}$/,
    keywords: /\bmsedcl\b|\bmahadiscom\b|\bmahavitaran\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://wss.mahadiscom.in/wss/wss',
    paymentNote: 'Copy 12-digit Consumer No. and pay via your own UPI app or Mahavitaran.',
  },
  {
    key: 'tata_power',
    name: 'Tata Power',
    shortName: 'Tata Power',
    category: 'electricity',
    pinPrefixes: ['400', '401', '110', '751', '752', '753'],
    regionLabel: 'Mumbai, Delhi & Odisha',
    idLabel: 'CA / Consumer No.',
    idHint: '9–12 digit CA or Consumer No.',
    idPattern: /^\d{9,12}$/,
    keywords: /\btata\s*power\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://www.tatapower.com/',
    paymentNote: 'Copy CA/Consumer No. and pay via your own UPI app or Tata Power.',
  },
  {
    key: 'adani_electricity',
    name: 'Adani Electricity',
    shortName: 'Adani Elec',
    category: 'electricity',
    pinPrefixes: ['400', '401'],
    regionLabel: 'Mumbai Suburbs',
    idLabel: 'Account No. (9 digits)',
    idHint: '9-digit Account No.',
    idPattern: /^\d{9,12}$/,
    keywords: /\badani\s*electricity\b|\baeml\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://www.adanielectricity.com/',
    paymentNote: 'Copy Account No. and pay via your own UPI app or Adani Electricity.',
  },
  {
    key: 'tangedco',
    name: 'TANGEDCO (TNEB)',
    shortName: 'TANGEDCO',
    category: 'electricity',
    pinPrefixes: ['60', '61', '62', '63', '64'],
    regionLabel: 'Tamil Nadu',
    idLabel: 'Consumer / Service No.',
    idHint: '9–12 digit Service Connection No.',
    idPattern: /^[A-Z0-9-]{7,15}$/i,
    keywords: /\btangedco\b|\btneb\b/i,
    defaultCycleDays: 60,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://www.tnebnet.org/',
    paymentNote: 'Copy Service No. and pay via your own UPI app or TANGEDCO portal.',
  },
  {
    key: 'bses',
    name: 'BSES (BRPL / BYPL)',
    shortName: 'BSES',
    category: 'electricity',
    pinPrefixes: ['110'],
    regionLabel: 'Delhi NCR',
    idLabel: 'CA No. (9 digits)',
    idHint: '9-digit BSES CA Number',
    idPattern: /^\d{9}$/,
    keywords: /\bbses\b|\bbrpl\b|\bbypl\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://www.bsesdelhi.com/',
    paymentNote: 'Copy CA No. and pay via your own UPI app or BSES portal.',
  },
  {
    key: 'kseb',
    name: 'KSEB',
    shortName: 'KSEB',
    category: 'electricity',
    pinPrefixes: ['67', '68', '69'],
    regionLabel: 'Kerala',
    idLabel: 'Consumer No. (13 digits)',
    idHint: '13-digit KSEB Consumer No.',
    idPattern: /^\d{11,13}$/,
    keywords: /\bkseb\b/i,
    defaultCycleDays: 60,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://wss.kseb.in/',
    paymentNote: 'Copy Consumer No. and pay via your own UPI app or KSEB portal.',
  },
  {
    key: 'tsspdcl',
    name: 'TSSPDCL / TGSPDCL',
    shortName: 'TGSPDCL',
    category: 'electricity',
    pinPrefixes: ['500', '501', '502', '503', '504', '505', '508', '509'],
    regionLabel: 'Hyderabad & Telangana',
    idLabel: 'USC No. (9 digits)',
    idHint: 'Unique Service Connection No.',
    idPattern: /^[A-Z0-9-]{7,13}$/i,
    keywords: /\btsspdcl\b|\btgspdcl\b|\bcpdcl\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://tgsouthernpower.org/',
    paymentNote: 'Copy USC No. and pay via your own UPI app.',
  },

  // --- LPG Gas (Official WhatsApp Booking Numbers) ---
  {
    key: 'indane',
    name: 'Indane Gas',
    shortName: 'Indane',
    category: 'gas',
    pinPrefixes: [],
    regionLabel: 'Nationwide',
    idLabel: 'LPG ID / Consumer No.',
    idHint: '16–17 digit LPG ID or Consumer No.',
    idPattern: /^[A-Z0-9-]{6,17}$/i,
    keywords: /\bindane\b/i,
    defaultCycleDays: 45,
    actions: ['whatsapp_booking', 'copy_id', 'upi_handoff'],
    bookingPhone: '917588888824',
    whatsappText: 'REFILL',
    officialPortalUrl: 'https://cx.indianoil.in/',
    paymentNote: 'Book via official Indane WhatsApp and pay via your own UPI or COD.',
  },
  {
    key: 'hp_gas',
    name: 'HP Gas',
    shortName: 'HP Gas',
    category: 'gas',
    pinPrefixes: [],
    regionLabel: 'Nationwide',
    idLabel: 'LPG ID / Consumer No.',
    idHint: '6–17 digit Consumer No. / LPG ID',
    idPattern: /^[A-Z0-9-]{6,17}$/i,
    keywords: /\bhp\s*gas\b|\bhpgas\b/i,
    defaultCycleDays: 45,
    actions: ['whatsapp_booking', 'copy_id', 'upi_handoff'],
    bookingPhone: '919222201122',
    whatsappText: 'BOOK',
    officialPortalUrl: 'https://myhpgas.in/',
    paymentNote: 'Book via official HP Gas WhatsApp and pay via your own UPI or COD.',
  },
  {
    key: 'bharat_gas',
    name: 'Bharat Gas',
    shortName: 'Bharat Gas',
    category: 'gas',
    pinPrefixes: [],
    regionLabel: 'Nationwide',
    idLabel: 'LPG ID / Consumer No.',
    idHint: '6–17 digit Consumer No. / LPG ID',
    idPattern: /^[A-Z0-9-]{6,17}$/i,
    keywords: /\bbharat\s*gas\b|\bbharatgas\b/i,
    defaultCycleDays: 45,
    actions: ['whatsapp_booking', 'copy_id', 'upi_handoff'],
    bookingPhone: '911800224344',
    whatsappText: 'Hi',
    officialPortalUrl: 'https://my.ebharatgas.com/',
    paymentNote: 'Book via official Bharat Gas WhatsApp and pay via your own UPI or COD.',
  },

  // --- Broadband / WiFi ---
  {
    key: 'act_fibernet',
    name: 'ACT Fibernet',
    shortName: 'ACT Fibernet',
    category: 'broadband',
    pinPrefixes: ['560', '500', '600', '110'],
    regionLabel: 'BLR, HYD, CHN, DEL & Metros',
    idLabel: 'Account No.',
    idHint: '8–12 digit ACT Account No.',
    idPattern: /^\d{6,14}$/,
    keywords: /\bact\s*fibernet\b|\bact\s*broadband\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://www.actcorp.in/',
    paymentNote: 'Copy Account No. and pay via your own UPI app or ACT app.',
  },
  {
    key: 'jio_fiber',
    name: 'JioFiber / AirFiber',
    shortName: 'JioFiber',
    category: 'broadband',
    pinPrefixes: [],
    regionLabel: 'Nationwide',
    idLabel: 'Registered Mobile / Service ID',
    idHint: '10-digit registered number or Service ID',
    idPattern: /^[A-Z0-9-]{8,16}$/i,
    keywords: /\bjio\s*fiber\b|\bjiofiber\b|\bairfiber\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://www.jio.com/fiber',
    paymentNote: 'Pay directly via MyJio or your own UPI app.',
  },
  {
    key: 'airtel_broadband',
    name: 'Airtel Xstream Fiber',
    shortName: 'Airtel Fiber',
    category: 'broadband',
    pinPrefixes: [],
    regionLabel: 'Nationwide',
    idLabel: 'Account / Landline ID',
    idHint: 'STD-Landline or DSL Account ID',
    idPattern: /^[A-Z0-9-]{6,18}$/i,
    keywords: /\bairtel\s*(?:xstream|fiber|broadband)\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://www.airtel.in/broadband/',
    paymentNote: 'Pay directly via Airtel Thanks or your own UPI app.',
  },
  {
    key: 'hathway',
    name: 'Hathway Broadband',
    shortName: 'Hathway',
    category: 'broadband',
    pinPrefixes: ['400', '411', '560', '500', '600', '110'],
    regionLabel: 'Major Cities',
    idLabel: 'Account No.',
    idHint: 'Hathway Customer ID / Account No.',
    idPattern: /^[A-Z0-9-]{6,16}$/i,
    keywords: /\bhathway\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://www.hathway.com/',
    paymentNote: 'Copy Account No. and pay via your own UPI app.',
  },

  // --- Mobile ---
  {
    key: 'airtel_mobile',
    name: 'Airtel Mobile',
    shortName: 'Airtel',
    category: 'mobile',
    pinPrefixes: [],
    regionLabel: 'Nationwide',
    idLabel: 'Mobile Number (10 digits)',
    idHint: '10-digit mobile number',
    idPattern: /^[6-9]\d{9}$/,
    keywords: /\bairtel\s*(?:postpaid|prepaid|mobile)\b/i,
    defaultCycleDays: 28,
    actions: ['copy_id', 'upi_handoff'],
    officialPortalUrl: 'https://www.airtel.in/',
    paymentNote: 'Recharge or pay postpaid directly on your own UPI app.',
  },
  {
    key: 'jio_mobile',
    name: 'Jio Mobile',
    shortName: 'Jio',
    category: 'mobile',
    pinPrefixes: [],
    regionLabel: 'Nationwide',
    idLabel: 'Mobile Number (10 digits)',
    idHint: '10-digit mobile number',
    idPattern: /^[6-9]\d{9}$/,
    keywords: /\bjio\s*(?:postpaid|prepaid|mobile)\b/i,
    defaultCycleDays: 28,
    actions: ['copy_id', 'upi_handoff'],
    officialPortalUrl: 'https://www.jio.com/',
    paymentNote: 'Recharge or pay postpaid directly on your own UPI app.',
  },
  {
    key: 'vi_mobile',
    name: 'Vi (Vodafone Idea)',
    shortName: 'Vi',
    category: 'mobile',
    pinPrefixes: [],
    regionLabel: 'Nationwide',
    idLabel: 'Mobile Number (10 digits)',
    idHint: '10-digit mobile number',
    idPattern: /^[6-9]\d{9}$/,
    keywords: /\bvi\s*(?:postpaid|prepaid|mobile)\b|\bvodafone\b/i,
    defaultCycleDays: 28,
    actions: ['copy_id', 'upi_handoff'],
    officialPortalUrl: 'https://www.myvi.in/',
    paymentNote: 'Recharge or pay postpaid directly on your own UPI app.',
  },

  // --- Water ---
  {
    key: 'bwssb',
    name: 'BWSSB Water',
    shortName: 'BWSSB',
    category: 'water',
    pinPrefixes: ['560'],
    regionLabel: 'Bengaluru',
    idLabel: 'RR Number',
    idHint: 'BWSSB RR Number on your water bill',
    idPattern: /^[A-Z0-9-]{4,16}$/i,
    keywords: /\bbwssb\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://bwssb.karnataka.gov.in/',
    paymentNote: 'Copy RR No. and pay via your own UPI app or BWSSB portal.',
  },
  {
    key: 'djb',
    name: 'Delhi Jal Board',
    shortName: 'DJB Water',
    category: 'water',
    pinPrefixes: ['110'],
    regionLabel: 'Delhi',
    idLabel: 'K Number (10 digits)',
    idHint: '10-digit DJB K No.',
    idPattern: /^\d{9,11}$/,
    keywords: /\bdjb\b|\bdelhi\s*jal\s*board\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'official_portal', 'upi_handoff'],
    officialPortalUrl: 'https://djb.gov.in/',
    paymentNote: 'Copy K No. and pay via your own UPI app or DJB portal.',
  },
  {
    key: 'municipal_water',
    name: 'Municipal Water Board',
    shortName: 'Water Board',
    category: 'water',
    pinPrefixes: [],
    regionLabel: 'Any City',
    idLabel: 'RR / Consumer No.',
    idHint: 'Water connection or consumer ID',
    keywords: /\bwater\s*bill\b|\bjal\s*board\b|\bmunicipal\s*water\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'upi_handoff'],
    paymentNote: 'Copy Consumer No. and pay via your municipal portal or UPI app.',
  },

  // --- DTH ---
  {
    key: 'tata_play',
    name: 'Tata Play',
    shortName: 'Tata Play',
    category: 'dth',
    pinPrefixes: [],
    regionLabel: 'Nationwide',
    idLabel: 'Subscriber ID (10 digits)',
    idHint: '10-digit Subscriber ID',
    idPattern: /^\d{10}$/,
    keywords: /\btata\s*play\b|\btata\s*sky\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'upi_handoff'],
    officialPortalUrl: 'https://www.tataplay.com/',
    paymentNote: 'Copy Subscriber ID and recharge via your own UPI app.',
  },
  {
    key: 'airtel_dth',
    name: 'Airtel Digital TV',
    shortName: 'Airtel DTH',
    category: 'dth',
    pinPrefixes: [],
    regionLabel: 'Nationwide',
    idLabel: 'Customer ID (10 digits)',
    idHint: '10-digit DTH Customer ID',
    idPattern: /^\d{10}$/,
    keywords: /\bairtel\s*(?:dth|digital\s*tv)\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'upi_handoff'],
    officialPortalUrl: 'https://www.airtel.in/dth/',
    paymentNote: 'Copy Customer ID and recharge via your own UPI app.',
  },

  // --- Society / Maintenance ---
  {
    key: 'mygate_society',
    name: 'MyGate / Society Maintenance',
    shortName: 'Society / MyGate',
    category: 'society',
    pinPrefixes: [],
    regionLabel: 'Any Apartment / Layout',
    idLabel: 'Flat / Unit No.',
    idHint: 'Tower & Flat number (e.g. B-402)',
    keywords: /\bmygate\b|\bnobrokerhood\b|\bsociety\b|\bmaintenance\b/i,
    defaultCycleDays: 30,
    actions: ['copy_id', 'upi_handoff'],
    paymentNote: 'Transfer directly via your society app or own bank/UPI.',
  },
];

export function findProviderByKey(key?: string | null): BillProviderDef | undefined {
  if (!key) return undefined;
  return BILL_PROVIDERS.find((p) => p.key === key);
}

/**
 * Matches a provider from free-form SMS/OCR text using the shared provider registry.
 * Checks specific named providers first; returns null when only a generic word appears.
 */
export function matchProviderByText(rawText: string): BillProviderDef | null {
  const clean = (rawText || '').replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  for (const provider of BILL_PROVIDERS) {
    if (provider.keywords.test(clean)) {
      return provider;
    }
  }
  return null;
}

/**
 * Suggests providers sorted for the member's Indian PIN code:
 * exact 3-digit PIN prefix match -> 2-digit state prefix match -> nationwide defaults.
 */
export function suggestProvidersForPin(
  pinCode?: string | null,
  category?: BillCategory
): { provider: BillProviderDef; localMatch: boolean }[] {
  const digits = (pinCode || '').replace(/\D/g, '');
  const pin3 = digits.slice(0, 3);
  const pin2 = digits.slice(0, 2);

  const pool = category
    ? BILL_PROVIDERS.filter((p) => p.category === category)
    : BILL_PROVIDERS;

  const ranked = pool.map((provider, idx) => {
    let score = 0;
    let localMatch = false;
    if (provider.pinPrefixes.length > 0 && digits.length >= 2) {
      if (pin3.length === 3 && provider.pinPrefixes.includes(pin3)) {
        score = 3;
        localMatch = true;
      } else if (provider.pinPrefixes.some((pfx) => pfx.length === 2 && pfx === pin2)) {
        score = 2;
        localMatch = true;
      }
    } else if (provider.pinPrefixes.length === 0) {
      score = 1;
    }
    return { provider, localMatch, score, idx };
  });

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.idx - b.idx;
  });

  return ranked.map(({ provider, localMatch }) => ({ provider, localMatch }));
}

/**
 * Lightweight client-side validation for consumer IDs.
 * Empty values are allowed (optional field so families aren't blocked when saving reminders).
 */
export function validateConsumerId(
  provider: BillProviderDef | undefined,
  rawValue: string
): { valid: boolean; hint?: string } {
  const clean = rawValue.trim();
  if (!clean) return { valid: true };
  if (!provider?.idPattern) return { valid: clean.length >= 3, hint: clean.length >= 3 ? undefined : 'Enter at least 3 characters.' };
  if (provider.idPattern.test(clean)) return { valid: true };
  return { valid: false, hint: `Expected: ${provider.idHint}` };
}

/**
 * Matches a newly scanned bill draft or manual entry against existing saved UtilityAccounts
 * so repeat monthly SMS/photos link to the saved account instead of creating duplicates.
 */
export function findMatchingUtilityAccount(
  accounts: UtilityAccount[],
  draft: {
    providerKey?: string | null;
    provider?: string | null;
    consumerNumber?: string | null;
  },
  memberId?: string | null
): UtilityAccount | null {
  if (!accounts.length) return null;
  const cleanDraftId = (draft.consumerNumber || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();

  if (cleanDraftId.length >= 4) {
    const byId = accounts.find((acc) => {
      const cleanAccId = (acc.consumerNumber || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
      return cleanAccId.length >= 4 && cleanAccId === cleanDraftId;
    });
    if (byId) return byId;
  }

  const draftKey = draft.providerKey || matchProviderByText(draft.provider || '')?.key || null;
  if (draftKey && memberId) {
    const byMemberAndProvider = accounts.find(
      (acc) => acc.memberId === memberId && acc.providerKey === draftKey
    );
    if (byMemberAndProvider) return byMemberAndProvider;
  }

  if (draftKey && !memberId) {
    const matching = accounts.filter((acc) => acc.providerKey === draftKey);
    if (matching.length === 1) return matching[0];
  }

  return null;
}

/**
 * Builds an official WhatsApp booking deep link for LPG gas providers that support it.
 */
export function buildOfficialGasWhatsAppUrl(
  bookingPhone?: string | null,
  providerKey?: string | null
): string | null {
  const digits = (bookingPhone || '').replace(/\D/g, '');
  if (!digits) return null;
  const provider =
    findProviderByKey(providerKey) ||
    BILL_PROVIDERS.find((p) => p.bookingPhone?.replace(/\D/g, '') === digits);
  const text = provider?.whatsappText || 'REFILL';
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
