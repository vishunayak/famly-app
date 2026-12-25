export type RelationTag =
  | 'Mom'
  | 'Dad'
  | 'Spouse'
  | 'Sibling'
  | 'Grandparent'
  | 'Child'
  | 'Other';

export interface FamilyMember {
  id: string;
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
}

export interface VoiceParseRequest {
  householdId: string;
  memberId?: string;
  transcript: string;
  activeRules: string[];
}

export interface RecommendedCartItem {
  originalSpoken: string;
  category: 'Medicine' | 'Grocery';
  name: string;
  store: StoreKey;
  reason: string;
  action: 'add' | 'swap' | 'skip';
}
