export type PersonaMode = 'child' | 'parent';

export type RelationshipType = 'Mom' | 'Dad' | 'Spouse' | 'Sibling';

export type ModuleKey = 'care' | 'medical' | 'wealth' | 'safety';

export type LocalLanguage = 'en' | 'hi' | 'mr';

export type VendorKey = 'smart' | 'tata1mg' | 'amazon' | 'quick';

export interface ParentAddress {
  city: 'Pune' | 'Bengaluru' | 'Mumbai';
  area: string;
  flat: string;
  landmark: string;
  pinIndex: number;
  confirmed: boolean;
}

export interface HouseholdPreferences {
  pureVeg: boolean;
  jain: boolean;
  nonVeg: boolean;
  lowSodiumDiabetic: boolean;
  regionalStaples: boolean;
}

export type InitialCartCategory = 'Medicines' | 'Veggies & Greens' | 'Staples' | 'Meat/Protein';

export interface StarterCartItem {
  id: string;
  name: string;
  pack: string;
  category: InitialCartCategory;
  mrp: number;
  bestPrice: number;
  bestVendor: 'tata1mg' | 'amazon' | 'quick';
  bestVendorName: string;
  eta: string;
  isVeg: boolean;
  isJain: boolean;
  isBpSafe: boolean;
  isDiabeticFriendly: boolean;
  regionalCity?: 'Pune' | 'Bengaluru' | 'Mumbai';
  swapHint?: {
    label: string;
    replacementName: string;
    replacementPrice: number;
  };
}

export interface FamilyMember {
  id: string;
  name: string;
  relationship: RelationshipType;
  phone: string;
  city: string;
  verified: boolean;
  age?: number;
  bloodGroup?: string;
}

export interface ModuleOption {
  key: ModuleKey;
  title: string;
  shortTitle: string;
  tagline: string;
  description: string;
  icon: string;
  highlights: string[];
  accentColor: string;
  accentBg: string;
}

export type TriggerMode = 'whatsapp_3d' | 'smart_usage' | 'photo_reply';

export interface RecurringSchedule {
  id: string;
  title: string;
  category: 'Medicine' | 'Grocery';
  forMember: string;
  cadence: 'Weekly' | 'Bi-weekly' | 'Monthly' | 'Quarterly';
  nextDelivery: string;
  active: boolean;
  quantity: string;
  triggerMode: TriggerMode;
  estimatedPrice: number;
  notes?: string;
  aiSuggestion?: {
    badge: string;
    detail: string;
    replacementTitle: string;
    extraSavings: number;
    applied: boolean;
  };
}

export interface WhatsAppMessage {
  id: string;
  sender: 'famly' | 'parent' | 'system';
  text: string;
  time: string;
  tag?: string;
}

export interface MedReminder {
  id: string;
  time: string;
  slot: 'Morning' | 'Afternoon' | 'Dinner';
  member: string;
  medicine: string;
  instruction: string;
  status: 'Confirmed' | 'Waiting' | 'Missed';
  via: 'WhatsApp' | 'SMS';
}

export interface DoctorQuestion {
  id: string;
  question: string;
  reason: string;
  checked: boolean;
}

export interface VendorQuote {
  vendor: 'tata1mg' | 'amazon' | 'quick';
  vendorName: string;
  price: number;
  eta: string;
}

export interface AiSwapComparison {
  sourceLabel: string;
  verifiedBy: string;
  rows: Array<{
    metric: string;
    currentVal: string;
    aiVal: string;
    highlight?: 'match' | 'better';
  }>;
  note: string;
}

export interface AiSwapOffer {
  id: string;
  cartItemId: string;
  category: 'Medicine' | 'Grocery';
  reasonBadge: string;
  reasonDetail: string;
  fromName: string;
  fromPrice: number;
  toName: string;
  toPrice: number;
  toVendor: string;
  savingsAmount: number;
  healthTag?: string;
  applied: boolean;
  comparison?: AiSwapComparison;
}

export interface CartItem {
  id: string;
  name: string;
  subtitle: string;
  forMember: string;
  category: 'Medicine' | 'Grocery';
  quantity: string;
  units: number;
  mrp: number;
  quotes: VendorQuote[];
  bestVendor: 'tata1mg' | 'amazon' | 'quick';
  selectedVendor?: 'tata1mg' | 'amazon' | 'quick';
  tag?: string;
  isSwapped?: boolean;
}

export interface LabPoint {
  month: string;
  value: number;
  flagged?: boolean;
}

export interface LabTrendSeries {
  id: string;
  name: string;
  member: string;
  unit: string;
  normalRange: string;
  maxThreshold: number;
  latestNote: string;
  citationId: string;
  points: LabPoint[];
}

export interface TimelineRecord {
  id: string;
  date: string;
  title: string;
  member: string;
  type: 'Medication' | 'Lab Report' | 'Allergy' | 'Doctor Visit' | 'Prescription';
  summary: string;
  status: 'normal' | 'attention' | 'alert';
  citationId?: string;
}

export interface VitalDocument {
  id: string;
  title: string;
  category: 'Vehicle' | 'Property' | 'Appliance' | 'Identity';
  identifier: string;
  expiryDate: string;
  status: 'Valid' | 'Expiring Soon' | 'Renew Now' | 'Permanent';
  provider: string;
  ownerName: string;
  daysRemaining: number;
  visibleToFamily: boolean;
}

export interface CitationSource {
  id: string;
  label: string;
  documentTitle: string;
  date: string;
  issuer: string;
  pageRef: string;
  excerpt: string;
  highlights: string[];
}

export interface WealthAsset {
  id: string;
  title: string;
  institution: string;
  category: 'FD' | 'Mutual Fund' | 'Health Insurance' | 'Term Insurance';
  ownerName: string;
  valueAmount: number;
  displayValueLabel: string;
  valueCaption: string;
  maturityOrRenewal: string;
  nomineeName: string;
  nomineeStatus: 'Verified' | 'Action Needed';
  referenceCode: string;
  visibleToFamily: boolean;
  reminderEnabled: boolean;
}

export interface ScamExample {
  id: string;
  label: string;
  channel: 'SMS' | 'Call Script' | 'WhatsApp / Link';
  sender: string;
  previewText: string;
  riskLevel: 'High Risk' | 'Suspicious' | 'Looks Safe';
  riskScore: number;
  redFlags: string[];
  explanationEn: string;
  explanationLocal: string;
  actionEn: string;
  actionLocal: string;
}

export interface ThreatLogEntry {
  id: string;
  timestamp: string;
  channel: 'SMS' | 'Call' | 'Link';
  sender: string;
  title: string;
  snippet: string;
  riskLevel: 'High Risk' | 'Suspicious';
  riskScore: number;
  whyFlagged: string;
  parentWaSent: string;
  actionTaken: string;
  protectedMember: string;
  status: 'Needs Action' | 'Blocked' | 'Reported' | 'Safe';
  reviewed: boolean;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning' | 'danger';
}

export type RootStackParamList = {
  Onboarding: undefined;
  Main: undefined;
};

export type OnboardingStackParamList = {
  WelcomePhone: undefined;
  AddFamily: undefined;
  ModulePicker: undefined;
};

export type CareStackParamList = {
  DailyCareHome: undefined;
  AgenticCart: undefined;
};

export type MedicalStackParamList = {
  MedicalBrainHome: undefined;
  ErSummary: undefined;
};

export type ProfileStackParamList = {
  ProfileHome: undefined;
  SplitCartCoPilotPoC: undefined;
};

export type MainTabParamList = {
  HomeTab: undefined;
  CartTab:
    | {
        initialTab?: 'active' | 'requests' | 'history';
        pendingTranscript?: string;
        pendingNoteId?: string;
        targetMember?: string;
        autoOpenCreateCart?: boolean;
      }
    | undefined;
  BillsTab:
    | {
        initialTab?: 'upcoming' | 'accounts' | 'history';
        openScan?: boolean;
        openAdd?: boolean;
      }
    | undefined;
  HealthTab: { openRxId?: string } | undefined;
  EmergencyTab: undefined;
  AccountTab: undefined;
};
