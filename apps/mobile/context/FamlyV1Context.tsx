import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { PoCPlatformKey, PoCMatchSpec } from '../screens/poc/types';
import { catalogApi, type PersistedCartItemPayload } from '../services/catalogApi';

export type RuleKey =
  | 'bp_low_sodium'
  | 'gluten_free'
  | 'no_curd'
  | 'fresh_firstclub';

export interface ActiveRule {
  key: RuleKey;
  label: string;
  description: string;
  enabled: boolean;
}

export type RelationTag =
  | 'Mom'
  | 'Dad'
  | 'Spouse'
  | 'Sibling'
  | 'Grandparent'
  | 'Child'
  | 'Other';

export type FamilyLanguage =
  | 'English'
  | 'Hindi'
  | 'Hinglish'
  | 'Marathi'
  | 'Kannada'
  | 'Tamil'
  | 'Telugu'
  | 'Malayalam'
  | 'Gujarati'
  | 'Bengali';

export const SUPPORTED_FAMILY_LANGUAGES: FamilyLanguage[] = [
  'English',
  'Hindi',
  'Hinglish',
  'Marathi',
  'Kannada',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Gujarati',
  'Bengali',
];

export interface FamilyMember {
  id: string;
  callName: string; // e.g., Amma, Papa, Dadi, Nanu
  fullName: string;
  relationTag: RelationTag;
  phone: string;
  age: string;
  bloodGroup: string;
  pinCode: string;
  conditions: string;
  allergies: string;
  whatsappLinked: boolean;
  preferredLanguage?: FamilyLanguage;
}

export type RecordCategory =
  | 'Prescription'
  | 'Lab Report'
  | 'Hospital Visit'
  | 'Discharge Summary'
  | 'Vaccination / Other';

export interface HealthMedicine {
  id: string;
  memberId: string;
  name: string;
  shortLabel: string;
  dosage: string;
  timing: string;
  condition: string;
  store: 'tata_1mg' | 'amazon_pharmacy';
  defaultUrl: string;
  price: number;
  mrp: number;
  refillInDays: number;
  packLabel: string;
  sourceRxId?: string;
  sourceDoctor?: string;
  matchSpec: PoCMatchSpec;
}

export type RxSpecialty =
  | 'Cardiology'
  | 'Diabetes'
  | 'Ortho & Bone'
  | 'General / Viral'
  | 'Neuro / Eye';

export type RxStatus = 'active' | 'superseded' | 'archived';

export interface RxFileAttachment {
  id: string;
  name: string;
  pages: number;
  type: 'PDF' | 'Photo';
}

export interface RxExtractedMed {
  name: string;
  dosage: string;
  timing: string;
  condition?: string;
  store?: 'tata_1mg' | 'amazon_pharmacy';
  change?: 'new' | 'updated' | 'kept' | 'stopped';
  previousDosage?: string;
}

export interface SavedPrescription {
  id: string;
  title: string;
  doctor: string;
  specialty: RxSpecialty;
  date: string;
  version: number;
  status: RxStatus;
  fileName: string;
  files: RxFileAttachment[];
  linkedMedCount: number;
  extractedMeds: RxExtractedMed[];
  supersedesId?: string;
  supersededById?: string;
  overrideNote?: string;
  category: RecordCategory;
  memberId: string;
}

export interface AddOrOverrideRxInput {
  title: string;
  doctor: string;
  specialty: RxSpecialty;
  category?: RecordCategory;
  memberId?: string;
  files: RxFileAttachment[];
  extractedMeds: RxExtractedMed[];
  mode: 'new' | 'override' | 'keep_both';
  targetRxId?: string;
  overrideNote?: string;
  syncMedsToActive?: boolean;
}

export interface VoiceNoteItemSpec {
  id: string;
  spokenPhrase: string;
  category: 'Medicine' | 'Grocery';
  linkedHealthMedId?: string;
  baseName: string;
  packLabel: string;
  defaultStore: 'tata_1mg' | 'amazon_pharmacy' | 'amazon_now' | 'firstclub';
  basePrice: number;
  baseMrp: number;
  conflictRule?: RuleKey;
  conflictAction?: 'skip' | 'swap';
  conflictMessage?: string;
  swapName?: string;
  swapPrice?: number;
  swapReason?: string;
  freshRoutable?: boolean;
  whySuggested: string;
  url?: string;
}

export interface VoiceNote {
  id: string;
  sender: string;
  messageType?: 'voice' | 'text';
  duration: string;
  receivedAt: string;
  transcript: string;
  parsed: boolean;
  handledBy?: string | null;
  items: VoiceNoteItemSpec[];
}

export interface CartBasketItem {
  id: string;
  canonicalId?: string;
  sourceNoteId?: string;
  category: 'Medicine' | 'Grocery';
  name: string;
  shortLabel: string;
  originalSpoken?: string;
  packLabel: string;
  store: 'tata_1mg' | 'amazon_pharmacy' | 'amazon_now' | 'firstclub';
  subStoreLabel?: string | null;
  confirmedPin?: string | null;
  price: number;
  mrp: number;
  priceVerified?: boolean;
  qty: number;
  whySuggested: string;
  routingBadge?: string;
  status: 'active' | 'swapped' | 'skipped';
  conflictRule?: RuleKey;
  conflictMessage?: string;
  swapApplied?: boolean;
  swapOptionName?: string;
  swapOptionPrice?: number;
  swappedFrom?: {
    canonicalId?: string;
    name: string;
    shortLabel: string;
    price: number;
    mrp: number;
    priceVerified?: boolean;
    url: string;
    whySuggested: string;
  } | null;
  linkedHealthMedId?: string;
  url: string;
  verifiedAt?: string | null;
  matchSpec?: PoCMatchSpec;
}

export interface EmergencyContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
}

export interface EmergencyProfile {
  parentName: string;
  age: string;
  bloodGroup: string;
  allergiesConditions: string;
  preferredHospital: string;
  preferredHospitalPhone?: string;
  insurancePolicy: string;
  doctorPhonesByName?: Record<string, string>;
  contacts: EmergencyContact[];
}

export interface ApprovalEvent {
  id: string;
  title: string;
  detail: string;
  time: string;
  tone: 'emerald' | 'amber' | 'info';
}

export const HARDCODED_LIVE_URLS: Record<string, string> = {
  med_telma40: 'https://www.1mg.com/drugs/telma-40-tablet-340679',
  med_ecosprin75: 'https://www.1mg.com/drugs/ecosprin-75-tablet-40765',
  med_shelcal500: 'https://www.amazon.in/s?k=Shelcal+500mg',
  med_accuchek50: 'https://www.amazon.in/s?k=Accu-Chek+Active+50+strips',
};

export const HARDCODED_CART_URLS: Record<PoCPlatformKey, string> = {
  tata_1mg: 'https://www.1mg.com/cart',
  amazon_pharmacy: 'https://www.amazon.in/gp/cart/view.html',
};

const INITIAL_RULES: ActiveRule[] = [
  {
    key: 'bp_low_sodium',
    label: 'BP / Low Sodium',
    description: 'Prefer low-sodium items and flag high-salt snacks for Papa.',
    enabled: false,
  },
  {
    key: 'gluten_free',
    label: 'Gluten-Free',
    description: 'Swap regular wheat atta/snacks to gluten-free alternatives.',
    enabled: false,
  },
  {
    key: 'no_curd',
    label: 'No Curd',
    description: 'Skip curd/dahi requests or offer dairy-free alternatives.',
    enabled: false,
  },
  {
    key: 'fresh_firstclub',
    label: 'Fresh → FirstClub',
    description: 'Route fresh greens, veggies & dairy to FirstClub automatically.',
    enabled: false,
  },
];

const INITIAL_FAMILY: FamilyMember[] = [
  {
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
  },
  {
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
  },
];

const INITIAL_MEDS: HealthMedicine[] = [
  {
    id: 'med_telma40',
    memberId: 'fam_papa',
    name: 'Telma 40 Tablet',
    shortLabel: 'Telma 40 Tablet',
    dosage: '40 mg • 1 tab',
    timing: 'Morning after breakfast',
    condition: 'BP / Hypertension',
    store: 'tata_1mg',
    defaultUrl: HARDCODED_LIVE_URLS.med_telma40,
    price: 476,
    mrp: 530,
    refillInDays: 4,
    packLabel: 'Strip of 30',
    sourceRxId: 'rx-1',
    sourceDoctor: 'Dr. S. Kulkarni',
    matchSpec: {
      requiredGroups: [['telma'], ['40']],
      formTerms: ['tablet', 'strip'],
      packTerms: ['15', '30'],
      forbiddenTerms: ['combo', '80'],
    },
  },
  {
    id: 'med_ecosprin75',
    memberId: 'fam_papa',
    name: 'Ecosprin 75 Tablet',
    shortLabel: 'Ecosprin 75 Tablet',
    dosage: '75 mg • 1 tab',
    timing: 'Afternoon after lunch',
    condition: 'Cardiac care',
    store: 'tata_1mg',
    defaultUrl: HARDCODED_LIVE_URLS.med_ecosprin75,
    price: 6,
    mrp: 7,
    refillInDays: 9,
    packLabel: 'Strip of 14',
    sourceRxId: 'rx-1',
    sourceDoctor: 'Dr. S. Kulkarni',
    matchSpec: {
      requiredGroups: [['ecosprin'], ['75']],
      formTerms: ['tablet', 'strip'],
      packTerms: ['14', '75'],
      forbiddenTerms: ['150', 'combo'],
    },
  },
  {
    id: 'med_shelcal500',
    memberId: 'fam_amma',
    name: 'Shelcal 500mg',
    shortLabel: 'Shelcal 500mg',
    dosage: '500 mg + Vit D3',
    timing: 'Night after dinner',
    condition: 'Bone & Vitamin D',
    store: 'amazon_pharmacy',
    defaultUrl: HARDCODED_LIVE_URLS.med_shelcal500,
    price: 132,
    mrp: 155,
    refillInDays: 12,
    packLabel: 'Strip of 15',
    sourceRxId: 'rx-2',
    sourceDoctor: 'Dr. Meera Joshi',
    matchSpec: {
      requiredGroups: [['shelcal'], ['500']],
      formTerms: ['tablet'],
      packTerms: ['500'],
      forbiddenTerms: ['hd', 'xt', 'syrup'],
    },
  },
  {
    id: 'med_accuchek50',
    memberId: 'fam_papa',
    name: 'Accu-Chek Active 50 Strips',
    shortLabel: 'Accu-Chek Active 50 Strips',
    dosage: 'Glucose monitoring',
    timing: 'Fasting check (3x/week)',
    condition: 'Diabetes care',
    store: 'amazon_pharmacy',
    defaultUrl: HARDCODED_LIVE_URLS.med_accuchek50,
    price: 986,
    mrp: 1115,
    refillInDays: 6,
    packLabel: 'Box of 50 strips',
    sourceRxId: 'rx-2',
    sourceDoctor: 'Dr. Meera Joshi',
    matchSpec: {
      requiredGroups: [['accu'], ['active'], ['50']],
      formTerms: ['strip'],
      packTerms: ['50'],
      forbiddenTerms: ['instant', 'guide', '100'],
    },
  },
];

const INITIAL_PRESCRIPTIONS: SavedPrescription[] = [
  {
    id: 'rx-1',
    memberId: 'fam_papa',
    category: 'Prescription',
    title: 'BP & Cardiac Follow-up Rx',
    doctor: 'Dr. S. Kulkarni',
    specialty: 'Cardiology',
    date: '14 Dec 2026',
    version: 2,
    status: 'active',
    fileName: 'Papa_Rx_Kulkarni_Dec26.pdf',
    files: [
      { id: 'f-1a', name: 'Papa_Rx_Kulkarni_Dec26.pdf', pages: 2, type: 'PDF' },
      { id: 'f-1b', name: 'ECG_Note_Dec26.jpg', pages: 1, type: 'Photo' },
    ],
    linkedMedCount: 2,
    supersedesId: 'rx-old-1',
    overrideNote:
      'Follow-up visit: upgraded Telma 20 (evening) to Telma 40 (morning after breakfast) and continued Ecosprin 75.',
    extractedMeds: [
      {
        name: 'Telma 40 Tablet',
        dosage: '40 mg • 1 tab',
        timing: 'Morning after breakfast',
        condition: 'BP / Hypertension',
        store: 'tata_1mg',
        change: 'updated',
        previousDosage: '20 mg • 1 tab (Evening)',
      },
      {
        name: 'Ecosprin 75 Tablet',
        dosage: '75 mg • 1 tab',
        timing: 'Afternoon after lunch',
        condition: 'Cardiac care',
        store: 'tata_1mg',
        change: 'kept',
      },
    ],
  },
  {
    id: 'rx-2',
    memberId: 'fam_amma',
    category: 'Prescription',
    title: 'Bone Health & Vit D Prescription',
    doctor: 'Dr. Meera Joshi',
    specialty: 'Ortho & Bone',
    date: '02 Dec 2026',
    version: 1,
    status: 'active',
    fileName: 'Amma_Rx_Joshi_Dec26.pdf',
    files: [
      { id: 'f-2a', name: 'Amma_Rx_Joshi_Dec26.pdf', pages: 1, type: 'PDF' },
    ],
    linkedMedCount: 1,
    extractedMeds: [
      {
        name: 'Shelcal 500mg',
        dosage: '500 mg + Vit D3',
        timing: 'Night after dinner',
        condition: 'Bone & Vitamin D',
        store: 'amazon_pharmacy',
        change: 'kept',
      },
    ],
  },
  {
    id: 'rx-3',
    memberId: 'fam_papa',
    category: 'Lab Report',
    title: 'HbA1c & Lipid Profile Report',
    doctor: 'SRL Diagnostics',
    specialty: 'Diabetes',
    date: '28 Nov 2026',
    version: 1,
    status: 'active',
    fileName: 'Papa_HbA1c_Nov26.pdf',
    files: [
      { id: 'f-3a', name: 'Papa_HbA1c_Nov26.pdf', pages: 3, type: 'PDF' },
    ],
    linkedMedCount: 1,
    extractedMeds: [
      {
        name: 'Accu-Chek Active 50 Strips',
        dosage: 'Glucose monitoring',
        timing: 'Fasting check (3x/week)',
        condition: 'Diabetes care',
        store: 'amazon_pharmacy',
        change: 'kept',
      },
    ],
  },
  {
    id: 'rx-old-1',
    memberId: 'fam_papa',
    category: 'Prescription',
    title: 'Initial Hypertension Rx',
    doctor: 'Dr. S. Kulkarni',
    specialty: 'Cardiology',
    date: '12 Sep 2026',
    version: 1,
    status: 'superseded',
    fileName: 'Papa_Rx_Kulkarni_Sep26.pdf',
    files: [
      { id: 'f-0a', name: 'Papa_Rx_Kulkarni_Sep26.pdf', pages: 1, type: 'PDF' },
    ],
    linkedMedCount: 2,
    supersededById: 'rx-1',
    overrideNote:
      'Replaced by Dec 2026 follow-up — dose upgraded from Telma 20 to Telma 40.',
    extractedMeds: [
      {
        name: 'Telma 20 Tablet',
        dosage: '20 mg • 1 tab',
        timing: 'Evening after dinner',
        condition: 'BP / Hypertension',
        store: 'tata_1mg',
        change: 'stopped',
      },
      {
        name: 'Ecosprin 75 Tablet',
        dosage: '75 mg • 1 tab',
        timing: 'Afternoon after lunch',
        condition: 'Cardiac care',
        store: 'tata_1mg',
        change: 'kept',
      },
    ],
  },
];

const VOICE_NOTE_POOL: VoiceNote[] = [
  {
    id: 'vn-1',
    sender: 'Papa',
    duration: '0:14',
    receivedAt: 'Just now',
    transcript: 'BP wali goli, dahi, normal atta, aur fresh palak mangwa do.',
    parsed: false,
    items: [
      {
        id: 'vni-1-bp',
        spokenPhrase: 'BP wali goli',
        category: 'Medicine',
        linkedHealthMedId: 'med_telma40',
        baseName: 'Telma 40 Tablet',
        packLabel: 'Strip of 30',
        defaultStore: 'tata_1mg',
        basePrice: 476,
        baseMrp: 530,
        whySuggested: "Matched Papa's active BP med in Health (Telma 40)",
      },
      {
        id: 'vni-1-curd',
        spokenPhrase: 'dahi',
        category: 'Grocery',
        baseName: 'Fresh Curd / Dahi (400g)',
        packLabel: '400 g Cup',
        defaultStore: 'firstclub',
        basePrice: 48,
        baseMrp: 52,
        conflictRule: 'no_curd',
        conflictAction: 'skip',
        conflictMessage: 'Skipped curd (Avoid curd-based rule)',
        swapName: 'Almond Unsweetened Yogurt',
        swapPrice: 120,
        swapReason: 'Dairy-free substitute matching your No Curd rule',
        freshRoutable: true,
        whySuggested: 'Flagged by your active No Curd rule',
      },
      {
        id: 'vni-1-atta',
        spokenPhrase: 'normal atta',
        category: 'Grocery',
        baseName: 'Regular Wheat Atta (2 kg)',
        packLabel: '2 kg Bag',
        defaultStore: 'amazon_pharmacy',
        basePrice: 138,
        baseMrp: 155,
        conflictRule: 'gluten_free',
        conflictAction: 'swap',
        conflictMessage: 'Swapped to Gluten-Free Atta',
        swapName: 'Gluten-Free Atta (2 kg)',
        swapPrice: 245,
        swapReason: 'Swapped automatically for your Gluten-Free rule',
        whySuggested: 'Recommended based on Gluten-Free preference',
      },
      {
        id: 'vni-1-palak',
        spokenPhrase: 'fresh palak',
        category: 'Grocery',
        baseName: 'Fresh Palak Bunch (500g)',
        packLabel: '500 g',
        defaultStore: 'firstclub',
        basePrice: 45,
        baseMrp: 55,
        freshRoutable: true,
        whySuggested: "Recommended based on Papa's BP + Low Sodium preference",
      },
    ],
  },
  {
    id: 'vn-2',
    sender: 'Amma',
    messageType: 'text',
    duration: 'Text',
    receivedAt: '2 mins ago',
    transcript:
      'Shelcal aur sugar test strips bhej dena, aur ek Ecosprin bhi.',
    parsed: false,
    items: [
      {
        id: 'vni-2-shelcal',
        spokenPhrase: 'Shelcal',
        category: 'Medicine',
        linkedHealthMedId: 'med_shelcal500',
        baseName: 'Shelcal 500mg',
        packLabel: 'Strip of 15',
        defaultStore: 'amazon_pharmacy',
        basePrice: 132,
        baseMrp: 155,
        whySuggested: "Matched Amma's Vitamin D & bone care record in Health",
      },
      {
        id: 'vni-2-strips',
        spokenPhrase: 'sugar test strips',
        category: 'Medicine',
        linkedHealthMedId: 'med_accuchek50',
        baseName: 'Accu-Chek Active 50 Strips',
        packLabel: 'Box of 50 strips',
        defaultStore: 'amazon_pharmacy',
        basePrice: 986,
        baseMrp: 1115,
        whySuggested: 'Matches weekly fasting glucose monitoring in Health',
      },
      {
        id: 'vni-2-eco',
        spokenPhrase: 'Ecosprin',
        category: 'Medicine',
        linkedHealthMedId: 'med_ecosprin75',
        baseName: 'Ecosprin 75 Tablet',
        packLabel: 'Strip of 14',
        defaultStore: 'tata_1mg',
        basePrice: 6,
        baseMrp: 7,
        whySuggested: "Matched Papa's active cardiac med in Health",
      },
    ],
  },
  {
    id: 'vn-3',
    sender: 'Papa',
    duration: '0:09',
    receivedAt: '5 mins ago',
    transcript: 'Namkeen biscuits aur fresh methi la dena shaam tak.',
    parsed: false,
    items: [
      {
        id: 'vni-3-bisc',
        spokenPhrase: 'namkeen biscuits',
        category: 'Grocery',
        baseName: 'Salted Namkeen Biscuits',
        packLabel: '200 g Pack',
        defaultStore: 'amazon_pharmacy',
        basePrice: 60,
        baseMrp: 65,
        conflictRule: 'bp_low_sodium',
        conflictAction: 'swap',
        conflictMessage: 'Swapped to Low-Sodium Khapli Biscuits',
        swapName: 'Low-Sodium Khapli Biscuits',
        swapPrice: 110,
        swapReason: "Recommended based on Papa's BP + Low Sodium preference",
        whySuggested: "Protects Papa's BP by avoiding high-sodium biscuits",
      },
      {
        id: 'vni-3-methi',
        spokenPhrase: 'fresh methi',
        category: 'Grocery',
        baseName: 'Fresh Methi Leaves (250g)',
        packLabel: '250 g',
        defaultStore: 'firstclub',
        basePrice: 38,
        baseMrp: 45,
        freshRoutable: true,
        whySuggested: 'Fresh greens routed to FirstClub for same-day quality',
      },
    ],
  },
];

const INITIAL_EMERGENCY: EmergencyProfile = {
  parentName: '',
  age: '68 yrs',
  bloodGroup: 'B+',
  allergiesConditions: 'Hypertension (BP), Mild Diabetes (HbA1c 7.1%), Penicillin allergy, Avoid NSAIDs',
  preferredHospital: 'Deenanath Mangeshkar Hospital, Erandwane, Pune',
  insurancePolicy: 'HDFC ERGO Optima Secure • #HD-8841-2093',
  contacts: [
    { id: 'c1', name: 'Arjun Deshmukh', relation: 'Son (Primary)', phone: '+91 98200 11223' },
    { id: 'c2', name: 'Sunita Deshmukh', relation: 'Wife (Amma)', phone: '+91 98201 44120' },
  ],
};

export interface OrderRecord {
  id: string;
  title: string;
  stores: string[];
  total: number;
  saved: number;
  itemCount: number;
  externalOrderId?: string | null;
  confirmedVia?: string | null;
  pincode?: string | null;
  handledBy?: string | null;
  date: string;
  monthKey: 'Oct' | 'Nov' | 'Dec' | string;
  items: CartBasketItem[];
}

function normalizeCartKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(tablets?|tabs?|capsules?|caps?|strips?|pack|fresh|bunch|of|\d+\s*(?:g|kg|ml|l|tabs?|strips?))\b/g, ' ')
    .replace(/\bpalak\b/g, 'spinach')
    .replace(/\balsi\b/g, 'flaxseeds')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isSameCartItem(
  existing: { name: string; category: 'Medicine' | 'Grocery'; linkedHealthMedId?: string },
  incoming: { name: string; category: 'Medicine' | 'Grocery'; linkedHealthMedId?: string }
): boolean {
  if (incoming.linkedHealthMedId && existing.linkedHealthMedId === incoming.linkedHealthMedId) {
    return true;
  }
  if (existing.category !== incoming.category) return false;
  const a = normalizeCartKey(existing.name);
  const b = normalizeCartKey(incoming.name);
  return Boolean(a && b && a === b);
}

const INITIAL_CART_BASKET: CartBasketItem[] = [
  {
    id: 'seed-cart-telma',
    sourceNoteId: 'vn-3',
    category: 'Medicine',
    name: 'Telma 40 Tablet',
    shortLabel: 'Telma 40 Tablet',
    originalSpoken: 'BP wali goli',
    packLabel: 'Strip of 30',
    store: 'tata_1mg',
    price: 476,
    mrp: 530,
    qty: 1,
    whySuggested: "Matched Papa's active BP Rx (refill due in 4 days)",
    status: 'active',
    linkedHealthMedId: 'med_telma40',
    url: HARDCODED_LIVE_URLS.med_telma40,
    matchSpec: {
      requiredGroups: [['telma'], ['40']],
      formTerms: ['tablet', 'strip'],
      packTerms: ['15', '30'],
      forbiddenTerms: ['combo', '80'],
    },
  },
  {
    id: 'seed-cart-accu',
    sourceNoteId: 'vn-3',
    category: 'Medicine',
    name: 'Accu-Chek Active 50 Strips',
    shortLabel: 'Accu-Chek 50 Strips',
    originalSpoken: 'sugar test strips',
    packLabel: 'Box of 50 strips',
    store: 'amazon_pharmacy',
    price: 986,
    mrp: 1115,
    qty: 1,
    whySuggested: '₹42 cheaper on Amazon Pharmacy vs Tata 1mg',
    status: 'active',
    linkedHealthMedId: 'med_accuchek50',
    url: HARDCODED_LIVE_URLS.med_accuchek50,
    matchSpec: {
      requiredGroups: [['accu'], ['active'], ['50']],
      formTerms: ['strip'],
      packTerms: ['50'],
      forbiddenTerms: ['instant', 'guide', '100'],
    },
  },
  {
    id: 'seed-cart-bisc',
    sourceNoteId: 'vn-3',
    category: 'Grocery',
    name: 'Salted Namkeen Biscuits',
    shortLabel: 'Namkeen Biscuits',
    originalSpoken: 'namkeen biscuits',
    packLabel: '200 g Pack',
    store: 'firstclub',
    price: 60,
    mrp: 95,
    qty: 1,
    whySuggested: 'Lower-sodium swap available for BP care',
    status: 'active',
    conflictRule: 'bp_low_sodium',
    conflictAction: 'swap',
    conflictMessage: 'Consider low-sodium Khapli biscuits',
    swapApplied: false,
    swapOptionName: 'Low-Sodium Khapli Biscuits',
    swapOptionPrice: 78,
    url: 'https://www.amazon.in/s?k=Low+Sodium+Khapli+Biscuits',
  } as CartBasketItem,
  {
    id: 'seed-cart-methi',
    sourceNoteId: 'vn-3',
    category: 'Grocery',
    name: 'Fresh Methi Leaves (250g)',
    shortLabel: 'Fresh Methi',
    originalSpoken: 'fresh methi',
    packLabel: '250 g',
    store: 'firstclub',
    price: 38,
    mrp: 45,
    qty: 1,
    whySuggested: 'Fresh greens routed to FirstClub (same-day delivery)',
    status: 'active',
    url: 'https://www.amazon.in/s?k=Fresh+Methi+Leaves',
  },
];

const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: 'ord-dec-1',
    title: 'Monthly BP Refill & Essentials',
    stores: ['Tata 1mg', 'FirstClub'],
    total: 1240,
    saved: 420,
    itemCount: 5,
    date: '18 Dec',
    monthKey: 'Dec',
    items: INITIAL_CART_BASKET.slice(0, 2),
  },
  {
    id: 'ord-dec-2',
    title: 'Diabetes Strips & Pantry',
    stores: ['Amazon Pharmacy', 'FirstClub'],
    total: 1890,
    saved: 560,
    itemCount: 4,
    date: '04 Dec',
    monthKey: 'Dec',
    items: [INITIAL_CART_BASKET[1], INITIAL_CART_BASKET[3]],
  },
  {
    id: 'ord-nov-1',
    title: 'Amma & Papa Monthly Care Pack',
    stores: ['Tata 1mg', 'Amazon Pharmacy'],
    total: 2310,
    saved: 740,
    itemCount: 6,
    date: '15 Nov',
    monthKey: 'Nov',
    items: INITIAL_CART_BASKET.slice(0, 2),
  },
];

const INITIAL_APPROVALS: ApprovalEvent[] = [
  {
    id: 'ap-1',
    title: 'Active Meds Synced',
    detail: '4 medicines linked across Cart & Emergency Wallet',
    time: 'Today, 9:10 AM',
    tone: 'emerald',
  },
  {
    id: 'ap-2',
    title: 'Voice Note Received',
    detail: 'Papa sent 0:14 note — ready to parse in Cart',
    time: 'Just now',
    tone: 'info',
  },
];

interface FamlyV1ContextValue {
  onboardingCompleted: boolean;
  completeOnboarding: () => void;
  replayOnboarding: () => void;
  childName: string;
  childPhone: string;
  setChildInfo: (name: string, phone: string) => void;
  parentPhone: string;
  setParentPhone: (phone: string) => void;
  parentPinCode: string;
  setParentPinCode: (pin: string) => void;
  familyMembers: FamilyMember[];
  addFamilyMember: (member: Omit<FamilyMember, 'id'>) => FamilyMember;
  updateFamilyMember: (id: string, patch: Partial<FamilyMember>) => void;
  removeFamilyMember: (id: string) => void;
  profileSheetOpen: boolean;
  profileStartAdding: boolean;
  openProfileSheet: () => void;
  openAddMemberSheet: () => void;
  closeProfileSheet: () => void;
  preferredStores: Record<'tata_1mg' | 'amazon_pharmacy' | 'firstclub', boolean>;
  togglePreferredStore: (store: 'tata_1mg' | 'amazon_pharmacy' | 'firstclub') => void;
  rules: ActiveRule[];
  toggleRule: (key: RuleKey) => void;
  medicines: HealthMedicine[];
  addMedicine: (med: Omit<HealthMedicine, 'id' | 'matchSpec' | 'memberId'> & { memberId?: string }) => void;
  prescriptions: SavedPrescription[];
  addPrescription: (title: string, doctor: string) => void;
  addOrOverridePrescription: (input: AddOrOverrideRxInput) => SavedPrescription;
  restorePrescription: (rxId: string) => void;
  archivePrescription: (rxId: string) => void;
  voiceNotes: VoiceNote[];
  simulateIncomingVoiceNote: () => VoiceNote;
  parseVoiceNoteToCart: (noteId: string) => void;
  markVoiceNoteParsed: (noteId: string) => void;
  claimVoiceNote: (noteId: string, handlerName: string | null) => void;
  cartBasket: CartBasketItem[];
  orderHistory: OrderRecord[];
  completeStoreOrder: (
    store: 'tata_1mg' | 'amazon_pharmacy' | 'amazon_now' | 'firstclub',
    meta?: {
      externalOrderId?: string | null;
      confirmedVia?: string | null;
      pincode?: string | null;
      handledBy?: string | null;
    }
  ) => OrderRecord | null;
  reorderPastOrder: (orderId: string) => number;
  addCustomRequestToCart: (forWhom: string, text: string) => number;
  addResolvedCartItem: (item: {
    canonicalId?: string;
    sourceNoteId?: string;
    category: 'Medicine' | 'Grocery';
    name: string;
    packLabel: string;
    store: 'tata_1mg' | 'amazon_pharmacy' | 'amazon_now' | 'firstclub';
    subStoreLabel?: string | null;
    confirmedPin?: string | null;
    price: number;
    mrp: number;
    priceVerified?: boolean;
    qty?: number;
    replaceQty?: boolean;
    url: string;
    whySuggested: string;
    originalSpoken?: string;
    verifiedAt?: string | null;
  }) => void;
  rebuildBaseCart: () => number;
  toggleBasketSwap: (itemId: string) => void;
  applyCareSwapToCartItem: (
    itemId: string,
    newName: string,
    searchQuery: string,
    reason: string
  ) => void;
  undoCareSwapOnCartItem: (itemId: string) => void;
  restoreSkippedItem: (itemId: string) => void;
  updateBasketQty: (itemId: string, delta: number) => void;
  removeBasketItem: (itemId: string) => void;
  addMedToCart: (medId: string) => void;
  liveUrls: Record<string, string>;
  cartUrls: Record<PoCPlatformKey, string>;
  updateLiveUrl: (medId: string, url: string) => void;
  updateCartUrl: (platform: PoCPlatformKey, url: string) => void;
  resetLiveUrls: () => void;
  emergencyProfile: EmergencyProfile;
  updateEmergencyProfile: (patch: Partial<EmergencyProfile>) => void;
  updateEmergencyContact: (id: string, patch: Partial<EmergencyContact>) => void;
  shareEmergencyCardOnWhatsApp: () => Promise<void>;
  approvals: ApprovalEvent[];
  logApproval: (title: string, detail: string, tone?: ApprovalEvent['tone']) => void;
  buildFormattedEmergencyText: () => string;
}

const FamlyV1Context = createContext<FamlyV1ContextValue | null>(null);

export const FamlyV1Provider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);
  const [childName, setChildName] = useState('');
  const [childPhone, setChildPhone] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentPinCode, setParentPinCode] = useState('560066');
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>(INITIAL_FAMILY);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [profileStartAdding, setProfileStartAdding] = useState(false);
  const openProfileSheet = useCallback(() => {
    setProfileStartAdding(false);
    setProfileSheetOpen(true);
  }, []);
  const openAddMemberSheet = useCallback(() => {
    setProfileStartAdding(true);
    setProfileSheetOpen(true);
  }, []);
  const closeProfileSheet = useCallback(() => {
    setProfileSheetOpen(false);
    setProfileStartAdding(false);
  }, []);
  const [preferredStores, setPreferredStores] = useState<
    Record<'tata_1mg' | 'amazon_pharmacy' | 'firstclub', boolean>
  >({
    tata_1mg: true,
    amazon_pharmacy: true,
    firstclub: true,
  });
  const [rules, setRules] = useState<ActiveRule[]>(INITIAL_RULES);
  const [medicines, setMedicines] = useState<HealthMedicine[]>(INITIAL_MEDS);
  const [prescriptions, setPrescriptions] = useState<SavedPrescription[]>(
    INITIAL_PRESCRIPTIONS
  );
  const [voiceNotes, setVoiceNotes] = useState<VoiceNote[]>([
    { ...VOICE_NOTE_POOL[0], receivedAt: '10 mins ago', parsed: false },
    { ...VOICE_NOTE_POOL[1], receivedAt: '25 mins ago', parsed: false },
    { ...VOICE_NOTE_POOL[2], receivedAt: 'Yesterday', parsed: true },
  ]);
  const [nextPoolIdx, setNextPoolIdx] = useState(0);
  // Zero mock carts or fake historical orders — hydrate strictly from Firestore!
  const [cartBasket, setCartBasket] = useState<CartBasketItem[]>([]);
  const [orderHistory, setOrderHistory] = useState<OrderRecord[]>([]);
  const cartHydratedRef = useRef(false);

  useEffect(() => {
    let active = true;
    catalogApi.getCart().then((items) => {
      if (!active) return;
      if (items) {
        setCartBasket(
          items.map((it) => ({
            ...it,
            store: (it.store === 'amazon_now' || it.store === 'amazon_pharmacy' || it.store === 'tata_1mg' || it.store === 'firstclub'
              ? it.store
              : 'firstclub') as CartBasketItem['store'],
            conflictRule: it.conflictRule as RuleKey | undefined,
          }))
        );
      }
      cartHydratedRef.current = true;
    });
    catalogApi.listOrders().then((orders) => {
      if (!active || !orders) return;
      setOrderHistory(
        orders.map((o) => ({
          id: o.id,
          title: o.title,
          stores: o.stores,
          total: o.total,
          saved: o.saved,
          itemCount: o.item_count,
          externalOrderId: o.external_order_id ?? null,
          confirmedVia: o.confirmed_via ?? null,
          pincode: o.pincode ?? null,
          handledBy: (o as { handled_by?: string | null }).handled_by ?? null,
          date: o.date,
          monthKey: o.month_key || 'Dec',
          items: (o.items || []).map((it) => ({
            ...it,
            store: (it.store === 'amazon_now' || it.store === 'amazon_pharmacy' || it.store === 'tata_1mg' || it.store === 'firstclub'
              ? it.store
              : 'firstclub') as CartBasketItem['store'],
            conflictRule: it.conflictRule as RuleKey | undefined,
          })),
        }))
      );
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!cartHydratedRef.current) return;
    const timer = setTimeout(() => {
      const payload: PersistedCartItemPayload[] = cartBasket.map((b) => ({
        id: b.id,
        canonicalId: b.canonicalId,
        sourceNoteId: b.sourceNoteId,
        category: b.category,
        name: b.name,
        shortLabel: b.shortLabel,
        originalSpoken: b.originalSpoken,
        packLabel: b.packLabel,
        store: b.store,
        subStoreLabel: b.subStoreLabel ?? null,
        confirmedPin: b.confirmedPin ?? null,
        price: b.price,
        mrp: b.mrp,
        priceVerified: Boolean(b.priceVerified),
        qty: b.qty,
        whySuggested: b.whySuggested,
        routingBadge: b.routingBadge,
        status: b.status,
        conflictRule: b.conflictRule,
        conflictMessage: b.conflictMessage,
        swapApplied: b.swapApplied,
        swapOptionName: b.swapOptionName,
        swapOptionPrice: b.swapOptionPrice,
        linkedHealthMedId: b.linkedHealthMedId,
        url: b.url,
        verifiedAt: b.verifiedAt ?? null,
      }));
      void catalogApi.saveCart(payload);
    }, 350);
    return () => clearTimeout(timer);
  }, [cartBasket]);
  const [liveUrls, setLiveUrls] = useState<Record<string, string>>({
    ...HARDCODED_LIVE_URLS,
  });
  const [cartUrls, setCartUrls] = useState<Record<PoCPlatformKey, string>>({
    ...HARDCODED_CART_URLS,
  });
  const [emergencyProfile, setEmergencyProfile] =
    useState<EmergencyProfile>(INITIAL_EMERGENCY);
  const [approvals, setApprovals] = useState<ApprovalEvent[]>(INITIAL_APPROVALS);

  const logApproval = useCallback(
    (
      title: string,
      detail: string,
      tone: ApprovalEvent['tone'] = 'emerald'
    ) => {
      const now = new Date();
      const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setApprovals((prev) => [
        { id: `ap-${Date.now()}-${Math.random()}`, title, detail, time, tone },
        ...prev.slice(0, 7),
      ]);
    },
    []
  );

  // Re-evaluate cart rules live whenever a rule pill is toggled
  const applyRulesToItems = useCallback(
    (items: CartBasketItem[], nextRules: ActiveRule[]): CartBasketItem[] => {
      const isRuleOn = (key: RuleKey) =>
        nextRules.some((r) => r.key === key && r.enabled);
      return items.map((item) => {
        // Fresh routing rule
        let nextStore = item.store;
        let routingBadge = item.routingBadge;
        if (
          item.category === 'Grocery' &&
          (item.name.toLowerCase().includes('palak') ||
            item.name.toLowerCase().includes('methi') ||
            item.name.toLowerCase().includes('curd') ||
            item.name.toLowerCase().includes('yogurt'))
        ) {
          if (isRuleOn('fresh_firstclub')) {
            nextStore = 'firstclub';
            routingBadge = 'FirstClub (Fresh Rule)';
          } else {
            nextStore = 'amazon_pharmacy';
            routingBadge = undefined;
          }
        }

        // Conflict rule evaluation
        if (item.conflictRule) {
          const ruleActive = isRuleOn(item.conflictRule);
          if (!ruleActive) {
            return {
              ...item,
              store: nextStore,
              routingBadge,
              status: 'active',
              swapApplied: false,
            };
          }
          if (item.conflictRule === 'no_curd' && !item.swapApplied) {
            return {
              ...item,
              store: nextStore,
              routingBadge,
              status: 'skipped',
            };
          }
          if (
            (item.conflictRule === 'gluten_free' ||
              item.conflictRule === 'bp_low_sodium') &&
            item.swapOptionName
          ) {
            return {
              ...item,
              store: nextStore,
              routingBadge,
              status: 'swapped',
              swapApplied: true,
            };
          }
        }

        return { ...item, store: nextStore, routingBadge };
      });
    },
    []
  );

  const toggleRule = useCallback(
    (key: RuleKey) => {
      setRules((prev) => {
        const next = prev.map((r) =>
          r.key === key ? { ...r, enabled: !r.enabled } : r
        );
        setCartBasket((basket) => applyRulesToItems(basket, next));
        return next;
      });
    },
    [applyRulesToItems]
  );

  const addMedicine = useCallback(
    (med: Omit<HealthMedicine, 'id' | 'matchSpec' | 'memberId'> & { memberId?: string }) => {
      const id = `med_${Date.now()}`;
      const newMed: HealthMedicine = {
        ...med,
        id,
        memberId: med.memberId || familyMembers[0]?.id || 'fam_papa',
        matchSpec: {
          requiredGroups: [[med.name.split(' ')[0].toLowerCase()]],
          packTerms: [],
          forbiddenTerms: ['combo', 'pack of 2'],
        },
      };
      setMedicines((prev) => [newMed, ...prev]);
      setLiveUrls((prev) => ({ ...prev, [id]: med.defaultUrl }));
      logApproval('Medicine Added', `${med.name} synced to Cart & Emergency`, 'emerald');
    },
    [familyMembers, logApproval]
  );

  const addOrOverridePrescription = useCallback(
    (input: AddOrOverrideRxInput): SavedPrescription => {
      const dateStr = new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      const newId = `rx-${Date.now()}`;
      const cleanTitle = input.title.trim() || `${input.specialty} Prescription`;
      const cleanDoctor = input.doctor.trim() || 'Consulting Physician';
      const files: RxFileAttachment[] =
        input.files.length > 0
          ? input.files
          : [
              {
                id: `f-${Date.now()}`,
                name: `Rx_${Date.now().toString().slice(-4)}.pdf`,
                pages: 1,
                type: 'PDF',
              },
            ];

      const targetRx =
        input.mode === 'override' && input.targetRxId
          ? prescriptions.find((r) => r.id === input.targetRxId)
          : undefined;
      const version = targetRx ? targetRx.version + 1 : 1;

      const newRx: SavedPrescription = {
        id: newId,
        memberId: input.memberId || familyMembers[0]?.id || 'fam_papa',
        category: input.category || 'Prescription',
        title: cleanTitle,
        doctor: cleanDoctor,
        specialty: input.specialty,
        date: dateStr,
        version,
        status: 'active',
        fileName: files[0].name,
        files,
        linkedMedCount: input.extractedMeds.filter((m) => m.change !== 'stopped').length,
        extractedMeds: input.extractedMeds,
        supersedesId: targetRx?.id,
        overrideNote:
          input.overrideNote ||
          (targetRx
            ? `Replaced ${targetRx.title} (v${targetRx.version} • ${targetRx.doctor})`
            : input.mode === 'keep_both'
            ? 'Kept active alongside existing prescriptions'
            : undefined),
      };

      setPrescriptions((prev) => {
        const updated = prev.map((rx) =>
          targetRx && rx.id === targetRx.id
            ? {
                ...rx,
                status: 'superseded' as RxStatus,
                supersededById: newId,
              }
            : rx
        );
        return [newRx, ...updated];
      });

      if (input.syncMedsToActive !== false && input.extractedMeds.length > 0) {
        const newUrlsToAdd: Record<string, string> = {};
        setMedicines((prev) => {
          const next = [...prev];
          input.extractedMeds.forEach((em, idx) => {
            if (em.change === 'stopped') return;
            const firstToken = em.name.split(' ')[0].toLowerCase();
            const matchIdx = next.findIndex((m) =>
              m.name.toLowerCase().includes(firstToken)
            );
            if (matchIdx >= 0) {
              next[matchIdx] = {
                ...next[matchIdx],
                name: em.name,
                shortLabel: em.name,
                dosage: em.dosage,
                timing: em.timing,
                condition: em.condition || input.specialty,
                sourceRxId: newId,
                sourceDoctor: cleanDoctor,
              };
            } else {
              const store = em.store || 'tata_1mg';
              const medId = `med_rx_${Date.now()}_${idx}`;
              const url =
                store === 'tata_1mg'
                  ? `https://www.1mg.com/search/all?name=${encodeURIComponent(em.name)}`
                  : `https://www.amazon.in/s?k=${encodeURIComponent(em.name)}`;
              newUrlsToAdd[medId] = url;
              next.unshift({
                id: medId,
                memberId: input.memberId || familyMembers[0]?.id || 'fam_papa',
                name: em.name,
                shortLabel: em.name,
                dosage: em.dosage,
                timing: em.timing,
                condition: em.condition || input.specialty,
                store,
                defaultUrl: url,
                price: store === 'tata_1mg' ? 165 : 195,
                mrp: store === 'tata_1mg' ? 198 : 225,
                refillInDays: 15,
                packLabel: 'Strip of 15',
                sourceRxId: newId,
                sourceDoctor: cleanDoctor,
                matchSpec: {
                  requiredGroups: [[firstToken]],
                  packTerms: [],
                  forbiddenTerms: ['combo'],
                },
              });
            }
          });
          return next;
        });
        if (Object.keys(newUrlsToAdd).length > 0) {
          setLiveUrls((prev) => ({ ...prev, ...newUrlsToAdd }));
        }
      }

      if (targetRx) {
        logApproval(
          `Rx Overridden (v${version})`,
          `${cleanTitle} replaced ${targetRx.doctor}'s v${targetRx.version} (saved in History)`,
          'amber'
        );
      } else {
        logApproval(
          input.mode === 'keep_both' ? 'Added Alongside Active Rx' : 'Prescription Saved',
          `${cleanTitle} • ${files.length} file${files.length > 1 ? 's' : ''} (${cleanDoctor})`,
          'emerald'
        );
      }

      return newRx;
    },
    [prescriptions, familyMembers, logApproval]
  );

  const addPrescription = useCallback(
    (title: string, doctor: string) => {
      addOrOverridePrescription({
        title,
        doctor,
        specialty: 'General / Viral',
        files: [
          {
            id: `f-${Date.now()}`,
            name: `Rx_${Date.now().toString().slice(-4)}.pdf`,
            pages: 1,
            type: 'PDF',
          },
        ],
        extractedMeds: [],
        mode: 'new',
      });
    },
    [addOrOverridePrescription]
  );

  const restorePrescription = useCallback(
    (rxId: string) => {
      const target = prescriptions.find((r) => r.id === rxId);
      if (!target) return;
      setPrescriptions((prev) =>
        prev.map((rx) => {
          if (rx.id === rxId) {
            return { ...rx, status: 'active', supersededById: undefined };
          }
          if (target.supersededById && rx.id === target.supersededById) {
            return { ...rx, status: 'archived' };
          }
          return rx;
        })
      );
      logApproval(
        'Prescription Restored',
        `${target.title} (v${target.version}) moved back to Active`,
        'emerald'
      );
    },
    [prescriptions, logApproval]
  );

  const archivePrescription = useCallback(
    (rxId: string) => {
      const target = prescriptions.find((r) => r.id === rxId);
      if (!target) return;
      setPrescriptions((prev) =>
        prev.map((rx) => (rx.id === rxId ? { ...rx, status: 'archived' } : rx))
      );
      logApproval(
        'Moved to History',
        `${target.title} archived from Active list`,
        'info'
      );
    },
    [prescriptions, logApproval]
  );

  const simulateIncomingVoiceNote = useCallback(() => {
    const template = VOICE_NOTE_POOL[nextPoolIdx % VOICE_NOTE_POOL.length];
    const created: VoiceNote = {
      ...template,
      id: `vn-${Date.now()}`,
      receivedAt: 'Just now',
      parsed: false,
    };
    setVoiceNotes((prev) => [created, ...prev]);
    setNextPoolIdx((i) => i + 1);
    logApproval(
      `Voice Note from ${created.sender}`,
      `"${created.transcript.slice(0, 42)}..."`,
      'info'
    );
    return created;
  }, [nextPoolIdx, logApproval]);

  const parseVoiceNoteToCart = useCallback(
    (noteId: string) => {
      const note = voiceNotes.find((n) => n.id === noteId);
      if (!note) return;

      const isRuleOn = (k: RuleKey) =>
        rules.some((r) => r.key === k && r.enabled);

      const newItems: CartBasketItem[] = note.items.map((spec) => {
        const linkedMed = spec.linkedHealthMedId
          ? medicines.find((m) => m.id === spec.linkedHealthMedId)
          : undefined;
        const ruleHit = spec.conflictRule ? isRuleOn(spec.conflictRule) : false;
        const routeFresh = Boolean(spec.freshRoutable && isRuleOn('fresh_firstclub'));
        const store = routeFresh ? 'firstclub' : spec.defaultStore;
        const isSwap = ruleHit && spec.conflictAction === 'swap';
        const isSkip = ruleHit && spec.conflictAction === 'skip';

        return {
          id: `${note.id}-${spec.id}`,
          sourceNoteId: note.id,
          category: spec.category,
          name: linkedMed?.name || spec.baseName,
          shortLabel: linkedMed?.shortLabel || spec.baseName,
          originalSpoken: spec.spokenPhrase,
          packLabel: linkedMed?.packLabel || spec.packLabel,
          store,
          price: linkedMed?.price ?? spec.basePrice,
          mrp: linkedMed?.mrp ?? spec.baseMrp,
          qty: 1,
          whySuggested: isSwap && spec.swapReason ? spec.swapReason : spec.whySuggested,
          routingBadge: routeFresh ? 'FirstClub (Fresh Rule)' : undefined,
          status: isSkip ? 'skipped' : isSwap ? 'swapped' : 'active',
          conflictRule: spec.conflictRule,
          conflictMessage: spec.conflictMessage,
          swapApplied: isSwap,
          swapOptionName: spec.swapName,
          swapOptionPrice: spec.swapPrice,
          linkedHealthMedId: spec.linkedHealthMedId,
          url:
            spec.url ||
            (spec.linkedHealthMedId
              ? liveUrls[spec.linkedHealthMedId] || linkedMed?.defaultUrl
              : undefined) ||
            (store === 'tata_1mg'
              ? `https://www.1mg.com/search/all?name=${encodeURIComponent(spec.baseName)}`
              : `https://www.amazon.in/s?k=${encodeURIComponent(spec.baseName)}`),
          matchSpec: linkedMed?.matchSpec,
        };
      });

      setCartBasket((prev) => {
        const next = prev.filter((p) => p.sourceNoteId !== noteId).map((item) => ({ ...item }));
        const toPrepend: CartBasketItem[] = [];

        for (const incoming of newItems) {
          const existingIdx = next.findIndex((e) => e.status !== 'skipped' && isSameCartItem(e, incoming));
          if (existingIdx >= 0) {
            next[existingIdx] = {
              ...next[existingIdx],
              qty: next[existingIdx].qty + incoming.qty,
            };
          } else {
            toPrepend.push(incoming);
          }
        }

        return [...toPrepend, ...next];
      });
      setVoiceNotes((prev) =>
        prev.map((n) => (n.id === noteId ? { ...n, parsed: true } : n))
      );
      logApproval(
        'Voice Note Parsed',
        `${newItems.length} items split into Medicines & Groceries`,
        'emerald'
      );
    },
    [voiceNotes, rules, medicines, liveUrls, logApproval]
  );

  const toggleBasketSwap = useCallback((itemId: string) => {
    setCartBasket((prev) =>
      prev.map((item) => {
        if (item.id !== itemId || !item.swapOptionName) return item;
        const nextApplied = !item.swapApplied;
        return {
          ...item,
          swapApplied: nextApplied,
          status: nextApplied
            ? 'swapped'
            : item.conflictRule === 'no_curd'
            ? 'skipped'
            : 'active',
        };
      })
    );
  }, []);

  const applyCareSwapToCartItem = useCallback(
    (itemId: string, newName: string, searchQuery: string, reason: string) => {
      const q = encodeURIComponent(searchQuery || newName);
      setCartBasket((prev) =>
        prev.map((item) => {
          if (item.id !== itemId) return item;
          const nextUrl =
            item.store === 'amazon_now'
              ? `https://www.amazon.in/s?k=${q}&i=nowstore`
              : item.store === 'tata_1mg'
              ? `https://www.1mg.com/search/all?name=${q}`
              : `https://www.amazon.in/s?k=${q}`;
          return {
            ...item,
            swappedFrom: item.swappedFrom ?? {
              canonicalId: item.canonicalId,
              name: item.name,
              shortLabel: item.shortLabel,
              price: item.price,
              mrp: item.mrp,
              priceVerified: item.priceVerified,
              url: item.url,
              whySuggested: item.whySuggested,
            },
            canonicalId: undefined,
            name: newName,
            shortLabel: newName,
            price: 0,
            mrp: 0,
            priceVerified: false,
            swapOptionName: undefined,
            swapOptionPrice: undefined,
            swapApplied: false,
            status: 'active',
            url: nextUrl,
            whySuggested: reason,
          };
        })
      );
    },
    []
  );

  const undoCareSwapOnCartItem = useCallback((itemId: string) => {
    setCartBasket((prev) =>
      prev.map((item) => {
        if (item.id !== itemId || !item.swappedFrom) return item;
        const orig = item.swappedFrom;
        return {
          ...item,
          canonicalId: orig.canonicalId,
          name: orig.name,
          shortLabel: orig.shortLabel,
          price: orig.price,
          mrp: orig.mrp,
          priceVerified: orig.priceVerified,
          url: orig.url,
          whySuggested: orig.whySuggested,
          swappedFrom: null,
          status: 'active',
        };
      })
    );
  }, []);

  const restoreSkippedItem = useCallback((itemId: string) => {
    setCartBasket((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, status: 'active' } : item
      )
    );
  }, []);

  const updateBasketQty = useCallback((itemId: string, delta: number) => {
    setCartBasket((prev) =>
      prev
        .map((item) =>
          item.id === itemId ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
  }, []);

  const removeBasketItem = useCallback((itemId: string) => {
    setCartBasket((prev) => prev.filter((item) => item.id !== itemId));
  }, []);

  const markVoiceNoteParsed = useCallback((noteId: string) => {
    setVoiceNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, parsed: true } : n)));
  }, []);

  const claimVoiceNote = useCallback((noteId: string, handlerName: string | null) => {
    setVoiceNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, handledBy: handlerName } : n)));
  }, []);

  const completeStoreOrder = useCallback(
    (
      store: 'tata_1mg' | 'amazon_pharmacy' | 'amazon_now' | 'firstclub',
      meta?: {
        externalOrderId?: string | null;
        confirmedVia?: string | null;
        pincode?: string | null;
        handledBy?: string | null;
      }
    ): OrderRecord | null => {
      const storeItems = cartBasket.filter((i) => i.store === store && i.status !== 'skipped');
      if (storeItems.length === 0) return null;
      const storeLabel =
        store === 'tata_1mg'
          ? 'Tata 1mg'
          : store === 'amazon_pharmacy'
          ? 'Amazon Pharmacy'
          : store === 'amazon_now'
          ? 'Amazon Now'
          : 'FirstClub';
      const verifiedItems = storeItems.filter((i) => i.priceVerified !== false && i.price > 0);
      const total = verifiedItems.reduce((sum, i) => {
        const unit = i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
        return sum + unit * i.qty;
      }, 0);
      const saved = verifiedItems.reduce((sum, i) => {
        const unit = i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
        return sum + Math.max(0, i.mrp - unit) * i.qty;
      }, 0);
      const now = new Date();
      const monthKey = now.toLocaleString('en-US', { month: 'short' });
      const created: OrderRecord = {
        id: `ord-${Date.now()}`,
        title: `${storeLabel} Order (${storeItems.length} item${storeItems.length === 1 ? '' : 's'})`,
        stores: [storeLabel],
        total,
        saved,
        itemCount: storeItems.reduce((sum, i) => sum + i.qty, 0),
        externalOrderId: meta?.externalOrderId ?? null,
        confirmedVia: meta?.confirmedVia ?? 'webview_confirm',
        pincode: meta?.pincode ?? null,
        handledBy: meta?.handledBy || childName || 'You',
        date: now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        monthKey,
        items: storeItems,
      };
      setOrderHistory((prev) => [created, ...prev]);
      setCartBasket((prev) => prev.filter((i) => !(i.store === store && i.status !== 'skipped')));
      void catalogApi.createOrder({
        id: created.id,
        title: created.title,
        store_key: store,
        stores: created.stores,
        total: created.total,
        saved: created.saved,
        item_count: created.itemCount,
        external_order_id: created.externalOrderId,
        confirmed_via: created.confirmedVia,
        pincode: created.pincode,
        date: created.date,
        month_key: created.monthKey,
        items: storeItems.map((b) => ({
          id: b.id,
          canonicalId: b.canonicalId,
          sourceNoteId: b.sourceNoteId,
          category: b.category,
          name: b.name,
          shortLabel: b.shortLabel,
          originalSpoken: b.originalSpoken,
          packLabel: b.packLabel,
          store: b.store,
          subStoreLabel: b.subStoreLabel ?? null,
          confirmedPin: b.confirmedPin ?? null,
          price: b.price,
          mrp: b.mrp,
          priceVerified: Boolean(b.priceVerified),
          qty: b.qty,
          whySuggested: b.whySuggested,
          status: b.status,
          url: b.url,
          verifiedAt: b.verifiedAt ?? null,
        })),
        created_at: now.toISOString(),
      });
      logApproval('Order Placed', `${storeLabel} • ₹${total}${saved > 0 ? ` (Saved ₹${saved})` : ''}`, 'emerald');
      return created;
    },
    [cartBasket, childName, logApproval]
  );

  const reorderPastOrder = useCallback(
    (orderId: string): number => {
      const order = orderHistory.find((o) => o.id === orderId);
      if (!order) return 0;
      const clones: CartBasketItem[] = order.items.map((item) => ({
        ...item,
        id: `reorder-${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        status: 'active',
        whySuggested: `Reordered from ${order.title} (${order.date})`,
      }));
      setCartBasket((prev) => [...clones, ...prev]);
      logApproval('Reordered Past Cart', `${clones.length} items added back to Active Cart`, 'emerald');
      return clones.length;
    },
    [orderHistory, logApproval]
  );

  const addCustomRequestToCart = useCallback(
    (forWhom: string, rawText: string): number => {
      const tokens = rawText
        .split(/[\n,;]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2);
      if (tokens.length === 0) return 0;
      const isRuleOn = (k: RuleKey) => rules.some((r) => r.key === k && r.enabled);
      const noteId = `req-${Date.now()}`;

      const built: CartBasketItem[] = tokens.map((tok, idx) => {
        const lower = tok.toLowerCase();
        if (lower.includes('bp') || lower.includes('telma')) {
          const med = medicines.find((m) => m.id === 'med_telma40');
          return {
            id: `${noteId}-${idx}`,
            sourceNoteId: noteId,
            category: 'Medicine',
            name: med?.name || 'Telma 40 Tablet',
            shortLabel: med?.shortLabel || 'Telma 40',
            originalSpoken: tok,
            packLabel: med?.packLabel || 'Strip of 30',
            store: 'tata_1mg',
            price: med?.price ?? 476,
            mrp: med?.mrp ?? 530,
            qty: 1,
            whySuggested: `For ${forWhom} · Matched active BP prescription`,
            status: 'active',
            linkedHealthMedId: med?.id,
            url: med?.defaultUrl || HARDCODED_LIVE_URLS.med_telma40,
            matchSpec: med?.matchSpec,
          };
        }
        if (lower.includes('strip') || lower.includes('sugar') || lower.includes('accu')) {
          const med = medicines.find((m) => m.id === 'med_accuchek50');
          return {
            id: `${noteId}-${idx}`,
            sourceNoteId: noteId,
            category: 'Medicine',
            name: med?.name || 'Accu-Chek Active 50 Strips',
            shortLabel: 'Accu-Chek Strips',
            originalSpoken: tok,
            packLabel: 'Box of 50 strips',
            store: 'amazon_pharmacy',
            price: med?.price ?? 986,
            mrp: med?.mrp ?? 1115,
            qty: 1,
            whySuggested: `For ${forWhom} · Best price on Amazon Pharmacy`,
            status: 'active',
            linkedHealthMedId: med?.id,
            url: med?.defaultUrl || HARDCODED_LIVE_URLS.med_accuchek50,
            matchSpec: med?.matchSpec,
          };
        }
        if (lower.includes('salt')) {
          const lowSod = isRuleOn('bp_low_sodium');
          return {
            id: `${noteId}-${idx}`,
            sourceNoteId: noteId,
            category: 'Grocery',
            name: lowSod ? 'Tata Salt Lite (Low Sodium)' : 'Tata Iodised Salt (1kg)',
            shortLabel: lowSod ? 'Tata Salt Lite' : 'Tata Salt',
            originalSpoken: tok,
            packLabel: '1 kg Pack',
            store: 'firstclub',
            price: lowSod ? 45 : 28,
            mrp: lowSod ? 52 : 30,
            qty: 1,
            whySuggested: lowSod
              ? `For ${forWhom} · Swapped for BP / Low Sodium rule`
              : `For ${forWhom} · Everyday staple`,
            status: lowSod ? 'swapped' : 'active',
            swapApplied: lowSod,
            swapOptionName: lowSod ? 'Tata Salt Lite (Low Sodium)' : 'Tata Salt Lite (Low Sodium)',
            swapOptionPrice: 45,
            url: 'https://www.amazon.in/s?k=Tata+Salt+Lite',
          };
        }
        if (lower.includes('milk')) {
          return {
            id: `${noteId}-${idx}`,
            sourceNoteId: noteId,
            category: 'Grocery',
            name: 'Double Toned Fresh Milk (1L)',
            shortLabel: 'Fresh Milk 1L',
            originalSpoken: tok,
            packLabel: '1 L Pack',
            store: 'firstclub',
            price: 64,
            mrp: 72,
            qty: 1,
            whySuggested: `For ${forWhom} · Fresh daily delivery on FirstClub`,
            status: 'active',
            url: 'https://www.amazon.in/s?k=Fresh+Toned+Milk',
          };
        }
        if (lower.includes('biscuit') || lower.includes('cookie')) {
          const lowSod = isRuleOn('bp_low_sodium');
          return {
            id: `${noteId}-${idx}`,
            sourceNoteId: noteId,
            category: 'Grocery',
            name: lowSod ? 'Low-Sodium Khapli Biscuits' : 'Digestive Wheat Biscuits',
            shortLabel: lowSod ? 'Khapli Biscuits' : 'Digestive Biscuits',
            originalSpoken: tok,
            packLabel: '200 g Pack',
            store: 'firstclub',
            price: lowSod ? 78 : 55,
            mrp: lowSod ? 95 : 65,
            qty: 1,
            whySuggested: `For ${forWhom} · Smart healthier pick`,
            status: lowSod ? 'swapped' : 'active',
            swapApplied: lowSod,
            swapOptionName: 'Low-Sodium Khapli Biscuits',
            swapOptionPrice: 78,
            url: 'https://www.amazon.in/s?k=Digestive+Biscuits',
          };
        }
        return {
          id: `${noteId}-${idx}`,
          sourceNoteId: noteId,
          category: 'Grocery',
          name: tok.charAt(0).toUpperCase() + tok.slice(1),
          shortLabel: tok.charAt(0).toUpperCase() + tok.slice(1),
          originalSpoken: tok,
          packLabel: '1 unit',
          store: 'firstclub',
          price: 90,
          mrp: 105,
          qty: 1,
          whySuggested: `For ${forWhom} · Added via On-Demand Cart`,
          status: 'active',
          url: `https://www.amazon.in/s?k=${encodeURIComponent(tok)}`,
        };
      });

      setCartBasket((prev) => {
        const next = prev.map((item) => ({ ...item }));
        const toPrepend: CartBasketItem[] = [];
        for (const incoming of built) {
          const existingIdx = next.findIndex((e) => e.status !== 'skipped' && isSameCartItem(e, incoming));
          if (existingIdx >= 0) {
            next[existingIdx] = {
              ...next[existingIdx],
              qty: next[existingIdx].qty + incoming.qty,
            };
          } else {
            toPrepend.push(incoming);
          }
        }
        return [...toPrepend, ...next];
      });
      setVoiceNotes((prev) => [
        {
          id: noteId,
          sender: forWhom,
          duration: 'Text',
          receivedAt: 'Just now',
          transcript: rawText,
          parsed: true,
          items: built.map((b) => ({
            id: b.id,
            spokenPhrase: b.originalSpoken || b.name,
            category: b.category,
            baseName: b.name,
            packLabel: b.packLabel,
            defaultStore: b.store,
            basePrice: b.price,
            baseMrp: b.mrp,
            whySuggested: b.whySuggested,
          })),
        },
        ...prev,
      ]);
      logApproval('On-Demand Cart Created', `${built.length} item(s) added for ${forWhom}`, 'emerald');
      return built.length;
    },
    [rules, medicines, logApproval]
  );

  const addResolvedCartItem = useCallback(
    (input: {
      canonicalId?: string;
      sourceNoteId?: string;
      category: 'Medicine' | 'Grocery';
      name: string;
      packLabel: string;
      store: 'tata_1mg' | 'amazon_pharmacy' | 'amazon_now' | 'firstclub';
      subStoreLabel?: string | null;
      confirmedPin?: string | null;
      price: number;
      mrp: number;
      priceVerified?: boolean;
      qty?: number;
      replaceQty?: boolean;
      url: string;
      whySuggested: string;
      originalSpoken?: string;
      verifiedAt?: string | null;
    }) => {
      const addQty = Math.max(1, input.qty ?? 1);
      const id = `srch-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const isVerified = input.priceVerified ?? input.price > 0;
      setCartBasket((prev) => {
        const existing = prev.find(
          (b) =>
            b.status !== 'skipped' &&
            isSameCartItem(b, {
              name: input.name,
              category: input.category,
            })
        );
        if (existing) {
          return prev.map((b) =>
            b.id === existing.id
              ? {
                  ...b,
                  canonicalId: input.canonicalId || b.canonicalId,
                  sourceNoteId: input.sourceNoteId || b.sourceNoteId,
                  store: input.store,
                  subStoreLabel: input.subStoreLabel ?? b.subStoreLabel ?? null,
                  confirmedPin: input.confirmedPin ?? b.confirmedPin ?? null,
                  packLabel: input.packLabel || b.packLabel,
                  url: input.url || b.url,
                  qty: input.replaceQty ? addQty : b.qty + addQty,
                  price: isVerified && input.price > 0 ? input.price : b.price,
                  mrp: isVerified && input.mrp > 0 ? Math.max(input.price, input.mrp) : b.mrp,
                  priceVerified: isVerified || Boolean(b.priceVerified),
                  verifiedAt: input.verifiedAt ?? (isVerified ? new Date().toISOString() : b.verifiedAt ?? null),
                  whySuggested: input.whySuggested || b.whySuggested,
                }
              : b
          );
        }
        const next: CartBasketItem = {
          id,
          canonicalId: input.canonicalId,
          sourceNoteId: input.sourceNoteId,
          category: input.category,
          name: input.name,
          shortLabel: input.name.length > 26 ? `${input.name.slice(0, 24)}…` : input.name,
          originalSpoken: input.originalSpoken || input.name,
          packLabel: input.packLabel || '1 unit',
          store: input.store,
          subStoreLabel: input.subStoreLabel ?? null,
          confirmedPin: input.confirmedPin ?? null,
          price: isVerified ? input.price : 0,
          mrp: isVerified ? Math.max(input.price, input.mrp) : 0,
          priceVerified: isVerified,
          qty: addQty,
          whySuggested: input.whySuggested,
          status: 'active',
          url: input.url,
          verifiedAt: input.verifiedAt ?? (isVerified ? new Date().toISOString() : null),
        };
        return [next, ...prev];
      });
    },
    []
  );

  const rebuildBaseCart = useCallback((): number => {
    let addedCount = 0;
    setCartBasket((prev) => {
      const updated = applyRulesToItems(prev, rules);
      const dueMeds = medicines.filter((m) => m.refillInDays <= 7);
      const missingDue: CartBasketItem[] = dueMeds
        .filter((m) => !updated.some((i) => i.linkedHealthMedId === m.id))
        .map((m) => ({
          id: `base-${m.id}-${Date.now()}`,
          category: 'Medicine',
          name: m.name,
          shortLabel: m.shortLabel,
          packLabel: m.packLabel,
          store: m.store,
          price: 0,
          mrp: 0,
          priceVerified: false,
          qty: 1,
          whySuggested: `Refill due in ${m.refillInDays} days (${m.condition}) — run Live Check`,
          status: 'active',
          linkedHealthMedId: m.id,
          url: liveUrls[m.id] || m.defaultUrl,
          matchSpec: m.matchSpec,
        }));
      addedCount = missingDue.length;
      return [...missingDue, ...updated];
    });
    logApproval('Base Cart Updated', `Rules re-applied · ${addedCount} due refill(s) queued`, 'emerald');
    return addedCount;
  }, [applyRulesToItems, rules, medicines, liveUrls, logApproval]);

  const addMedToCart = useCallback(
    (medId: string) => {
      const med = medicines.find((m) => m.id === medId);
      if (!med) return;
      setCartBasket((prev) => {
        const existing = prev.find((i) => i.linkedHealthMedId === medId);
        if (existing) {
          return prev.map((i) =>
            i.id === existing.id ? { ...i, qty: i.qty + 1 } : i
          );
        }
        return [
          {
            id: `direct-${medId}-${Date.now()}`,
            category: 'Medicine',
            name: med.name,
            shortLabel: med.shortLabel,
            packLabel: med.packLabel,
            store: med.store,
            price: 0,
            mrp: 0,
            priceVerified: false,
            qty: 1,
            whySuggested: `Refill from Health (${med.condition}) — check live price`,
            status: 'active',
            linkedHealthMedId: med.id,
            url: liveUrls[med.id] || med.defaultUrl,
            matchSpec: med.matchSpec,
          },
          ...prev,
        ];
      });
      logApproval('Refill Added to Cart', `${med.name} queued on ${med.store === 'tata_1mg' ? 'Tata 1mg' : 'Amazon Pharmacy'}`, 'emerald');
    },
    [medicines, liveUrls, logApproval]
  );

  const updateLiveUrl = useCallback((medId: string, url: string) => {
    setLiveUrls((prev) => ({ ...prev, [medId]: url }));
    setCartBasket((prev) =>
      prev.map((item) =>
        item.linkedHealthMedId === medId ? { ...item, url } : item
      )
    );
  }, []);

  const updateCartUrl = useCallback((platform: PoCPlatformKey, url: string) => {
    setCartUrls((prev) => ({ ...prev, [platform]: url }));
  }, []);

  const resetLiveUrls = useCallback(() => {
    setLiveUrls({ ...HARDCODED_LIVE_URLS });
    setCartUrls({ ...HARDCODED_CART_URLS });
  }, []);

  const updateEmergencyProfile = useCallback((patch: Partial<EmergencyProfile>) => {
    setEmergencyProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateEmergencyContact = useCallback(
    (id: string, patch: Partial<EmergencyContact>) => {
      setEmergencyProfile((prev) => ({
        ...prev,
        contacts: prev.contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
    },
    []
  );

  const buildFormattedEmergencyText = useCallback(() => {
    const medLines = medicines
      .map((m) => `• ${m.name} (${m.dosage}) — ${m.timing}`)
      .join('\n');
    const contactLines = emergencyProfile.contacts
      .map((c) => `• ${c.name} (${c.relation}): ${c.phone}`)
      .join('\n');
    return [
      '🚨 FAMLYFRIEND EMERGENCY MEDICAL CARD',
      `Patient: ${emergencyProfile.parentName} (${emergencyProfile.age})`,
      `Blood Group: ${emergencyProfile.bloodGroup}`,
      `Allergies / Conditions: ${emergencyProfile.allergiesConditions}`,
      '',
      'Active Medicines (synced from Health):',
      medLines,
      '',
      `Preferred Hospital: ${emergencyProfile.preferredHospital}`,
      `Insurance: ${emergencyProfile.insurancePolicy}`,
      '',
      'Emergency Contacts:',
      contactLines,
    ].join('\n');
  }, [emergencyProfile, medicines]);

  const shareEmergencyCardOnWhatsApp = useCallback(async () => {
    const text = buildFormattedEmergencyText();
    try {
      await Clipboard.setStringAsync(text);
    } catch {
      // ignore if clipboard unavailable
    }
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.open) {
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(waUrl).catch(() => {});
    }
    logApproval(
      'Emergency Card Shared',
      `Sent ${emergencyProfile.parentName}'s card to WhatsApp`,
      'emerald'
    );
  }, [buildFormattedEmergencyText, emergencyProfile.parentName, logApproval]);

  const setChildInfo = useCallback((name: string, phone: string) => {
    setChildName(name);
    setChildPhone(phone);
    const contactName = name.trim() || 'Arjun';
    const cleanPhone = phone.trim();
    const formattedPhone = cleanPhone
      ? cleanPhone.startsWith('+')
        ? cleanPhone
        : `+91 ${cleanPhone}`
      : '+91 98200 11223';
    setEmergencyProfile((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c, idx) =>
        idx === 0 ? { ...c, name: contactName, phone: formattedPhone } : c
      ),
    }));
  }, []);

  const togglePreferredStore = useCallback(
    (store: 'tata_1mg' | 'amazon_pharmacy' | 'firstclub') => {
      setPreferredStores((prev) => ({ ...prev, [store]: !prev[store] }));
    },
    []
  );

  const completeOnboarding = useCallback(() => {
    setOnboardingCompleted(true);
    logApproval(
      'Onboarding Complete',
      `${emergencyProfile.parentName} linked via WhatsApp • PIN ${parentPinCode}`,
      'emerald'
    );
  }, [emergencyProfile.parentName, parentPinCode, logApproval]);

  const addFamilyMember = useCallback(
    (member: Omit<FamilyMember, 'id'>): FamilyMember => {
      const created: FamilyMember = {
        ...member,
        id: `fam_${Date.now()}`,
      };
      setFamilyMembers((prev) => [...prev, created]);
      logApproval(
        'Family Member Added',
        `${created.callName} (${created.relationTag}) joined your circle`,
        'emerald'
      );
      return created;
    },
    [logApproval]
  );

  const updateFamilyMember = useCallback(
    (id: string, patch: Partial<FamilyMember>) => {
      setFamilyMembers((prev) =>
        prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
      );
    },
    []
  );

  const removeFamilyMember = useCallback(
    (id: string) => {
      setFamilyMembers((prev) =>
        prev.length > 1 ? prev.filter((m) => m.id !== id) : prev
      );
    },
    []
  );

  const replayOnboarding = useCallback(() => {
    setChildName('');
    setChildPhone('');
    setOnboardingCompleted(false);
  }, []);

  const value = useMemo<FamlyV1ContextValue>(
    () => ({
      onboardingCompleted,
      completeOnboarding,
      replayOnboarding,
      childName,
      childPhone,
      setChildInfo,
      parentPhone,
      setParentPhone,
      parentPinCode,
      setParentPinCode,
      familyMembers,
      addFamilyMember,
      updateFamilyMember,
      removeFamilyMember,
      profileSheetOpen,
      profileStartAdding,
      openProfileSheet,
      openAddMemberSheet,
      closeProfileSheet,
      preferredStores,
      togglePreferredStore,
      rules,
      toggleRule,
      medicines,
      addMedicine,
      prescriptions,
      addPrescription,
      addOrOverridePrescription,
      restorePrescription,
      archivePrescription,
      voiceNotes,
      simulateIncomingVoiceNote,
      parseVoiceNoteToCart,
      markVoiceNoteParsed,
      claimVoiceNote,
      cartBasket,
      orderHistory,
      completeStoreOrder,
      reorderPastOrder,
      addCustomRequestToCart,
      addResolvedCartItem,
      rebuildBaseCart,
      toggleBasketSwap,
      applyCareSwapToCartItem,
      undoCareSwapOnCartItem,
      restoreSkippedItem,
      updateBasketQty,
      removeBasketItem,
      addMedToCart,
      liveUrls,
      cartUrls,
      updateLiveUrl,
      updateCartUrl,
      resetLiveUrls,
      emergencyProfile,
      updateEmergencyProfile,
      updateEmergencyContact,
      shareEmergencyCardOnWhatsApp,
      approvals,
      logApproval,
      buildFormattedEmergencyText,
    }),
    [
      onboardingCompleted,
      completeOnboarding,
      replayOnboarding,
      childName,
      childPhone,
      setChildInfo,
      parentPhone,
      parentPinCode,
      familyMembers,
      addFamilyMember,
      updateFamilyMember,
      removeFamilyMember,
      profileSheetOpen,
      profileStartAdding,
      openProfileSheet,
      openAddMemberSheet,
      closeProfileSheet,
      preferredStores,
      togglePreferredStore,
      rules,
      toggleRule,
      medicines,
      addMedicine,
      prescriptions,
      addPrescription,
      addOrOverridePrescription,
      restorePrescription,
      archivePrescription,
      voiceNotes,
      simulateIncomingVoiceNote,
      parseVoiceNoteToCart,
      markVoiceNoteParsed,
      claimVoiceNote,
      cartBasket,
      orderHistory,
      completeStoreOrder,
      reorderPastOrder,
      addCustomRequestToCart,
      addResolvedCartItem,
      rebuildBaseCart,
      toggleBasketSwap,
      applyCareSwapToCartItem,
      undoCareSwapOnCartItem,
      restoreSkippedItem,
      updateBasketQty,
      removeBasketItem,
      addMedToCart,
      liveUrls,
      cartUrls,
      updateLiveUrl,
      updateCartUrl,
      resetLiveUrls,
      emergencyProfile,
      updateEmergencyProfile,
      updateEmergencyContact,
      shareEmergencyCardOnWhatsApp,
      approvals,
      logApproval,
      buildFormattedEmergencyText,
    ]
  );

  return (
    <FamlyV1Context.Provider value={value}>{children}</FamlyV1Context.Provider>
  );
};

export const useFamlyV1 = (): FamlyV1ContextValue => {
  const ctx = useContext(FamlyV1Context);
  if (!ctx) {
    throw new Error('useFamlyV1 must be used inside FamlyV1Provider');
  }
  return ctx;
};
