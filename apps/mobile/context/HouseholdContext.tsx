import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type {
  CareRule,
  GenericSaltAlternative,
  HouseholdBill,
  HouseholdCoordinator,
  HouseholdInvite,
  MedicalRecord,
  PantryGuardrail,
  SymptomLogEntry,
  UtilityAccount,
} from '@app/shared';
import {
  applyEventToCalibration,
  createDefaultHouseholdCalibration,
  type FlywheelEventType,
  type HouseholdCalibration,
  type PromotedGlobalTagRule,
} from '@app/flywheel-core';
import {
  extractLabMarkerSignals,
  type LabMarkerSignal,
} from '@app/care-brain';
import { resolveSwapPricePreview } from '@app/cost-engine';
import { PoCPlatformKey, PoCMatchSpec } from '../screens/poc/types';
import { APP_CONFIG, apiClient } from '../services/apiClient';
import { catalogApi, toCanonicalSlugId, type PersistedCartItemPayload } from '../services/catalogApi';
import { generateNestInviteCode } from '../services/coordinatorLedger';
import { findMatchingUtilityAccount, findProviderByKey } from '../services/billProviders';

export type RuleKey =
  | 'bp_low_sodium'
  | 'diabetic_friendly'
  | 'gluten_free'
  | 'no_curd'
  | 'fresh_firstclub'
  | 'pure_veg'
  | (string & {});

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
  | 'Tulu'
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
  'Tulu',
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
  addedByCoordinatorId?: string;
  addedByName?: string;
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
  claimedByCoordinatorId?: string | null;
  claimedByName?: string | null;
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
  ownerCoordinatorId?: string | null;
  ownerName?: string | null;
  forMemberId?: string | null;
  forMemberName?: string | null;
  matchSpec?: PoCMatchSpec;
}

export interface SystemStatusState {
  overall: 'checking' | 'online' | 'degraded' | 'offline';
  apiOk: boolean;
  catalogState: 'ok' | 'degraded' | 'offline';
  lastCheckedAt: string | null;
}

/**
 * Single source of truth for per-coordinator cart isolation.
 * Legacy/unassigned items belong to the currently active coordinator so nothing vanishes.
 */
export function isCartItemOwnedBy(
  item: Pick<CartBasketItem, 'ownerCoordinatorId'>,
  activeCoordinator?: { id: string } | null
): boolean {
  if (!item.ownerCoordinatorId) return true;
  if (!activeCoordinator?.id) return true;
  return item.ownerCoordinatorId === activeCoordinator.id;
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

export const DEFAULT_STORE_CART_URLS: Record<PoCPlatformKey, string> = {
  tata_1mg: 'https://www.1mg.com/cart',
  amazon_pharmacy: 'https://www.amazon.in/gp/cart/view.html',
};

const EMPTY_EMERGENCY: EmergencyProfile = {
  parentName: '',
  age: '',
  bloodGroup: '',
  allergiesConditions: '',
  preferredHospital: '',
  insurancePolicy: '',
  contacts: [],
};

const EMPTY_COORDINATOR: HouseholdCoordinator = {
  id: '',
  householdId: '',
  name: '',
  phone: '',
  role: 'owner',
  relationLabel: 'Owner',
  status: 'active',
  joinedAt: '',
  createdAt: '',
  updatedAt: '',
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
  placedByCoordinatorId?: string | null;
  placedByName?: string | null;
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

interface HouseholdContextValue {
  onboardingCompleted: boolean;
  completeOnboarding: () => void;
  replayOnboarding: () => void;
  childName: string;
  childPhone: string;
  setChildInfo: (name: string, phone: string) => void;
  coordinators: HouseholdCoordinator[];
  pendingInvites: HouseholdInvite[];
  activeCoordinatorId: string;
  activeCoordinator: HouseholdCoordinator;
  isNestOwner: boolean;
  switchActiveCoordinator: (coordinatorId: string) => void;
  createCoordinatorInvite: (invitedName?: string, invitedPhone?: string) => HouseholdInvite | null;
  revokeCoordinatorInvite: (inviteId: string) => void;
  joinNestWithInviteCode: (params: {
    code: string;
    name?: string;
    phone?: string;
    relationLabel?: string;
  }) => { ok: boolean; error?: string; coordinator?: HouseholdCoordinator };
  removeCoordinator: (coordinatorId: string) => boolean;
  moveCartItemsToMe: (itemIds: string[]) => number;
  bills: HouseholdBill[];
  utilityAccounts: UtilityAccount[];
  addBill: (
    bill: Omit<HouseholdBill, 'id'>,
    options?: { saveAccount?: boolean; pinCode?: string }
  ) => HouseholdBill;
  saveUtilityAccount: (
    account: Omit<UtilityAccount, 'id'> & { id?: string }
  ) => UtilityAccount;
  deleteUtilityAccount: (accountId: string) => void;
  createBillFromAccount: (
    accountId: string,
    opts?: { amountInr?: number | null; dueDate?: string }
  ) => HouseholdBill | null;
  claimBill: (billId: string, handlerName: string | null, coordinatorId?: string | null) => void;
  markBillPaid: (billId: string, amountInr: number | null, paidViaNote?: string) => void;
  reopenBill: (billId: string) => void;
  deleteBill: (billId: string) => void;
  systemStatus: SystemStatusState;
  refreshSystemStatus: () => void;
  updateCoordinatorPlan: (
    coordinatorId: string,
    patch: { plannedSharePct?: number | null; monthlyBudgetInr?: number | null }
  ) => boolean;
  monthlyCareBudgetInr: number | null;
  setMonthlyCareBudgetInr: (amount: number | null) => void;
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
  symptoms: SymptomLogEntry[];
  guardrails: PantryGuardrail[];
  dismissGuardrail: (id: string) => void;
  labMarkers: LabMarkerSignal[];
  backendDataLive: boolean;
  refreshFromBackend: () => Promise<{ members: number; records: number; live: boolean }>;
  flywheelCalibration: HouseholdCalibration;
  promotedTagRules: PromotedGlobalTagRule[];
  emitFlywheelEvent: (
    eventType: FlywheelEventType,
    payload?: Record<string, unknown>,
    memberId?: string | null
  ) => void;
  toggleDoctorConfirmedGeneric: (
    memberId: string | null | undefined,
    alt: GenericSaltAlternative,
    confirmed: boolean
  ) => void;
  addPrescription: (title: string, doctor: string) => void;
  addOrOverridePrescription: (input: AddOrOverrideRxInput) => SavedPrescription;
  restorePrescription: (rxId: string) => void;
  archivePrescription: (rxId: string) => void;
  voiceNotes: VoiceNote[];
  syncVoiceNotesFromBackend: () => Promise<number>;
  parseVoiceNoteToCart: (noteId: string) => void;
  markVoiceNoteParsed: (noteId: string) => void;
  claimVoiceNote: (noteId: string, handlerName: string | null, coordinatorId?: string | null) => void;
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
    forMemberId?: string | null;
    forMemberName?: string | null;
  }) => void;
  rebuildBaseCart: () => number;
  toggleBasketSwap: (itemId: string) => void;
  applyCareSwapToCartItem: (
    itemId: string,
    newName: string,
    searchQuery: string,
    reason: string,
    preview?: {
      price?: number | null;
      mrp?: number | null;
      priceVerified?: boolean;
      ruleKey?: string;
      safetyProtected?: boolean;
    }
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

const HouseholdContext = createContext<HouseholdContextValue | null>(null);

export const HouseholdProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);
  const [childName, setChildName] = useState('');
  const [childPhone, setChildPhone] = useState('');
  const [coordinators, setCoordinators] = useState<HouseholdCoordinator[]>([]);
  const [pendingInvites, setPendingInvites] = useState<HouseholdInvite[]>([]);
  const [activeCoordinatorId, setActiveCoordinatorId] = useState<string>('');
  const [monthlyCareBudgetInr, setMonthlyCareBudgetState] = useState<number | null>(null);
  const [bills, setBills] = useState<HouseholdBill[]>([]);
  const [utilityAccounts, setUtilityAccounts] = useState<UtilityAccount[]>([]);
  const billsRef = useRef<HouseholdBill[]>([]);
  const utilityAccountsRef = useRef<UtilityAccount[]>([]);
  billsRef.current = bills;
  utilityAccountsRef.current = utilityAccounts;
  const [systemStatus, setSystemStatus] = useState<SystemStatusState>({
    overall: 'checking',
    apiOk: false,
    catalogState: 'offline',
    lastCheckedAt: null,
  });

  const refreshSystemStatus = useCallback(() => {
    void (async () => {
      const [apiRes, catalogRes] = await Promise.allSettled([
        apiClient.getConfig(),
        catalogApi.health(),
      ]);
      const apiOk = apiRes.status === 'fulfilled';
      const catalogState: SystemStatusState['catalogState'] =
        catalogRes.status === 'fulfilled' && catalogRes.value.reachable
          ? catalogRes.value.status === 'ok'
            ? 'ok'
            : 'degraded'
          : 'offline';
      const overall: SystemStatusState['overall'] =
        apiOk && catalogState === 'ok'
          ? 'online'
          : apiOk || catalogState !== 'offline'
          ? 'degraded'
          : 'offline';
      setSystemStatus({
        overall,
        apiOk,
        catalogState,
        lastCheckedAt: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    })();
  }, []);

  useEffect(() => {
    refreshSystemStatus();
    const timer = setInterval(refreshSystemStatus, 45000);
    return () => clearInterval(timer);
  }, [refreshSystemStatus]);
  const activeCoordinator = useMemo(
    () => coordinators.find((c) => c.id === activeCoordinatorId) || coordinators[0] || EMPTY_COORDINATOR,
    [coordinators, activeCoordinatorId]
  );
  const isNestOwner = activeCoordinator.role === 'owner';
  const [parentPhone, setParentPhone] = useState('');
  const [parentPinCode, setParentPinCode] = useState('');
  const [backendDataLive, setBackendDataLive] = useState(false);
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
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
  const [rules, setRules] = useState<ActiveRule[]>([]);
  const [medicines, setMedicines] = useState<HealthMedicine[]>([]);
  const [prescriptions, setPrescriptions] = useState<SavedPrescription[]>([]);
  const [symptoms, setSymptoms] = useState<SymptomLogEntry[]>([]);
  const [guardrails, setGuardrails] = useState<PantryGuardrail[]>([]);
  const dismissGuardrail = useCallback((id: string) => {
    setGuardrails((prev) => prev.filter((g) => g.id !== id));
    void apiClient.dismissPantryGuardrail(id).catch(() => undefined);
  }, []);
  const [flywheelCalibration, setFlywheelCalibration] = useState<HouseholdCalibration>(() =>
    createDefaultHouseholdCalibration('demo-household')
  );
  const [promotedTagRules, setPromotedTagRules] = useState<PromotedGlobalTagRule[]>([]);
  const labMarkers = useMemo<LabMarkerSignal[]>(
    () =>
      extractLabMarkerSignals({
        records: prescriptions,
        guardrails,
        members: familyMembers,
      }),
    [prescriptions, guardrails, familyMembers]
  );

  const emitFlywheelEvent = useCallback(
    (
      eventType: FlywheelEventType,
      payload: Record<string, unknown> = {},
      memberId?: string | null
    ) => {
      const ev = {
        id: `fw-local-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        householdId: 'demo-household',
        memberId: memberId ?? null,
        eventType,
        timestamp: new Date().toISOString(),
        payload,
      };
      setFlywheelCalibration((prev) => applyEventToCalibration(prev, ev));
      void apiClient
        .recordFlywheelEvent({ eventType, clientEventId: ev.id, memberId: memberId ?? null, payload })
        .catch(() => undefined);
    },
    []
  );

  const toggleDoctorConfirmedGeneric = useCallback(
    (
      memberId: string | null | undefined,
      alt: GenericSaltAlternative,
      confirmed: boolean
    ) => {
      emitFlywheelEvent(
        confirmed ? 'generic_confirmed' : 'generic_declined',
        {
          genericId: alt.id,
          genericName: alt.genericName,
          saltComposition: alt.saltComposition,
          brandedName: alt.brandedName,
        },
        memberId || 'household'
      );
    },
    [emitFlywheelEvent]
  );
  const [voiceNotes, setVoiceNotes] = useState<VoiceNote[]>([]);
  // Zero mock carts, orders, members, or records — hydrated strictly from backend / Firestore!
  const [cartBasket, setCartBasket] = useState<CartBasketItem[]>([]);
  const [orderHistory, setOrderHistory] = useState<OrderRecord[]>([]);
  const cartHydratedRef = useRef(false);

  const deriveMedicinesFromRecords = useCallback((records: MedicalRecord[]): HealthMedicine[] => {
    const activeRecs = records.filter((r) => r.status === 'active');
    const seen = new Set<string>();
    const derived: HealthMedicine[] = [];

    activeRecs.forEach((rec) => {
      (rec.extractedMeds || []).forEach((em, idx) => {
        if (em.change === 'stopped') return;
        const dedupKey = `${rec.memberId}::${em.name.trim().toLowerCase()}`;
        if (seen.has(dedupKey)) return;
        seen.add(dedupKey);
        const store: 'tata_1mg' | 'amazon_pharmacy' =
          em.store === 'amazon_pharmacy' ? 'amazon_pharmacy' : 'tata_1mg';
        const fallbackUrl =
          store === 'amazon_pharmacy'
            ? `https://www.amazon.in/s?k=${encodeURIComponent(em.name)}`
            : `https://www.1mg.com/search/all?name=${encodeURIComponent(em.name)}`;
        const firstToken = em.name.toLowerCase().split(/\s+/)[0] || 'med';
        derived.push({
          id: `med_${rec.memberId}_${idx}_${firstToken.replace(/[^a-z0-9]/g, '')}`,
          memberId: rec.memberId,
          name: em.name,
          shortLabel: em.name,
          dosage: em.dosage,
          timing: em.timing,
          condition: em.condition || rec.specialty,
          store,
          defaultUrl: em.defaultUrl || fallbackUrl,
          price: typeof em.priceInr === 'number' ? em.priceInr : 0,
          mrp: typeof em.mrpInr === 'number' ? em.mrpInr : typeof em.priceInr === 'number' ? em.priceInr : 0,
          refillInDays: typeof em.refillInDays === 'number' ? em.refillInDays : 14,
          packLabel: em.packLabel || '1 pack',
          sourceRxId: rec.id,
          sourceDoctor: rec.doctor,
          matchSpec: {
            requiredGroups: [[firstToken]],
            formTerms: ['tablet', 'strip', 'capsule'],
            packTerms: [],
            forbiddenTerms: ['combo'],
          },
        });
      });
    });

    return derived;
  }, []);

  const refreshFromBackend = useCallback(async (): Promise<{
    members: number;
    records: number;
    live: boolean;
  }> => {
    const [
      famRes,
      rulesRes,
      recRes,
      vnRes,
      symRes,
      grRes,
      coordRes,
      billsRes,
      acctRes,
      fwCalRes,
      fwPromRes,
      cartItemsRes,
      ordersRes,
    ] = await Promise.all([
      apiClient.listFamily().catch(() => null),
      apiClient.listRules().catch(() => null),
      apiClient.listRecords().catch(() => null),
      apiClient.listVoiceNotes().catch(() => null),
      apiClient.listSymptoms('all').catch(() => null),
      apiClient.listPantryGuardrails().catch(() => null),
      apiClient.listCoordinators().catch(() => null),
      apiClient.listBills().catch(() => null),
      apiClient.listUtilityAccounts().catch(() => null),
      apiClient.getFlywheelCalibration().catch(() => null),
      apiClient.getFlywheelPromotions().catch(() => null),
      catalogApi.getCart().catch(() => null),
      catalogApi.listOrders().catch(() => null),
    ]);

    const gotLiveFamily = Boolean(famRes && Array.isArray(famRes.members));
    const gotLiveRecords = Boolean(recRes && Array.isArray(recRes.records));
    const live = gotLiveFamily || gotLiveRecords || Boolean(coordRes);
    setBackendDataLive(live);

    if (gotLiveFamily && famRes) {
      const mappedMembers: FamilyMember[] = famRes.members.map((m) => ({
        id: m.id,
        callName: m.callName,
        fullName: m.fullName,
        relationTag: m.relationTag,
        phone: m.phone,
        age: m.age,
        bloodGroup: m.bloodGroup,
        pinCode: m.pinCode,
        conditions: m.conditions,
        allergies: m.allergies,
        whatsappLinked: Boolean(m.whatsappLinked),
        addedByCoordinatorId: m.addedByCoordinatorId,
        addedByName: m.addedByName,
      }));
      setFamilyMembers(mappedMembers);
      const primary = mappedMembers[0];
      if (primary?.pinCode) {
        setParentPinCode((prev) => prev || primary.pinCode);
      }
      if (primary?.phone) {
        setParentPhone((prev) => prev || primary.phone);
      }
      // Hydrate primary member emergency summary from backend
      if (primary?.id) {
        apiClient
          .getEmergencySummary(primary.id)
          .then((er) => {
            if (!er) return;
            setEmergencyProfile({
              parentName: er.memberName || primary.fullName || '',
              age: er.age || primary.age || '',
              bloodGroup: er.bloodGroup || primary.bloodGroup || '',
              allergiesConditions: [er.conditions, er.allergies].filter(Boolean).join(', '),
              preferredHospital: er.preferredHospital || '',
              insurancePolicy: er.insurancePolicy || '',
              contacts: Array.isArray(er.emergencyContacts)
                ? er.emergencyContacts.map((c, idx) => ({
                    id: `ec-be-${idx}`,
                    name: c.name,
                    relation: c.relation,
                    phone: c.phone,
                  }))
                : [],
            });
          })
          .catch(() => undefined);
      }
    }

    if (rulesRes && Array.isArray(rulesRes.rules)) {
      setRules(
        rulesRes.rules.map((r: CareRule) => ({
          key: r.id as RuleKey,
          label: r.label,
          description: r.description,
          enabled: Boolean(r.active),
        }))
      );
    }

    if (gotLiveRecords && recRes) {
      const mappedRecs: SavedPrescription[] = recRes.records.map((r) => ({
        id: r.id,
        memberId: r.memberId,
        category: r.category,
        title: r.title,
        doctor: r.doctor,
        specialty: r.specialty,
        date: r.date,
        version: r.version,
        status: r.status,
        fileName: r.files?.[0]?.name || 'Record.pdf',
        linkedMedCount: (r.extractedMeds || []).length,
        files: (r.files || []).map((f) => ({
          id: f.id,
          name: f.name,
          pages: f.pages,
          type: f.type,
        })),
        extractedMeds: (r.extractedMeds || []).map((m) => ({
          name: m.name,
          dosage: m.dosage,
          timing: m.timing,
          condition: m.condition,
          store: m.store,
          change: m.change,
          previousDosage: m.previousDosage,
        })),
        supersedesId: r.supersedesId,
        supersededById: r.supersededById,
        overrideNote: r.overrideNote,
      }));
      setPrescriptions(mappedRecs);
      setMedicines(deriveMedicinesFromRecords(recRes.records));
    }

    if (vnRes && Array.isArray(vnRes.voiceNotes)) {
      setVoiceNotes(vnRes.voiceNotes as VoiceNote[]);
    }

    if (symRes && Array.isArray(symRes.entries)) {
      setSymptoms(symRes.entries);
    }
    if (grRes && Array.isArray(grRes.guardrails)) {
      setGuardrails(grRes.guardrails);
    }
    if (coordRes) {
      if (Array.isArray(coordRes.coordinators)) {
        setCoordinators(coordRes.coordinators);
        const ownerOrFirst =
          coordRes.coordinators.find((c) => c.role === 'owner') || coordRes.coordinators[0];
        if (ownerOrFirst) {
          setActiveCoordinatorId((prev) =>
            prev && coordRes.coordinators.some((c) => c.id === prev) ? prev : ownerOrFirst.id
          );
          setChildName((prev) => prev || ownerOrFirst.name);
          setChildPhone((prev) => prev || ownerOrFirst.phone.replace(/^\+91\s*/, ''));
          const summedBudget = coordRes.coordinators.reduce(
            (sum, c) => sum + (typeof c.monthlyBudgetInr === 'number' ? c.monthlyBudgetInr : 0),
            0
          );
          if (summedBudget > 0) {
            setMonthlyCareBudgetState((prev) => prev ?? summedBudget);
          }
        }
      }
      if (Array.isArray(coordRes.pendingInvites)) {
        setPendingInvites(coordRes.pendingInvites);
      }
    }
    if (billsRes && Array.isArray(billsRes.bills)) {
      setBills(billsRes.bills);
    }
    if (acctRes && Array.isArray(acctRes.accounts)) {
      setUtilityAccounts(acctRes.accounts);
    }
    if (fwCalRes?.calibration) {
      setFlywheelCalibration((prev) => ({
        ...prev,
        ...(fwCalRes.calibration as Partial<HouseholdCalibration>),
      }));
    }
    if (fwPromRes && Array.isArray(fwPromRes.activePromotedRules)) {
      setPromotedTagRules(fwPromRes.activePromotedRules as PromotedGlobalTagRule[]);
    }
    if (Array.isArray(cartItemsRes)) {
      setCartBasket(
        cartItemsRes.map((it) => ({
          ...it,
          store: (it.store === 'amazon_now' ||
          it.store === 'amazon_pharmacy' ||
          it.store === 'tata_1mg' ||
          it.store === 'firstclub'
            ? it.store
            : 'firstclub') as CartBasketItem['store'],
          conflictRule: it.conflictRule as RuleKey | undefined,
        }))
      );
      cartHydratedRef.current = true;
    }
    if (Array.isArray(ordersRes)) {
      setOrderHistory(
        ordersRes.map((o) => ({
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
          placedByCoordinatorId:
            (o as { placed_by_coordinator_id?: string | null }).placed_by_coordinator_id ?? null,
          placedByName: (o as { handled_by?: string | null }).handled_by ?? null,
          date: o.date,
          monthKey: o.month_key || '',
          items: (o.items || []).map((it) => ({
            ...it,
            store: (it.store === 'amazon_now' ||
            it.store === 'amazon_pharmacy' ||
            it.store === 'tata_1mg' ||
            it.store === 'firstclub'
              ? it.store
              : 'firstclub') as CartBasketItem['store'],
            conflictRule: it.conflictRule as RuleKey | undefined,
          })),
        }))
      );
    }

    return {
      members: famRes?.members?.length ?? 0,
      records: recRes?.records?.length ?? 0,
      live,
    };
  }, [deriveMedicinesFromRecords]);

  useEffect(() => {
    void refreshFromBackend();
  }, [refreshFromBackend]);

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
        ownerCoordinatorId: b.ownerCoordinatorId ?? null,
        ownerName: b.ownerName ?? null,
        forMemberId: b.forMemberId ?? null,
        forMemberName: b.forMemberName ?? null,
      }));
      void catalogApi.saveCart(payload);
    }, 350);
    return () => clearTimeout(timer);
  }, [cartBasket]);
  const [liveUrls, setLiveUrls] = useState<Record<string, string>>({});
  const [cartUrls, setCartUrls] = useState<Record<PoCPlatformKey, string>>({
    ...DEFAULT_STORE_CART_URLS,
  });
  const [emergencyProfile, setEmergencyProfile] =
    useState<EmergencyProfile>(EMPTY_EMERGENCY);
  const [approvals, setApprovals] = useState<ApprovalEvent[]>([]);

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
        memberId: med.memberId || familyMembers[0]?.id || '',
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
        memberId: input.memberId || familyMembers[0]?.id || '',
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
                memberId: input.memberId || familyMembers[0]?.id || '',
                name: em.name,
                shortLabel: em.name,
                dosage: em.dosage,
                timing: em.timing,
                condition: em.condition || input.specialty,
                store,
                defaultUrl: url,
                price: 0,
                mrp: 0,
                refillInDays: 14,
                packLabel: '1 pack',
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

  const syncVoiceNotesFromBackend = useCallback(async (): Promise<number> => {
    try {
      const res = await apiClient.listVoiceNotes();
      if (Array.isArray(res.voiceNotes)) {
        setVoiceNotes(res.voiceNotes as VoiceNote[]);
        return res.voiceNotes.length;
      }
      return 0;
    } catch {
      return 0;
    }
  }, []);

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
          ownerCoordinatorId: activeCoordinator.id,
          ownerName: activeCoordinator.name,
          matchSpec: linkedMed?.matchSpec,
        };
      });

      setCartBasket((prev) => {
        const next = prev
          .filter((p) => !(p.sourceNoteId === noteId && isCartItemOwnedBy(p, activeCoordinator)))
          .map((item) => ({ ...item }));
        const toPrepend: CartBasketItem[] = [];

        for (const incoming of newItems) {
          const existingIdx = next.findIndex(
            (e) =>
              e.status !== 'skipped' &&
              isCartItemOwnedBy(e, activeCoordinator) &&
              isSameCartItem(e, incoming)
          );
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
      const claimedName = note.handledBy?.trim() || activeCoordinator.name || childName || 'You';
      const claimedId = note.claimedByCoordinatorId || activeCoordinator.id;
      setVoiceNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? {
                ...n,
                parsed: true,
                handledBy: n.handledBy?.trim() || claimedName,
                claimedByCoordinatorId: n.claimedByCoordinatorId || claimedId,
                claimedByName: n.claimedByName?.trim() || claimedName,
              }
            : n
        )
      );
      void apiClient
        .claimVoiceNote(noteId, {
          handledBy: claimedName,
          claimedByCoordinatorId: claimedId,
          claimedByName: claimedName,
        })
        .catch(() => undefined);
      logApproval(
        'Voice Note Parsed',
        `${newItems.length} items added to ${activeCoordinator.name}'s cart`,
        'emerald'
      );
    },
    [voiceNotes, rules, medicines, liveUrls, logApproval, activeCoordinator, childName]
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
    (
      itemId: string,
      newName: string,
      searchQuery: string,
      reason: string,
      preview?: {
        price?: number | null;
        mrp?: number | null;
        priceVerified?: boolean;
        ruleKey?: string;
        safetyProtected?: boolean;
      }
    ) => {
      const q = encodeURIComponent(searchQuery || newName);
      let swapMeta: { fromName: string; memberId?: string | null } | null = null;
      setCartBasket((prev) =>
        prev.map((item) => {
          if (item.id !== itemId) return item;
          swapMeta = { fromName: item.name, memberId: item.forMemberId };
          const refPreview =
            preview?.price && preview.price > 0
              ? {
                  targetPriceInr: preview.price,
                  targetMrpInr: preview.mrp ?? preview.price,
                  targetPriceVerified: Boolean(preview.priceVerified),
                }
              : resolveSwapPricePreview({
                  originalPrice: item.price,
                  targetName: newName,
                });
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
            canonicalId: toCanonicalSlugId(
              item.category === 'Medicine' ? 'medicine' : 'grocery',
              newName
            ),
            name: newName,
            shortLabel: newName,
            price: refPreview.targetPriceInr ?? 0,
            mrp: refPreview.targetMrpInr ?? refPreview.targetPriceInr ?? 0,
            priceVerified: Boolean(refPreview.targetPriceVerified),
            swapOptionName: undefined,
            swapOptionPrice: undefined,
            swapApplied: false,
            status: 'active',
            url: nextUrl,
            whySuggested: reason,
          };
        })
      );
      emitFlywheelEvent(
        'swap_accepted',
        {
          ruleKey: preview?.ruleKey || reason.split('·')[0]?.trim() || 'care_swap',
          targetName: newName,
          fromName: (swapMeta as { fromName: string } | null)?.fromName || '',
          safetyProtected: Boolean(preview?.safetyProtected),
        },
        (swapMeta as { memberId?: string | null } | null)?.memberId ?? null
      );
    },
    [emitFlywheelEvent]
  );

  const undoCareSwapOnCartItem = useCallback(
    (itemId: string) => {
      let undoneTarget = '';
      let undoneMemberId: string | null = null;
      setCartBasket((prev) =>
        prev.map((item) => {
          if (item.id !== itemId || !item.swappedFrom) return item;
          undoneTarget = item.name;
          undoneMemberId = item.forMemberId ?? null;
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
      if (undoneTarget) {
        emitFlywheelEvent(
          'swap_undone',
          {
            ruleKey: 'care_swap',
            targetName: undoneTarget,
            safetyProtected: false,
          },
          undoneMemberId
        );
      }
    },
    [emitFlywheelEvent]
  );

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

  const markVoiceNoteParsed = useCallback(
    (noteId: string) => {
      const existing = voiceNotes.find((n) => n.id === noteId);
      const handlerName = existing?.handledBy?.trim() || activeCoordinator.name || childName || 'You';
      const handlerId = existing?.claimedByCoordinatorId || activeCoordinator.id;
      setVoiceNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? {
                ...n,
                parsed: true,
                handledBy: n.handledBy?.trim() || handlerName,
                claimedByCoordinatorId: n.claimedByCoordinatorId || handlerId,
                claimedByName: n.claimedByName?.trim() || handlerName,
              }
            : n
        )
      );
      void apiClient
        .claimVoiceNote(noteId, {
          handledBy: handlerName,
          claimedByCoordinatorId: handlerId,
          claimedByName: handlerName,
        })
        .catch(() => undefined);
    },
    [voiceNotes, activeCoordinator.id, activeCoordinator.name, childName]
  );

  const claimVoiceNote = useCallback(
    (noteId: string, handlerName: string | null, coordinatorId?: string | null) => {
      const nextId = handlerName ? coordinatorId ?? activeCoordinator.id : null;
      setVoiceNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? {
                ...n,
                handledBy: handlerName,
                claimedByCoordinatorId: nextId,
                claimedByName: handlerName,
              }
            : n
        )
      );
      void apiClient
        .claimVoiceNote(noteId, {
          handledBy: handlerName,
          claimedByCoordinatorId: nextId,
          claimedByName: handlerName,
        })
        .catch(() => undefined);
    },
    [activeCoordinator.id]
  );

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
      const storeItems = cartBasket.filter(
        (i) => i.store === store && i.status !== 'skipped' && isCartItemOwnedBy(i, activeCoordinator)
      );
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
        handledBy: meta?.handledBy || activeCoordinator.name || childName || 'You',
        placedByCoordinatorId: activeCoordinator.id,
        placedByName: meta?.handledBy || activeCoordinator.name || childName || 'You',
        date: now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        monthKey,
        items: storeItems,
      };
      setOrderHistory((prev) => [created, ...prev]);
      setCartBasket((prev) =>
        prev.filter(
          (i) => !(i.store === store && i.status !== 'skipped' && isCartItemOwnedBy(i, activeCoordinator))
        )
      );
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
        handled_by: created.handledBy ?? null,
        placed_by_coordinator_id: created.placedByCoordinatorId ?? null,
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
    [cartBasket, childName, activeCoordinator.id, activeCoordinator.name, logApproval]
  );

  const reorderPastOrder = useCallback(
    (orderId: string): number => {
      const order = orderHistory.find((o) => o.id === orderId);
      if (!order) return 0;
      const clones: CartBasketItem[] = order.items.map((item) => ({
        ...item,
        id: `reorder-${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        status: 'active',
        ownerCoordinatorId: activeCoordinator.id,
        ownerName: activeCoordinator.name,
        whySuggested: `Reordered from ${order.title} (${order.date})`,
      }));
      setCartBasket((prev) => [...clones, ...prev]);
      logApproval('Reordered Past Cart', `${clones.length} items added to ${activeCoordinator.name}'s Cart`, 'emerald');
      return clones.length;
    },
    [orderHistory, activeCoordinator.id, activeCoordinator.name, logApproval]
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
        const matchedMed = medicines.find(
          (m) =>
            m.name.toLowerCase().includes(lower) ||
            lower.includes(m.name.toLowerCase().split(/\s+/)[0] || '')
        );
        if (matchedMed) {
          return {
            id: `${noteId}-${idx}`,
            sourceNoteId: noteId,
            category: 'Medicine',
            name: matchedMed.name,
            shortLabel: matchedMed.shortLabel,
            originalSpoken: tok,
            packLabel: matchedMed.packLabel,
            store: matchedMed.store,
            price: matchedMed.price,
            mrp: matchedMed.mrp,
            priceVerified: matchedMed.price > 0,
            qty: 1,
            whySuggested: `For ${forWhom} · Matched saved Rx (${matchedMed.condition})`,
            status: 'active',
            linkedHealthMedId: matchedMed.id,
            url: matchedMed.defaultUrl,
            matchSpec: matchedMed.matchSpec,
          };
        }
        const label = tok.charAt(0).toUpperCase() + tok.slice(1);
        return {
          id: `${noteId}-${idx}`,
          sourceNoteId: noteId,
          category: 'Grocery',
          name: label,
          shortLabel: label,
          originalSpoken: tok,
          packLabel: '1 unit',
          store: 'firstclub',
          price: 0,
          mrp: 0,
          priceVerified: false,
          qty: 1,
          whySuggested: `For ${forWhom} · Check live store price`,
          status: 'active',
          url: `https://www.amazon.in/s?k=${encodeURIComponent(tok)}`,
        };
      });

      const matchedMember = familyMembers.find(
        (m) => m.callName.toLowerCase() === forWhom.trim().toLowerCase()
      );
      const stampedBuilt: CartBasketItem[] = built.map((item) => ({
        ...item,
        ownerCoordinatorId: activeCoordinator.id,
        ownerName: activeCoordinator.name,
        forMemberId: matchedMember?.id ?? null,
        forMemberName: forWhom.trim() || 'Everyone',
      }));
      setCartBasket((prev) => {
        const next = prev.map((item) => ({ ...item }));
        const toPrepend: CartBasketItem[] = [];
        for (const incoming of stampedBuilt) {
          const existingIdx = next.findIndex(
            (e) =>
              e.status !== 'skipped' &&
              isCartItemOwnedBy(e, activeCoordinator) &&
              isSameCartItem(e, incoming)
          );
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
          handledBy: activeCoordinator.name,
          claimedByCoordinatorId: activeCoordinator.id,
          claimedByName: activeCoordinator.name,
          items: stampedBuilt.map((b) => ({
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
      logApproval('On-Demand Cart Created', `${stampedBuilt.length} item(s) added for ${forWhom}`, 'emerald');
      return stampedBuilt.length;
    },
    [rules, medicines, activeCoordinator, logApproval]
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
      forMemberId?: string | null;
      forMemberName?: string | null;
    }) => {
      const addQty = Math.max(1, input.qty ?? 1);
      const id = `srch-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const isVerified = input.priceVerified ?? input.price > 0;
      setCartBasket((prev) => {
        const existing = prev.find(
          (b) =>
            b.status !== 'skipped' &&
            isCartItemOwnedBy(b, activeCoordinator) &&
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
                  ownerCoordinatorId: b.ownerCoordinatorId || activeCoordinator.id,
                  ownerName: b.ownerName || activeCoordinator.name,
                  forMemberId: input.forMemberId ?? b.forMemberId ?? null,
                  forMemberName: input.forMemberName ?? b.forMemberName ?? 'Everyone',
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
          ownerCoordinatorId: activeCoordinator.id,
          ownerName: activeCoordinator.name,
          forMemberId: input.forMemberId ?? null,
          forMemberName: input.forMemberName ?? 'Everyone',
        };
        return [next, ...prev];
      });
    },
    [activeCoordinator]
  );

  const rebuildBaseCart = useCallback((): number => {
    let addedCount = 0;
    setCartBasket((prev) => {
      const updated = applyRulesToItems(prev, rules);
      const dueMeds = medicines.filter((m) => m.refillInDays <= 7);
      const missingDue: CartBasketItem[] = dueMeds
        .filter((m) => !updated.some((i) => i.linkedHealthMedId === m.id && isCartItemOwnedBy(i, activeCoordinator)))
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
          ownerCoordinatorId: activeCoordinator.id,
          ownerName: activeCoordinator.name,
          matchSpec: m.matchSpec,
        }));
      addedCount = missingDue.length;
      return [...missingDue, ...updated];
    });
    logApproval('Base Cart Updated', `Rules re-applied · ${addedCount} due refill(s) queued`, 'emerald');
    return addedCount;
  }, [applyRulesToItems, rules, medicines, liveUrls, activeCoordinator, logApproval]);

  const addMedToCart = useCallback(
    (medId: string) => {
      const med = medicines.find((m) => m.id === medId);
      if (!med) return;
      setCartBasket((prev) => {
        const existing = prev.find(
          (i) => i.linkedHealthMedId === medId && isCartItemOwnedBy(i, activeCoordinator)
        );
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
            ownerCoordinatorId: activeCoordinator.id,
            ownerName: activeCoordinator.name,
            matchSpec: med.matchSpec,
          },
          ...prev,
        ];
      });
      logApproval('Refill Added to Cart', `${med.name} queued on ${med.store === 'tata_1mg' ? 'Tata 1mg' : 'Amazon Pharmacy'}`, 'emerald');
    },
    [medicines, liveUrls, activeCoordinator, logApproval]
  );

  const moveCartItemsToMe = useCallback(
    (itemIds: string[]): number => {
      if (itemIds.length === 0) return 0;
      const targetSet = new Set(itemIds);
      setCartBasket((prev) =>
        prev.map((item) =>
          targetSet.has(item.id)
            ? {
                ...item,
                ownerCoordinatorId: activeCoordinator.id,
                ownerName: activeCoordinator.name,
              }
            : item
        )
      );
      logApproval(
        'Cart Handed Over',
        `${itemIds.length} item(s) moved to ${activeCoordinator.name}'s cart`,
        'info'
      );
      return itemIds.length;
    },
    [activeCoordinator.id, activeCoordinator.name, logApproval]
  );

  const saveUtilityAccount = useCallback(
    (account: Omit<UtilityAccount, 'id'> & { id?: string }): UtilityAccount => {
      const now = new Date().toISOString();
      const existing = account.id
        ? utilityAccountsRef.current.find((a) => a.id === account.id)
        : findMatchingUtilityAccount(
            utilityAccountsRef.current,
            {
              providerKey: account.providerKey,
              provider: account.providerName,
              consumerNumber: account.consumerNumber,
            },
            account.memberId
          );

      if (existing) {
        const merged: UtilityAccount = {
          ...existing,
          ...account,
          id: existing.id,
          consumerNumber: account.consumerNumber?.trim() || existing.consumerNumber,
          bookingPhone: account.bookingPhone?.trim() || existing.bookingPhone,
          pinCode: account.pinCode?.trim() || existing.pinCode,
          updatedAt: now,
        };
        setUtilityAccounts((prev) => prev.map((a) => (a.id === existing.id ? merged : a)));
        void apiClient.updateUtilityAccount(existing.id, merged).catch(() => undefined);
        return merged;
      }

      const created: UtilityAccount = {
        ...account,
        id: account.id || `uacc_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        createdAt: now,
        updatedAt: now,
      };
      setUtilityAccounts((prev) => [created, ...prev]);
      void apiClient.createUtilityAccount(created).catch(() => undefined);
      return created;
    },
    []
  );

  const deleteUtilityAccount = useCallback((accountId: string) => {
    setUtilityAccounts((prev) => prev.filter((a) => a.id !== accountId));
    void apiClient.deleteUtilityAccount(accountId).catch(() => undefined);
  }, []);

  const addBill = useCallback(
    (
      bill: Omit<HouseholdBill, 'id'>,
      options?: { saveAccount?: boolean; pinCode?: string }
    ): HouseholdBill => {
      const now = new Date().toISOString();
      let linkedAccountId = bill.utilityAccountId ?? null;
      const shouldSaveAccount =
        options?.saveAccount ?? Boolean(bill.providerKey || bill.consumerNumber?.trim());

      if (!linkedAccountId && shouldSaveAccount) {
        const matched = findMatchingUtilityAccount(
          utilityAccountsRef.current,
          {
            providerKey: bill.providerKey,
            provider: bill.provider || bill.title,
            consumerNumber: bill.consumerNumber,
          },
          bill.memberId
        );
        if (matched) {
          linkedAccountId = matched.id;
          if (bill.consumerNumber && !matched.consumerNumber) {
            saveUtilityAccount({ ...matched, consumerNumber: bill.consumerNumber });
          }
        } else if (bill.providerKey || bill.consumerNumber?.trim()) {
          const def = findProviderByKey(bill.providerKey);
          const createdAcc = saveUtilityAccount({
            memberId: bill.memberId,
            category: bill.category,
            providerKey: bill.providerKey || bill.category,
            providerName: def?.name || bill.provider || bill.title,
            label: bill.title,
            consumerNumber: bill.consumerNumber,
            bookingPhone: bill.bookingPhone || def?.bookingPhone,
            pinCode: options?.pinCode,
            cycleDays: def?.defaultCycleDays ?? 30,
          });
          linkedAccountId = createdAcc.id;
        }
      }

      const created: HouseholdBill = {
        ...bill,
        id: `bill_${Date.now()}`,
        utilityAccountId: linkedAccountId,
        claimedByCoordinatorId: bill.claimedByCoordinatorId ?? null,
        claimedByName: bill.claimedByName ?? null,
        createdAt: now,
        updatedAt: now,
      };
      setBills((prev) => [created, ...prev]);
      void apiClient.createBill(created).catch(() => undefined);
      logApproval(
        'Bill Added',
        `${created.title}${created.currentAmountInr ? ` · ₹${created.currentAmountInr}` : ''}`,
        'info'
      );
      return created;
    },
    [logApproval, saveUtilityAccount]
  );

  const createBillFromAccount = useCallback(
    (
      accountId: string,
      opts?: { amountInr?: number | null; dueDate?: string }
    ): HouseholdBill | null => {
      const acc = utilityAccountsRef.current.find((a) => a.id === accountId);
      if (!acc) return null;
      const def = findProviderByKey(acc.providerKey);
      return addBill(
        {
          memberId: acc.memberId,
          utilityAccountId: acc.id,
          category: acc.category,
          title: acc.label || acc.providerName,
          providerKey: acc.providerKey,
          provider: acc.providerName,
          consumerNumber: acc.consumerNumber,
          bookingPhone: acc.bookingPhone || def?.bookingPhone,
          dueDate: opts?.dueDate,
          lastPaidDate: acc.lastPaidDate,
          lastPaidAmountInr: acc.lastPaidAmountInr,
          currentAmountInr:
            opts?.amountInr !== undefined ? opts.amountInr : acc.lastPaidAmountInr ?? null,
          status: 'upcoming',
          source: 'manual',
          claimedByCoordinatorId: activeCoordinator.id,
          claimedByName: activeCoordinator.name,
        },
        { saveAccount: false }
      );
    },
    [activeCoordinator.id, activeCoordinator.name, addBill]
  );

  const claimBill = useCallback(
    (billId: string, handlerName: string | null, coordinatorId?: string | null) => {
      const nextId = handlerName ? coordinatorId ?? activeCoordinator.id : null;
      setBills((prev) =>
        prev.map((b) =>
          b.id === billId
            ? {
                ...b,
                claimedByCoordinatorId: nextId,
                claimedByName: handlerName,
                updatedAt: new Date().toISOString(),
              }
            : b
        )
      );
      void apiClient
        .updateBill(billId, { claimedByCoordinatorId: nextId, claimedByName: handlerName })
        .catch(() => undefined);
    },
    [activeCoordinator.id]
  );

  const markBillPaid = useCallback(
    (billId: string, amountInr: number | null, paidViaNote = 'Own UPI / Bank app') => {
      const now = new Date();
      const monthKey = now.toLocaleString('en-US', { month: 'short' });
      const dateStr = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      const targetBill = billsRef.current.find((b) => b.id === billId);
      const resolvedAmount =
        typeof amountInr === 'number' && Number.isFinite(amountInr) && amountInr > 0
          ? Math.round(amountInr)
          : targetBill?.currentAmountInr ?? targetBill?.lastPaidAmountInr ?? 0;

      setBills((prev) =>
        prev.map((b) => {
          if (b.id !== billId) return b;
          const finalAmount = resolvedAmount > 0 ? resolvedAmount : 0;
          return {
            ...b,
            status: 'paid',
            lastPaidDate: dateStr,
            lastPaidAmountInr: finalAmount > 0 ? finalAmount : undefined,
            currentAmountInr: finalAmount > 0 ? finalAmount : b.currentAmountInr ?? null,
            paidByCoordinatorId: activeCoordinator.id,
            paidByName: activeCoordinator.name,
            paidMonthKey: monthKey,
            paidViaNote,
            claimedByCoordinatorId: b.claimedByCoordinatorId || activeCoordinator.id,
            claimedByName: b.claimedByName || activeCoordinator.name,
            updatedAt: now.toISOString(),
          };
        })
      );
      void apiClient
        .updateBill(billId, {
          status: 'paid',
          lastPaidDate: dateStr,
          lastPaidAmountInr: resolvedAmount > 0 ? resolvedAmount : undefined,
          paidByCoordinatorId: activeCoordinator.id,
          paidByName: activeCoordinator.name,
          paidMonthKey: monthKey,
          paidViaNote,
        })
        .catch(() => undefined);

      // Sync lastPaid info back to the Save-Once UtilityAccount
      if (targetBill?.utilityAccountId) {
        const patch: Partial<UtilityAccount> = {
          lastPaidDate: dateStr,
          lastPaidAmountInr: resolvedAmount > 0 ? resolvedAmount : undefined,
          updatedAt: now.toISOString(),
        };
        setUtilityAccounts((prev) =>
          prev.map((acc) =>
            acc.id === targetBill.utilityAccountId ? { ...acc, ...patch } : acc
          )
        );
        void apiClient
          .updateUtilityAccount(targetBill.utilityAccountId, patch)
          .catch(() => undefined);
      }

      logApproval(
        'Bill Marked Paid',
        `Logged as paid by ${activeCoordinator.name} via ${paidViaNote}`,
        'emerald'
      );
    },
    [activeCoordinator.id, activeCoordinator.name, logApproval]
  );

  const reopenBill = useCallback((billId: string) => {
    setBills((prev) =>
      prev.map((b) =>
        b.id === billId
          ? {
              ...b,
              status: 'upcoming',
              paidByCoordinatorId: null,
              paidByName: null,
              paidMonthKey: null,
              updatedAt: new Date().toISOString(),
            }
          : b
      )
    );
    void apiClient
      .updateBill(billId, {
        status: 'upcoming',
        paidByCoordinatorId: null,
        paidByName: null,
        paidMonthKey: null,
      })
      .catch(() => undefined);
  }, []);

  const deleteBill = useCallback((billId: string) => {
    setBills((prev) => prev.filter((b) => b.id !== billId));
    void apiClient.deleteBill(billId).catch(() => undefined);
  }, []);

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
    setLiveUrls({});
    setCartUrls({ ...DEFAULT_STORE_CART_URLS });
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
      `🚨 ${APP_CONFIG.appName.toUpperCase()} EMERGENCY MEDICAL CARD`,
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

  const setChildInfo = useCallback(
    (name: string, phone: string) => {
      setChildName(name);
      setChildPhone(phone);
      const contactName = name.trim();
      const cleanPhone = phone.trim();
      const formattedPhone = cleanPhone
        ? cleanPhone.startsWith('+')
          ? cleanPhone
          : `+91 ${cleanPhone}`
        : '';
      setCoordinators((prev) =>
        prev.map((c) =>
          c.id === activeCoordinatorId
            ? { ...c, name: contactName || c.name, phone: formattedPhone || c.phone, updatedAt: new Date().toISOString() }
            : c
        )
      );
      if (isNestOwner && contactName) {
        setEmergencyProfile((prev) => ({
          ...prev,
          contacts: prev.contacts.map((c, idx) =>
            idx === 0 ? { ...c, name: contactName, phone: formattedPhone || c.phone } : c
          ),
        }));
      }
    },
    [activeCoordinatorId, isNestOwner]
  );

  const switchActiveCoordinator = useCallback(
    (coordinatorId: string) => {
      const target = coordinators.find((c) => c.id === coordinatorId);
      if (!target) return;
      setActiveCoordinatorId(target.id);
      setChildName(target.name);
      setChildPhone(target.phone.replace(/^\+91\s*/, ''));
    },
    [coordinators]
  );

  const createCoordinatorInvite = useCallback(
    (invitedName?: string, invitedPhone?: string): HouseholdInvite | null => {
      if (!isNestOwner) return null;
      const now = new Date();
      const invite: HouseholdInvite = {
        id: `inv-${Date.now()}`,
        householdId: 'demo-household',
        code: generateNestInviteCode(),
        invitedName: invitedName?.trim() || undefined,
        invitedPhone: invitedPhone?.trim() || undefined,
        createdByCoordinatorId: activeCoordinator.id,
        createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        status: 'pending',
      };
      setPendingInvites((prev) => [invite, ...prev]);
      void apiClient
        .createCoordinatorInvite(
          { invitedName: invite.invitedName, invitedPhone: invite.invitedPhone },
          undefined,
          activeCoordinator.id
        )
        .then((created) => {
          if (!created?.code) return;
          setPendingInvites((prev) => prev.map((i) => (i.id === invite.id ? created : i)));
        })
        .catch(() => undefined);
      logApproval(
        'Co-Coordinator Invite Created',
        `Code ${invite.code}${invite.invitedName ? ` for ${invite.invitedName}` : ''} (expires in 7 days)`,
        'info'
      );
      return invite;
    },
    [isNestOwner, activeCoordinator.id, logApproval]
  );

  const revokeCoordinatorInvite = useCallback(
    (inviteId: string) => {
      if (!isNestOwner) return;
      setPendingInvites((prev) => prev.filter((i) => i.id !== inviteId));
      void apiClient
        .revokeCoordinatorInvite(inviteId, undefined, activeCoordinator.id)
        .catch(() => undefined);
    },
    [isNestOwner, activeCoordinator.id]
  );

  const joinNestWithInviteCode = useCallback(
    (params: {
      code: string;
      name?: string;
      phone?: string;
      relationLabel?: string;
    }): { ok: boolean; error?: string; coordinator?: HouseholdCoordinator } => {
      const cleanCode = params.code.trim().toUpperCase();
      if (!cleanCode || cleanCode.length < 4) {
        return { ok: false, error: 'Enter the 6-character invite code.' };
      }
      const match = pendingInvites.find(
        (i) => i.status === 'pending' && i.code.toUpperCase() === cleanCode
      );
      if (!match) {
        return { ok: false, error: 'Invite code not found or already used.' };
      }
      if (new Date(match.expiresAt).getTime() < Date.now()) {
        return { ok: false, error: 'This invite code has expired.' };
      }
      const cleanName = (params.name?.trim() || match.invitedName?.trim() || '').trim();
      const cleanPhone = (params.phone?.trim() || match.invitedPhone?.trim() || '').trim();
      if (!cleanName) {
        return { ok: false, error: 'Enter your first name.' };
      }
      const now = new Date().toISOString();
      const formattedPhone = cleanPhone
        ? cleanPhone.startsWith('+')
          ? cleanPhone
          : `+91 ${cleanPhone}`
        : '';
      const newCoord: HouseholdCoordinator = {
        id: `coord-${Date.now()}`,
        householdId: match.householdId,
        name: cleanName,
        phone: formattedPhone,
        role: 'coordinator',
        relationLabel: params.relationLabel?.trim() || 'Sibling',
        status: 'active',
        invitedByCoordinatorId: match.createdByCoordinatorId,
        joinedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      setCoordinators((prev) => [...prev, newCoord]);
      setPendingInvites((prev) => prev.filter((i) => i.id !== match.id));
      setActiveCoordinatorId(newCoord.id);
      setChildName(newCoord.name);
      setChildPhone(cleanPhone.replace(/^\+91\s*/, ''));
      void apiClient
        .joinNestAsCoordinator({
          code: cleanCode,
          name: cleanName,
          phone: formattedPhone,
          relationLabel: newCoord.relationLabel,
        })
        .catch(() => undefined);
      logApproval('Co-Coordinator Joined', `${cleanName} joined this Nest as Co-Coordinator`, 'emerald');
      return { ok: true, coordinator: newCoord };
    },
    [pendingInvites, logApproval]
  );

  const removeCoordinator = useCallback(
    (coordinatorId: string): boolean => {
      if (!isNestOwner) return false;
      const target = coordinators.find((c) => c.id === coordinatorId);
      if (!target || target.role === 'owner') return false;
      setCoordinators((prev) => prev.filter((c) => c.id !== coordinatorId));
      if (activeCoordinatorId === coordinatorId) {
        const owner = coordinators.find((c) => c.role === 'owner');
        if (owner) {
          setActiveCoordinatorId(owner.id);
          setChildName(owner.name);
          setChildPhone(owner.phone.replace(/^\+91\s*/, ''));
        }
      }
      void apiClient
        .removeCoordinator(coordinatorId, undefined, activeCoordinator.id)
        .catch(() => undefined);
      logApproval('Co-Coordinator Removed', `${target.name} removed from this Nest`, 'amber');
      return true;
    },
    [isNestOwner, coordinators, activeCoordinatorId, activeCoordinator.id, logApproval]
  );

  const updateCoordinatorPlan = useCallback(
    (
      coordinatorId: string,
      patch: { plannedSharePct?: number | null; monthlyBudgetInr?: number | null }
    ): boolean => {
      const target = coordinators.find((c) => c.id === coordinatorId);
      if (!target) return false;
      if (!isNestOwner && activeCoordinator.id !== coordinatorId) return false;

      const nextShare =
        'plannedSharePct' in patch
          ? patch.plannedSharePct === null || patch.plannedSharePct === undefined
            ? null
            : Math.min(100, Math.max(0, Math.round(patch.plannedSharePct)))
          : (target.plannedSharePct ?? null);
      const nextBudget =
        'monthlyBudgetInr' in patch
          ? patch.monthlyBudgetInr === null || patch.monthlyBudgetInr === undefined
            ? null
            : Math.max(0, Math.round(patch.monthlyBudgetInr))
          : (target.monthlyBudgetInr ?? null);

      setCoordinators((prev) =>
        prev.map((c) =>
          c.id === coordinatorId
            ? {
                ...c,
                plannedSharePct: nextShare,
                monthlyBudgetInr: nextBudget,
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      );
      void apiClient
        .updateCoordinator(
          coordinatorId,
          { plannedSharePct: nextShare, monthlyBudgetInr: nextBudget },
          undefined,
          activeCoordinator.id
        )
        .catch(() => undefined);
      return true;
    },
    [coordinators, isNestOwner, activeCoordinator.id]
  );

  const setMonthlyCareBudgetInr = useCallback((amount: number | null) => {
    if (amount === null || !Number.isFinite(amount) || amount <= 0) {
      setMonthlyCareBudgetState(null);
      return;
    }
    setMonthlyCareBudgetState(Math.round(amount));
  }, []);

  const togglePreferredStore = useCallback(
    (store: 'tata_1mg' | 'amazon_pharmacy' | 'firstclub') => {
      setPreferredStores((prev) => ({ ...prev, [store]: !prev[store] }));
    },
    []
  );

  const completeOnboarding = useCallback(() => {
    setOnboardingCompleted(true);
    void refreshFromBackend();
    logApproval(
      'Onboarding Complete',
      `${emergencyProfile.parentName} linked via WhatsApp • PIN ${parentPinCode}`,
      'emerald'
    );
  }, [emergencyProfile.parentName, parentPinCode, logApproval, refreshFromBackend]);

  const addFamilyMember = useCallback(
    (member: Omit<FamilyMember, 'id'>): FamilyMember => {
      const addedByName = member.addedByName || activeCoordinator.name || childName.trim() || 'You';
      const addedByCoordinatorId = member.addedByCoordinatorId || activeCoordinator.id;
      const created: FamilyMember = {
        ...member,
        id: `fam_${Date.now()}`,
        addedByCoordinatorId,
        addedByName,
      };
      setFamilyMembers((prev) => [...prev, created]);
      logApproval(
        'Family Member Added',
        `${created.callName} (${created.relationTag}) added by ${addedByName}`,
        'emerald'
      );
      return created;
    },
    [logApproval, activeCoordinator.id, activeCoordinator.name, childName]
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

  const value = useMemo<HouseholdContextValue>(
    () => ({
      onboardingCompleted,
      completeOnboarding,
      replayOnboarding,
      childName,
      childPhone,
      setChildInfo,
      coordinators,
      pendingInvites,
      activeCoordinatorId,
      activeCoordinator,
      isNestOwner,
      switchActiveCoordinator,
      createCoordinatorInvite,
      revokeCoordinatorInvite,
      joinNestWithInviteCode,
      removeCoordinator,
      moveCartItemsToMe,
      bills,
      utilityAccounts,
      addBill,
      saveUtilityAccount,
      deleteUtilityAccount,
      createBillFromAccount,
      claimBill,
      markBillPaid,
      reopenBill,
      deleteBill,
      systemStatus,
      refreshSystemStatus,
      updateCoordinatorPlan,
      monthlyCareBudgetInr,
      setMonthlyCareBudgetInr,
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
      symptoms,
      guardrails,
      dismissGuardrail,
      labMarkers,
      backendDataLive,
      refreshFromBackend,
      flywheelCalibration,
      promotedTagRules,
      emitFlywheelEvent,
      toggleDoctorConfirmedGeneric,
      addPrescription,
      addOrOverridePrescription,
      restorePrescription,
      archivePrescription,
      voiceNotes,
      syncVoiceNotesFromBackend,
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
      coordinators,
      pendingInvites,
      activeCoordinatorId,
      activeCoordinator,
      isNestOwner,
      switchActiveCoordinator,
      createCoordinatorInvite,
      revokeCoordinatorInvite,
      joinNestWithInviteCode,
      removeCoordinator,
      moveCartItemsToMe,
      bills,
      utilityAccounts,
      addBill,
      saveUtilityAccount,
      deleteUtilityAccount,
      createBillFromAccount,
      claimBill,
      markBillPaid,
      reopenBill,
      deleteBill,
      systemStatus,
      refreshSystemStatus,
      updateCoordinatorPlan,
      monthlyCareBudgetInr,
      setMonthlyCareBudgetInr,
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
      symptoms,
      guardrails,
      dismissGuardrail,
      labMarkers,
      backendDataLive,
      refreshFromBackend,
      flywheelCalibration,
      promotedTagRules,
      emitFlywheelEvent,
      toggleDoctorConfirmedGeneric,
      addPrescription,
      addOrOverridePrescription,
      restorePrescription,
      archivePrescription,
      voiceNotes,
      syncVoiceNotesFromBackend,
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
    <HouseholdContext.Provider value={value}>{children}</HouseholdContext.Provider>
  );
};

export const useHousehold = (): HouseholdContextValue => {
  const ctx = useContext(HouseholdContext);
  if (!ctx) {
    throw new Error('useHousehold must be used inside HouseholdProvider');
  }
  return ctx;
};
