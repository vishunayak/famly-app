export type RelationTag =
  | 'Mom'
  | 'Dad'
  | 'Spouse'
  | 'Sibling'
  | 'Grandparent'
  | 'Child'
  | 'Other';

export type CoordinatorRole = 'owner' | 'coordinator';

export interface HouseholdCoordinator {
  id: string;
  householdId: string;
  uid?: string;
  name: string;
  phone: string;
  role: CoordinatorRole;
  relationLabel?: string;
  plannedSharePct?: number | null;
  monthlyBudgetInr?: number | null;
  status: 'active' | 'invited';
  invitedByCoordinatorId?: string;
  joinedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface HouseholdInvite {
  id: string;
  householdId: string;
  code: string;
  invitedName?: string;
  invitedPhone?: string;
  createdByCoordinatorId: string;
  createdAt: string;
  expiresAt: string;
  status: 'pending' | 'accepted' | 'revoked';
  acceptedByCoordinatorId?: string;
}

export interface Household {
  id: string;
  coordinatorUid: string;
  ownerUid?: string;
  coordinatorUids?: string[];
  coordinatorPhone: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
}

export interface FamilyMember {
  id: string;
  householdId?: string;
  callName: string;
  fullName: string;
  relationTag: RelationTag;
  phone: string;
  age: string;
  bloodGroup: string;
  pinCode: string;
  conditions: string;
  allergies: string;
  whatsappLinked: boolean;
  emergencyContact?: string;
  addedByCoordinatorId?: string;
  addedByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type RecordCategory =
  | 'Prescription'
  | 'Lab Report'
  | 'Hospital Visit'
  | 'Discharge Summary'
  | 'Vaccination / Other';

export type RecordSpecialty =
  | 'Cardiology'
  | 'Diabetes'
  | 'Ortho & Bone'
  | 'General / Viral'
  | 'Neuro / Eye';

export type RecordStatus = 'active' | 'superseded' | 'archived';

export type StoreKey = 'tata_1mg' | 'amazon_pharmacy' | 'firstclub';

export interface RecordFile {
  id: string;
  name: string;
  pages: number;
  type: 'PDF' | 'Photo';
  storagePath?: string;
  signedUrl?: string;
}

export interface ExtractedMedicine {
  name: string;
  dosage: string;
  timing: string;
  condition?: string;
  store?: Exclude<StoreKey, 'firstclub'>;
  change?: 'new' | 'updated' | 'kept' | 'stopped';
  previousDosage?: string;
  packLabel?: string;
  priceInr?: number;
  mrpInr?: number;
  refillInDays?: number;
  defaultUrl?: string;
}

export interface MedicalRecord {
  id: string;
  householdId?: string;
  memberId: string;
  category: RecordCategory;
  title: string;
  doctor: string;
  specialty: RecordSpecialty;
  date: string;
  version: number;
  status: RecordStatus;
  files: RecordFile[];
  extractedMeds: ExtractedMedicine[];
  supersedesId?: string;
  supersededById?: string;
  overrideNote?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RecordParseRequest {
  householdId: string;
  memberId: string;
  category: RecordCategory;
  specialty: RecordSpecialty;
  title: string;
  doctor?: string;
  fileName?: string;
  textContent?: string;
  storagePath?: string;
}

export interface RecordConflictCheck {
  hasConflict: boolean;
  conflictingRecordId?: string;
  summary: string;
  suggestedAction: 'supersede' | 'keep_both' | 'review';
}

export interface RecordParseResponse {
  record: MedicalRecord;
  conflict: RecordConflictCheck;
  aiProvider: 'gemini' | 'heuristic-fallback';
}

export interface EmergencySummary {
  householdId: string;
  memberId: string;
  memberName: string;
  age: string;
  bloodGroup: string;
  allergies: string;
  conditions: string;
  activeMedications: ExtractedMedicine[];
  recentVisits: Array<{
    title: string;
    doctor: string;
    specialty: RecordSpecialty;
    date: string;
  }>;
  pastHospitalizations?: Array<{
    id?: string;
    title: string;
    doctor: string;
    specialty: RecordSpecialty;
    category: RecordCategory;
    date: string;
    summary?: string;
  }>;
  vitalsSnapshot30d?: {
    avgBp: string;
    bpRange: string;
    avgFastingSugar: string;
    hba1c: string;
    readingsCount: number;
  };
  insurancePolicy?: string;
  insuranceTpa?: string;
  preferredHospital?: string;
  erShareLink?: string;
  emergencyContacts?: Array<{
    name: string;
    relation: string;
    phone: string;
  }>;
  generatedAt: string;
}

export interface GenericSaltAlternative {
  id: string;
  brandedName: string;
  brandedStore: Exclude<StoreKey, 'firstclub'>;
  saltComposition: string;
  genericName: string;
  genericManufacturer: string;
  brandedPriceInr: number;
  genericPriceInr: number;
  savingsInr: number;
  packLabel: string;
  inStock: boolean;
  requiresDoctorConfirm: boolean;
}

export interface PantryGuardrail {
  id: string;
  householdId: string;
  memberId: string;
  memberCallName: string;
  labFinding: string;
  sourceLabDate: string;
  message: string;
  suggestedItemName: string;
  suggestedPackLabel: string;
  suggestedPriceInr: number;
  suggestedMrpInr: number;
  store: StoreKey;
  dismissed?: boolean;
}

export interface SymptomLogEntry {
  id: string;
  householdId: string;
  memberId: string;
  memberCallName: string;
  symptomTag: string;
  originalMessage: string;
  source: 'whatsapp_voice' | 'whatsapp_text';
  severity: 'mild' | 'moderate' | 'urgent';
  loggedAt: string;
  displayTime: string;
}

export interface CareRule {
  id: string;
  householdId: string;
  memberId?: string;
  label: string;
  description: string;
  active: boolean;
  createdAt: string;
}

export interface VoiceParseRequest {
  householdId: string;
  memberId?: string;
  transcript: string;
  activeRules: string[];
  source?: 'whatsapp' | 'mobile';
}

export interface RecommendedCartItem {
  originalSpoken: string;
  category: 'Medicine' | 'Grocery';
  name: string;
  store: StoreKey;
  reason: string;
  action: 'add' | 'swap' | 'skip';
  estimatedPriceInr?: number;
}

export interface SmartCart {
  id: string;
  householdId: string;
  memberId?: string;
  status: 'draft' | 'approved' | 'checked_out';
  sourceTranscript: string;
  items: RecommendedCartItem[];
  storeBuckets: Record<StoreKey, RecommendedCartItem[]>;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppInboundEvent {
  eventId: string;
  fromPhone: string;
  messageType: 'audio' | 'text' | 'image';
  mediaId?: string;
  transcript?: string;
  receivedAt: string;
}

export interface SignedUploadResponse {
  storagePath: string;
  uploadUrl: string;
  expiresAt: string;
  provider: 'gcs' | 'local-mock';
}

export type BillCategory =
  | 'electricity'
  | 'gas'
  | 'broadband'
  | 'mobile'
  | 'water'
  | 'society'
  | 'dth'
  | 'other';

export type BillActionType =
  | 'copy_id'
  | 'whatsapp_booking'
  | 'official_portal'
  | 'upi_handoff';

export interface UtilityAccount {
  id: string;
  householdId?: string;
  memberId?: string;
  category: BillCategory;
  providerKey: string;
  providerName: string;
  label?: string;
  consumerNumber?: string;
  bookingPhone?: string;
  pinCode?: string;
  cycleDays?: number | null;
  lastPaidDate?: string;
  lastPaidAmountInr?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface HouseholdBill {
  id: string;
  householdId?: string;
  memberId?: string;
  utilityAccountId?: string | null;
  category: BillCategory;
  title: string;
  providerKey?: string | null;
  provider: string;
  consumerNumber?: string;
  bookingPhone?: string;
  dueDate?: string;
  lastPaidDate?: string;
  lastPaidAmountInr?: number;
  currentAmountInr?: number | null;
  status: 'upcoming' | 'paid';
  source: 'manual' | 'whatsapp_photo' | 'whatsapp_sms';
  rawSnippet?: string;
  claimedByCoordinatorId?: string | null;
  claimedByName?: string | null;
  paidByCoordinatorId?: string | null;
  paidByName?: string | null;
  paidMonthKey?: string | null;
  paidViaNote?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApiResponse<T> {
  ok: boolean;
  data: T;
  service: string;
  timestamp: string;
}

export type PublicShareKind = 'er_qr' | 'doctor_brief' | 'nest_snapshot';

export interface PublicShareRecord {
  token: string;
  householdId: string;
  memberId?: string;
  kind: PublicShareKind;
  title: string;
  redactedPayload: Record<string, unknown>;
  includeInsurance?: boolean;
  active: boolean;
  createdAt: string;
  revokedAt?: string;
}

export * from './config';
