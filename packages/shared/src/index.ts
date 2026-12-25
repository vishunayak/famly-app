export type RelationTag =
  | 'Mom'
  | 'Dad'
  | 'Spouse'
  | 'Sibling'
  | 'Grandparent'
  | 'Child'
  | 'Other';

export interface Household {
  id: string;
  coordinatorUid: string;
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
  generatedAt: string;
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

export interface ApiResponse<T> {
  ok: boolean;
  data: T;
  service: string;
  timestamp: string;
}

export * from './config';
