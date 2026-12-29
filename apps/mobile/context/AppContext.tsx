import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import {
  AiSwapOffer,
  CartItem,
  CitationSource,
  DoctorQuestion,
  FamilyMember,
  HouseholdPreferences,
  LocalLanguage,
  MedReminder,
  ModuleKey,
  ParentAddress,
  PersonaMode,
  RecurringSchedule,
  RelationshipType,
  ThreatLogEntry,
  TimelineRecord,
  ToastMessage,
  TriggerMode,
  VitalDocument,
  WealthAsset,
} from '../types';
import {
  calculateMonthlyPrice,
  CITATION_SOURCES,
  INITIAL_AI_SWAPS,
  INITIAL_CART_ITEMS,
  INITIAL_DOCTOR_QUESTIONS,
  INITIAL_MED_REMINDERS,
  INITIAL_SCHEDULES,
  INITIAL_THREAT_LOG,
  INITIAL_TIMELINE_RECORDS,
  INITIAL_VITAL_DOCS,
  INITIAL_WEALTH_ASSETS,
} from '../data/mockData';

export type WhatsAppThreadKey = 'care' | 'medical' | 'wealth' | 'safety';

export interface ShieldChannels {
  whatsappBot: boolean;
  smsAutoFlag: boolean;
  callScreener: boolean;
  quietAlerts: boolean;
}

interface AppContextValue {
  // Navigation & onboarding
  hasCompletedOnboarding: boolean;
  completeOnboarding: () => void;
  completeOnboardingQuietly: () => void;
  replayOnboarding: () => void;

  // Kept for internal compatibility (always adult child app — parents use WhatsApp/SMS!)
  personaMode: PersonaMode;
  setPersonaMode: (mode: PersonaMode) => void;
  setPersonaModeSilent: (mode: PersonaMode) => void;
  togglePersonaMode: () => void;

  // Adult child profile
  userName: string;
  setUserName: (name: string) => void;
  userPhone: string;
  setUserPhone: (phone: string) => void;
  userCity: string;
  userVerified: boolean;
  setUserVerified: (v: boolean) => void;
  localLanguage: LocalLanguage;
  setLocalLanguage: (lang: LocalLanguage) => void;

  // Parent home delivery address & map pin
  parentAddress: ParentAddress;
  saveParentAddress: (addr: Omit<ParentAddress, 'confirmed'>) => void;

  // Household dietary & regional preferences + Monthly Budget Cap
  householdPrefs: HouseholdPreferences;
  toggleHouseholdPref: (key: keyof HouseholdPreferences) => void;
  monthlyBudgetCap: number;
  setMonthlyBudgetCap: (cap: number) => void;
  spentThisMonth: number;
  savedThisMonthBase: number;
  ordersDeliveredCount: number;
  recordCheckoutOrders: (paidAmount: number, savedAmount: number, orderCount: number) => void;

  // Health Hub per-person filter
  selectedHealthMember: string;
  setSelectedHealthMember: (member: string) => void;

  // Family members (verified via SMS/WhatsApp OTP — no app needed for parents)
  familyMembers: FamilyMember[];
  addFamilyMember: (data: {
    name: string;
    relationship: RelationshipType;
    phone: string;
    city?: string;
    verified?: boolean;
  }) => FamilyMember;
  verifyFamilyMember: (id: string) => void;
  removeFamilyMember: (id: string) => void;
  seedDefaultFamilyIfEmpty: () => void;
  seedVerifiedDemoFamily: () => void;
  verifiedFamilySummary: string;
  primaryParentName: string;

  // Modular selection & live pricing
  enabledModules: ModuleKey[];
  toggleModule: (key: ModuleKey) => void;
  enableModule: (key: ModuleKey) => void;
  enableAllModules: () => void;
  monthlyPrice: number;

  // Module 1: Daily Care, Subscriptions & Agentic Cart
  schedules: RecurringSchedule[];
  toggleScheduleActive: (id: string) => void;
  addSchedule: (data: {
    title: string;
    category: 'Medicine' | 'Grocery';
    forMember: string;
    cadence: 'Weekly' | 'Bi-weekly' | 'Monthly' | 'Quarterly';
    quantity: string;
    triggerMode: TriggerMode;
    estimatedPrice: number;
    addToCartNow?: boolean;
  }) => void;
  pushScheduleToCart: (schedule: RecurringSchedule) => void;
  applyAiSwap: (scheduleId: string) => void;
  aiSwaps: AiSwapOffer[];
  toggleAiSwapOffer: (swapId: string) => void;
  cartItems: CartItem[];
  updateCartUnits: (itemId: string, delta: number) => void;
  setCartItemVendor: (itemId: string, vendor: 'tata1mg' | 'amazon' | 'quick' | undefined) => void;
  autoPickBestVendors: () => void;
  addCartItemsBulk: (items: CartItem[], scheduleLabel: string) => void;
  removeCartItem: (itemId: string) => void;
  lastOrderId: string | null;
  placeMockOrder: (vendorLabel: string, totalPaid: number, savings: number) => string;
  resetLastOrder: () => void;

  // Module 2: Health Hub (100% medical)
  timelineRecords: TimelineRecord[];
  medReminders: MedReminder[];
  confirmMedReminder: (id: string) => void;
  doctorQuestions: DoctorQuestion[];
  toggleDoctorQuestion: (id: string) => void;
  alertDismissed: boolean;
  dismissMedicalAlert: () => void;
  addScannedDocument: (docType: 'rx' | 'lab', taggedMember?: string) => void;
  citations: Record<string, CitationSource>;

  // Module 3: Wealth & Assets (includes Renewals & Docs with Owner Privacy)
  wealthAssets: WealthAsset[];
  vitalDocs: VitalDocument[];
  toggleVitalDocVisibility: (id: string) => void;
  wealthViewerRole: PersonaMode;
  setWealthViewerRole: (role: PersonaMode) => void;
  toggleAssetVisibility: (id: string) => void;
  toggleAssetReminder: (id: string) => void;
  markNomineeVerified: (id: string) => void;
  addWealthAsset: (data: {
    title: string;
    institution: string;
    category: WealthAsset['category'];
    ownerName: string;
    valueAmount: number;
    maturityOrRenewal: string;
    nomineeName: string;
    visibleToFamily: boolean;
  }) => void;

  // Module 4: Scam Shield (WhatsApp Forward Bot + SMS)
  threatLog: ThreatLogEntry[];
  shieldChannels: ShieldChannels;
  toggleShieldChannel: (key: keyof ShieldChannels) => void;
  addThreatLog: (entry: Omit<ThreatLogEntry, 'id' | 'timestamp' | 'reviewed' | 'status'>) => void;
  markThreatReviewed: (id: string) => void;
  resolveThreat: (id: string, action: 'Blocked' | 'Reported' | 'Safe') => void;

  // WhatsApp Bridge Preview Modal
  activeWhatsAppThread: WhatsAppThreadKey | null;
  openWhatsAppPreview: (thread: WhatsAppThreadKey) => void;
  closeWhatsAppPreview: () => void;

  // Global Citation Preview Modal & Toasts
  activeCitation: CitationSource | null;
  openCitation: (citationId: string) => void;
  closeCitation: () => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

const formatINRSimple = (amount: number) => {
  const numStr = Math.round(amount).toString();
  if (numStr.length <= 3) return `₹${numStr}`;
  const lastThree = numStr.slice(-3);
  const rest = numStr.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `₹${rest},${lastThree}`;
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
  // App is exclusively built for the adult child; parents use WhatsApp & SMS
  const [personaMode] = useState<PersonaMode>('child');

  const [userName, setUserName] = useState('Arjun');
  const [userPhone, setUserPhone] = useState('98200 11223');
  const [userCity] = useState('Pune');
  const [userVerified, setUserVerified] = useState(false);
  const [localLanguage, setLocalLanguage] = useState<LocalLanguage>('hi');

  const [parentAddress, setParentAddress] = useState<ParentAddress>({
    city: 'Pune',
    area: 'Kothrud',
    flat: 'Flat 402, Shivam Heights',
    landmark: 'Near Karve Statue',
    pinIndex: 0,
    confirmed: false,
  });

  const [householdPrefs, setHouseholdPrefs] = useState<HouseholdPreferences>({
    pureVeg: true,
    jain: false,
    nonVeg: false,
    lowSodiumDiabetic: true,
    regionalStaples: true,
  });

  const [monthlyBudgetCap, setMonthlyBudgetCap] = useState<number>(8000);
  const [spentThisMonth, setSpentThisMonth] = useState<number>(5240);
  const [savedThisMonthBase, setSavedThisMonthBase] = useState<number>(640);
  const [ordersDeliveredCount, setOrdersDeliveredCount] = useState<number>(14);
  const [selectedHealthMember, setSelectedHealthMember] = useState<string>('All');

  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [enabledModules, setEnabledModules] = useState<ModuleKey[]>([
    'care',
    'medical',
    'wealth',
    'safety',
  ]);

  const [schedules, setSchedules] = useState<RecurringSchedule[]>(INITIAL_SCHEDULES);
  const [aiSwaps, setAiSwaps] = useState<AiSwapOffer[]>(INITIAL_AI_SWAPS);
  const [cartItems, setCartItems] = useState<CartItem[]>(INITIAL_CART_ITEMS);
  const [lastOrderId, setLastOrderId] = useState<string | null>(null);

  const [timelineRecords, setTimelineRecords] =
    useState<TimelineRecord[]>(INITIAL_TIMELINE_RECORDS);
  const [vitalDocs, setVitalDocs] = useState<VitalDocument[]>(INITIAL_VITAL_DOCS);
  const [medReminders, setMedReminders] = useState<MedReminder[]>(INITIAL_MED_REMINDERS);
  const [doctorQuestions, setDoctorQuestions] =
    useState<DoctorQuestion[]>(INITIAL_DOCTOR_QUESTIONS);
  const [alertDismissed, setAlertDismissed] = useState(false);

  const [wealthAssets, setWealthAssets] = useState<WealthAsset[]>(INITIAL_WEALTH_ASSETS);
  const [wealthViewerRole, setWealthViewerRole] = useState<PersonaMode>('child');

  const [threatLog, setThreatLog] = useState<ThreatLogEntry[]>(INITIAL_THREAT_LOG);
  const [shieldChannels, setShieldChannels] = useState<ShieldChannels>({
    whatsappBot: true,
    smsAutoFlag: true,
    callScreener: true,
    quietAlerts: true,
  });

  const [activeWhatsAppThread, setActiveWhatsAppThread] =
    useState<WhatsAppThreadKey | null>(null);
  const [activeCitation, setActiveCitation] = useState<CitationSource | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    const id = String(Date.now());
    setToast({ id, text, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 2800);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const setPersonaMode = useCallback(() => {
    showToast('Parents stay on WhatsApp & SMS — zero app required', 'info');
  }, [showToast]);
  const setPersonaModeSilent = useCallback(() => {}, []);
  const togglePersonaMode = useCallback(() => {}, []);

  const addFamilyMember = useCallback(
    (data: {
      name: string;
      relationship: RelationshipType;
      phone: string;
      city?: string;
      verified?: boolean;
    }): FamilyMember => {
      const cleanName = data.name.trim() || 'Family Member';
      const newMember: FamilyMember = {
        id: `fam-${Date.now()}-${Math.floor(Math.random() * 100)}`,
        name: cleanName,
        relationship: data.relationship,
        phone: data.phone.trim() || '98201 00000',
        city: data.city?.trim() || 'Pune',
        verified: Boolean(data.verified),
      };
      setFamilyMembers((prev) => [...prev, newMember]);
      return newMember;
    },
    []
  );

  const verifyFamilyMember = useCallback(
    (id: string) => {
      setFamilyMembers((prev) =>
        prev.map((m) => (m.id === id ? { ...m, verified: true } : m))
      );
      const target = familyMembers.find((m) => m.id === id);
      showToast(`✓ ${target?.name ?? 'Member'} connected via WhatsApp/SMS`, 'success');
    },
    [familyMembers, showToast]
  );

  const removeFamilyMember = useCallback((id: string) => {
    setFamilyMembers((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const seedDefaultFamilyIfEmpty = useCallback(() => {
    setFamilyMembers((prev) => {
      if (prev.length > 0) return prev;
      return [
        {
          id: 'fam-default-amma',
          name: 'Amma',
          relationship: 'Mom',
          phone: '98201 44120',
          city: 'Pune',
          verified: false,
        },
        {
          id: 'fam-default-appa',
          name: 'Appa',
          relationship: 'Dad',
          phone: '98201 44121',
          city: 'Pune',
          verified: false,
        },
      ];
    });
  }, []);

  const seedVerifiedDemoFamily = useCallback(() => {
    setFamilyMembers((prev) => {
      if (prev.some((m) => m.verified)) return prev;
      return [
        {
          id: 'fam-demo-amma',
          name: 'Amma',
          relationship: 'Mom',
          phone: '98201 44120',
          city: 'Pune',
          verified: true,
        },
        {
          id: 'fam-demo-appa',
          name: 'Appa',
          relationship: 'Dad',
          phone: '98201 44121',
          city: 'Pune',
          verified: true,
        },
      ];
    });
    setUserVerified(true);
  }, []);

  const verifiedFamilySummary = useMemo(() => {
    const verified = familyMembers.filter((m) => m.verified);
    const list = verified.length > 0 ? verified : familyMembers;
    if (list.length === 0) return 'Amma & Appa';
    if (list.length === 1) return list[0].name;
    if (list.length === 2) return `${list[0].name} & ${list[1].name}`;
    return `${list[0].name}, ${list[1].name} +${list.length - 2}`;
  }, [familyMembers]);

  const primaryParentName = useMemo(() => {
    const momOrDad =
      familyMembers.find((m) => m.verified && (m.relationship === 'Mom' || m.relationship === 'Dad')) ||
      familyMembers.find((m) => m.verified) ||
      familyMembers[0];
    return momOrDad?.name ?? 'Amma';
  }, [familyMembers]);

  const toggleModule = useCallback(
    (key: ModuleKey) => {
      setEnabledModules((prev) => {
        if (prev.includes(key)) {
          if (prev.length <= 1) {
            showToast('Keep at least 1 module enabled', 'warning');
            return prev;
          }
          return prev.filter((k) => k !== key);
        }
        return [...prev, key];
      });
    },
    [showToast]
  );

  const enableModule = useCallback((key: ModuleKey) => {
    setEnabledModules((prev) => (prev.includes(key) ? prev : [...prev, key]));
  }, []);

  const enableAllModules = useCallback(() => {
    setEnabledModules(['care', 'medical', 'wealth', 'safety']);
  }, []);

  const monthlyPrice = useMemo(
    () => calculateMonthlyPrice(enabledModules),
    [enabledModules]
  );

  const toggleScheduleActive = useCallback((id: string) => {
    setSchedules((prev) =>
      prev.map((s) => (s.id === id ? { ...s, active: !s.active } : s))
    );
  }, []);

  const pushScheduleToCart = useCallback(
    (schedule: RecurringSchedule) => {
      const baseMrp = Math.round(schedule.estimatedPrice * 1.24);
      const newItem: CartItem = {
        id: `cart-sch-${Date.now()}`,
        name: schedule.title,
        subtitle: `Added from subscription • ${schedule.cadence}`,
        forMember: schedule.forMember,
        category: schedule.category,
        quantity: schedule.quantity,
        units: 1,
        mrp: baseMrp,
        bestVendor: schedule.category === 'Medicine' ? 'tata1mg' : 'quick',
        tag: 'From Sub',
        quotes: [
          {
            vendor: 'tata1mg',
            vendorName: 'Tata 1mg',
            price: schedule.category === 'Medicine' ? schedule.estimatedPrice : Math.round(schedule.estimatedPrice * 1.08),
            eta: 'Tomorrow, 11 AM',
          },
          {
            vendor: 'amazon',
            vendorName: 'Amazon Pharmacy',
            price: Math.round(schedule.estimatedPrice * 1.05),
            eta: 'Tomorrow, 6 PM',
          },
          {
            vendor: 'quick',
            vendorName: 'Blinkit / Zepto',
            price: schedule.category === 'Grocery' ? schedule.estimatedPrice : Math.round(schedule.estimatedPrice * 1.15),
            eta: '18 mins',
          },
        ],
      };
      setCartItems((prev) => [newItem, ...prev]);
      showToast(`Added "${schedule.title}" to Agentic Cart`, 'success');
    },
    [showToast]
  );

  const addSchedule = useCallback(
    (data: {
      title: string;
      category: 'Medicine' | 'Grocery';
      forMember: string;
      cadence: 'Weekly' | 'Bi-weekly' | 'Monthly' | 'Quarterly';
      quantity: string;
      triggerMode: TriggerMode;
      estimatedPrice: number;
      addToCartNow?: boolean;
    }) => {
      const created: RecurringSchedule = {
        id: `sch-${Date.now()}`,
        title: data.title.trim(),
        category: data.category,
        forMember: data.forMember,
        cadence: data.cadence,
        nextDelivery:
          data.cadence === 'Weekly'
            ? 'Next: Dec 26'
            : data.cadence === 'Bi-weekly'
            ? 'Next: Jan 02'
            : 'Next: Jan 19',
        active: true,
        quantity: data.quantity.trim() || '1 pack',
        triggerMode: data.triggerMode,
        estimatedPrice: Math.max(50, data.estimatedPrice),
        notes:
          data.triggerMode === 'whatsapp_3d'
            ? 'FamlyNest pings parent on WhatsApp 3 days before refill'
            : data.triggerMode === 'smart_usage'
            ? 'Predicted automatically from dosage & past orders'
            : 'Triggered when parent sends a quick photo on WhatsApp',
      };
      setSchedules((prev) => [created, ...prev]);
      if (data.addToCartNow) {
        pushScheduleToCart(created);
      } else {
        showToast(`Subscription created for ${created.title}`, 'success');
      }
    },
    [pushScheduleToCart, showToast]
  );

  const applyAiSwap = useCallback(
    (scheduleId: string) => {
      setSchedules((prev) =>
        prev.map((s) => {
          if (s.id !== scheduleId || !s.aiSuggestion || s.aiSuggestion.applied) return s;
          return {
            ...s,
            title: s.aiSuggestion.replacementTitle,
            aiSuggestion: { ...s.aiSuggestion, applied: true },
          };
        })
      );
      setCartItems((prev) =>
        prev.map((item) => {
          if (item.id !== 'cart-3') return item;
          return {
            ...item,
            name: 'Khapli Low-GI Atta & Steel-Cut Oats',
            subtitle: 'AI swap applied • Glycemic friendly',
            tag: 'Swap Applied',
            quotes: item.quotes.map((q) => ({ ...q, price: Math.max(200, q.price - 45) })),
          };
        })
      );
      showToast('Low-GI swap applied to refill & cart', 'success');
    },
    [showToast]
  );

  const toggleAiSwapOffer = useCallback(
    (swapId: string) => {
      const target = aiSwaps.find((s) => s.id === swapId);
      if (!target) return;
      const nextApplied = !target.applied;

      setAiSwaps((prev) =>
        prev.map((s) => (s.id === swapId ? { ...s, applied: nextApplied } : s))
      );

      setCartItems((prev) =>
        prev.map((item) => {
          if (item.id !== target.cartItemId) return item;
          if (nextApplied) {
            return {
              ...item,
              name: target.toName,
              subtitle: `AI swap applied • ${target.healthTag ?? 'Smart savings'}`,
              tag: 'AI Swapped',
              isSwapped: true,
              quotes: item.quotes.map((q) => ({
                ...q,
                price: Math.max(80, q.price - (target.fromPrice - target.toPrice)),
              })),
            };
          }
          // Revert back to original item cleanly
          const orig = INITIAL_CART_ITEMS.find((ci) => ci.id === target.cartItemId);
          return orig ? { ...orig, units: item.units } : item;
        })
      );

      showToast(
        nextApplied
          ? `Swapped to ${target.toName} • Saved ₹${target.savingsAmount}`
          : `Reverted to ${target.fromName}`,
        nextApplied ? 'success' : 'info'
      );
    },
    [aiSwaps, showToast]
  );

  const updateCartUnits = useCallback((itemId: string, delta: number) => {
    setCartItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const nextUnits = Math.max(1, Math.min(6, item.units + delta));
        return { ...item, units: nextUnits };
      })
    );
  }, []);

  const setCartItemVendor = useCallback(
    (itemId: string, vendor: 'tata1mg' | 'amazon' | 'quick' | undefined) => {
      setCartItems((prev) =>
        prev.map((item) => (item.id === itemId ? { ...item, selectedVendor: vendor } : item))
      );
    },
    []
  );

  const removeCartItem = useCallback(
    (itemId: string) => {
      setCartItems((prev) => prev.filter((item) => item.id !== itemId));
      showToast('Item removed from cart', 'info');
    },
    [showToast]
  );

  const autoPickBestVendors = useCallback(() => {
    setCartItems((prev) => prev.map((item) => ({ ...item, selectedVendor: undefined })));
    showToast('AI agent selected the best platform for every item!', 'success');
  }, [showToast]);

  const addCartItemsBulk = useCallback(
    (items: CartItem[], scheduleLabel: string) => {
      if (items.length === 0) return;
      setCartItems((prev) => [...items, ...prev]);

      // Also save each newly added base-cart item as a recurring schedule
      const cadence: RecurringSchedule['cadence'] =
        scheduleLabel.toLowerCase().includes('week')
          ? 'Weekly'
          : scheduleLabel.toLowerCase().includes('quarter')
          ? 'Quarterly'
          : 'Monthly';

      const newSchedules: RecurringSchedule[] = items.map((ci) => {
        const cheapest = Math.min(...ci.quotes.map((q) => q.price));
        return {
          id: `sch-bc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          title: ci.name,
          category: ci.category,
          forMember: ci.forMember,
          cadence,
          nextDelivery: `Repeats ${scheduleLabel}`,
          active: true,
          quantity: ci.quantity,
          triggerMode: 'whatsapp_3d',
          estimatedPrice: cheapest,
          notes: `Added via Base Cart builder (${scheduleLabel})`,
        };
      });
      setSchedules((prev) => [...newSchedules, ...prev]);
      showToast(`Added ${items.length} item(s) • Schedule: ${scheduleLabel}`, 'success');
    },
    [showToast]
  );

  const placeMockOrder = useCallback(
    (vendorLabel: string, totalPaid: number, savings: number) => {
      const orderId = `FML-${Math.floor(100000 + Math.random() * 899999)}`;
      setLastOrderId(orderId);
      showToast(`Order ${orderId} confirmed • Saved ₹${savings}`, 'success');
      return orderId;
    },
    [showToast]
  );

  const resetLastOrder = useCallback(() => setLastOrderId(null), []);

  const confirmMedReminder = useCallback(
    (id: string) => {
      setMedReminders((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: 'Confirmed' } : r))
      );
      showToast('Simulated parent WhatsApp reply "1" → Logged', 'success');
    },
    [showToast]
  );

  const toggleDoctorQuestion = useCallback((id: string) => {
    setDoctorQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, checked: !q.checked } : q))
    );
  }, []);

  const dismissMedicalAlert = useCallback(() => {
    setAlertDismissed(true);
    showToast('Flag acknowledged — kept on ER sheet', 'info');
  }, [showToast]);

  const saveParentAddress = useCallback(
    (addr: Omit<ParentAddress, 'confirmed'>) => {
      setParentAddress({ ...addr, confirmed: true });
      showToast(`Location confirmed: ${addr.area}, ${addr.city}`, 'success');
    },
    [showToast]
  );

  const recordCheckoutOrders = useCallback(
    (paidAmount: number, savedAmount: number, orderCount: number) => {
      setSpentThisMonth((prev) => prev + Math.round(paidAmount));
      setSavedThisMonthBase((prev) => prev + Math.round(savedAmount));
      setOrdersDeliveredCount((prev) => prev + orderCount);
      setLastOrderId(`FML-${Math.floor(100000 + Math.random() * 899999)}`);
      showToast(
        `${orderCount === 1 ? 'Order placed!' : `All ${orderCount} orders placed!`} Saved ₹${Math.round(savedAmount)}`,
        'success'
      );
    },
    [showToast]
  );

  const toggleHouseholdPref = useCallback((key: keyof HouseholdPreferences) => {
    setHouseholdPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (key === 'pureVeg' && next.pureVeg) {
        next.nonVeg = false;
      } else if (key === 'nonVeg' && next.nonVeg) {
        next.pureVeg = false;
        next.jain = false;
      } else if (key === 'jain' && next.jain) {
        next.pureVeg = true;
        next.nonVeg = false;
      }
      return next;
    });
  }, []);

  const addScannedDocument = useCallback(
    (docType: 'rx' | 'lab', taggedMember?: string) => {
      const targetMember = taggedMember || primaryParentName;
      if (docType === 'lab') {
        const newRec: TimelineRecord = {
          id: `tl-${Date.now()}`,
          date: '20 Dec 2026',
          title: `Vitamin B12 & Thyroid Panel (${targetMember})`,
          member: targetMember,
          type: 'Lab Report',
          summary: 'TSH 2.4 mIU/L (normal). Vitamin B12 310 pg/mL — dietary boost noted.',
          status: 'normal',
          citationId: 'lab-oct-2026',
        };
        setTimelineRecords((prev) => [newRec, ...prev]);
        showToast(`Lab report tagged to ${targetMember}`, 'success');
        return;
      }
      const newRx: TimelineRecord = {
        id: `tl-${Date.now()}`,
        date: '20 Dec 2026',
        title: `Eye Checkup • Drops Added (${targetMember})`,
        member: targetMember,
        type: 'Prescription',
        summary: 'No diabetic retinopathy detected. CMC 0.5% eye drops twice daily.',
        status: 'normal',
        citationId: 'scan-new-doc',
      };
      setTimelineRecords((prev) => [newRx, ...prev]);
      showToast(`Prescription tagged to ${targetMember}`, 'success');
    },
    [primaryParentName, showToast]
  );

  const toggleVitalDocVisibility = useCallback(
    (id: string) => {
      setVitalDocs((prev) =>
        prev.map((d) => (d.id === id ? { ...d, visibleToFamily: !d.visibleToFamily } : d))
      );
      const target = vitalDocs.find((d) => d.id === id);
      if (target) {
        showToast(
          target.visibleToFamily
            ? `${target.title} hidden from Arjun’s view`
            : `${target.title} shared via owner consent`,
          'info'
        );
      }
    },
    [vitalDocs, showToast]
  );

  const toggleAssetVisibility = useCallback(
    (id: string) => {
      setWealthAssets((prev) =>
        prev.map((a) => (a.id === id ? { ...a, visibleToFamily: !a.visibleToFamily } : a))
      );
      const target = wealthAssets.find((a) => a.id === id);
      if (target) {
        showToast(
          target.visibleToFamily
            ? `${target.title} hidden from Arjun’s view`
            : `${target.title} shared via owner consent`,
          'info'
        );
      }
    },
    [wealthAssets, showToast]
  );

  const toggleAssetReminder = useCallback(
    (id: string) => {
      setWealthAssets((prev) =>
        prev.map((a) => (a.id === id ? { ...a, reminderEnabled: !a.reminderEnabled } : a))
      );
      showToast('Renewal reminder updated', 'info');
    },
    [showToast]
  );

  const markNomineeVerified = useCallback(
    (id: string) => {
      setWealthAssets((prev) =>
        prev.map((a) =>
          a.id === id
            ? { ...a, nomineeStatus: 'Verified', nomineeName: 'Amma (100%)' }
            : a
        )
      );
      showToast('Nominee verified — vault readiness improved!', 'success');
    },
    [showToast]
  );

  const addWealthAsset = useCallback(
    (data: {
      title: string;
      institution: string;
      category: WealthAsset['category'];
      ownerName: string;
      valueAmount: number;
      maturityOrRenewal: string;
      nomineeName: string;
      visibleToFamily: boolean;
    }) => {
      const isIns = data.category === 'Health Insurance' || data.category === 'Term Insurance';
      const created: WealthAsset = {
        id: `w-${Date.now()}`,
        title: data.title.trim(),
        institution: data.institution.trim() || 'Bank / Insurer',
        category: data.category,
        ownerName: data.ownerName,
        valueAmount: data.valueAmount,
        displayValueLabel: `${formatINRSimple(data.valueAmount)}${isIns ? ' Cover' : ''}`,
        valueCaption: isIns ? 'Active policy • digital copy saved' : 'Added via FamlyNest vault',
        maturityOrRenewal: data.maturityOrRenewal.trim() || 'Renews Dec 2027',
        nomineeName: data.nomineeName.trim() || 'Pending',
        nomineeStatus: data.nomineeName.trim() ? 'Verified' : 'Action Needed',
        referenceCode: `REF •••• ${Math.floor(1000 + Math.random() * 8999)}`,
        visibleToFamily: data.visibleToFamily,
        reminderEnabled: true,
      };
      setWealthAssets((prev) => [created, ...prev]);
      showToast(`Added ${created.title} to Wealth & Assets`, 'success');
    },
    [showToast]
  );

  const toggleShieldChannel = useCallback((key: keyof ShieldChannels) => {
    setShieldChannels((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const addThreatLog = useCallback(
    (entry: Omit<ThreatLogEntry, 'id' | 'timestamp' | 'reviewed' | 'status'>) => {
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const created: ThreatLogEntry = {
        ...entry,
        id: `th-${Date.now()}`,
        timestamp: `Just now, ${timeStr}`,
        status: 'Needs Action',
        reviewed: false,
      };
      setThreatLog((prev) => [created, ...prev]);
    },
    []
  );

  const resolveThreat = useCallback(
    (id: string, action: 'Blocked' | 'Reported' | 'Safe') => {
      setThreatLog((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          return {
            ...t,
            status: action,
            reviewed: true,
            actionTaken:
              action === 'Blocked'
                ? `Blocked on ${t.protectedMember}’s line by ${userName || 'Arjun'}`
                : action === 'Reported'
                ? 'Filed 1930 Cyber Crime draft report'
                : 'Marked safe / false alarm',
          };
        })
      );
      showToast(
        action === 'Blocked'
          ? 'Sender blocked — parent protected'
          : action === 'Reported'
          ? '1930 incident draft ready & copied (mock)'
          : 'Marked safe & archived',
        action === 'Safe' ? 'info' : 'success'
      );
    },
    [showToast, userName]
  );

  const markThreatReviewed = useCallback((id: string) => {
    setThreatLog((prev) =>
      prev.map((t) => (t.id === id ? { ...t, reviewed: !t.reviewed } : t))
    );
  }, []);

  const openWhatsAppPreview = useCallback((thread: WhatsAppThreadKey) => {
    setActiveWhatsAppThread(thread);
  }, []);
  const closeWhatsAppPreview = useCallback(() => setActiveWhatsAppThread(null), []);

  const openCitation = useCallback((citationId: string) => {
    const source = CITATION_SOURCES[citationId] ?? CITATION_SOURCES['lab-oct-2026'];
    setActiveCitation(source);
  }, []);
  const closeCitation = useCallback(() => setActiveCitation(null), []);

  const completeOnboarding = useCallback(() => {
    setHasCompletedOnboarding(true);
    showToast(`Welcome to FamlyNest, ${userName.trim() || 'Arjun'}!`, 'success');
  }, [showToast, userName]);

  const completeOnboardingQuietly = useCallback(() => {
    setHasCompletedOnboarding(true);
  }, []);

  const replayOnboarding = useCallback(() => {
    setHasCompletedOnboarding(false);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      hasCompletedOnboarding,
      completeOnboarding,
      completeOnboardingQuietly,
      replayOnboarding,
      personaMode,
      setPersonaMode,
      setPersonaModeSilent,
      togglePersonaMode,
      userName,
      setUserName,
      userPhone,
      setUserPhone,
      userCity,
      userVerified,
      setUserVerified,
      localLanguage,
      setLocalLanguage,
      parentAddress,
      saveParentAddress,
      householdPrefs,
      toggleHouseholdPref,
      monthlyBudgetCap,
      setMonthlyBudgetCap,
      spentThisMonth,
      savedThisMonthBase,
      ordersDeliveredCount,
      recordCheckoutOrders,
      selectedHealthMember,
      setSelectedHealthMember,
      familyMembers,
      addFamilyMember,
      verifyFamilyMember,
      removeFamilyMember,
      seedDefaultFamilyIfEmpty,
      seedVerifiedDemoFamily,
      verifiedFamilySummary,
      primaryParentName,
      enabledModules,
      toggleModule,
      enableModule,
      enableAllModules,
      monthlyPrice,
      schedules,
      toggleScheduleActive,
      addSchedule,
      pushScheduleToCart,
      applyAiSwap,
      aiSwaps,
      toggleAiSwapOffer,
      cartItems,
      updateCartUnits,
      setCartItemVendor,
      autoPickBestVendors,
      addCartItemsBulk,
      removeCartItem,
      lastOrderId,
      placeMockOrder,
      resetLastOrder,
      timelineRecords,
      vitalDocs,
      medReminders,
      confirmMedReminder,
      doctorQuestions,
      toggleDoctorQuestion,
      alertDismissed,
      dismissMedicalAlert,
      addScannedDocument,
      citations: CITATION_SOURCES,
      wealthAssets,
      toggleVitalDocVisibility,
      wealthViewerRole,
      setWealthViewerRole,
      toggleAssetVisibility,
      toggleAssetReminder,
      markNomineeVerified,
      addWealthAsset,
      threatLog,
      shieldChannels,
      toggleShieldChannel,
      addThreatLog,
      markThreatReviewed,
      resolveThreat,
      activeWhatsAppThread,
      openWhatsAppPreview,
      closeWhatsAppPreview,
      activeCitation,
      openCitation,
      closeCitation,
      toast,
      showToast,
      dismissToast,
    }),
    [
      hasCompletedOnboarding,
      completeOnboarding,
      completeOnboardingQuietly,
      replayOnboarding,
      personaMode,
      setPersonaMode,
      setPersonaModeSilent,
      togglePersonaMode,
      userName,
      userPhone,
      userCity,
      userVerified,
      localLanguage,
      parentAddress,
      saveParentAddress,
      householdPrefs,
      toggleHouseholdPref,
      monthlyBudgetCap,
      spentThisMonth,
      savedThisMonthBase,
      ordersDeliveredCount,
      recordCheckoutOrders,
      selectedHealthMember,
      familyMembers,
      addFamilyMember,
      verifyFamilyMember,
      removeFamilyMember,
      seedDefaultFamilyIfEmpty,
      seedVerifiedDemoFamily,
      verifiedFamilySummary,
      primaryParentName,
      enabledModules,
      toggleModule,
      enableModule,
      enableAllModules,
      monthlyPrice,
      schedules,
      toggleScheduleActive,
      addSchedule,
      pushScheduleToCart,
      applyAiSwap,
      aiSwaps,
      toggleAiSwapOffer,
      cartItems,
      updateCartUnits,
      setCartItemVendor,
      autoPickBestVendors,
      addCartItemsBulk,
      removeCartItem,
      lastOrderId,
      placeMockOrder,
      resetLastOrder,
      timelineRecords,
      vitalDocs,
      medReminders,
      confirmMedReminder,
      doctorQuestions,
      toggleDoctorQuestion,
      alertDismissed,
      dismissMedicalAlert,
      addScannedDocument,
      wealthAssets,
      toggleVitalDocVisibility,
      wealthViewerRole,
      toggleAssetVisibility,
      toggleAssetReminder,
      markNomineeVerified,
      addWealthAsset,
      threatLog,
      shieldChannels,
      toggleShieldChannel,
      addThreatLog,
      markThreatReviewed,
      resolveThreat,
      activeWhatsAppThread,
      openWhatsAppPreview,
      closeWhatsAppPreview,
      activeCitation,
      openCitation,
      closeCitation,
      toast,
      showToast,
      dismissToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = (): AppContextValue => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};
