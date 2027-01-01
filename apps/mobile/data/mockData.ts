import {
  AiSwapOffer,
  CartItem,
  CitationSource,
  DoctorQuestion,
  FamilyMember,
  LabTrendSeries,
  LocalLanguage,
  MedReminder,
  ModuleKey,
  ModuleOption,
  RecurringSchedule,
  ScamExample,
  ThreatLogEntry,
  TimelineRecord,
  VitalDocument,
  WealthAsset,
  WhatsAppMessage,
} from '../types';
import { APP_CONFIG } from '../services/apiClient';
import { COLORS } from '../theme/colors';

export const MODULE_OPTIONS: ModuleOption[] = [
  {
    key: 'care',
    title: 'Daily Care & Cart Agent',
    shortTitle: 'Care',
    tagline: 'Medicines, groceries & auto-savings',
    description:
      'Recurring refills for medicines and staples with AI dietary swaps and live price checks across Tata 1mg, Amazon Pharmacy & quick commerce.',
    icon: 'basket-outline',
    highlights: ['Auto-refill reminders', 'AI low-GI swap hints', 'Save ₹400–₹700/mo'],
    accentColor: COLORS.primary,
    accentBg: COLORS.primaryLight,
  },
  {
    key: 'medical',
    title: 'Health Hub',
    shortTitle: 'Health',
    tagline: 'Prescriptions, lab trends & ER sheet',
    description:
      'Turns messy medical PDFs into a clean timeline, flags lab shifts and drug interactions, tracks allergies, and generates a 1-page ER summary.',
    icon: 'medkit-outline',
    highlights: ['12-mo lab trendlines', 'Drug interaction alerts', 'ER summary in 3 languages'],
    accentColor: COLORS.info,
    accentBg: COLORS.infoLight,
  },
  {
    key: 'wealth',
    title: 'Wealth & Assets',
    shortTitle: 'Wealth',
    tagline: 'FDs, policies, deeds & renewals',
    description:
      'One calm pane for deposits, funds, insurance, property deeds, vehicle PUC & appliance warranties — with per-item owner privacy toggles.',
    icon: 'wallet-outline',
    highlights: ['Nominee status checks', 'Owner privacy toggles', 'Renewals & deeds vault'],
    accentColor: COLORS.emerald,
    accentBg: COLORS.emeraldLight,
  },
  {
    key: 'safety',
    title: 'Active Scam Shield',
    shortTitle: 'Shield',
    tagline: 'Elderly-proof SMS, call & link checks',
    description:
      'Spots fake KYC texts, Digital Arrest calls, and phishing UPI links in plain language while quietly alerting the adult child.',
    icon: 'shield-checkmark-outline',
    highlights: ['One-tap message check', 'Calm local-language advice', 'Quiet alerts to family'],
    accentColor: COLORS.amber,
    accentBg: COLORS.amberLight,
  },
];

/**
 * Dynamic pricing always maps cleanly into ₹249–₹399/mo based on active module count.
 */
export const calculateMonthlyPrice = (modules: ModuleKey[]): number => {
  const count = modules.length;
  if (count <= 1) return 249;
  if (count === 2) return 299;
  if (count === 3) return 349;
  return 399;
};

export const PRESET_FAMILY_MEMBERS: Omit<FamilyMember, 'id' | 'verified'>[] = [
  {
    name: 'Amma',
    relationship: 'Mom',
    phone: '98201 44120',
    city: 'Pune',
    age: 66,
    bloodGroup: 'B+',
  },
  {
    name: 'Appa',
    relationship: 'Dad',
    phone: '98201 44121',
    city: 'Pune',
    age: 71,
    bloodGroup: 'O+',
  },
];

export const INITIAL_SCHEDULES: RecurringSchedule[] = [
  {
    id: 'sch-1',
    title: 'Telmisartan 40mg (Telma 40)',
    category: 'Medicine',
    forMember: 'Appa',
    cadence: 'Monthly',
    nextDelivery: 'Due in 2 days (Dec 21)',
    active: true,
    quantity: '2 strips (60 tabs)',
    triggerMode: 'whatsapp_3d',
    estimatedPrice: 495,
    notes: 'Morning after breakfast — blood pressure',
  },
  {
    id: 'sch-2',
    title: 'Metformin SR 500mg + Vitamin D3',
    category: 'Medicine',
    forMember: 'Appa',
    cadence: 'Monthly',
    nextDelivery: 'Due in 2 days (Dec 21)',
    active: true,
    quantity: '60 tabs + 4 sachets',
    triggerMode: 'smart_usage',
    estimatedPrice: 398,
    notes: 'Evening with dinner',
  },
  {
    id: 'sch-3',
    title: 'Low-sodium Atta & Rolled Oats',
    category: 'Grocery',
    forMember: 'Amma & Appa',
    cadence: 'Bi-weekly',
    nextDelivery: 'Due in 2 days (Dec 21)',
    active: true,
    quantity: '5 kg Atta + 1 kg Oats',
    triggerMode: 'whatsapp_3d',
    estimatedPrice: 467,
    aiSuggestion: {
      badge: 'Suggested low-GI swap based on Appa’s HbA1c trend',
      detail:
        'HbA1c moved from 6.4% to 7.1% in Oct 2026. Swap regular chakki atta for Khapli (emmer wheat) low-GI multigrain blend.',
      replacementTitle: 'Khapli Low-GI Multigrain Atta & Steel-Cut Oats',
      extraSavings: 85,
      applied: false,
    },
  },
  {
    id: 'sch-4',
    title: 'Rosuvastatin 10mg & Calcium D3',
    category: 'Medicine',
    forMember: 'Amma',
    cadence: 'Monthly',
    nextDelivery: 'Due Jan 04',
    active: true,
    quantity: '30 tablets each',
    triggerMode: 'whatsapp_3d',
    estimatedPrice: 310,
    notes: 'Take after dinner',
  },
  {
    id: 'sch-5',
    title: 'Cold-Pressed Groundnut Oil & Walnuts',
    category: 'Grocery',
    forMember: 'Amma & Appa',
    cadence: 'Monthly',
    nextDelivery: 'Due Jan 02',
    active: true,
    quantity: '1 L Oil + 500 g Walnuts',
    triggerMode: 'photo_reply',
    estimatedPrice: 740,
    notes: 'Amma sends kitchen shelf photo on WhatsApp to restock',
  },
  {
    id: 'sch-6',
    title: 'Accu-Chek Active Test Strips',
    category: 'Medicine',
    forMember: 'Appa',
    cadence: 'Quarterly',
    nextDelivery: 'Due Feb 10',
    active: false,
    quantity: 'Box of 50 strips',
    triggerMode: 'smart_usage',
    estimatedPrice: 920,
    notes: 'Paused — 32 strips left at home',
  },
];

export const SUBSCRIPTION_TEMPLATES = [
  {
    title: 'Fresh A2 Milk & Low-Fat Paneer',
    category: 'Grocery' as const,
    quantity: '1 L + 200 g',
    cadence: 'Weekly' as const,
    estimatedPrice: 185,
  },
  {
    title: 'Pantoprazole 40mg (Pan-D)',
    category: 'Medicine' as const,
    quantity: '2 strips (30 tabs)',
    cadence: 'Monthly' as const,
    estimatedPrice: 290,
  },
  {
    title: 'Fresh Pomegranate, Papaya & Almonds',
    category: 'Grocery' as const,
    quantity: '1.5 kg fruit basket',
    cadence: 'Weekly' as const,
    estimatedPrice: 440,
  },
  {
    title: 'Omron BP Monitor Batteries (AA)',
    category: 'Grocery' as const,
    quantity: 'Pack of 4',
    cadence: 'Quarterly' as const,
    estimatedPrice: 160,
  },
];

export const WHATSAPP_THREADS: Record<'care' | 'medical' | 'wealth' | 'safety', WhatsAppMessage[]> = {
  care: [
    {
      id: 'wa-c1',
      sender: 'assistant',
      text: 'Namaste Amma 🙏 Telmisartan 40mg & Atta/Oats are due in 2 days. Reply YES to prepare cart, or tell us if you need anything else.',
      time: '09:10 AM',
      tag: 'Auto Check-In',
    },
    {
      id: 'wa-c2',
      sender: 'parent',
      text: 'YES beta. Also add 1 pack of green tea and 2 boxes of almonds please.',
      time: '09:14 AM',
    },
    {
      id: 'wa-c3',
      sender: 'system',
      text: `${APP_CONFIG.appName} AI parsed voice/text reply → compared Tata 1mg, Amazon & Blinkit → pushed cart to Arjun for 1-tap approval.`,
      time: '09:14 AM',
    },
    {
      id: 'wa-c4',
      sender: 'assistant',
      text: 'Done Amma! Arjun is reviewing the order now. We’ll message you once delivery is on the way 🚚',
      time: '09:15 AM',
    },
  ],
  medical: [
    {
      id: 'wa-m1',
      sender: 'assistant',
      text: 'Good morning Appa ☀️ Reminder: Telmisartan 40mg (1 tablet after breakfast). Reply 1 once taken.',
      time: '08:00 AM',
      tag: 'Daily Reminder',
    },
    {
      id: 'wa-m2',
      sender: 'parent',
      text: '1',
      time: '08:19 AM',
    },
    {
      id: 'wa-m3',
      sender: 'system',
      text: 'Morning dose logged as Confirmed • Synced silently to Arjun’s Health Hub timeline.',
      time: '08:19 AM',
    },
    {
      id: 'wa-m4',
      sender: 'parent',
      text: '📄 [Forwarded] Dr_Deshmukh_Eye_Rx.pdf',
      time: '11:02 AM',
    },
    {
      id: 'wa-m5',
      sender: 'assistant',
      text: 'Saved to Health Hub! ✅ No eye damage noted. Lubricating drops added twice daily. Arjun can see the summary too.',
      time: '11:03 AM',
    },
  ],
  wealth: [
    {
      id: 'wa-w1',
      sender: 'assistant',
      text: 'Hi Appa, Arjun asked to keep emergency FD & policy reminders up to date. Your ICICI Reserve FD is currently PRIVATE (hidden from Arjun). Reply SHOW anytime to share.',
      time: 'Yesterday',
      tag: 'Consent Check',
    },
    {
      id: 'wa-w2',
      sender: 'parent',
      text: 'Keep ICICI FD private for now. Please remind me about HDFC MF nominee.',
      time: 'Yesterday',
    },
    {
      id: 'wa-w3',
      sender: 'system',
      text: 'Privacy respected: ICICI FD remains masked in Arjun’s view. Nominee checklist prepared.',
      time: 'Yesterday',
    },
  ],
  safety: [
    {
      id: 'wa-s1',
      sender: 'parent',
      text: '[Forwarded SMS] Dear SBI User, YONO KYC expires TODAY! Update: http://sbi-kyc-verify-now.top',
      time: '10:34 AM',
    },
    {
      id: 'wa-s2',
      sender: 'assistant',
      text: '⚠️ Amma, this is a FAKE scam message.\n\nReal banks NEVER block accounts in 2 hrs via SMS links. Please DO NOT click it or share OTP.\n\n(हमने सुरक्षित तरीके से अर्जुन को शांत सूचना भेज दी है।)',
      time: '10:34 AM',
      tag: 'Instant Shield Reply',
    },
    {
      id: 'wa-s3',
      sender: 'system',
      text: 'Quiet alert logged on Arjun’s phone • Zero panic on Amma’s side.',
      time: '10:34 AM',
    },
  ],
};

export const INITIAL_MED_REMINDERS: MedReminder[] = [
  {
    id: 'mr-1',
    time: '08:00 AM',
    slot: 'Morning',
    member: 'Appa',
    medicine: 'Telmisartan 40mg',
    instruction: 'After breakfast • BP care',
    status: 'Confirmed',
    via: 'WhatsApp',
  },
  {
    id: 'mr-2',
    time: '02:00 PM',
    slot: 'Afternoon',
    member: 'Appa',
    medicine: 'Eye Drops (CMC 0.5%)',
    instruction: '1 drop each eye',
    status: 'Waiting',
    via: 'WhatsApp',
  },
  {
    id: 'mr-3',
    time: '08:30 PM',
    slot: 'Dinner',
    member: 'Appa',
    medicine: 'Metformin SR 500mg',
    instruction: 'With dinner • Glycemic care',
    status: 'Waiting',
    via: 'WhatsApp',
  },
  {
    id: 'mr-4',
    time: '09:00 PM',
    slot: 'Dinner',
    member: 'Amma',
    medicine: 'Rosuvastatin 10mg + Calcium',
    instruction: 'After dinner',
    status: 'Confirmed',
    via: 'SMS',
  },
];

export const INITIAL_DOCTOR_QUESTIONS: DoctorQuestion[] = [
  {
    id: 'dq-1',
    question: 'HbA1c moved 6.4% → 7.1%: Should Metformin dose change or try diet first?',
    reason: 'Based on Oct 2026 Sahyadri lab report',
    checked: false,
  },
  {
    id: 'dq-2',
    question: 'Creatinine is 1.18 mg/dL (upper-normal): Safe pain relief option instead of NSAIDs?',
    reason: 'Telmisartan + renal safety precaution',
    checked: false,
  },
  {
    id: 'dq-3',
    question: 'Can we repeat Vitamin B12 & eGFR in 3 months?',
    reason: 'Preventive senior screening trend',
    checked: true,
  },
];

export const INITIAL_AI_SWAPS: AiSwapOffer[] = [
  {
    id: 'swap-med-1',
    cartItemId: 'cart-1',
    category: 'Medicine',
    reasonBadge: 'Same-Salt Generic • Save 62%',
    reasonDetail: 'Identical Telmisartan 40mg molecule (WHO-GMP certified) — doctor approved generic switch.',
    fromName: 'Telma 40mg (Brand)',
    fromPrice: 495,
    toName: 'Telmisartan 40mg (Generic)',
    toPrice: 186,
    toVendor: 'Tata 1mg',
    savingsAmount: 309,
    healthTag: 'Exact Same Salt',
    applied: false,
    comparison: {
      sourceLabel: 'Tata 1mg Verified Monograph & CDSCO',
      verifiedBy: 'WHO-GMP • Bioequivalence Matched',
      rows: [
        { metric: 'Active Salt', currentVal: 'Telmisartan 40mg IP', aiVal: 'Telmisartan 40mg IP', highlight: 'match' },
        { metric: 'Price (2 strips)', currentVal: '₹495', aiVal: '₹186 (-62%)', highlight: 'better' },
        { metric: 'Maker / Rating', currentVal: 'Glenmark • 4.6★', aiVal: 'Cipla / Zeelab • 4.5★', highlight: 'match' },
        { metric: 'Approval', currentVal: 'CDSCO Standard', aiVal: 'CDSCO + WHO-GMP', highlight: 'match' },
        { metric: 'Delivery ETA', currentVal: 'Tomorrow, 11 AM', aiVal: 'Tomorrow, 11 AM', highlight: 'match' },
      ],
      note: 'Confirm once with Dr. Kulkarni if switching brands for the first time.',
    },
  },
  {
    id: 'swap-groc-1',
    cartItemId: 'cart-3',
    category: 'Grocery',
    reasonBadge: 'HbA1c 7.1% Dietary Swap',
    reasonDetail: 'Replaces regular wheat with low-GI Khapli multigrain to soften sugar spikes for Appa.',
    fromName: 'Regular Chakki Atta (5 kg)',
    fromPrice: 467,
    toName: 'Khapli Low-GI Atta + Oats',
    toPrice: 422,
    toVendor: 'Blinkit / Zepto',
    savingsAmount: 45,
    healthTag: 'Low-GI • Sugar Safe',
    applied: false,
    comparison: {
      sourceLabel: 'FSSAI Nutrition Label & Blinkit Catalog',
      verifiedBy: 'Linked to Appa’s HbA1c 7.1% (Oct 2026)',
      rows: [
        { metric: 'Glycemic Index', currentVal: '72 (High)', aiVal: '48 (Low-GI)', highlight: 'better' },
        { metric: 'Dietary Fiber', currentVal: '10.2 g / 100g', aiVal: '14.5 g / 100g', highlight: 'better' },
        { metric: 'Price (5 kg)', currentVal: '₹467', aiVal: '₹422 (-₹45)', highlight: 'better' },
        { metric: 'Sodium', currentVal: '18 mg / 100g', aiVal: '12 mg / 100g', highlight: 'better' },
        { metric: 'Delivery ETA', currentVal: '18 mins', aiVal: '18 mins', highlight: 'match' },
      ],
      note: 'Emmer (Khapli) wheat releases glucose slower — ideal for diabetic seniors.',
    },
  },
  {
    id: 'swap-groc-2',
    cartItemId: 'cart-5',
    category: 'Grocery',
    reasonBadge: 'Lower-Saturated-Fat Label Option',
    reasonDetail: 'Cold-pressed groundnut oil aligns with household lipid label preference for Amma.',
    fromName: 'Refined Sunflower Oil (1 L)',
    fromPrice: 215,
    toName: 'Cold-Pressed Groundnut Oil (1 L)',
    toPrice: 195,
    toVendor: 'BigBasket',
    savingsAmount: 20,
    healthTag: 'Heart Safe',
    applied: false,
    comparison: {
      sourceLabel: 'FSSAI Label & BigBasket Verified Listing',
      verifiedBy: 'Linked to Amma’s Lipid Profile (LDL 94)',
      rows: [
        { metric: 'Processing', currentVal: 'Chemical Refined', aiVal: 'Wood Cold-Pressed', highlight: 'better' },
        { metric: 'MUFA (Heart Fat)', currentVal: '20% MUFA', aiVal: '48% MUFA', highlight: 'better' },
        { metric: 'Price (1 L)', currentVal: '₹215', aiVal: '₹195 (-₹20)', highlight: 'better' },
        { metric: 'Smoke Point', currentVal: '225°C', aiVal: '210°C (Indian fry)', highlight: 'match' },
        { metric: 'Delivery ETA', currentVal: '18 mins', aiVal: 'Tomorrow, 7 AM', highlight: 'match' },
      ],
      note: 'Minimally processed cold-pressed oil preserves natural Vitamin E & antioxidants.',
    },
  },
];

export interface RxImportItem {
  id: string;
  name: string;
  dosage: string;
  forMember: string;
  mrp: number;
  quotes: Array<{
    vendor: 'tata1mg' | 'amazon' | 'quick';
    vendorName: string;
    price: number;
    eta: string;
  }>;
  bestVendor: 'tata1mg' | 'amazon' | 'quick';
  tag: string;
}

export interface PrescriptionTemplate {
  id: string;
  doctor: string;
  date: string;
  label: string;
  forMember: string;
  items: RxImportItem[];
}

export const PRESCRIPTION_TEMPLATES: PrescriptionTemplate[] = [
  {
    id: 'rx-cardio',
    doctor: 'Dr. M. Kulkarni (Cardiology)',
    date: '22 Sep 2026',
    label: 'BP & Heart Follow-Up Rx',
    forMember: 'Appa',
    items: [
      {
        id: 'rxi-1',
        name: 'Ecosprin AV 75/10mg',
        dosage: '15 capsules • After dinner',
        forMember: 'Appa',
        mrp: 195,
        bestVendor: 'tata1mg',
        tag: 'From Rx',
        quotes: [
          { vendor: 'tata1mg', vendorName: 'Tata 1mg', price: 148, eta: 'Tomorrow, 11 AM' },
          { vendor: 'amazon', vendorName: 'Amazon Pharmacy', price: 159, eta: 'Tomorrow, 6 PM' },
          { vendor: 'quick', vendorName: 'Apollo 24/7', price: 172, eta: '2 hrs' },
        ],
      },
      {
        id: 'rxi-2',
        name: 'Pantoprazole 40mg (Pan 40)',
        dosage: '15 tablets • Before breakfast',
        forMember: 'Appa',
        mrp: 220,
        bestVendor: 'amazon',
        tag: 'Generic Avail.',
        quotes: [
          { vendor: 'tata1mg', vendorName: 'Tata 1mg', price: 162, eta: 'Tomorrow, 11 AM' },
          { vendor: 'amazon', vendorName: 'Amazon Pharmacy', price: 149, eta: 'Tomorrow, 6 PM' },
          { vendor: 'quick', vendorName: 'Apollo 24/7', price: 188, eta: '2 hrs' },
        ],
      },
    ],
  },
  {
    id: 'rx-eye-dm',
    doctor: 'Dr. S. Deshmukh (Eye & Diabetes)',
    date: '19 Dec 2026',
    label: 'Eye & Sugar Checkup Rx',
    forMember: 'Amma',
    items: [
      {
        id: 'rxi-3',
        name: 'CMC 0.5% Lubricating Eye Drops',
        dosage: '10 ml bottle • Twice daily',
        forMember: 'Amma',
        mrp: 165,
        bestVendor: 'tata1mg',
        tag: 'From Rx',
        quotes: [
          { vendor: 'tata1mg', vendorName: 'Tata 1mg', price: 129, eta: 'Tomorrow, 11 AM' },
          { vendor: 'amazon', vendorName: 'Amazon Pharmacy', price: 138, eta: 'Tomorrow, 6 PM' },
          { vendor: 'quick', vendorName: 'Apollo 24/7', price: 149, eta: '2 hrs' },
        ],
      },
      {
        id: 'rxi-4',
        name: 'Methylcobalamin B12 1500mcg',
        dosage: '10 tablets • Morning',
        forMember: 'Amma',
        mrp: 240,
        bestVendor: 'amazon',
        tag: 'From Rx',
        quotes: [
          { vendor: 'tata1mg', vendorName: 'Tata 1mg', price: 192, eta: 'Tomorrow, 11 AM' },
          { vendor: 'amazon', vendorName: 'Amazon Pharmacy', price: 176, eta: 'Tomorrow, 6 PM' },
          { vendor: 'quick', vendorName: 'Apollo 24/7', price: 210, eta: '2 hrs' },
        ],
      },
    ],
  },
];

export interface GroceryCatalogItem {
  id: string;
  name: string;
  pack: string;
  healthTag?: string;
  mrp: number;
  quotes: Array<{
    vendor: 'tata1mg' | 'amazon' | 'quick';
    vendorName: string;
    price: number;
    eta: string;
  }>;
  bestVendor: 'tata1mg' | 'amazon' | 'quick';
}

export const GROCERY_SEARCH_CATALOG: GroceryCatalogItem[] = [
  {
    id: 'gc-1',
    name: 'Khapli Low-GI Multigrain Atta',
    pack: '5 kg bag',
    healthTag: 'Low-GI',
    mrp: 490,
    bestVendor: 'quick',
    quotes: [
      { vendor: 'quick', vendorName: 'Blinkit / Zepto', price: 422, eta: '18 mins' },
      { vendor: 'amazon', vendorName: 'BigBasket', price: 435, eta: 'Tomorrow, 7 AM' },
      { vendor: 'tata1mg', vendorName: 'Swiggy Instamart', price: 448, eta: '25 mins' },
    ],
  },
  {
    id: 'gc-2',
    name: 'Fresh A2 Gir Cow Milk',
    pack: '1 L glass bottle',
    healthTag: 'Easy Digest',
    mrp: 110,
    bestVendor: 'amazon',
    quotes: [
      { vendor: 'quick', vendorName: 'Blinkit / Zepto', price: 102, eta: '18 mins' },
      { vendor: 'amazon', vendorName: 'BigBasket', price: 96, eta: 'Tomorrow, 7 AM' },
      { vendor: 'tata1mg', vendorName: 'Swiggy Instamart', price: 105, eta: '25 mins' },
    ],
  },
  {
    id: 'gc-3',
    name: 'California Almonds & Walnuts Mix',
    pack: '500 g pouch',
    healthTag: 'Heart-Safe',
    mrp: 680,
    bestVendor: 'amazon',
    quotes: [
      { vendor: 'quick', vendorName: 'Blinkit / Zepto', price: 599, eta: '18 mins' },
      { vendor: 'amazon', vendorName: 'BigBasket', price: 545, eta: 'Tomorrow, 7 AM' },
      { vendor: 'tata1mg', vendorName: 'Swiggy Instamart', price: 579, eta: '25 mins' },
    ],
  },
  {
    id: 'gc-4',
    name: 'Organic Moong Dal (Unpolished)',
    pack: '1 kg pack',
    healthTag: 'Protein-Rich',
    mrp: 215,
    bestVendor: 'quick',
    quotes: [
      { vendor: 'quick', vendorName: 'Blinkit / Zepto', price: 178, eta: '18 mins' },
      { vendor: 'amazon', vendorName: 'BigBasket', price: 185, eta: 'Tomorrow, 7 AM' },
      { vendor: 'tata1mg', vendorName: 'Swiggy Instamart', price: 192, eta: '25 mins' },
    ],
  },
  {
    id: 'gc-5',
    name: 'Low-Sodium Rock Salt (Sendha)',
    pack: '1 kg pouch',
    healthTag: 'Low-Sodium Label',
    mrp: 120,
    bestVendor: 'amazon',
    quotes: [
      { vendor: 'quick', vendorName: 'Blinkit / Zepto', price: 99, eta: '18 mins' },
      { vendor: 'amazon', vendorName: 'BigBasket', price: 89, eta: 'Tomorrow, 7 AM' },
      { vendor: 'tata1mg', vendorName: 'Swiggy Instamart', price: 98, eta: '25 mins' },
    ],
  },
  {
    id: 'gc-6',
    name: 'Rolled Steel-Cut Oats',
    pack: '1 kg jar',
    healthTag: 'High-Fiber',
    mrp: 360,
    bestVendor: 'quick',
    quotes: [
      { vendor: 'quick', vendorName: 'Blinkit / Zepto', price: 298, eta: '18 mins' },
      { vendor: 'amazon', vendorName: 'BigBasket', price: 312, eta: 'Tomorrow, 7 AM' },
      { vendor: 'tata1mg', vendorName: 'Swiggy Instamart', price: 319, eta: '25 mins' },
    ],
  },
  {
    id: 'gc-7',
    name: 'Fresh Pomegranate & Papaya Basket',
    pack: '1.5 kg box',
    healthTag: 'Antioxidant',
    mrp: 320,
    bestVendor: 'quick',
    quotes: [
      { vendor: 'quick', vendorName: 'Blinkit / Zepto', price: 265, eta: '18 mins' },
      { vendor: 'amazon', vendorName: 'BigBasket', price: 279, eta: 'Tomorrow, 7 AM' },
      { vendor: 'tata1mg', vendorName: 'Swiggy Instamart', price: 285, eta: '25 mins' },
    ],
  },
  {
    id: 'gc-8',
    name: 'Sugar-Free Chyawanprash / Green Tea',
    pack: '50 tea bags',
    healthTag: 'Zero Sugar',
    mrp: 295,
    bestVendor: 'amazon',
    quotes: [
      { vendor: 'quick', vendorName: 'Blinkit / Zepto', price: 255, eta: '18 mins' },
      { vendor: 'amazon', vendorName: 'BigBasket', price: 238, eta: 'Tomorrow, 7 AM' },
      { vendor: 'tata1mg', vendorName: 'Swiggy Instamart', price: 249, eta: '25 mins' },
    ],
  },
];

export const INITIAL_CART_ITEMS: CartItem[] = [
  {
    id: 'cart-1',
    name: 'Telma 40mg (Telmisartan)',
    subtitle: 'Strip of 30 tablets • Rx verified',
    forMember: 'Appa',
    category: 'Medicine',
    quantity: '2 strips',
    units: 1,
    mrp: 680,
    bestVendor: 'tata1mg',
    tag: 'Rx Match',
    quotes: [
      { vendor: 'tata1mg', vendorName: 'Tata 1mg', price: 495, eta: 'Tomorrow, 11 AM' },
      { vendor: 'amazon', vendorName: 'Amazon Pharmacy', price: 540, eta: 'Tomorrow, 6 PM' },
      { vendor: 'quick', vendorName: 'Apollo 24/7', price: 585, eta: '2 hrs' },
    ],
  },
  {
    id: 'cart-2',
    name: 'Metformin SR 500mg + Vit D3',
    subtitle: '60 tablets + 4 weekly sachets',
    forMember: 'Appa',
    category: 'Medicine',
    quantity: '1 combo',
    units: 1,
    mrp: 540,
    bestVendor: 'amazon',
    quotes: [
      { vendor: 'tata1mg', vendorName: 'Tata 1mg', price: 432, eta: 'Tomorrow, 11 AM' },
      { vendor: 'amazon', vendorName: 'Amazon Pharmacy', price: 398, eta: 'Tomorrow, 6 PM' },
      { vendor: 'quick', vendorName: 'Apollo 24/7', price: 465, eta: '2 hrs' },
    ],
  },
  {
    id: 'cart-4',
    name: 'Rosuvastatin 10mg (30 tabs)',
    subtitle: 'Cholesterol care • Amma',
    forMember: 'Amma',
    category: 'Medicine',
    quantity: '1 strip',
    units: 1,
    mrp: 410,
    bestVendor: 'tata1mg',
    quotes: [
      { vendor: 'tata1mg', vendorName: 'Tata 1mg', price: 310, eta: 'Tomorrow, 11 AM' },
      { vendor: 'amazon', vendorName: 'Amazon Pharmacy', price: 334, eta: 'Tomorrow, 6 PM' },
      { vendor: 'quick', vendorName: 'Apollo 24/7', price: 368, eta: '2 hrs' },
    ],
  },
  {
    id: 'cart-3',
    name: 'Regular Chakki Atta (5 kg) & Oats',
    subtitle: 'Staple refill • AI swap available',
    forMember: 'Amma & Appa',
    category: 'Grocery',
    quantity: '1 bundle',
    units: 1,
    mrp: 590,
    bestVendor: 'quick',
    quotes: [
      { vendor: 'quick', vendorName: 'Blinkit / Zepto', price: 467, eta: '18 mins' },
      { vendor: 'amazon', vendorName: 'BigBasket', price: 482, eta: 'Tomorrow, 7 AM' },
      { vendor: 'tata1mg', vendorName: 'Swiggy Instamart', price: 499, eta: '25 mins' },
    ],
  },
  {
    id: 'cart-5',
    name: 'Refined Sunflower Oil (1 L)',
    subtitle: 'Kitchen staple • AI swap available',
    forMember: 'Amma & Appa',
    category: 'Grocery',
    quantity: '1 pouch',
    units: 1,
    mrp: 245,
    bestVendor: 'quick',
    quotes: [
      { vendor: 'quick', vendorName: 'Blinkit / Zepto', price: 215, eta: '18 mins' },
      { vendor: 'amazon', vendorName: 'BigBasket', price: 219, eta: 'Tomorrow, 7 AM' },
      { vendor: 'tata1mg', vendorName: 'Swiggy Instamart', price: 229, eta: '25 mins' },
    ],
  },
];

export const CITATION_SOURCES: Record<string, CitationSource> = {
  'lab-oct-2026': {
    id: 'lab-oct-2026',
    label: 'Source: Lab Report, Oct 2026',
    documentTitle: 'Comprehensive Senior Wellness Panel (PDF)',
    date: '14 Oct 2026',
    issuer: 'Sahyadri Diagnostics, Pune',
    pageRef: 'Page 2 • Glycemic & Renal Panel',
    excerpt:
      'HbA1c (HPLC): 7.1% (Ref: 4.0–5.6% normal, 5.7–6.4% pre-diabetic, ≥6.5% diabetic). Serum Creatinine: 1.18 mg/dL (Ref: 0.7–1.2 mg/dL). eGFR: 64 mL/min.',
    highlights: [
      'HbA1c increased +0.7% vs. Apr 2026 (6.4%)',
      'Creatinine remains within upper-normal limit',
      'Fasting Blood Glucose: 138 mg/dL',
    ],
  },
  'rx-cardio-2026': {
    id: 'rx-cardio-2026',
    label: 'Source: Dr. Kulkarni Rx, Sep 2026',
    documentTitle: 'Cardiology Follow-Up Prescription',
    date: '22 Sep 2026',
    issuer: 'Dr. M. Kulkarni, MD (Cardiology)',
    pageRef: 'Page 1 • Active Regimen',
    excerpt:
      'Continue Telmisartan 40mg OD after breakfast. Avoid over-the-counter NSAID painkillers (ibuprofen/diclofenac) due to renal load and BP interaction.',
    highlights: [
      'BP reading in clinic: 128/78 mmHg',
      'Explicit caution: Avoid OTC NSAIDs',
      'Next cardiology review: Jan 2027',
    ],
  },
  'allergy-2025': {
    id: 'allergy-2025',
    label: 'Source: Discharge Note, Nov 2025',
    documentTitle: 'Hospital Day-Care Discharge Summary',
    date: '09 Nov 2025',
    issuer: 'Deenanath Mangeshkar Hospital, Pune',
    pageRef: 'Header • Allergy Alert',
    excerpt:
      'Documented moderate urticarial rash with Sulfonamide antibiotics (Cotrimoxazole). Penicillin tolerated without reaction.',
    highlights: [
      'Avoid: Sulfa-based antibiotics',
      'Safe alternative noted: Amoxicillin / Azithromycin',
    ],
  },
  'scan-new-doc': {
    id: 'scan-new-doc',
    label: 'Source: Uploaded Rx, Dec 2026',
    documentTitle: 'Annual Eye & Diabetes Checkup Note',
    date: '19 Dec 2026',
    issuer: 'Dr. S. Deshmukh (Ophthalmology)',
    pageRef: 'Page 1 • AI Extracted',
    excerpt:
      'No diabetic retinopathy detected. Mild dry eyes noted — Carboxymethylcellulose 0.5% drops prescribed twice daily. Recheck retina in 12 months.',
    highlights: [
      'Retina clear — good annual baseline',
      'Added lubricating eye drops (twice daily)',
    ],
  },
};

export const LAB_TRENDS: LabTrendSeries[] = [
  {
    id: 'hba1c',
    name: 'HbA1c (3-Month Sugar Avg)',
    member: 'Appa',
    unit: '%',
    normalRange: 'Target < 6.5%',
    maxThreshold: 6.5,
    latestNote: 'Up 0.7% since April — low-GI diet swap suggested in Daily Care.',
    citationId: 'lab-oct-2026',
    points: [
      { month: 'Jan', value: 6.2 },
      { month: 'Mar', value: 6.3 },
      { month: 'May', value: 6.4 },
      { month: 'Jul', value: 6.6, flagged: true },
      { month: 'Sep', value: 6.9, flagged: true },
      { month: 'Oct', value: 7.1, flagged: true },
    ],
  },
  {
    id: 'creatinine',
    name: 'Serum Creatinine (Kidney)',
    member: 'Appa',
    unit: 'mg/dL',
    normalRange: 'Ref 0.7 – 1.2',
    maxThreshold: 1.2,
    latestNote: 'Stable near upper-normal; stay hydrated & avoid OTC painkillers.',
    citationId: 'lab-oct-2026',
    points: [
      { month: 'Jan', value: 0.98 },
      { month: 'Mar', value: 1.02 },
      { month: 'May', value: 1.06 },
      { month: 'Jul', value: 1.11 },
      { month: 'Sep', value: 1.15 },
      { month: 'Oct', value: 1.18, flagged: true },
    ],
  },
  {
    id: 'ldl-amma',
    name: 'LDL Cholesterol (Heart)',
    member: 'Amma',
    unit: 'mg/dL',
    normalRange: 'Target < 100',
    maxThreshold: 100,
    latestNote: 'Improved nicely on Rosuvastatin 10mg — keep heart-safe cooking oil.',
    citationId: 'lab-oct-2026',
    points: [
      { month: 'Jan', value: 124, flagged: true },
      { month: 'Mar', value: 118, flagged: true },
      { month: 'May', value: 112, flagged: true },
      { month: 'Jul', value: 105, flagged: true },
      { month: 'Sep', value: 98 },
      { month: 'Oct', value: 94 },
    ],
  },
  {
    id: 'vitd-amma',
    name: 'Vitamin D (25-OH)',
    member: 'Amma',
    unit: 'ng/mL',
    normalRange: 'Target > 30',
    maxThreshold: 80,
    latestNote: 'Climbing steadily after weekly Calcium D3 supplementation.',
    citationId: 'lab-oct-2026',
    points: [
      { month: 'Jan', value: 19 },
      { month: 'Mar', value: 22 },
      { month: 'May', value: 26 },
      { month: 'Jul', value: 29 },
      { month: 'Sep', value: 33 },
      { month: 'Oct', value: 36 },
    ],
  },
];

export const CITY_ADDRESS_PRESETS: Array<{
  city: 'Pune' | 'Bengaluru' | 'Mumbai';
  area: string;
  flat: string;
  landmark: string;
  coordsLabel: string;
}> = [
  {
    city: 'Pune',
    area: 'Kothrud',
    flat: 'Flat 402, Shivam Heights',
    landmark: 'Near Karve Statue',
    coordsLabel: '18.5074° N, 73.8077° E',
  },
  {
    city: 'Bengaluru',
    area: 'Indiranagar',
    flat: 'House 18, 12th Main Rd',
    landmark: 'Near BDA Complex',
    coordsLabel: '12.9719° N, 77.6412° E',
  },
  {
    city: 'Mumbai',
    area: 'Dadar West',
    flat: 'Flat 9B, Sea Breeze CHS',
    landmark: 'Near Shivaji Park',
    coordsLabel: '19.0178° N, 72.8478° E',
  },
];

export const STARTER_CART_CATALOG = [
  // Medicines
  {
    id: 'st-med-1',
    name: 'Telmisartan 40mg (WHO-GMP Generic)',
    pack: '2 strips (60 tabs)',
    category: 'Medicines' as const,
    mrp: 495,
    bestPrice: 186,
    bestVendor: 'tata1mg' as const,
    bestVendorName: 'Tata 1mg',
    eta: 'Tomorrow, 11 AM',
    isVeg: true,
    isJain: true,
    isBpSafe: true,
    isDiabeticFriendly: true,
    swapHint: {
      label: 'Brand → Same-salt generic (-₹309)',
      replacementName: 'Telma 40mg (Brand)',
      replacementPrice: 495,
    },
  },
  {
    id: 'st-med-2',
    name: 'Rosuvastatin 10mg + Calcium D3',
    pack: '30 tablets + 4 sachets',
    category: 'Medicines' as const,
    mrp: 410,
    bestPrice: 310,
    bestVendor: 'amazon' as const,
    bestVendorName: 'Amazon Pharmacy',
    eta: 'Tomorrow, 6 PM',
    isVeg: true,
    isJain: true,
    isBpSafe: true,
    isDiabeticFriendly: true,
  },
  // Veggies & Greens
  {
    id: 'st-veg-1',
    name: 'Fresh Palak, Methi & Coriander Pack',
    pack: '750 g farm-fresh',
    category: 'Veggies & Greens' as const,
    mrp: 110,
    bestPrice: 82,
    bestVendor: 'quick' as const,
    bestVendorName: 'Blinkit / Zepto',
    eta: '18 mins',
    isVeg: true,
    isJain: true,
    isBpSafe: true,
    isDiabeticFriendly: true,
  },
  {
    id: 'st-veg-2',
    name: 'Gavrani Methi & Drumstick (Pune Local)',
    pack: '500 g local harvest',
    category: 'Veggies & Greens' as const,
    mrp: 95,
    bestPrice: 68,
    bestVendor: 'quick' as const,
    bestVendorName: 'Blinkit / Zepto',
    eta: '18 mins',
    isVeg: true,
    isJain: true,
    isBpSafe: true,
    isDiabeticFriendly: true,
    regionalCity: 'Pune' as const,
  },
  {
    id: 'st-veg-3',
    name: 'Moringa Soppu & Curry Greens (Bengaluru)',
    pack: '500 g local greens',
    category: 'Veggies & Greens' as const,
    mrp: 90,
    bestPrice: 64,
    bestVendor: 'quick' as const,
    bestVendorName: 'Blinkit / Zepto',
    eta: '18 mins',
    isVeg: true,
    isJain: true,
    isBpSafe: true,
    isDiabeticFriendly: true,
    regionalCity: 'Bengaluru' as const,
  },
  {
    id: 'st-veg-4',
    name: 'Konkan Shevga & Alu Leaves (Mumbai)',
    pack: '500 g local greens',
    category: 'Veggies & Greens' as const,
    mrp: 105,
    bestPrice: 76,
    bestVendor: 'quick' as const,
    bestVendorName: 'Blinkit / Zepto',
    eta: '18 mins',
    isVeg: true,
    isJain: true,
    isBpSafe: true,
    isDiabeticFriendly: true,
    regionalCity: 'Mumbai' as const,
  },
  {
    id: 'st-veg-5',
    name: 'Red Onion, Garlic & Ginger Combo',
    pack: '1.5 kg kitchen base',
    category: 'Veggies & Greens' as const,
    mrp: 140,
    bestPrice: 105,
    bestVendor: 'quick' as const,
    bestVendorName: 'Blinkit / Zepto',
    eta: '18 mins',
    isVeg: true,
    isJain: false,
    isBpSafe: true,
    isDiabeticFriendly: true,
  },
  // Staples
  {
    id: 'st-stp-1',
    name: 'Khapli Low-GI Multigrain Atta',
    pack: '5 kg bag',
    category: 'Staples' as const,
    mrp: 490,
    bestPrice: 422,
    bestVendor: 'quick' as const,
    bestVendorName: 'Blinkit / Zepto',
    eta: '18 mins',
    isVeg: true,
    isJain: true,
    isBpSafe: true,
    isDiabeticFriendly: true,
    swapHint: {
      label: 'Low-GI swap vs regular chakki atta',
      replacementName: 'Regular Chakki Atta (5 kg)',
      replacementPrice: 467,
    },
  },
  {
    id: 'st-stp-2',
    name: 'Solapuri Shengdana & Jowar Bhakri Flour',
    pack: '2 kg local staple',
    category: 'Staples' as const,
    mrp: 240,
    bestPrice: 194,
    bestVendor: 'amazon' as const,
    bestVendorName: 'BigBasket',
    eta: 'Tomorrow, 7 AM',
    isVeg: true,
    isJain: true,
    isBpSafe: true,
    isDiabeticFriendly: true,
    regionalCity: 'Pune' as const,
  },
  {
    id: 'st-stp-3',
    name: 'Sprouted Ragi Flour & Filter Coffee',
    pack: '1.5 kg local combo',
    category: 'Staples' as const,
    mrp: 310,
    bestPrice: 258,
    bestVendor: 'amazon' as const,
    bestVendorName: 'BigBasket',
    eta: 'Tomorrow, 7 AM',
    isVeg: true,
    isJain: true,
    isBpSafe: true,
    isDiabeticFriendly: true,
    regionalCity: 'Bengaluru' as const,
  },
  {
    id: 'st-stp-4',
    name: 'Wada Kolam Rice & Ratnagiri Kokam',
    pack: '2 kg coastal staple',
    category: 'Staples' as const,
    mrp: 295,
    bestPrice: 248,
    bestVendor: 'amazon' as const,
    bestVendorName: 'BigBasket',
    eta: 'Tomorrow, 7 AM',
    isVeg: true,
    isJain: true,
    isBpSafe: true,
    isDiabeticFriendly: true,
    regionalCity: 'Mumbai' as const,
  },
  // Meat / Protein
  {
    id: 'st-pro-1',
    name: 'Free-Range Farm Eggs (Pack of 12)',
    pack: '12 fresh eggs',
    category: 'Meat/Protein' as const,
    mrp: 195,
    bestPrice: 162,
    bestVendor: 'quick' as const,
    bestVendorName: 'Blinkit / Zepto',
    eta: '18 mins',
    isVeg: false,
    isJain: false,
    isBpSafe: true,
    isDiabeticFriendly: true,
  },
  {
    id: 'st-pro-2',
    name: 'Lean Boneless Chicken Breast',
    pack: '500 g antibiotic-free',
    category: 'Meat/Protein' as const,
    mrp: 290,
    bestPrice: 245,
    bestVendor: 'quick' as const,
    bestVendorName: 'Blinkit / Zepto',
    eta: '18 mins',
    isVeg: false,
    isJain: false,
    isBpSafe: true,
    isDiabeticFriendly: true,
  },
];

export const MEMBER_ER_PROFILES: Record<
  string,
  {
    displayName: string;
    ageGender: string;
    bloodGroup: string;
    allergies: string;
    alertBanner: string;
    meds: Array<{ name: string; dose: string }>;
    doctor: string;
  }
> = {
  Appa: {
    displayName: 'Appa',
    ageGender: '71 M',
    bloodGroup: 'O+',
    allergies: 'Sulfa Antibiotics (Cotrimoxazole) — Moderate skin rash (2025)',
    alertBanner: 'No OTC painkillers (NSAIDs) without doctor approval',
    meds: [
      { name: 'Telmisartan 40mg (Telma 40)', dose: '1 tab morning' },
      { name: 'Metformin SR 500mg', dose: '1 tab dinner' },
      { name: 'Vitamin D3 60K IU', dose: 'Weekly sachet' },
    ],
    doctor: 'Dr. M. Kulkarni • Cardiologist, Sahyadri Hospital',
  },
  Amma: {
    displayName: 'Amma',
    ageGender: '66 F',
    bloodGroup: 'B+',
    allergies: 'No known severe drug allergies (mild dust sensitivity)',
    alertBanner: 'Monitor evening cholesterol dose & hydration',
    meds: [
      { name: 'Rosuvastatin 10mg', dose: '1 tab after dinner' },
      { name: 'Calcium + Vitamin D3', dose: '1 tab evening' },
      { name: 'CMC 0.5% Eye Drops', dose: 'Twice daily' },
    ],
    doctor: 'Dr. S. Deshmukh • Senior Physician, Deenanath Hospital',
  },
};

export const INITIAL_TIMELINE_RECORDS: TimelineRecord[] = [
  {
    id: 'tl-1',
    date: '14 Oct 2026',
    title: 'HbA1c shifted to 7.1% (+0.7%)',
    member: 'Appa',
    type: 'Lab Report',
    summary:
      'Glycemic average crossed 6.5% target. Creatinine steady at 1.18 mg/dL. Doctor review recommended before next refill.',
    status: 'alert',
    citationId: 'lab-oct-2026',
  },
  {
    id: 'tl-2',
    date: '22 Sep 2026',
    title: 'Telmisartan 40mg • NSAID Caution',
    member: 'Appa',
    type: 'Prescription',
    summary:
      'Blood pressure well controlled (128/78). Avoid ibuprofen / diclofenac painkillers — can blunt BP control and strain kidneys.',
    status: 'attention',
    citationId: 'rx-cardio-2026',
  },
  {
    id: 'tl-3',
    date: '04 Aug 2026',
    title: 'Lipid Profile & Rosuvastatin 10mg',
    member: 'Amma',
    type: 'Medication',
    summary: 'LDL cholesterol improved to 94 mg/dL. Continue evening dose with dinner.',
    status: 'normal',
  },
  {
    id: 'tl-4',
    date: '09 Nov 2025',
    title: 'Allergy Alert: Sulfa Antibiotics',
    member: 'Appa',
    type: 'Allergy',
    summary: 'Moderate rash reported with Cotrimoxazole. Keep flagged on ER Summary.',
    status: 'alert',
    citationId: 'allergy-2025',
  },
];

export const INITIAL_VITAL_DOCS: VitalDocument[] = [
  {
    id: 'doc-1',
    title: 'Honda City — Car Insurance',
    category: 'Vehicle',
    identifier: 'MH-12-PQ-4482',
    expiryDate: '08 Jan 2027',
    status: 'Expiring Soon',
    provider: 'HDFC ERGO',
    ownerName: 'Appa',
    daysRemaining: 20,
    visibleToFamily: true,
  },
  {
    id: 'doc-2',
    title: 'Honda City — PUC Certificate',
    category: 'Vehicle',
    identifier: 'PUC-PN-902184',
    expiryDate: '27 Dec 2026',
    status: 'Renew Now',
    provider: 'RTO Pune',
    ownerName: 'Appa',
    daysRemaining: 8,
    visibleToFamily: true,
  },
  {
    id: 'doc-prop-1',
    title: 'Flat 402, Kothrud — Property Deed',
    category: 'Property',
    identifier: 'REG-PN-2011-4490',
    expiryDate: 'Permanent • Original in Locker',
    status: 'Permanent',
    provider: 'Sub-Registrar, Pune',
    ownerName: 'Appa & Amma',
    daysRemaining: 9999,
    visibleToFamily: false,
  },
  {
    id: 'doc-3',
    title: 'Kent RO Water Purifier AMC',
    category: 'Appliance',
    identifier: 'AMC-KNT-2026-88',
    expiryDate: '19 May 2027',
    status: 'Valid',
    provider: 'Kent Care India',
    ownerName: 'Amma',
    daysRemaining: 151,
    visibleToFamily: true,
  },
  {
    id: 'doc-4',
    title: 'LG Inverter Fridge Warranty',
    category: 'Appliance',
    identifier: 'SN-LG44920X',
    expiryDate: '12 Aug 2028',
    status: 'Valid',
    provider: 'LG Electronics',
    ownerName: 'Amma',
    daysRemaining: 602,
    visibleToFamily: true,
  },
];

export const ER_SUMMARY_TRANSLATIONS: Record<
  LocalLanguage,
  {
    languageLabel: string;
    sheetTitle: string;
    sheetSubtitle: string;
    allergyHeader: string;
    medsHeader: string;
    alertsHeader: string;
    contactsHeader: string;
    instructions: string;
    emergencyBanner: string;
    allergyDetail: string;
    alertDetail: string;
  }
> = {
  en: {
    languageLabel: 'English',
    sheetTitle: '1-Page ER & Doctor Summary',
    sheetSubtitle: `Generated by ${APP_CONFIG.appName} Health Hub • Ready to show triage nurse`,
    allergyHeader: 'CRITICAL ALLERGIES',
    medsHeader: 'CURRENT MEDICATIONS',
    alertsHeader: 'RECENT LAB & INTERACTION FLAGS',
    contactsHeader: 'PRIMARY FAMILY & DOCTOR CONTACTS',
    instructions: 'Show this screen first during an ER visit or routine doctor consultation.',
    emergencyBanner: 'No OTC painkillers (NSAIDs) without doctor approval',
    allergyDetail: 'Sulfa Antibiotics (Cotrimoxazole) — Moderate skin rash (2025)',
    alertDetail: 'HbA1c rose to 7.1% (Oct 2026); Creatinine upper-normal at 1.18 mg/dL.',
  },
  hi: {
    languageLabel: 'हिंदी',
    sheetTitle: '1-पेज इमरजेंसी और डॉक्टर सारांश',
    sheetSubtitle: `${APP_CONFIG.appName} हेल्थ हब द्वारा तैयार • डॉक्टर को तुरंत दिखाने के लिए`,
    allergyHeader: 'गंभीर एलर्जी',
    medsHeader: 'वर्तमान दवाइयाँ',
    alertsHeader: 'हाल की जाँच और सावधानी अलर्ट',
    contactsHeader: 'परिवार और डॉक्टर संपर्क',
    instructions: 'अस्पताल या डॉक्टर से मिलते समय सबसे पहले यह पेज दिखाएँ।',
    emergencyBanner: 'डॉक्टर से पूछे बिना कोई भी दर्द-निवारक गोली (NSAID) न दें',
    allergyDetail: 'सल्फा एंटीबायोटिक्स (Cotrimoxazole) — त्वचा पर लाल चकत्ते (2025)',
    alertDetail: 'HbA1c बढ़कर 7.1% हुआ (अक्तूबर 2026); क्रिएटिनिन 1.18 mg/dL (सीमा के करीब)।',
  },
  mr: {
    languageLabel: 'मराठी',
    sheetTitle: '१-पृष्ठ आपत्कालीन व डॉक्टर सारांश',
    sheetSubtitle: `${APP_CONFIG.appName} हेल्थ हबने तयार केले • डॉक्टरांना दाखवण्यासाठी सज्ज`,
    allergyHeader: 'गंभीर अ‍ॅलर्जी',
    medsHeader: 'सध्या सुरू असलेली औषधे',
    alertsHeader: 'अलीकडील रिपोर्ट व औषध सूचना',
    contactsHeader: 'कुटुंब व डॉक्टरांचे संपर्क',
    instructions: 'रुग्णालयात किंवा डॉक्टरांच्या भेटीत सर्वप्रथम हे पान दाखवा.',
    emergencyBanner: 'डॉक्टरांच्या सल्ल्याशिवाय वेदनाशामक गोळ्या (NSAID) देऊ नका',
    allergyDetail: 'सल्फा अँटीबायोटिक्स (Cotrimoxazole) — त्वचेवर पुरळ (2025)',
    alertDetail: 'HbA1c ७.१% वर पोहोचले (ऑक्टोबर २०२६); क्रिएटिनिन १.१८ mg/dL.',
  },
};

export const INITIAL_WEALTH_ASSETS: WealthAsset[] = [
  {
    id: 'w-1',
    title: 'SBI Senior Citizen FD',
    institution: 'State Bank of India • Kothrud Branch',
    category: 'FD',
    ownerName: 'Appa',
    valueAmount: 1500000,
    displayValueLabel: '₹15,00,000',
    valueCaption: '7.5% p.a. • Quarterly payout',
    maturityOrRenewal: 'Matures 14 Mar 2028',
    nomineeName: 'Amma (100%)',
    nomineeStatus: 'Verified',
    referenceCode: 'FD •••• 7824',
    visibleToFamily: true,
    reminderEnabled: true,
  },
  {
    id: 'w-2',
    title: 'HDFC Balanced Advantage Fund',
    institution: 'HDFC Mutual Fund • Direct Growth',
    category: 'Mutual Fund',
    ownerName: 'Appa',
    valueAmount: 840000,
    displayValueLabel: '₹8,40,000',
    valueCaption: 'Folio active • +12.4% XIRR',
    maturityOrRenewal: 'Open-ended • Liquidity T+2',
    nomineeName: 'Update required',
    nomineeStatus: 'Action Needed',
    referenceCode: 'FOLIO •••• 1903',
    visibleToFamily: true,
    reminderEnabled: true,
  },
  {
    id: 'w-3',
    title: 'Senior Care Health Floater',
    institution: 'Star Health • Family Cover',
    category: 'Health Insurance',
    ownerName: 'Amma & Appa',
    valueAmount: 1000000,
    displayValueLabel: '₹10,00,000 Cover',
    valueCaption: 'Cashless at Sahyadri & Deenanath',
    maturityOrRenewal: 'Renews 04 Feb 2027',
    nomineeName: 'Arjun (100%)',
    nomineeStatus: 'Verified',
    referenceCode: 'POL •••• 4412',
    visibleToFamily: true,
    reminderEnabled: true,
  },
  {
    id: 'w-4',
    title: 'Private Reserve FD — Personal',
    institution: 'ICICI Bank • Joint Savings Sweep',
    category: 'FD',
    ownerName: 'Amma',
    valueAmount: 650000,
    displayValueLabel: '₹6,50,000',
    valueCaption: '7.1% p.a. • Auto-renew enabled',
    maturityOrRenewal: 'Matures 29 Nov 2027',
    nomineeName: 'Appa (100%)',
    nomineeStatus: 'Verified',
    referenceCode: 'FD •••• 5091',
    visibleToFamily: false,
    reminderEnabled: true,
  },
  {
    id: 'w-5',
    title: 'LIC Jeevan Anand Policy',
    institution: 'Life Insurance Corp. of India',
    category: 'Term Insurance',
    ownerName: 'Appa',
    valueAmount: 1200000,
    displayValueLabel: '₹12,00,000 Cover',
    valueCaption: 'Annual premium ₹28,400 paid',
    maturityOrRenewal: 'Matures 10 Oct 2030',
    nomineeName: 'Amma (100%)',
    nomineeStatus: 'Verified',
    referenceCode: 'POL •••• 8820',
    visibleToFamily: false,
    reminderEnabled: false,
  },
];

export const SCAM_EXAMPLES: ScamExample[] = [
  {
    id: 'scam-kyc',
    label: 'Fake KYC SMS',
    channel: 'SMS',
    sender: 'VM-612098 (Unverified)',
    previewText:
      'Dear SBI User, your YONO KYC expires TODAY. Account will be blocked in 2 hrs! Update immediately: http://sbi-kyc-verify-now.top/login',
    riskLevel: 'High Risk',
    riskScore: 96,
    redFlags: [
      'Fake threat: Banks never block accounts in 2 hours via SMS',
      'Suspicious web link (.top domain, not sbi.co.in)',
      'Sent from an unverified personal-style sender code',
    ],
    explanationEn:
      'This is a classic fake bank KYC scam trying to steal your net-banking password or OTP. Real banks never ask you to update KYC by clicking a short SMS link.',
    explanationLocal:
      'यह एक नकली बैंक KYC संदेश है। इसका मकसद आपका OTP या पासवर्ड चुराना है। असली बैंक कभी भी SMS लिंक पर क्लिक करके KYC अपडेट करने को नहीं कहते।',
    actionEn: 'Do NOT click the link or share any OTP. Safely ignore and delete this SMS.',
    actionLocal: 'इस लिंक पर क्लिक न करें और न ही कोई OTP बताएँ। इस संदेश को तुरंत हटा दें।',
  },
  {
    id: 'scam-digital-arrest',
    label: 'Digital Arrest Call',
    channel: 'Call Script',
    sender: '+91 93110 88214 (Unknown)',
    previewText:
      '"This is Inspector Rathore from Mumbai Crime Branch / CBI. A parcel in your name has illegal drugs. Stay on video call — you are under DIGITAL ARREST. Do not tell your family or we will freeze your bank account."',
    riskLevel: 'High Risk',
    riskScore: 99,
    redFlags: [
      '"Digital arrest" does NOT exist under Indian law',
      'Asks you to hide the call from your family',
      'Creates panic and demands money to "verify" innocence',
    ],
    explanationEn:
      'There is NO such thing as a "Digital Arrest" on a phone or video call. Police and CBI never conduct interrogations over WhatsApp/Skype or ask you to transfer money.',
    explanationLocal:
      'भारतीय कानून में "डिजिटल अरेस्ट" जैसा कुछ भी नहीं होता। पुलिस या CBI कभी भी वीडियो कॉल पर पूछताछ नहीं करते और न ही पैसे ट्रांसफर करने को कहते हैं।',
    actionEn: 'Hang up immediately. Call Arjun or dial 1930 (Cyber Crime Helpline) if worried.',
    actionLocal: 'कॉल तुरंत काट दें। चिंता हो तो तुरंत अर्जुन को फोन करें या 1930 पर कॉल करें।',
  },
  {
    id: 'scam-upi',
    label: 'Phishing UPI Link',
    channel: 'WhatsApp / Link',
    sender: 'Unknown WhatsApp Business',
    previewText:
      'Congratulations! You won ₹12,500 Electricity Bill Cashback. Tap here and enter your UPI PIN to receive money into your account instantly.',
    riskLevel: 'Suspicious',
    riskScore: 88,
    redFlags: [
      'Asks for UPI PIN to RECEIVE money (scam trap)',
      'Unexpected cashback reward from an unknown sender',
      'Urgent language pushing quick action',
    ],
    explanationEn:
      'Golden rule: You NEVER need to enter your UPI PIN to receive money. Entering your PIN always SENDS money out of your bank account.',
    explanationLocal:
      'सीधा नियम: पैसे प्राप्त करने के लिए कभी भी UPI PIN नहीं डालना पड़ता। PIN डालने से आपके खाते से पैसे कट जाते हैं।',
    actionEn: 'Close the message without tapping. We have quietly let your family know.',
    actionLocal: 'बिना क्लिक किए संदेश बंद कर दें। हमने आपके परिवार को शांत सूचना भेज दी है।',
  },
];

export const INITIAL_THREAT_LOG: ThreatLogEntry[] = [
  {
    id: 'th-1',
    timestamp: '4 mins ago',
    channel: 'SMS',
    sender: 'VM-612098',
    title: 'Fake SBI KYC Expiry SMS',
    snippet: 'YONO KYC expires TODAY. Account blocked in 2 hrs! http://sbi-kyc-verify-now.top',
    riskLevel: 'High Risk',
    riskScore: 96,
    whyFlagged: 'Uses an unverified .top phishing link and fake 2-hour account freeze threat.',
    parentWaSent: 'Replied to Amma: “FAKE SMS — do not click or share OTP.”',
    actionTaken: 'Awaiting your review',
    protectedMember: 'Amma',
    status: 'Needs Action',
    reviewed: false,
  },
  {
    id: 'th-2',
    timestamp: 'Today, 09:42 AM',
    channel: 'Call',
    sender: '+91 93110 88214',
    title: 'Digital Arrest Scam Call',
    snippet: 'Caller claimed CBI parcel arrest & asked Appa to stay on video call.',
    riskLevel: 'High Risk',
    riskScore: 99,
    whyFlagged: '“Digital Arrest” does not exist in Indian law. Reported 14x across Pune.',
    parentWaSent: 'Sent calm note to Appa: “Hang up — real police never video-interrogate.”',
    actionTaken: 'Awaiting your review',
    protectedMember: 'Appa',
    status: 'Needs Action',
    reviewed: false,
  },
  {
    id: 'th-3',
    timestamp: 'Yesterday, 04:15 PM',
    channel: 'Link',
    sender: 'bit.ly/pension-bonus',
    title: 'Pension Cashback Phishing Link',
    snippet: 'WhatsApp forward asking for UPI PIN to claim ₹12,500 bonus.',
    riskLevel: 'Suspicious',
    riskScore: 88,
    whyFlagged: 'UPI PIN is never required to receive money.',
    parentWaSent: 'Warned Amma before link was opened.',
    actionTaken: 'Sender blocked by Arjun',
    protectedMember: 'Amma',
    status: 'Blocked',
    reviewed: true,
  },
];

export const formatINR = (amount: number): string => {
  const numStr = Math.round(amount).toString();
  if (numStr.length <= 3) return `₹${numStr}`;
  const lastThree = numStr.slice(-3);
  const rest = numStr.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `₹${rest},${lastThree}`;
};
