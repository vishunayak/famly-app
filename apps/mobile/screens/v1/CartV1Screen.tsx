import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { GenericSaltAlternative, PantryGuardrail } from '@app/shared';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { MainTabParamList } from '../../types';
import { useApp } from '../../context/AppContext';
import { CartBasketItem, isCartItemOwnedBy, useHousehold } from '../../context/HouseholdContext';
import {
  catalogApi,
  CatalogHealthResult,
  CatalogItemHistoryResult,
  CatalogOverviewResult,
  CatalogPlatformKey,
  CatalogSearchResult,
  toCanonicalSlugId,
} from '../../services/catalogApi';
import { APP_CONFIG, apiClient } from '../../services/apiClient';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { PlatformLogo } from '../../components/PlatformLogo';
import { AttributionChip, resolveAttributionTone } from '../../components/AttributionChip';
import { InAppBrowserModal } from '../../components/InAppBrowserModal';
import { LiveCheckWebViewModal, type LiveCheckResultItem } from '../../components/LiveCheckWebViewModal';
import { buildLiveCheckPlan, type LiveCheckTask } from '../../services/liveCheckPlanner';
import { getStoreSession, resetStoreSession } from '../../services/storeSession';
import {
  buildCareProfileSummary,
  buildCartContextReminders,
  evaluateItemCareFit,
  INFORMATION_ONLY_DISCLAIMER,
  type CareBadge,
  type CareSwapSuggestion,
} from '../../services/careIntelligence';
import {
  analyzePackSizeValue,
  analyzeStoreSplitFeeRisk,
  buildBatchedGenericWhatsAppDraft,
  collectBatchedGenericMatches,
  DEFAULT_STORE_POLICIES,
  formatRelativeAge,
  isGenericConfirmedForMember,
  isPriceFresh,
  optimizeSplitCart,
  parseUnitPrice,
  resolveSwapPricePreview,
  type OptimizableCartLine,
} from '../../services/savingsIntelligence';
import {
  formatMonthlyCareSpendWhatsApp,
  getAvailableOrderMonths,
  summarizeMonthlyCareSpend,
} from '../../services/coordinatorLedger';
import { Card } from '../../components/Card';
import { ScreenHero } from '../../components/ui/ScreenHero';
import { SegmentedTabs } from '../../components/ui/SegmentedTabs';
import { CoPilotWebViewModal } from '../poc/CoPilotWebViewModal';
import {
  DEFAULT_PARENT_PIN,
  POC_PLATFORMS,
  PoCFixtureItem,
  PoCPlatformKey,
} from '../poc/types';
import { COLORS, GRADIENTS, RADIUS, SHADOWS } from '../../theme/colors';

const SEARCH_PLATFORM_LABELS: Record<CatalogPlatformKey, string> = {
  tata1mg: 'Tata 1mg',
  amazon_pharmacy: 'Amazon Pharmacy',
  amazon_now: 'Amazon Now',
  flipkart: 'Flipkart',
  blinkit: 'Blinkit',
  firstclub: 'FirstClub',
  zepto: 'Zepto',
};

function mapSearchPlatformToStore(platform: CatalogPlatformKey): StoreKeyLocal {
  if (platform === 'tata1mg') return 'tata_1mg';
  if (platform === 'amazon_pharmacy') return 'amazon_pharmacy';
  if (platform === 'amazon_now') return 'amazon_now';
  return 'firstclub';
}

function formatSyncTime(iso: string | null | undefined): string {
  if (!iso) return 'Not synced yet';
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  return `${hrs}h ago`;
}

function formatUnitPrice(price: number | null, packLabel: string | null | undefined): string | null {
  if (price === null || !packLabel) return null;
  const lower = packLabel.toLowerCase();
  const weightMatch = lower.match(/(\d+(?:\.\d+)?)\s*(kg|g|ml|l)\b/);
  if (weightMatch) {
    const val = Number(weightMatch[1]);
    const unit = weightMatch[2];
    if (!Number.isFinite(val) || val <= 0) return null;
    if (unit === 'kg') return `₹${((price / (val * 1000)) * 100).toFixed(1)}/100g`;
    if (unit === 'g') return `₹${((price / val) * 100).toFixed(1)}/100g`;
    if (unit === 'l') return `₹${((price / (val * 1000)) * 100).toFixed(1)}/100ml`;
    if (unit === 'ml') return `₹${((price / val) * 100).toFixed(1)}/100ml`;
  }
  const tabMatch = lower.match(/(?:strip of|pack of)?\s*(\d+)\s*(?:tab|tabs|tablet|tablets|cap|caps|strips?)?/);
  if (tabMatch && /strip|tab|cap/.test(lower)) {
    const count = Number(tabMatch[1]);
    if (count > 1) return `₹${(price / count).toFixed(1)}/tab`;
  }
  return null;
}

type BasketLeader = {
  platform: CatalogPlatformKey;
  covered: number;
  totalItems: number;
  estTotal: number;
};

function computeBasketSummary(res: CatalogSearchResult): {
  categoryLeaders: Array<{ category: 'medicine' | 'grocery'; leader: BasketLeader }>;
  combinedTotal: number;
} {
  const byCategory: Array<'medicine' | 'grocery'> = ['medicine', 'grocery'];
  const categoryLeaders: Array<{ category: 'medicine' | 'grocery'; leader: BasketLeader }> = [];
  let combinedTotal = 0;

  byCategory.forEach((cat) => {
    const groups = res.results.filter((g) => g.intent.type === cat);
    if (groups.length === 0) return;
    const stats = new Map<CatalogPlatformKey, { covered: number; estTotal: number }>();
    groups.forEach((g) => {
      g.platformResults.forEach((pr) => {
        if (pr.status === 'ok' && pr.lastSeenPrice !== null) {
          const prev = stats.get(pr.platform) || { covered: 0, estTotal: 0 };
          stats.set(pr.platform, {
            covered: prev.covered + 1,
            estTotal: prev.estTotal + (pr.totalRecommendedPrice ?? pr.lastSeenPrice),
          });
        }
      });
    });
    const ranked = Array.from(stats.entries())
      .map(([platform, s]) => ({ platform, covered: s.covered, totalItems: groups.length, estTotal: s.estTotal }))
      .sort((a, b) => b.covered - a.covered || a.estTotal - b.estTotal);
    if (ranked.length > 0) {
      categoryLeaders.push({ category: cat, leader: ranked[0] });
      combinedTotal += ranked[0].estTotal;
    }
  });

  return { categoryLeaders, combinedTotal };
}

const STORE_META = {
  tata_1mg: {
    name: 'Tata 1mg',
    short: '1mg',
    logoText: '1mg',
    logoUrl: 'https://www.google.com/s2/favicons?domain=1mg.com&sz=128',
    color: '#0F766E',
    bg: '#E6F7F4',
    logoBg: '#FF6F61',
    eta: 'Est. Today, 6–9 PM',
    checkoutHint: 'Guided checkout',
  },
  amazon_pharmacy: {
    name: 'Amazon · Pharmacy',
    short: 'Amazon',
    logoText: 'a+',
    logoUrl: 'https://www.google.com/s2/favicons?domain=amazon.in&sz=128',
    color: '#B45309',
    bg: '#FEF3C7',
    logoBg: '#232F3E',
    eta: 'Est. Tomorrow',
    checkoutHint: 'Guided checkout',
  },
  amazon_now: {
    name: 'Amazon · Now',
    short: 'Amazon Now',
    logoText: 'a',
    logoUrl: 'https://www.google.com/s2/favicons?domain=amazon.in&sz=128',
    color: '#0369A1',
    bg: '#E0F2FE',
    logoBg: '#232F3E',
    eta: 'Est. 15–30 mins',
    checkoutHint: 'In-app checkout',
  },
  firstclub: {
    name: 'FirstClub',
    short: 'FirstClub',
    logoText: 'FC',
    logoUrl: 'https://www.firstclub.co.in/app/icon-512.png',
    color: '#059669',
    bg: '#ECFDF5',
    logoBg: '#065F46',
    eta: 'Est. Today (2 hrs)',
    checkoutHint: 'Quick order',
  },
} as const;

const StoreLogo: React.FC<{ storeKey: keyof typeof STORE_META; size?: number }> = ({
  storeKey,
  size = 38,
}) => {
  const [failed, setFailed] = useState(false);
  const meta = STORE_META[storeKey];

  if (failed) {
    return (
      <View
        style={[
          styles.storeLogoFallback,
          { width: size, height: size, backgroundColor: meta.logoBg },
        ]}
      >
        <Text style={styles.storeLogoText}>{meta.logoText}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.storeLogoFrame, { width: size, height: size }]}>
      <Image
        source={{ uri: meta.logoUrl }}
        style={{ width: size - 6, height: size - 6, borderRadius: 6 }}
        resizeMode="contain"
        onError={() => setFailed(true)}
      />
    </View>
  );
};

type StoreKeyLocal = keyof typeof STORE_META;
type CartTab = 'active' | 'requests' | 'history';

function getPredictionDetails(item: CartBasketItem) {
  const storeName = STORE_META[item.store].name;
  const hasMatchSpec = Boolean(item.matchSpec && item.matchSpec.requiredGroups.length > 0);
  const confidence = hasMatchSpec ? 96 : item.swapOptionName ? 91 : 85;
  const searchMode =
    item.store === 'firstclub'
      ? 'Cached catalog'
      : item.store === 'tata_1mg'
      ? 'Hybrid search'
      : 'Direct platform search';

  return {
    confidence,
    searchMode,
    storeName,
    steps: [
      { label: 'Searched', detail: `${storeName} (${searchMode})` },
      {
        label: 'Read listing',
        detail: `Matched name & pack size (${item.packLabel})`,
      },
      {
        label: 'Verified price',
        detail: `Extracted ₹${
          item.swapApplied && item.swapOptionPrice ? item.swapOptionPrice : item.price
        } vs MRP ₹${item.mrp}`,
      },
    ],
  };
}

function getProductContents(item: CartBasketItem): {
  summary: string;
  highlights: string[];
} {
  const activeName = item.swapApplied && item.swapOptionName ? item.swapOptionName : item.name;
  const storeName = item.subStoreLabel || STORE_META[item.store].name;
  const highlights: string[] = [
    item.packLabel || '1 unit',
    `Store: ${storeName}`,
    item.priceVerified ? 'Live store price verified' : 'Check live store price before checkout',
  ];
  if (item.forMemberName) {
    highlights.push(`Attributed to: ${item.forMemberName}`);
  }
  return {
    summary: item.whySuggested || `${activeName} · ${item.category}`,
    highlights,
  };
}

function getSourceInfo(
  item: CartBasketItem,
  voiceNotes: Array<{ id: string; sender: string; messageType?: 'voice' | 'text'; duration: string; transcript: string }>
) {
  if (item.sourceNoteId) {
    const note = voiceNotes.find((n) => n.id === item.sourceNoteId);
    if (note) {
      if (note.duration === 'Text' && !note.messageType) {
        return { kind: 'manual' as const, label: 'Added via Create Cart', note };
      }
      if (note.messageType === 'text') {
        return { kind: 'voice' as const, label: `WhatsApp Text · ${note.sender}`, note };
      }
      return { kind: 'voice' as const, label: `Voice Note · ${note.sender}`, note };
    }
  }
  if (item.linkedHealthMedId) {
    return { kind: 'refill' as const, label: 'Health Refill', note: null };
  }
  return { kind: 'manual' as const, label: 'Added via Create Cart', note: null };
}

export const CartV1Screen: React.FC = () => {
  const { showToast } = useApp();
  const {
    childName,
    familyMembers,
    coordinators,
    activeCoordinator,
    monthlyCareBudgetInr,
    rules,
    toggleRule,
    voiceNotes,
    syncVoiceNotesFromBackend,
    markVoiceNoteParsed,
    claimVoiceNote,
    cartBasket,
    orderHistory,
    bills,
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
    moveCartItemsToMe,
    medicines,
    prescriptions,
    symptoms,
    guardrails: contextGuardrails,
    dismissGuardrail,
    labMarkers,
    flywheelCalibration,
    promotedTagRules,
    emitFlywheelEvent,
    toggleDoctorConfirmedGeneric,
    parentPinCode,
  } = useHousehold();

  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList, 'CartTab'>>();
  const route = useRoute<RouteProp<MainTabParamList, 'CartTab'>>();
  const [tab, setTab] = useState<CartTab>(route.params?.initialTab || 'active');

  useEffect(() => {
    if (route.params?.initialTab) {
      setTab(route.params.initialTab);
    }
  }, [route.params?.initialTab]);

  const [compareOpen, setCompareOpen] = useState(false);
  const [baseCartOpen, setBaseCartOpen] = useState(false);
  const [onDemandOpen, setOnDemandOpen] = useState(false);
  const [onDemandText, setOnDemandText] = useState('');
  const [onDemandFor, setOnDemandFor] = useState('Myself');
  const [onDemandSchedule, setOnDemandSchedule] = useState<'One-time' | 'Weekly' | 'Monthly'>('One-time');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<CatalogSearchResult | null>(null);
  const [searchHealth, setSearchHealth] = useState<CatalogHealthResult | null>(null);
  const [cacheOverview, setCacheOverview] = useState<CatalogOverviewResult | null>(null);
  const [compareHistory, setCompareHistory] = useState<Record<string, CatalogItemHistoryResult | null>>({});
  const [activeSourceNoteId, setActiveSourceNoteId] = useState<string | null>(null);
  const [selectedPin, setSelectedPin] = useState<string>(
    () => familyMembers[0]?.pinCode || parentPinCode || ''
  );
  const [pinOverridden, setPinOverridden] = useState(false);
  const [pinPickerOpen, setPinPickerOpen] = useState(false);
  const [pinHighlight, setPinHighlight] = useState(false);
  const [editingListInput, setEditingListInput] = useState(false);
  const [swappedOrigins, setSwappedOrigins] = useState<
    Record<number, { prevGroup: CatalogSearchResult['results'][number]; fromName: string }>
  >({});
  const pinInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const pinHighlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSearchedPinRef = useRef<string>(selectedPin);

  useEffect(() => {
    if (selectedPin || pinOverridden) return;
    const inferred = familyMembers[0]?.pinCode || parentPinCode || '';
    if (inferred) {
      setSelectedPin(inferred);
      lastSearchedPinRef.current = inferred;
    }
  }, [familyMembers, parentPinCode, selectedPin, pinOverridden]);

  const savedPincodeOptions = useMemo(() => {
    const byPin = new Map<string, string[]>();
    familyMembers.forEach((m) => {
      if (m.pinCode && /^\d{6}$/.test(m.pinCode)) {
        const list = byPin.get(m.pinCode) || [];
        list.push(m.callName);
        byPin.set(m.pinCode, list);
      }
    });
    if (parentPinCode && /^\d{6}$/.test(parentPinCode) && !byPin.has(parentPinCode)) {
      byPin.set(parentPinCode, ['Home']);
    }
    Object.entries(searchHealth?.supportedPincodes || {}).forEach(([pin, cluster]) => {
      if (/^\d{6}$/.test(pin) && !byPin.has(pin)) {
        byPin.set(pin, [cluster]);
      }
    });
    return Array.from(byPin.entries()).map(([code, labels]) => ({
      code,
      label: `${code} · ${labels.slice(0, 2).join(' & ')}`,
    }));
  }, [familyMembers, parentPinCode, searchHealth?.supportedPincodes]);

  const quickSearchSuggestions = useMemo(() => {
    const fromNotes = voiceNotes
      .map((n) => n.transcript?.trim())
      .filter((t): t is string => Boolean(t && t.length >= 4))
      .slice(0, 3);
    if (fromNotes.length > 0) return fromNotes;
    if (medicines.length > 0) {
      return [medicines.slice(0, 3).map((m) => m.name).join(', ')];
    }
    return [];
  }, [voiceNotes, medicines]);

  const getPinAreaLabel = (pin: string): string => {
    const matchingMembers = familyMembers.filter((m) => m.pinCode === pin).map((m) => m.callName);
    if (matchingMembers.length > 0) return matchingMembers.slice(0, 2).join(' & ');
    const backendCluster = searchHealth?.supportedPincodes?.[pin];
    if (backendCluster) return backendCluster;
    return pin ? `PIN ${pin}` : 'Set PIN';
  };

  const resolveClusterForPin = (pin: string): string => {
    const backendCluster = searchHealth?.supportedPincodes?.[pin];
    if (backendCluster) return backendCluster;
    return pin ? `pin-${pin}` : 'default';
  };
  const [healthModalOpen, setHealthModalOpen] = useState(false);
  const [selectedSpendMonth, setSelectedSpendMonth] = useState<string | null>(null);
  const [assignMenuNoteId, setAssignMenuNoteId] = useState<string | null>(null);
  const [inAppBrowser, setInAppBrowser] = useState<{
    url: string;
    title: string;
    subtitle?: string;
    platform?: CatalogPlatformKey;
    pincode?: string;
    canonicalId?: string;
    expectedPrice?: number | null;
    requestedPacks?: number;
    packLabel?: string;
    showServiceabilityPrompt?: boolean;
    reopenCreateCart?: boolean;
    isCheckoutStore?: StoreKeyLocal;
  } | null>(null);

  const openFreshCreateCart = () => {
    setOnDemandText('');
    setSearchResult(null);
    setSearchError(null);
    setSearchLoading(false);
    setSwappedOrigins({});
    setActiveSourceNoteId(null);
    setEditingListInput(false);
    setPinPickerOpen(false);
    setPinOverridden(false);
    setSelectedGeneric(null);
    setOnDemandOpen(true);
  };

  const openBrowserFromSheet = (cfg: {
    url: string;
    title: string;
    subtitle?: string;
    platform?: CatalogPlatformKey;
    pincode?: string;
    canonicalId?: string;
    expectedPrice?: number | null;
    requestedPacks?: number;
    packLabel?: string;
    showServiceabilityPrompt?: boolean;
  }) => {
    // Clean 320ms handoff so iOS/Android finishes dismissing Create Cart before presenting WebView
    setOnDemandOpen(false);
    setTimeout(() => {
      setInAppBrowser({ ...cfg, reopenCreateCart: true });
    }, 320);
  };
  const [activeAssistPlatform, setActiveAssistPlatform] = useState<
    Exclude<StoreKeyLocal, 'firstclub'> | null
  >(null);
  const [selectedProduct, setSelectedProduct] = useState<CartBasketItem | null>(null);
  const [swapCompareItem, setSwapCompareItem] = useState<CartBasketItem | null>(null);
  const [viewingNoteId, setViewingNoteId] = useState<string | null>(null);
  const [showAllVoiceHistory, setShowAllVoiceHistory] = useState(false);
  const [insightsSheetTab, setInsightsSheetTab] = useState<'care' | 'split' | 'generics' | null>(null);
  const [liveCheckSession, setLiveCheckSession] = useState<{
    pincode: string;
    tasks: LiveCheckTask[];
  } | null>(null);

  // Feature 1: Same-Salt Generic Smart Swap (hydrated strictly from backend cost-engine / Firestore)
  const [genericAlts, setGenericAlts] = useState<GenericSaltAlternative[]>([]);
  const [selectedGeneric, setSelectedGeneric] = useState<GenericSaltAlternative | null>(null);
  const [healthSwapSheet, setHealthSwapSheet] = useState<{
    source: 'search' | 'cart';
    groupIndex?: number;
    cartItemId?: string;
    currentName: string;
    swap: CareSwapSuggestion;
  } | null>(null);

  // Feature 2: Pantry-to-Health Auto-Guardrail (hydrated live from HouseholdContext + backend)
  const [localGuardrails, setLocalGuardrails] = useState<PantryGuardrail[]>([]);
  const guardrails = contextGuardrails.length > 0 ? contextGuardrails : localGuardrails;

  useEffect(() => {
    return () => {
      if (pinHighlightTimerRef.current) clearTimeout(pinHighlightTimerRef.current);
    };
  }, []);

  const resolveTargetMemberId = (targetLabel: string): string | null => {
    const clean = targetLabel.trim().toLowerCase();
    const matched = familyMembers.find(
      (m) =>
        m.callName.toLowerCase() === clean ||
        m.fullName.toLowerCase() === clean
    );
    return matched ? matched.id : null;
  };

  const careCtx = useMemo(
    () => ({
      targetName: onDemandFor,
      familyMembers,
      medicines,
      rules,
      guardrails,
      genericAlts,
      symptoms,
      records: prescriptions,
      labMarkers,
      promotedTagRules,
      calibration: flywheelCalibration,
    }),
    [
      onDemandFor,
      familyMembers,
      medicines,
      rules,
      guardrails,
      genericAlts,
      symptoms,
      prescriptions,
      labMarkers,
      promotedTagRules,
      flywheelCalibration,
    ]
  );

  const activeCartCareCtx = useMemo(
    () => ({
      familyMembers,
      medicines,
      rules,
      guardrails,
      genericAlts,
      symptoms,
      records: prescriptions,
      labMarkers,
      promotedTagRules,
      calibration: flywheelCalibration,
    }),
    [
      familyMembers,
      medicines,
      rules,
      guardrails,
      genericAlts,
      symptoms,
      prescriptions,
      labMarkers,
      promotedTagRules,
      flywheelCalibration,
    ]
  );

  const careProfileSummary = useMemo(() => buildCareProfileSummary(careCtx), [careCtx]);

  const triggerPinHighlight = (nextPin?: string, autoSearch = true) => {
    const targetPin = (nextPin ?? selectedPin).trim();
    setPinHighlight(true);
    if (pinHighlightTimerRef.current) clearTimeout(pinHighlightTimerRef.current);
    pinHighlightTimerRef.current = setTimeout(() => setPinHighlight(false), 2400);
    if (
      autoSearch &&
      /^\d{6}$/.test(targetPin) &&
      targetPin !== lastSearchedPinRef.current &&
      onDemandText.trim().length >= 2 &&
      searchResult
    ) {
      void handleRunPlatformSearch(onDemandText, targetPin);
    }
  };

  const getCareBadgeStyle = (tone: CareBadge['tone']) => {
    switch (tone) {
      case 'emerald':
        return { bg: '#ECFDF5', border: '#A7F3D0', fg: '#047857' };
      case 'sky':
        return { bg: '#F0F9FF', border: '#BAE6FD', fg: '#0369A1' };
      case 'amber':
        return { bg: '#FFFBEB', border: '#FDE68A', fg: '#B45309' };
      case 'rose':
        return { bg: '#FFF1F2', border: '#FECDD3', fg: '#BE123C' };
      default:
        return { bg: '#F0FDFA', border: '#99F6E4', fg: '#0F766E' };
    }
  };

  const getSwapToneStyle = (tone: CareSwapSuggestion['tone']) => {
    switch (tone) {
      case 'sky':
      case 'amber':
        // Consistent warm amber Swap language matching Active Cart & earlier modules
        return { bg: '#FEF3C7', border: '#F59E0B', fg: '#92400E', accent: '#D97706', icon: 'swap-horizontal' as const };
      default:
        // Teal/emerald for doctor-confirmed exact-salt medicine tips
        return { bg: '#ECFDF5', border: '#10B981', fg: '#065F46', accent: '#059669', icon: 'sparkles' as const };
    }
  };

  const applyInPlaceSearchSwap = (groupIndex: number, swap: CareSwapSuggestion) => {
    const prevGroup = searchResult?.results[groupIndex];
    const fromName = prevGroup?.catalogItem?.canonicalName || prevGroup?.intent.canonicalQuery || '';
    const prevPrice =
      prevGroup?.platformResults.find((p) => p.lastSeenPrice && p.lastSeenPrice > 0)
        ?.lastSeenPrice ?? 0;
    const swapPricePreview = resolveSwapPricePreview({
      originalPrice: prevPrice,
      targetName: swap.targetName,
    });
    if (prevGroup && fromName) {
      setSwappedOrigins((prev) => ({
        ...prev,
        [groupIndex]: prev[groupIndex] || { prevGroup, fromName },
      }));
    }
    emitFlywheelEvent(
      'swap_accepted',
      {
        ruleKey: swap.filterLabel,
        targetName: swap.targetName,
        fromName,
        safetyProtected: Boolean(swap.safetyProtected),
      },
      resolveTargetMemberId(onDemandFor)
    );
    const queryEncoded = encodeURIComponent(swap.searchQuery || swap.targetName);
    setSearchResult((prev) => {
      if (!prev) return prev;
      const updatedResults = prev.results.map((g, i) => {
        if (i !== groupIndex) return g;
        const buildFallback = (platform: CatalogPlatformKey) => {
          switch (platform) {
            case 'amazon_now':
              return `https://www.amazon.in/s?k=${queryEncoded}&i=nowstore`;
            case 'tata1mg':
              return `https://www.1mg.com/search/all?name=${queryEncoded}`;
            case 'flipkart':
              return `https://www.flipkart.com/search?q=${queryEncoded}`;
            case 'blinkit':
              return `https://blinkit.com/s/?q=${queryEncoded}`;
            case 'zepto':
              return `https://www.zeptonow.com/search?query=${queryEncoded}`;
            case 'firstclub':
              return 'https://www.firstclub.site/';
            default:
              return `https://www.amazon.in/s?k=${queryEncoded}`;
          }
        };
        return {
          ...g,
          matched: false,
          needsDiscovery: false,
          intent: {
            ...g.intent,
            canonicalQuery: swap.targetName,
          },
          catalogItem: g.catalogItem
            ? {
                ...g.catalogItem,
                id: toCanonicalSlugId(g.intent.type, swap.targetName),
                canonicalName: swap.targetName,
                saltComposition: null,
              }
            : {
                id: toCanonicalSlugId(g.intent.type, swap.targetName),
                canonicalName: swap.targetName,
                category: g.intent.type,
                saltComposition: null,
                packSize: g.intent.qty || '1 unit',
                dietaryTags: [],
              },
          dietaryFlags: [],
          smartSwapSuggestion: null,
          fallbackSearchUrls: Object.fromEntries(
            Object.keys(g.fallbackSearchUrls || {}).map((k) => [
              k,
              buildFallback(k as CatalogPlatformKey),
            ])
          ),
          platformResults: g.platformResults.map((pr) => ({
            ...pr,
            lastSeenPrice: swapPricePreview.targetPriceInr,
            mrpPrice: swapPricePreview.targetMrpInr,
            priceVerified: swapPricePreview.targetPriceVerified,
            storeUrl: null,
            packLabel: null,
            subStore: null,
            fallbackSearchUrl: buildFallback(pr.platform),
          })),
        };
      });
      return { ...prev, results: updatedResults };
    });
  };

  const undoInPlaceSearchSwap = (groupIndex: number) => {
    const origin = swappedOrigins[groupIndex];
    if (!origin) return;
    const currentSwappedName =
      searchResult?.results[groupIndex]?.catalogItem?.canonicalName ||
      searchResult?.results[groupIndex]?.intent.canonicalQuery ||
      '';
    if (currentSwappedName) {
      emitFlywheelEvent(
        'swap_undone',
        {
          ruleKey: 'smart_list_swap',
          targetName: currentSwappedName,
          safetyProtected: false,
        },
        resolveTargetMemberId(onDemandFor)
      );
    }
    setSearchResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        results: prev.results.map((g, i) => (i === groupIndex ? origin.prevGroup : g)),
      };
    });
    setSwappedOrigins((prev) => {
      const next = { ...prev };
      delete next[groupIndex];
      return next;
    });
    showToast(`Restored ${origin.fromName}`, 'info');
  };

  const removeItemFromSmartList = (groupIndex: number) => {
    const removedName =
      searchResult?.results[groupIndex]?.catalogItem?.canonicalName ||
      searchResult?.results[groupIndex]?.intent.canonicalQuery ||
      'item';
    setSearchResult((prev) => {
      if (!prev) return prev;
      const nextResults = prev.results.filter((_, i) => i !== groupIndex);
      if (nextResults.length === 0) {
        setEditingListInput(true);
        return null;
      }
      return { ...prev, results: nextResults };
    });
    setSwappedOrigins((prev) => {
      const next: typeof prev = {};
      Object.entries(prev).forEach(([k, v]) => {
        const idx = Number(k);
        if (idx < groupIndex) next[idx] = v;
        else if (idx > groupIndex) next[idx - 1] = v;
      });
      return next;
    });
    showToast(`Removed ${removedName}`, 'info');
  };

  const renderActiveCareProfileStrip = (memberHint?: string) => {
    const target =
      (memberHint
        ? familyMembers.find(
            (m) =>
              m.callName.toLowerCase() === memberHint.toLowerCase() ||
              m.fullName.toLowerCase().includes(memberHint.toLowerCase())
          )
        : null) || familyMembers[0];
    const memberMeds = target
      ? medicines.filter((m) => m.memberId === target.id)
      : medicines;
    const primaryMed = memberMeds[0]?.name || medicines[0]?.name;
    const allergyText =
      target?.allergies && !/^none/i.test(target.allergies.trim())
        ? target.allergies.trim()
        : '';
    const activeRuleLabels = rules
      .filter((r) => r.enabled)
      .slice(0, 2)
      .map((r) => r.label);
    const dietChipText =
      activeRuleLabels.join(' · ') ||
      (target?.conditions && !/^none/i.test(target.conditions.trim())
        ? target.conditions.trim()
        : 'Family Care Profile');

    return (
      <View style={styles.editorialProfileBlock}>
        <Text style={styles.editorialProfileKicker}>
          {APP_CONFIG.engines.brainName.toUpperCase()} · {(target?.callName || 'FAMILY').toUpperCase()}
        </Text>
        <View style={styles.editorialProfileChipRow}>
          {primaryMed ? (
            <View style={[styles.editorialChip, styles.editorialChipEmerald]}>
              <Ionicons name="medkit" size={11} color="#047857" />
              <Text style={[styles.editorialChipText, { color: '#065F46' }]} numberOfLines={1}>
                Rx: {primaryMed}
              </Text>
            </View>
          ) : null}
          {allergyText ? (
            <View style={[styles.editorialChip, styles.editorialChipRose]}>
              <Ionicons name="alert-circle" size={11} color="#BE123C" />
              <Text style={[styles.editorialChipText, { color: '#9F1239' }]} numberOfLines={1}>
                Allergy: {allergyText}
              </Text>
            </View>
          ) : null}
          <View style={[styles.editorialChip, styles.editorialChipSky]}>
            <Ionicons name="shield-checkmark" size={11} color="#0369A1" />
            <Text style={[styles.editorialChipText, { color: '#075985' }]} numberOfLines={1}>
              {dietChipText}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderGenericSheetBody = (gen: GenericSaltAlternative) => (
    <View style={[styles.swapSheetCard, styles.editorialSheetCard]}>
      <View style={styles.editorialSheetHandle} />
      <View style={styles.modalHeader}>
        <View style={{ flex: 1, paddingRight: 8, gap: 3 }}>
          <View style={styles.editorialGoldEyebrow}>
            <Ionicons name="sparkles" size={11} color="#B45309" />
            <Text style={styles.editorialGoldEyebrowText}>
              {APP_CONFIG.engines.pillName.toUpperCase()} · EXACT-SALT · NEVER AUTO-SWAPPED
            </Text>
          </View>
          <Text style={styles.editorialSheetTitle}>Same-Salt Price Reference</Text>
          <Text style={styles.editorialSheetSub}>
            Data-backed salt comparison · Never auto-swapped without doctor approval
          </Text>
        </View>
        <Pressable onPress={() => setSelectedGeneric(null)} hitSlop={8}>
          <Ionicons name="close-circle" size={26} color="#94A3B8" />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
        {renderActiveCareProfileStrip(onDemandFor)}

        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
          <View style={styles.editorialCmpCol}>
            <Text style={styles.editorialCmpKicker}>BRANDED</Text>
            <Text style={styles.editorialCmpName}>{gen.brandedName}</Text>
            <Text style={styles.editorialCmpPrice}>₹{gen.brandedPriceInr}</Text>
            <Text style={styles.editorialCmpBullet}>• Salt: {gen.saltComposition}</Text>
            <Text style={styles.editorialCmpBullet}>• Pack: {gen.packLabel}</Text>
            <Text style={styles.editorialCmpBullet}>• In Stock ✓</Text>
          </View>

          <View style={[styles.editorialCmpCol, styles.editorialCmpColRecommended]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="checkmark-circle" size={13} color="#059669" />
              <Text style={[styles.editorialCmpKicker, { color: '#047857' }]}>EXACT-SALT MATCH</Text>
            </View>
            <Text style={styles.editorialCmpName}>{gen.genericName}</Text>
            <Text style={[styles.editorialCmpPrice, { color: '#047857' }]}>₹{gen.genericPriceInr}</Text>
            <Text style={[styles.editorialCmpBullet, { color: '#065F46' }]}>• Same salt: {gen.saltComposition}</Text>
            <Text style={[styles.editorialCmpBullet, { color: '#065F46' }]}>• {gen.genericManufacturer}</Text>
            <Text style={[styles.editorialCmpBullet, { color: '#065F46' }]}>• {gen.inStock ? 'In Stock ✓' : 'Check stock'}</Text>
          </View>
        </View>

        <View style={styles.editorialGoldCallout}>
          <Text style={styles.editorialGoldCalloutKicker}>ESTIMATED MONTHLY COST REFERENCE</Text>
          <Text style={styles.editorialGoldCalloutVal}>Save ~₹{gen.savingsInr}/mo</Text>
          <Text style={styles.editorialGoldCalloutSub}>
            For information only — not medical advice. Prescriptions are never auto-swapped; check with your doctor on WhatsApp first.
          </Text>
        </View>

        {(() => {
          const targetMemId = resolveTargetMemberId(onDemandFor) || familyMembers[0]?.id || 'household';
          const alreadyConfirmed = isGenericConfirmedForMember(gen, targetMemId, flywheelCalibration);
          return (
            <Pressable
              onPress={() => {
                toggleDoctorConfirmedGeneric(targetMemId, gen, !alreadyConfirmed);
                showToast(
                  !alreadyConfirmed
                    ? `Remembered doctor confirmation for ${gen.saltComposition}`
                    : `Cleared doctor confirmation note for ${gen.saltComposition}`,
                  'success'
                );
              }}
              style={[
                styles.editorialSecondaryBtn,
                {
                  marginBottom: 8,
                  borderColor: alreadyConfirmed ? '#059669' : '#CBD5E1',
                  backgroundColor: alreadyConfirmed ? '#ECFDF5' : '#F8FAFC',
                },
              ]}
            >
              <Text
                style={[
                  styles.editorialSecondaryBtnText,
                  { color: alreadyConfirmed ? '#047857' : '#334155' },
                ]}
              >
                {alreadyConfirmed
                  ? '✓ Recorded: Doctor Confirmed Same-Salt (Tap to undo)'
                  : 'Mark as Doctor-Confirmed for Future Refills'}
              </Text>
            </Pressable>
          );
        })()}

        <Pressable
          onPress={async () => {
            const draft = `Hi Doctor, checking via ${APP_CONFIG.appName} (information check): ${onDemandFor === 'Myself' ? 'We are' : `${onDemandFor} is`} currently prescribed ${gen.brandedName} (${gen.saltComposition}, ₹${gen.brandedPriceInr}). Would the exact same-salt generic ${gen.genericName} (${gen.genericManufacturer}, ~₹${gen.genericPriceInr}) be okay on the next refill?`;
            await Clipboard.setStringAsync(draft).catch(() => undefined);
            const waUrl = `https://wa.me/?text=${encodeURIComponent(draft)}`;
            Linking.openURL(waUrl).catch(() => undefined);
            setSelectedGeneric(null);
            showToast('WhatsApp message draft ready for doctor!', 'success');
          }}
          style={styles.editorialPrimaryCta}
        >
          <Ionicons name="logo-whatsapp" size={17} color="#FFFFFF" />
          <Text style={styles.editorialPrimaryCtaText}>Ask Doctor on WhatsApp (1 Tap)</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setSelectedGeneric(null);
            showToast(`Kept branded ${gen.brandedName}`, 'info');
          }}
          style={styles.editorialSecondaryBtn}
        >
          <Text style={styles.editorialSecondaryBtnText}>Keep Branded</Text>
        </Pressable>
      </ScrollView>
    </View>
  );

  const renderHealthSwapSheetBody = (sheet: NonNullable<typeof healthSwapSheet>) => {
    const isCaution = sheet.swap.tone === 'amber';
    const currentItemPrice =
      sheet.source === 'cart' && sheet.cartItemId
        ? cartBasket.find((b) => b.id === sheet.cartItemId)?.price ?? 0
        : sheet.source === 'search' && sheet.groupIndex !== undefined
        ? searchResult?.results[sheet.groupIndex]?.platformResults.find(
            (p) => p.lastSeenPrice && p.lastSeenPrice > 0
          )?.lastSeenPrice ?? 0
        : 0;
    const swapPriceInfo = resolveSwapPricePreview({
      originalPrice: currentItemPrice,
      targetName: sheet.swap.targetName,
    });
    return (
      <View style={[styles.swapSheetCard, styles.editorialSheetCard]}>
        <View style={styles.editorialSheetHandle} />
        <View style={styles.modalHeader}>
          <View style={{ flex: 1, paddingRight: 8, gap: 4 }}>
            <View
              style={[
                styles.editorialGuardPill,
                isCaution ? styles.editorialGuardPillAmber : styles.editorialGuardPillEmerald,
              ]}
            >
              <Ionicons
                name={isCaution ? 'warning' : 'information-circle'}
                size={11}
                color={isCaution ? '#92400E' : '#047857'}
              />
              <Text
                style={[
                  styles.editorialGuardPillText,
                  { color: isCaution ? '#92400E' : '#047857' },
                ]}
              >
                {isCaution
                  ? `${APP_CONFIG.engines.brainName.toUpperCase()} · INGREDIENT INFO`
                  : `${APP_CONFIG.engines.brainName.toUpperCase()} · PREFERENCE OPTION`}
              </Text>
            </View>
            <Text style={styles.editorialSheetTitle}>
              {sheet.swap.tone === 'sky' ? 'Preference Option (Info Only)' : 'Preference Swap (Info Only)'}
            </Text>
            <Text style={styles.editorialSheetSub}>
              {sheet.swap.filterLabel} · Undo anytime · Rest of list stays intact
            </Text>
          </View>
          <Pressable onPress={() => setHealthSwapSheet(null)} hitSlop={8}>
            <Ionicons name="close-circle" size={26} color="#94A3B8" />
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
          {renderActiveCareProfileStrip(onDemandFor)}

          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
            <View
              style={[
                styles.editorialCmpCol,
                isCaution && {
                  backgroundColor: '#FFFBEB',
                  borderColor: '#FDE68A',
                },
              ]}
            >
              <Text
                style={[
                  styles.editorialCmpKicker,
                  isCaution && { color: '#B45309' },
                ]}
              >
                CURRENT
              </Text>
              <Text style={styles.editorialCmpName}>{sheet.currentName}</Text>
              {currentItemPrice > 0 ? (
                <Text style={styles.editorialCmpPrice}>₹{currentItemPrice}</Text>
              ) : null}
              <Text
                style={[
                  styles.editorialCmpBullet,
                  isCaution && { color: '#92400E' },
                ]}
              >
                {isCaution ? 'Highlighted against saved care info' : 'Keep as originally entered'}
              </Text>
            </View>
            <View style={[styles.editorialCmpCol, styles.editorialCmpColRecommended]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="checkmark-circle" size={13} color="#059669" />
                <Text style={[styles.editorialCmpKicker, { color: '#047857' }]}>ALTERNATIVE</Text>
              </View>
              <Text style={styles.editorialCmpName}>{sheet.swap.targetName}</Text>
              {swapPriceInfo.targetPriceInr ? (
                <Text style={[styles.editorialCmpPrice, { color: '#047857' }]}>
                  ~₹{swapPriceInfo.targetPriceInr}
                  {swapPriceInfo.deltaLabel ? ` (${swapPriceInfo.deltaLabel})` : ''}
                </Text>
              ) : null}
              <Text style={[styles.editorialCmpBullet, { color: '#065F46' }]}>
                {sheet.swap.filterLabel}
              </Text>
            </View>
          </View>

          <View style={styles.editorialReasonBox}>
            <Text style={styles.editorialReasonKicker}>WHY THIS IS HIGHLIGHTED</Text>
            <Text style={styles.editorialReasonText}>{sheet.swap.reason}</Text>
            <Text style={styles.editorialReasonHint}>
              {INFORMATION_ONLY_DISCLAIMER} Live store prices refresh when you check stores.
            </Text>
          </View>

          <Pressable
            onPress={() => {
              if (sheet.source === 'search' && sheet.groupIndex !== undefined) {
                applyInPlaceSearchSwap(sheet.groupIndex, sheet.swap);
                showToast(`Swapped ${sheet.currentName} → ${sheet.swap.targetName} (Undo anytime)`, 'success');
              } else if (sheet.source === 'cart' && sheet.cartItemId) {
                applyCareSwapToCartItem(
                  sheet.cartItemId,
                  sheet.swap.targetName,
                  sheet.swap.searchQuery || sheet.swap.targetName,
                  `${sheet.swap.filterLabel} · Swapped from ${sheet.currentName}`,
                  {
                    price: swapPriceInfo.targetPriceInr,
                    mrp: swapPriceInfo.targetMrpInr,
                    priceVerified: swapPriceInfo.targetPriceVerified,
                    ruleKey: sheet.swap.filterLabel,
                    safetyProtected: sheet.swap.safetyProtected,
                  }
                );
                showToast(`Updated item to ${sheet.swap.targetName} — check live price before checkout`, 'success');
              }
              setHealthSwapSheet(null);
            }}
            style={styles.editorialPrimaryCta}
          >
            <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
            <Text style={styles.editorialPrimaryCtaText}>
              Apply Preference Swap: {sheet.swap.targetName}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              emitFlywheelEvent(
                'swap_dismissed',
                {
                  ruleKey: sheet.swap.filterLabel,
                  targetName: sheet.swap.targetName,
                  safetyProtected: Boolean(sheet.swap.safetyProtected),
                },
                resolveTargetMemberId(onDemandFor)
              );
              setHealthSwapSheet(null);
            }}
            style={styles.editorialSecondaryBtn}
          >
            <Text style={styles.editorialSecondaryBtnText}>Keep {sheet.currentName}</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  };

  useEffect(() => {
    apiClient
      .listExpandedGenerics()
      .then((res) => setGenericAlts((res.alternatives || []) as GenericSaltAlternative[]))
      .catch(() => {
        apiClient
          .listGenericSwaps()
          .then((res) => setGenericAlts((res.alternatives || []) as GenericSaltAlternative[]))
          .catch(() => setGenericAlts([]));
      });

    apiClient
      .listPantryGuardrails()
      .then((res) => setLocalGuardrails(res.guardrails || []))
      .catch(() => setLocalGuardrails([]));
  }, []);

  // Load real cache overview whenever the Catalog Sync Health modal opens
  useEffect(() => {
    if (!healthModalOpen) return;
    catalogApi.getOverview(selectedPin).then((ov) => setCacheOverview(ov));
  }, [healthModalOpen, selectedPin]);

  // Auto-open Create Cart + real catalog search when arriving from Home WhatsApp Voice/Text CTA
  useEffect(() => {
    if (!route.params?.pendingTranscript) return;
    const transcript = route.params.pendingTranscript;
    const sender = route.params.targetMember || familyMembers[0]?.callName || 'Everyone';
    const notePin = getPinForTarget(sender);
    setOnDemandFor(sender);
    setSelectedPin(notePin);
    setPinOverridden(false);
    setOnDemandText(transcript);
    setActiveSourceNoteId(route.params.pendingNoteId || null);
    setSwappedOrigins({});
    setSearchError(null);
    setEditingListInput(false);
    setPinPickerOpen(false);
    setSelectedGeneric(null);
    if (route.params.autoOpenCreateCart) {
      setOnDemandOpen(true);
    }
    navigation.setParams({
      pendingTranscript: undefined,
      pendingNoteId: undefined,
      autoOpenCreateCart: undefined,
      targetMember: undefined,
    });
    void handleRunPlatformSearch(transcript, notePin, route.params.pendingNoteId || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.params?.pendingNoteId, route.params?.pendingTranscript]);

  useEffect(() => {
    let active = true;
    const poll = () => {
      catalogApi
        .health()
        .then((h) => {
          if (active) setSearchHealth(h);
        })
        .catch(() => undefined);
    };
    poll();
    const timer = setInterval(poll, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const handleRunPlatformSearch = async (
    queryOverride?: string,
    pinOverride?: string,
    sourceNoteIdOverride?: string | null
  ) => {
    const query = (queryOverride ?? onDemandText).trim();
    if (query.length < 2) return;
    if (queryOverride) setOnDemandText(queryOverride);
    const activePin = pinOverride || selectedPin;
    const effectiveNoteId = sourceNoteIdOverride !== undefined ? sourceNoteIdOverride : activeSourceNoteId;
    lastSearchedPinRef.current = activePin;
    Keyboard.dismiss();
    setSearchLoading(true);
    setSearchError(null);
    try {
      const householdRules = rules
        .filter((r) => r.enabled)
        .map((r) => (r.key === 'bp_low_sodium' ? 'low_sodium' : r.key));
      const activeConditions = Array.from(
        new Set([
          ...familyMembers
            .flatMap((m) => (m.conditions || '').split(/[,;]+/))
            .map((c) => c.trim())
            .filter(Boolean),
          ...guardrails.map((g) => (g.labFinding.toLowerCase().includes('iron') ? 'Low Iron' : g.labFinding)),
        ])
      );
      const res = await catalogApi.search({
        rawQuery: query,
        pincode: activePin,
        householdRules,
        activeConditions,
      });

      // Enrich voice-note phrases (e.g. "BP wali goli") with the member's real linked Health med
      // And if backend was unreachable while a structured voice note exists, use ALL parsed note items
      const sourceNote = effectiveNoteId
        ? voiceNotes.find((n) => n.id === effectiveNoteId)
        : undefined;

      const baseResults =
        res.source === 'offline_mock' && sourceNote && sourceNote.items.length > res.results.length
          ? sourceNote.items.map((ni) => {
              const linkedMed = ni.linkedHealthMedId
                ? medicines.find((m) => m.id === ni.linkedHealthMedId)
                : undefined;
              const isMed = ni.category === 'Medicine' || Boolean(linkedMed);
              const display = linkedMed ? linkedMed.shortLabel || linkedMed.name : ni.baseName || ni.spokenPhrase;
              const qEnc = encodeURIComponent(display);
              const platforms: CatalogPlatformKey[] = isMed
                ? ['tata1mg', 'amazon_pharmacy']
                : ['amazon_now', 'blinkit', 'flipkart', 'firstclub', 'zepto'];
              const fallbackSearchUrls: Record<string, string> = {};
              const platformResults = platforms.map((p) => {
                const url =
                  p === 'tata1mg'
                    ? `https://www.1mg.com/search/all?name=${qEnc}`
                    : p === 'amazon_now'
                    ? `https://www.amazon.in/s?k=${qEnc}&i=nowstore`
                    : p === 'flipkart'
                    ? `https://www.flipkart.com/search?q=${qEnc}`
                    : p === 'blinkit'
                    ? `https://blinkit.com/s/?q=${qEnc}`
                    : p === 'zepto'
                    ? `https://www.zeptonow.com/search?query=${qEnc}`
                    : p === 'firstclub'
                    ? 'https://www.firstclub.site/'
                    : `https://www.amazon.in/s?k=${qEnc}`;
                fallbackSearchUrls[p] = url;
                return {
                  platform: p,
                  status: 'empty' as const,
                  circuitState: 'closed' as const,
                  storeUrl: null,
                  fallbackSearchUrl: url,
                  lastSeenPrice: null,
                  mrpPrice: null,
                  inStock: null,
                  etaLabel: null,
                  lastSyncedAt: null,
                  isStale: true,
                  ageHours: null,
                };
              });
              return {
                intent: {
                  raw: ni.spokenPhrase,
                  type: (isMed ? 'medicine' : 'grocery') as 'medicine' | 'grocery',
                  canonicalQuery: display,
                  qty: ni.packLabel || '1',
                },
                matched: false,
                catalogItem: {
                  id: linkedMed?.id || ni.id,
                  canonicalName: display,
                  category: (isMed ? 'medicine' : 'grocery') as 'medicine' | 'grocery',
                  saltComposition: null,
                  packSize: ni.packLabel || '1',
                  dietaryTags: [],
                },
                smartSwapSuggestion: null,
                dietaryFlags: [],
                platformResults,
                fallbackSearchUrls,
                needsDiscovery: false,
              };
            })
          : res.results;

      const enrichedResults = sourceNote
        ? baseResults.map((group) => {
            const rawLower = (group.intent.raw || group.intent.canonicalQuery || '').toLowerCase().trim();
            const matchedNoteItem = sourceNote.items.find((ni) => {
              const phrase = ni.spokenPhrase.toLowerCase().trim();
              if (phrase.length < 3) return false;
              // Never let a single phrase swallow an entire multi-item sentence
              if (rawLower.includes(',') && rawLower.length > phrase.length * 2) return false;
              return rawLower === phrase || rawLower.includes(phrase) || phrase.includes(rawLower);
            });
            if (!matchedNoteItem?.linkedHealthMedId) return group;
            const linkedMed = medicines.find((m) => m.id === matchedNoteItem.linkedHealthMedId);
            if (!linkedMed) return group;
            const medDisplay = linkedMed.shortLabel || linkedMed.name;
            const qEnc = encodeURIComponent(medDisplay);
            const medFirst = medDisplay.toLowerCase().split(/\s+/)[0];
            const matchedAlt = genericAlts.find((g) => {
              const gFirst = g.brandedName.toLowerCase().split(/\s+/)[0];
              return gFirst.length >= 3 && (medFirst.includes(gFirst) || g.brandedName.toLowerCase().includes(medFirst));
            });
            return {
              ...group,
              intent: {
                ...group.intent,
                type: 'medicine' as const,
                canonicalQuery: medDisplay,
              },
              catalogItem: group.catalogItem
                ? { ...group.catalogItem, canonicalName: medDisplay, category: 'medicine' as const }
                : {
                    id: linkedMed.id,
                    canonicalName: medDisplay,
                    category: 'medicine' as const,
                    saltComposition: matchedAlt?.saltComposition ?? null,
                    packSize: group.intent.qty || '1 pack',
                    dietaryTags: [],
                  },
              smartSwapSuggestion:
                group.smartSwapSuggestion ||
                (matchedAlt
                  ? {
                      brandedName: matchedAlt.brandedName,
                      genericName: matchedAlt.genericName,
                      saltComposition: matchedAlt.saltComposition,
                      manufacturer: matchedAlt.genericManufacturer,
                      packSize: matchedAlt.packLabel,
                      genericPriceInr: matchedAlt.genericPriceInr,
                      savingsEstimateInr: matchedAlt.savingsInr,
                      inStock: matchedAlt.inStock,
                      requiresConfirmation: true as const,
                    }
                  : null),
              fallbackSearchUrls: {
                ...group.fallbackSearchUrls,
                tata1mg: `https://www.1mg.com/search/all?name=${qEnc}`,
                amazon_pharmacy: `https://www.amazon.in/s?k=${qEnc}`,
              },
            };
          })
        : baseResults;

      setSearchResult({
        ...res,
        results: enrichedResults,
        summary: { ...res.summary, totalIntents: enrichedResults.length },
      });
      setSwappedOrigins({});
      setEditingListInput(false);
      setPinPickerOpen(false);

      // Fire non-blocking discovery hook for missing items
      res.results.forEach((group) => {
        if (group.needsDiscovery && res.source === 'backend') {
          catalogApi.discover({
            rawQuery: group.intent.canonicalQuery,
            categoryHint: group.intent.type,
            pincode: activePin,
          });
        }
      });

      catalogApi
        .health()
        .then((h) => setSearchHealth(h))
        .catch(() => undefined);
    } catch (err) {
      setSearchResult(null);
      setSearchError(
        err instanceof Error
          ? `Search unreachable (${err.message}). Check that your local backend is running.`
          : 'Search unreachable.'
      );
    } finally {
      setSearchLoading(false);
    }
  };

  const findGenericAlt = (itemName: string) =>
    genericAlts.find((g) => itemName.toLowerCase().includes(g.brandedName.toLowerCase().split(' ')[0]));

  const activeItems = useMemo(
    () => cartBasket.filter((i) => i.status !== 'skipped' && isCartItemOwnedBy(i, activeCoordinator)),
    [cartBasket, activeCoordinator]
  );

  const otherCoordinatorsCarts = useMemo(() => {
    const map = new Map<
      string,
      { ownerId: string; ownerName: string; items: CartBasketItem[]; stores: string[] }
    >();
    cartBasket.forEach((item) => {
      if (item.status === 'skipped' || isCartItemOwnedBy(item, activeCoordinator)) return;
      const ownerId = item.ownerCoordinatorId || 'other';
      const ownerName = item.ownerName?.trim() || 'Another coordinator';
      const existing = map.get(ownerId) || { ownerId, ownerName, items: [], stores: [] };
      existing.items.push(item);
      const storeLabel = STORE_META[item.store]?.name || item.store;
      if (!existing.stores.includes(storeLabel)) existing.stores.push(storeLabel);
      map.set(ownerId, existing);
    });
    return Array.from(map.values());
  }, [cartBasket, activeCoordinator]);

  // Load real verified offers & price history whenever Compare modal opens (zero mock +14/+22!)
  useEffect(() => {
    if (!compareOpen) return;
    const targets = activeItems.filter((i) => i.canonicalId);
    if (targets.length === 0) {
      setCompareHistory({});
      return;
    }
    Promise.all(
      targets.map(async (it) => ({
        id: it.id,
        data: await catalogApi.getItemHistory(it.canonicalId!, selectedPin),
      }))
    ).then((rows) => {
      const map: Record<string, CatalogItemHistoryResult | null> = {};
      rows.forEach((r) => {
        map[r.id] = r.data;
      });
      setCompareHistory(map);
    });
  }, [compareOpen, activeItems, selectedPin]);
  const skippedItems = useMemo(
    () => cartBasket.filter((i) => i.status === 'skipped' && isCartItemOwnedBy(i, activeCoordinator)),
    [cartBasket, activeCoordinator]
  );
  const swappedCount = useMemo(
    () =>
      cartBasket.filter(
        (i) => i.status === 'swapped' && i.swapApplied && isCartItemOwnedBy(i, activeCoordinator)
      ).length,
    [cartBasket, activeCoordinator]
  );
  const pendingNotesCount = useMemo(() => voiceNotes.filter((n) => !n.parsed).length, [voiceNotes]);

  const groupedActive = useMemo(() => {
    const groups: Record<StoreKeyLocal, CartBasketItem[]> = {
      tata_1mg: [],
      amazon_pharmacy: [],
      amazon_now: [],
      firstclub: [],
    };
    activeItems.forEach((item) => groups[item.store].push(item));
    return groups;
  }, [activeItems]);

  const smallBasketAlerts = useMemo(
    () =>
      analyzeStoreSplitFeeRisk(groupedActive, {
        tata_1mg: STORE_META.tata_1mg.name,
        amazon_pharmacy: STORE_META.amazon_pharmacy.name,
        amazon_now: STORE_META.amazon_now.name,
        firstclub: STORE_META.firstclub.name,
      }),
    [groupedActive]
  );

  const batchedCartGenericMatches = useMemo(
    () =>
      collectBatchedGenericMatches(
        activeItems.filter((i) => i.category === 'Medicine').map((i) => i.name),
        genericAlts,
        undefined,
        flywheelCalibration
      ),
    [activeItems, genericAlts, flywheelCalibration]
  );

  // Priority 3: Total Landed-Cost Single Store vs Split Cart Optimizer
  const landedCostPlan = useMemo(() => {
    const priced = activeItems.filter((i) => i.priceVerified !== false && i.price > 0);
    if (priced.length === 0) return null;
    const lines: OptimizableCartLine[] = priced.map((i) => {
      const unitPrice = i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
      const quotes: OptimizableCartLine['quotes'] = {
        [i.store]: {
          storeKey: i.store,
          priceInr: unitPrice,
          mrpInr: i.mrp,
          inStock: true,
          priceVerified: true,
          packLabel: i.packLabel,
        },
      };
      // Include cached cross-store quotes if loaded in compareHistory
      const hist = i.canonicalId ? compareHistory[i.canonicalId] : null;
      (hist?.verifiedOffers || []).forEach((vo) => {
        if (vo.last_seen_price && vo.last_seen_price > 0 && vo.in_stock !== false) {
          const sk = mapSearchPlatformToStore(vo.platform);
          if (!quotes[sk] || vo.last_seen_price < quotes[sk]!.priceInr) {
            quotes[sk] = {
              storeKey: sk,
              priceInr: vo.last_seen_price,
              mrpInr: vo.mrp_price ?? vo.last_seen_price,
              inStock: true,
              priceVerified: true,
              packLabel: vo.pack_label || i.packLabel,
            };
          }
        }
      });
      return {
        itemId: i.id,
        name: i.swapApplied && i.swapOptionName ? i.swapOptionName : i.name,
        qty: i.qty,
        currentStore: i.store,
        quotes,
      };
    });
    return optimizeSplitCart(lines, { calibration: flywheelCalibration });
  }, [activeItems, compareHistory, flywheelCalibration]);

  // Priority 4: Symptom & Lab Context Reminders (strictly informational)
  const cartContextReminders = useMemo(() => {
    if (activeItems.length === 0) return [];
    const scopedMemberIds = new Set<string>();
    let hasHouseholdWide = false;
    activeItems.forEach((it) => {
      if (it.forMemberId) {
        scopedMemberIds.add(it.forMemberId);
      } else if (!it.forMemberName || /^everyone$/i.test(it.forMemberName)) {
        hasHouseholdWide = true;
      }
    });
    if (hasHouseholdWide) {
      familyMembers.forEach((m) => scopedMemberIds.add(m.id));
    }
    return buildCartContextReminders({
      symptoms,
      labMarkers,
      medicines,
      memberIdsInScope: scopedMemberIds,
      cartItemNames: activeItems.map((i) => i.name),
    });
  }, [activeItems, familyMembers, symptoms, labMarkers, medicines]);

  // Unified Cart Insights Summary (powers the clean 3-pill Smart Insights rail + 3-tab Drawer)
  const cartInsightsSummary = useMemo(() => {
    const toneRank: Record<CareBadge['tone'], number> = {
      rose: 0,
      amber: 1,
      sky: 2,
      teal: 3,
      emerald: 4,
    };

    const careFindings: Array<{
      item: CartBasketItem;
      displayName: string;
      memberLabel: string;
      tone: CareBadge['tone'];
      topBadgeLabel: string;
      badges: CareBadge[];
      whyNote: string;
      swapSuggestion?: CareSwapSuggestion;
    }> = [];

    const packHints: Array<{
      item: CartBasketItem;
      displayName: string;
      recommendedPackLabel: string;
      estimatedMonthlySavingsPct: number;
    }> = [];

    activeItems.forEach((item) => {
      const isSwapped = item.status === 'swapped' && item.swapApplied;
      const displayName = isSwapped && item.swapOptionName ? item.swapOptionName : item.name;
      const price = isSwapped && item.swapOptionPrice ? item.swapOptionPrice : item.price;
      const memberLabel = item.forMemberName || 'Everyone';
      const fit = evaluateItemCareFit(displayName, item.category, {
        ...activeCartCareCtx,
        targetName: memberLabel,
      });

      if (fit.badges.length > 0 || fit.whyNote) {
        const sortedBadges = [...fit.badges].sort((a, b) => (toneRank[a.tone] ?? 9) - (toneRank[b.tone] ?? 9));
        const top = sortedBadges[0];
        careFindings.push({
          item,
          displayName,
          memberLabel,
          tone: top?.tone || 'emerald',
          topBadgeLabel: top?.label || 'Saved Record Note',
          badges: sortedBadges,
          whyNote: fit.whyNote || '',
          swapSuggestion: fit.swapSuggestion ?? undefined,
        });
      }

      if (item.category === 'Medicine') {
        const hint = analyzePackSizeValue(displayName, item.packLabel, price, item.priceVerified);
        if (hint) {
          packHints.push({
            item,
            displayName,
            recommendedPackLabel: hint.recommendedPackLabel,
            estimatedMonthlySavingsPct: hint.estimatedMonthlySavingsPct,
          });
        }
      }
    });

    careFindings.sort((a, b) => (toneRank[a.tone] ?? 9) - (toneRank[b.tone] ?? 9));
    const cautionFindings = careFindings.filter((f) => f.tone === 'rose' || f.tone === 'amber' || f.tone === 'sky');
    const positiveFindings = careFindings.filter((f) => f.tone === 'emerald');

    const medNames = activeItems
      .filter((i) => i.category === 'Medicine')
      .map((i) => (i.swapApplied && i.swapOptionName ? i.swapOptionName : i.name));
    const primaryMedMemberId =
      activeItems.find((i) => i.category === 'Medicine' && i.forMemberId)?.forMemberId ?? null;
    const genericMatches = collectBatchedGenericMatches(
      medNames,
      genericAlts,
      primaryMedMemberId,
      flywheelCalibration
    );
    const totalGenericSavingsInr = genericMatches.reduce(
      (sum, m) => sum + Math.max(0, m.alt.savingsInr),
      0
    );

    return {
      careFindings,
      cautionFindings,
      positiveFindings,
      totalCareCount: cautionFindings.length + positiveFindings.length + cartContextReminders.length,
      cautionCount: cautionFindings.length,
      contextReminderCount: cartContextReminders.length,
      positiveCount: positiveFindings.length,
      packHints,
      genericMatches,
      totalGenericSavingsInr,
      primaryMedMemberId,
    };
  }, [activeItems, activeCartCareCtx, cartContextReminders.length, genericAlts, flywheelCalibration]);

  // Strictly compute payable/MRP/savings across LIVE VERIFIED items only (no fake ₹0 or mock totals!)
  const verifiedActiveItems = useMemo(
    () => activeItems.filter((i) => i.priceVerified !== false && i.price > 0),
    [activeItems]
  );

  const unverifiedCount = activeItems.length - verifiedActiveItems.length;

  const totalMrp = useMemo(
    () => verifiedActiveItems.reduce((sum, i) => sum + i.mrp * i.qty, 0),
    [verifiedActiveItems]
  );

  const totalPayable = useMemo(
    () =>
      verifiedActiveItems.reduce((sum, i) => {
        const unit = i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
        return sum + unit * i.qty;
      }, 0),
    [verifiedActiveItems]
  );

  const totalSavings = useMemo(
    () => Math.max(0, totalMrp - totalPayable),
    [totalMrp, totalPayable]
  );

  const savingsPct = totalMrp > 0 ? Math.round((totalSavings / totalMrp) * 100) : 0;

  const totalSwapOptions = useMemo(
    () => activeItems.filter((i) => Boolean(i.swapOptionName)).length,
    [activeItems]
  );

  const pendingNotes = useMemo(() => voiceNotes.filter((n) => !n.parsed), [voiceNotes]);
  const handledNotes = useMemo(() => voiceNotes.filter((n) => n.parsed), [voiceNotes]);
  const visibleHandledNotes = showAllVoiceHistory ? handledNotes : handledNotes.slice(0, 3);

  const activeStoreCount = useMemo(
    () => Object.values(groupedActive).filter((g) => g.length > 0).length,
    [groupedActive]
  );

  const buildOrderAssistItems = (
    platform: Exclude<StoreKeyLocal, 'firstclub'>
  ): PoCFixtureItem[] => {
    const pocKey: PoCPlatformKey = platform === 'tata_1mg' ? 'tata_1mg' : 'amazon_pharmacy';
    return groupedActive[platform].map((b) => ({
      id: b.linkedHealthMedId || b.id,
      platform: pocKey,
      label: b.swapApplied && b.swapOptionName ? b.swapOptionName : `${b.name} (${b.packLabel})`,
      shortLabel: b.swapApplied && b.swapOptionName ? b.swapOptionName : b.shortLabel,
      defaultUrl: b.url,
      expectedPrice: b.swapApplied && b.swapOptionPrice ? b.swapOptionPrice : b.price,
      mrp: b.mrp,
      priceNote: b.whySuggested,
      matchSpec: b.matchSpec || { requiredGroups: [], packTerms: [], forbiddenTerms: ['combo', 'pack of 2'] },
    }));
  };

  const handleCheckoutStore = (storeKey: StoreKeyLocal) => {
    if (storeKey === 'firstclub') {
      const order = completeStoreOrder('firstclub');
      if (order) {
        setTab('history');
        showToast(`FirstClub order placed · Saved ₹${order.saved}`, 'success');
      }
      return;
    }
    const items = buildOrderAssistItems(storeKey);
    if (items.length === 0) return;
    setActiveAssistPlatform(storeKey);
  };

  const handleQueueCartOnly = () => {
    if (!searchResult) return;
    let queued = 0;
    const targetMemberId = resolveTargetMemberId(onDemandFor);
    searchResult.results.forEach((group) => {
      const isMed = group.intent.type === 'medicine';
      const defaultStore: StoreKeyLocal = isMed ? 'tata_1mg' : 'amazon_now';
      const matchOffer = group.platformResults.find((p) => p.priceVerified && p.lastSeenPrice !== null);
      const refOffer =
        matchOffer ||
        group.platformResults.find((p) => p.lastSeenPrice !== null && p.lastSeenPrice > 0);
      addResolvedCartItem({
        canonicalId: group.catalogItem?.id,
        sourceNoteId: activeSourceNoteId || undefined,
        category: isMed ? 'Medicine' : 'Grocery',
        name: group.catalogItem?.canonicalName || group.intent.canonicalQuery,
        packLabel: matchOffer?.packLabel || group.catalogItem?.packSize || group.intent.qty,
        store: matchOffer ? mapSearchPlatformToStore(matchOffer.platform) : defaultStore,
        subStoreLabel: matchOffer?.subStore || null,
        confirmedPin: matchOffer?.confirmedPin || selectedPin,
        price: refOffer?.lastSeenPrice ?? 0,
        mrp: refOffer?.mrpPrice ?? 0,
        priceVerified: Boolean(matchOffer?.priceVerified && matchOffer?.lastSeenPrice),
        qty: matchOffer?.recommendedQty || 1,
        replaceQty: true,
        url: matchOffer?.storeUrl || group.fallbackSearchUrls[isMed ? 'tata1mg' : 'amazon_now'] || 'https://www.amazon.in/',
        originalSpoken: group.intent.raw,
        forMemberId: targetMemberId,
        forMemberName: onDemandFor,
        whySuggested: matchOffer?.priceVerified
          ? `Saved price (${selectedPin}) · For ${onDemandFor}`
          : `Added for ${onDemandFor} · Check live price in store`,
      });
      queued += 1;
    });
    if (activeSourceNoteId) {
      markVoiceNoteParsed(activeSourceNoteId);
      setActiveSourceNoteId(null);
    }
    setOnDemandOpen(false);
    setTab('active');
    if (queued > 0) {
      showToast(`Added ${queued} item${queued === 1 ? '' : 's'} to Cart`, 'success');
    }
  };

  const getPinForTarget = (target: string): string => {
    if (target === 'Myself' || target === 'Everyone') {
      return (
        (parentPinCode && /^\d{6}$/.test(parentPinCode) ? parentPinCode : '') ||
        familyMembers[0]?.pinCode ||
        selectedPin ||
        ''
      );
    }
    const member = familyMembers.find((m) => m.callName === target);
    if (member?.pinCode && /^\d{6}$/.test(member.pinCode)) {
      return member.pinCode;
    }
    return parentPinCode || familyMembers[0]?.pinCode || selectedPin || '';
  };

  const forTargets = useMemo(
    () => ['Myself', 'Everyone', ...familyMembers.map((m) => m.callName)],
    [familyMembers]
  );

  const activeAssistItems = activeAssistPlatform ? buildOrderAssistItems(activeAssistPlatform) : [];
  const activeAssistQuantities = useMemo(() => {
    if (!activeAssistPlatform) return {};
    return Object.fromEntries(
      groupedActive[activeAssistPlatform].map((b) => [b.linkedHealthMedId || b.id, b.qty])
    );
  }, [activeAssistPlatform, groupedActive]);

  return (
    <ScreenContainer>
      <Header
        title="Cart"
        subtitle={
          activeItems.length > 0
            ? 'Family refills & groceries'
            : 'Smart lists & live prices'
        }
        showCart={false}
        rightElement={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              onPress={() => setHealthModalOpen(true)}
              hitSlop={8}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: 'rgba(255,255,255,0.92)',
                borderWidth: 1,
                borderColor: 'rgba(15, 118, 110, 0.16)',
                alignItems: 'center',
                justifyContent: 'center',
                shadowColor: '#0F766E',
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.08,
                shadowRadius: 8,
                elevation: 2,
              }}
              accessibilityLabel="Store status and price history"
            >
              <Ionicons
                name="pulse-outline"
                size={18}
                color={
                  !searchHealth?.reachable
                    ? '#94A3B8'
                    : searchHealth.status === 'degraded'
                    ? '#D97706'
                    : '#0F766E'
                }
              />
              <View
                style={[
                  styles.searchStatusDot,
                  {
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    borderWidth: 1,
                    borderColor: '#FFFFFF',
                    backgroundColor: !searchHealth?.reachable
                      ? '#94A3B8'
                      : searchHealth.status === 'degraded'
                      ? '#F59E0B'
                      : '#10B981',
                  },
                ]}
              />
            </Pressable>
            <Pressable
              onPress={openFreshCreateCart}
              style={({ pressed }) => [styles.headerNewCartBtn, pressed && { opacity: 0.88 }]}
            >
              <Ionicons name="add" size={15} color="#FFFFFF" />
              <Text style={styles.headerNewCartText}>New Cart</Text>
            </Pressable>
          </View>
        }
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Unified Calm ScreenHero */}
        {(() => {
          const verified = activeItems.filter((i) => i.priceVerified !== false && i.price > 0);
          const cartSubtotal = verified.reduce((sum, i) => {
            const u = i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
            return sum + u * i.qty;
          }, 0);
          const cartSaved = verified.reduce((sum, i) => {
            const u = i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
            return sum + Math.max(0, i.mrp - u) * i.qty;
          }, 0);
          const storeCount = (['tata_1mg', 'amazon_pharmacy', 'amazon_now', 'firstclub'] as StoreKeyLocal[]).filter(
            (k) => groupedActive[k].length > 0
          ).length;
          const pastTotalSaved = orderHistory.reduce((sum, o) => sum + o.saved, 0);
          return (
            <ScreenHero
              kicker={
                tab === 'history'
                  ? 'PAST ORDERS SAVED'
                  : tab === 'requests'
                  ? 'WHATSAPP REQUESTS'
                  : 'ACTIVE CART'
              }
              title={
                tab === 'history'
                  ? `₹${pastTotalSaved.toLocaleString('en-IN')}`
                  : tab === 'requests'
                  ? `${pendingNotesCount} open`
                  : `₹${cartSubtotal.toLocaleString('en-IN')}`
              }
              icon={
                tab === 'history'
                  ? 'bag-check-outline'
                  : tab === 'requests'
                  ? 'chatbubble-ellipses-outline'
                  : 'cart-outline'
              }
              action={
                activeItems.length > 0
                  ? {
                      label: 'Compare',
                      icon: 'swap-horizontal-outline',
                      onPress: () => setCompareOpen(true),
                    }
                  : undefined
              }
              stats={[
                { label: 'Items', value: activeItems.length },
                {
                  label: storeCount === 1 ? 'Store' : 'Stores',
                  value: storeCount,
                  onPress: activeItems.length > 0 ? () => setInsightsSheetTab('split') : undefined,
                },
                {
                  label: 'Saved',
                  value: `₹${cartSaved.toLocaleString('en-IN')}`,
                  tone: cartSaved > 0 ? 'teal' : 'default',
                  onPress: activeItems.length > 0 ? () => setInsightsSheetTab('split') : undefined,
                },
              ]}
            />
          );
        })()}

        {/* Unified 3-Tab Segmented Switcher */}
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          options={[
            { key: 'active', label: 'Carts', count: activeItems.length },
            { key: 'requests', label: 'Requests', count: pendingNotesCount },
            { key: 'history', label: 'Past Orders', count: orderHistory.length },
          ]}
        />

        {/* TAB 1: Active Cart Grouped by Store */}
        {tab === 'active' ? (
          <View style={{ gap: 14 }}>
            {/* Calm, Plain-English "Before You Checkout" Action Card — zero KPI grids, zero jargon */}
            {activeItems.length > 0 ? (() => {
              const cautions = cartInsightsSummary.cautionFindings;
              const hasRoseCaution = cautions.some((f) => f.tone === 'rose');
              const generics = cartInsightsSummary.genericMatches;
              const genericSavings = cartInsightsSummary.totalGenericSavingsInr;
              const hasActions = cautions.length > 0 || genericSavings > 0;

              const shortLabel = (raw: string) => {
                const cleaned = raw.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
                const words = cleaned.split(/\s+/);
                return words.length > 2 ? `${words[0]} ${words[1]}` : cleaned;
              };

              const cautionPreview = cautions
                .slice(0, 2)
                .map((f) =>
                  f.memberLabel && f.memberLabel !== 'Everyone'
                    ? `${shortLabel(f.displayName)} (${f.memberLabel})`
                    : shortLabel(f.displayName)
                )
                .join(' · ') + (cautions.length > 2 ? ` +${cautions.length - 2} more` : '');

              const genericPreview = generics
                .slice(0, 2)
                .map((m) => shortLabel(m.alt.brandedName))
                .join(' & ') + (generics.length > 2 ? ` +${generics.length - 2} more` : '');

              return (
                <>
                  {hasActions ? (
                    <View style={styles.actionSummaryCard}>
                      {cautions.length > 0 ? (
                        <Pressable
                          onPress={() => setInsightsSheetTab('care')}
                          style={({ pressed }) => [styles.actionSummaryRow, pressed && { opacity: 0.72 }]}
                        >
                          <View
                            style={[
                              styles.actionIconBadge,
                              { backgroundColor: hasRoseCaution ? '#FFF1F2' : '#FEF3C7' },
                            ]}
                          >
                            <Ionicons
                              name={hasRoseCaution ? 'alert-circle' : 'shield-half-outline'}
                              size={18}
                              color={hasRoseCaution ? '#E11D48' : '#D97706'}
                            />
                          </View>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={styles.actionSummaryTitle} numberOfLines={1}>
                              Check {cautions.length} {cautions.length === 1 ? 'item' : 'items'} before ordering
                            </Text>
                            <Text style={styles.actionSummarySub} numberOfLines={1}>
                              {cautionPreview}
                            </Text>
                          </View>
                          <View style={styles.actionSummaryCta}>
                            <Text
                              style={[
                                styles.actionSummaryCtaText,
                                { color: hasRoseCaution ? '#BE123C' : '#B45309' },
                              ]}
                            >
                              Review
                            </Text>
                            <Ionicons
                              name="chevron-forward"
                              size={14}
                              color={hasRoseCaution ? '#BE123C' : '#B45309'}
                            />
                          </View>
                        </Pressable>
                      ) : null}

                      {cautions.length > 0 && genericSavings > 0 ? (
                        <View style={styles.actionDivider} />
                      ) : null}

                      {genericSavings > 0 ? (
                        <Pressable
                          onPress={() => setInsightsSheetTab('generics')}
                          style={({ pressed }) => [styles.actionSummaryRow, pressed && { opacity: 0.72 }]}
                        >
                          <View style={[styles.actionIconBadge, { backgroundColor: '#ECFDF5' }]}>
                            <Ionicons name="sparkles-outline" size={18} color="#059669" />
                          </View>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={styles.actionSummaryTitle} numberOfLines={1}>
                              Save ₹{genericSavings.toLocaleString('en-IN')}/mo on refills
                            </Text>
                            <Text style={styles.actionSummarySub} numberOfLines={1}>
                              Ask doctor about {genericPreview}
                            </Text>
                          </View>
                          <View style={styles.actionSummaryCta}>
                            <Text style={[styles.actionSummaryCtaText, { color: '#0F766E' }]}>
                              View
                            </Text>
                            <Ionicons name="chevron-forward" size={14} color="#0F766E" />
                          </View>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => setInsightsSheetTab('care')}
                      style={({ pressed }) => [styles.allClearBar, pressed && { opacity: 0.78 }]}
                    >
                      <Ionicons name="checkmark-circle" size={17} color="#059669" />
                      <Text style={styles.allClearBarText} numberOfLines={1}>
                        All items checked against saved family records
                      </Text>
                      <Ionicons name="chevron-forward" size={14} color="#0F766E" />
                    </Pressable>
                  )}

                  <View style={styles.sectionUtilityRow}>
                    <Text style={styles.sectionUtilityTitle}>CHECKOUT BY STORE</Text>
                    <Pressable
                      onPress={() => setBaseCartOpen(true)}
                      hitSlop={8}
                      style={({ pressed }) => [styles.sectionUtilityLink, pressed && { opacity: 0.7 }]}
                    >
                      <Ionicons name="options-outline" size={13} color="#0F766E" />
                      <Text style={styles.sectionUtilityLinkText}>Saved Basics</Text>
                    </Pressable>
                  </View>
                </>
              );
            })() : null}

            {activeItems.length === 0 ? (
              <Card style={styles.emptyCard}>
                <Ionicons name="cart-outline" size={30} color="#94A3B8" />
                <Text style={styles.emptyTitle}>Your active cart is empty</Text>
                <Text style={styles.emptySub}>
                  Load due refills &amp; staples from Saved Basics, or tap + New Cart above.
                </Text>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                  <Pressable
                    onPress={() => {
                      const added = rebuildBaseCart();
                      showToast(added > 0 ? `Added ${added} refill(s) to Active Cart` : 'Saved basics refreshed', 'success');
                    }}
                    style={[styles.buildBtn, { backgroundColor: '#0F766E' }]}
                  >
                    <Text style={[styles.buildBtnText, { color: '#FFFFFF' }]}>Load Saved Basics</Text>
                  </Pressable>
                </View>
              </Card>
            ) : (
              (['tata_1mg', 'amazon_pharmacy', 'amazon_now', 'firstclub'] as StoreKeyLocal[]).map((storeKey) => {
                const items = groupedActive[storeKey];
                if (items.length === 0) return null;
                const meta = STORE_META[storeKey];
                const verifiedStoreItems = items.filter((i) => i.priceVerified !== false && i.price > 0);
                const storeUnverified = items.length - verifiedStoreItems.length;
                const storeSubtotal = verifiedStoreItems.reduce((sum, i) => {
                  const u = i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
                  return sum + u * i.qty;
                }, 0);
                const degradedForStore = (() => {
                  if (!searchHealth?.reachable) return [];
                  const targets: CatalogPlatformKey[] =
                    storeKey === 'tata_1mg'
                      ? ['tata1mg']
                      : storeKey === 'amazon_pharmacy'
                      ? ['amazon_pharmacy']
                      : storeKey === 'amazon_now'
                      ? ['amazon_now']
                      : ['blinkit', 'flipkart', 'firstclub', 'zepto'];
                  return searchHealth.adapters.filter(
                    (a) => targets.includes(a.platform) && a.state === 'degraded'
                  );
                })();
                const storeBucket = landedCostPlan?.optimalSplit.buckets.find((b) => b.storeKey === storeKey);
                const storePolicy = DEFAULT_STORE_POLICIES[storeKey];
                const estStoreDeliveryFee = storeBucket
                  ? storeBucket.estimatedDeliveryFeeInr + storeBucket.estimatedHandlingFeeInr
                  : storePolicy && storeSubtotal > 0
                  ? storeSubtotal >= storePolicy.freeDeliveryThresholdInr
                    ? storePolicy.handlingFeeInr
                    : storePolicy.baseDeliveryFeeInr + storePolicy.handlingFeeInr
                  : 0;
                const freeDeliveryGap = storeBucket
                  ? storeBucket.freeDeliveryGapInr
                  : storePolicy && storeSubtotal > 0
                  ? Math.max(0, storePolicy.freeDeliveryThresholdInr - storeSubtotal)
                  : 0;

                return (
                  <View key={storeKey} style={styles.modernStoreSheet}>
                    <View style={styles.modernStoreHeader}>
                      <PlatformLogo platformKey={storeKey} size={38} />
                      <View style={{ flex: 1, gap: 1 }}>
                        <Text style={styles.modernStoreTitle}>{meta.name}</Text>
                        <Text style={styles.modernStoreSub} numberOfLines={1}>
                          {verifiedStoreItems.length > 0
                            ? `₹${storeSubtotal.toLocaleString('en-IN')} · ${items.length} ${items.length === 1 ? 'item' : 'items'}${storeUnverified > 0 ? ` (${storeUnverified} pending)` : ''}`
                            : `${items.length} ${items.length === 1 ? 'item' : 'items'} · price pending`}
                          {' · '}
                          {meta.eta}
                        </Text>
                        {verifiedStoreItems.length > 0 ? (
                          <View style={styles.storeDeliveryLine}>
                            <Ionicons
                              name={estStoreDeliveryFee === 0 ? 'checkmark-circle' : 'bicycle-outline'}
                              size={12}
                              color={estStoreDeliveryFee === 0 ? '#059669' : '#B45309'}
                            />
                            <Text
                              style={[
                                styles.storeDeliveryText,
                                { color: estStoreDeliveryFee === 0 ? '#059669' : '#B45309' },
                              ]}
                              numberOfLines={1}
                            >
                              {estStoreDeliveryFee === 0
                                ? 'Free delivery'
                                : freeDeliveryGap > 0
                                ? `Est. ₹${estStoreDeliveryFee} store delivery · add ₹${freeDeliveryGap} for free`
                                : `Est. ₹${estStoreDeliveryFee} store delivery`}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Pressable
                        onPress={() => handleCheckoutStore(storeKey)}
                        style={({ pressed }) => [styles.modernCheckoutBtn, pressed && { opacity: 0.86 }]}
                      >
                        <Text style={styles.modernCheckoutBtnText}>Checkout</Text>
                      </Pressable>
                    </View>
                    {degradedForStore.length > 0 ? (
                      <View style={styles.modernSoftAlert}>
                        <Ionicons name="alert-circle" size={14} color="#B45309" />
                        <Text style={styles.modernSoftAlertText}>
                          {degradedForStore.map((a) => SEARCH_PLATFORM_LABELS[a.platform] || a.platform).join(', ')} temporarily paused — other stores ready.
                        </Text>
                      </View>
                    ) : null}
                    {/* Feature 2: Pantry-to-Health Auto-Guardrail inside FirstClub Grocery Cart */}
                    {storeKey === 'firstclub' && guardrails.length > 0 ? (
                      <View style={styles.guardrailCard}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.guardrailKicker}>
                            SAVED LAB NOTE · {guardrails[0].labFinding.toUpperCase()}
                          </Text>
                          <Text style={styles.guardrailText}>{guardrails[0].message}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Pressable
                            onPress={() => {
                              const gr = guardrails[0];
                              addCustomRequestToCart(gr.memberCallName, gr.suggestedItemName);
                              dismissGuardrail(gr.id);
                              setLocalGuardrails((prev) => prev.filter((x) => x.id !== gr.id));
                              showToast(`Added ${gr.suggestedItemName} to FirstClub basket`, 'success');
                            }}
                            style={styles.guardrailAddBtn}
                          >
                            <Text style={styles.guardrailAddText}>+ Add</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              const gr = guardrails[0];
                              dismissGuardrail(gr.id);
                              setLocalGuardrails((prev) => prev.filter((x) => x.id !== gr.id));
                            }}
                            hitSlop={8}
                          >
                            <Ionicons name="close" size={16} color="#64748B" />
                          </Pressable>
                        </View>
                      </View>
                    ) : null}
                    {items.map((item, itemIdx) => {
                      const isSwapped = item.status === 'swapped' && item.swapApplied;
                      const name = isSwapped && item.swapOptionName ? item.swapOptionName : item.name;
                      const price = isSwapped && item.swapOptionPrice ? item.swapOptionPrice : item.price;
                      const sourceInfo = getSourceInfo(item, voiceNotes);
                      const isMed = item.category === 'Medicine';
                      const itemMemberTarget = item.forMemberName || 'Everyone';
                      const itemCareFit = evaluateItemCareFit(name, item.category, {
                        ...activeCartCareCtx,
                        targetName: itemMemberTarget,
                      });
                      const packHint = isMed
                        ? analyzePackSizeValue(name, item.packLabel, price, item.priceVerified)
                        : null;
                      const legacyGeneric = isMed ? findGenericAlt(name) : undefined;
                      const packDisplay =
                        item.packLabel && !/^\d+$/.test(item.packLabel.trim())
                          ? item.packLabel.trim()
                          : null;
                      const isLastItem = itemIdx === items.length - 1;
                      return (
                        <View
                          key={item.id}
                          style={[styles.modernItemRow, isLastItem && { borderBottomWidth: 0, paddingBottom: 2 }]}
                        >
                          {/* Row 1: Crisp Item Title + Clean Price */}
                          <Pressable onPress={() => setSelectedProduct(item)} style={styles.modernItemTop}>
                            <Text style={[styles.modernItemName, { flex: 1, paddingRight: 12 }]} numberOfLines={2}>
                              {name}
                            </Text>
                            <View style={{ alignItems: 'flex-end' }}>
                              {item.priceVerified === false || price <= 0 ? (
                                <Text style={styles.modernPendingPrice}>Pending</Text>
                              ) : (
                                <>
                                  <Text style={styles.modernPriceText}>
                                    ₹{(price * item.qty).toLocaleString('en-IN')}
                                  </Text>
                                  {item.mrp > price ? (
                                    <Text style={styles.modernStruckPrice}>
                                      ₹{(item.mrp * item.qty).toLocaleString('en-IN')}
                                    </Text>
                                  ) : null}
                                </>
                              )}
                            </View>
                          </Pressable>

                          {/* Row 2: Single Combined Member/Pack + Stepper + Trash Row */}
                          <View style={styles.modernControlRow}>
                            <View style={{ flex: 1, paddingRight: 8, gap: 3 }}>
                              <Text style={styles.itemMetaLine} numberOfLines={1}>
                                <Text style={styles.itemMemberStrong}>{itemMemberTarget}</Text>
                                {packDisplay ? ` · ${packDisplay}` : ''}
                              </Text>
                              {sourceInfo.kind === 'voice' && sourceInfo.note ? (
                                <Pressable
                                  onPress={() => setViewingNoteId(sourceInfo.note!.id)}
                                  style={({ pressed }) => [styles.modernSourceLink, pressed && { opacity: 0.7 }]}
                                  hitSlop={6}
                                >
                                  <Ionicons
                                    name={sourceInfo.note.messageType === 'text' ? 'chatbubble-ellipses-outline' : 'mic-outline'}
                                    size={11}
                                    color="#0F766E"
                                  />
                                  <Text style={styles.modernSourceLinkText}>
                                    {sourceInfo.note.sender}&apos;s note
                                  </Text>
                                </Pressable>
                              ) : null}
                            </View>

                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <View style={styles.modernStepper}>
                                <Pressable
                                  onPress={() => updateBasketQty(item.id, -1)}
                                  disabled={item.qty <= 1}
                                  style={({ pressed }) => [
                                    styles.modernStepperBtn,
                                    item.qty <= 1 && { opacity: 0.35 },
                                    pressed && item.qty > 1 && { opacity: 0.6 },
                                  ]}
                                  accessibilityRole="button"
                                  accessibilityLabel="Decrease quantity"
                                >
                                  <Ionicons name="remove" size={14} color="#0F172A" />
                                </Pressable>
                                <Text style={styles.modernStepperVal}>{item.qty}</Text>
                                <Pressable
                                  onPress={() => updateBasketQty(item.id, 1)}
                                  style={({ pressed }) => [styles.modernStepperBtn, pressed && { opacity: 0.6 }]}
                                  accessibilityRole="button"
                                  accessibilityLabel="Increase quantity"
                                >
                                  <Ionicons name="add" size={15} color="#0F766E" />
                                </Pressable>
                              </View>

                              <Pressable
                                onPress={() => {
                                  Alert.alert(
                                    `Remove ${item.name}?`,
                                    'This removes the item from your active cart.',
                                    [
                                      { text: 'Cancel', style: 'cancel' },
                                      {
                                        text: 'Remove',
                                        style: 'destructive',
                                        onPress: () => removeBasketItem(item.id),
                                      },
                                    ]
                                  );
                                }}
                                style={({ pressed }) => [styles.modernGhostDelete, pressed && { opacity: 0.6 }]}
                                hitSlop={8}
                                accessibilityRole="button"
                                accessibilityLabel={`Remove ${item.name}`}
                              >
                                <Ionicons name="trash-outline" size={15} color="#94A3B8" />
                              </Pressable>
                            </View>
                          </View>

                          {/* Dedicated Swap + Compare Strip (when explicit basket swap exists) */}
                          {item.swapOptionName ? (
                            <View style={styles.swapStrip}>
                              <Pressable
                                onPress={() => toggleBasketSwap(item.id)}
                                style={[styles.swapPill, { marginTop: 0, flex: 1 }, isSwapped && styles.swapPillApplied]}
                              >
                                <Ionicons
                                  name={isSwapped ? 'checkmark-circle' : 'swap-horizontal'}
                                  size={14}
                                  color={isSwapped ? '#047857' : '#92400E'}
                                />
                                <Text
                                  numberOfLines={1}
                                  style={[styles.swapLink, { flex: 1 }, isSwapped && { color: '#047857' }]}
                                >
                                  {isSwapped
                                    ? 'Swapped ✓ (tap to undo)'
                                    : `Swap → ${item.swapOptionName} (₹${item.swapOptionPrice})`}
                                </Text>
                              </Pressable>
                              <Pressable
                                onPress={() => setSwapCompareItem(item)}
                                style={styles.compareSwapBtn}
                              >
                                <Ionicons name="git-compare-outline" size={13} color="#0F766E" />
                                <Text style={styles.compareSwapBtnText}>Compare</Text>
                              </Pressable>
                            </View>
                          ) : null}

                          {item.swappedFrom ? (
                            <View style={styles.swappedUndoRow}>
                              <Ionicons name="swap-horizontal" size={13} color="#64748B" />
                              <Text style={styles.swappedUndoLabel} numberOfLines={1}>
                                Replaced <Text style={{ fontWeight: '700', color: '#334155' }}>{item.swappedFrom.name}</Text>
                              </Text>
                              <Pressable
                                onPress={() => {
                                  const prevName = item.swappedFrom?.name;
                                  undoCareSwapOnCartItem(item.id);
                                  showToast(`Restored ${prevName || 'original item'}`, 'info');
                                }}
                                style={({ pressed }) => [styles.undoSwapPill, pressed && { opacity: 0.72 }]}
                                hitSlop={6}
                              >
                                <Ionicons name="arrow-undo-outline" size={12} color="#334155" />
                                <Text style={styles.undoSwapPillText}>Undo</Text>
                              </Pressable>
                            </View>
                          ) : null}

                          {/* Slim 1-Line Plain-English Whisper Pill (ONLY when actionable or lab-matched) */}
                          {(() => {
                            const roseBadge = itemCareFit.badges.find((b) => b.tone === 'rose');
                            const amberBadge = itemCareFit.badges.find((b) => b.tone === 'amber');
                            const skyBadge = itemCareFit.badges.find((b) => b.tone === 'sky');
                            const nonGenericGoodBadge = itemCareFit.badges.find(
                              (b) => b.tone === 'emerald' && !b.label.startsWith('Save ~₹')
                            );
                            const swap =
                              itemCareFit.swapSuggestion &&
                              !(itemCareFit.swapSuggestion.kind === 'health_swap' && item.swapOptionName)
                                ? itemCareFit.swapSuggestion
                                : undefined;
                            const activeGeneric =
                              (isMed && legacyGeneric) ||
                              (swap?.kind === 'exact_salt_doctor' ? swap.genericAlt : undefined);
                            const healthSwap =
                              swap && swap.kind !== 'exact_salt_doctor' ? swap : undefined;

                            type WhisperConfig = {
                              bg: string;
                              icon: keyof typeof Ionicons.glyphMap;
                              iconColor: string;
                              text: string;
                              textColor: string;
                              actionLabel: string;
                              actionColor: string;
                              onPress: () => void;
                            };

                            let whisper: WhisperConfig | null = null;

                            if (roseBadge) {
                              whisper = {
                                bg: '#FFF1F2',
                                icon: 'alert-circle',
                                iconColor: '#E11D48',
                                text: roseBadge.label,
                                textColor: '#9F1239',
                                actionLabel: healthSwap ? 'Swap' : 'Review',
                                actionColor: '#BE123C',
                                onPress: () =>
                                  healthSwap
                                    ? setHealthSwapSheet({ source: 'cart', cartItemId: item.id, currentName: name, swap: healthSwap })
                                    : setSelectedProduct(item),
                              };
                            } else if (amberBadge) {
                              whisper = {
                                bg: '#FFFBEB',
                                icon: 'warning',
                                iconColor: '#D97706',
                                text: amberBadge.label,
                                textColor: '#92400E',
                                actionLabel: healthSwap ? 'Swap' : 'Review',
                                actionColor: '#B45309',
                                onPress: () =>
                                  healthSwap
                                    ? setHealthSwapSheet({ source: 'cart', cartItemId: item.id, currentName: name, swap: healthSwap })
                                    : setSelectedProduct(item),
                              };
                            } else if (skyBadge) {
                              whisper = {
                                bg: '#F0F9FF',
                                icon: 'time',
                                iconColor: '#0284C7',
                                text: skyBadge.label,
                                textColor: '#075985',
                                actionLabel: 'Why?',
                                actionColor: '#0369A1',
                                onPress: () => setSelectedProduct(item),
                              };
                            } else if (healthSwap) {
                              whisper = {
                                bg: '#F0FDFA',
                                icon: 'swap-horizontal',
                                iconColor: '#0F766E',
                                text: `Try ${healthSwap.targetName} instead`,
                                textColor: '#115E59',
                                actionLabel: 'Swap',
                                actionColor: '#0F766E',
                                onPress: () =>
                                  setHealthSwapSheet({
                                    source: 'cart',
                                    cartItemId: item.id,
                                    currentName: name,
                                    swap: healthSwap,
                                  }),
                              };
                            } else if (nonGenericGoodBadge) {
                              whisper = {
                                bg: '#ECFDF5',
                                icon: 'leaf',
                                iconColor: '#059669',
                                text:
                                  itemMemberTarget !== 'Everyone'
                                    ? `${nonGenericGoodBadge.label} · ${itemMemberTarget}`
                                    : nonGenericGoodBadge.label,
                                textColor: '#065F46',
                                actionLabel: 'Why?',
                                actionColor: '#047857',
                                onPress: () => setSelectedProduct(item),
                              };
                            } else if (activeGeneric) {
                              whisper = {
                                bg: '#ECFDF5',
                                icon: 'sparkles',
                                iconColor: '#059669',
                                text: `Same salt saves ₹${activeGeneric.savingsInr}/mo`,
                                textColor: '#065F46',
                                actionLabel: 'Ask doctor',
                                actionColor: '#047857',
                                onPress: () => setSelectedGeneric(activeGeneric),
                              };
                            } else if (packHint) {
                              whisper = {
                                bg: '#F8FAFC',
                                icon: 'layers-outline',
                                iconColor: '#0F766E',
                                text: `${packHint.recommendedPackLabel} saves ~${packHint.estimatedMonthlySavingsPct}%`,
                                textColor: '#334155',
                                actionLabel: 'Tip',
                                actionColor: '#0F766E',
                                onPress: () => setInsightsSheetTab('split'),
                              };
                            }

                            if (!whisper) return null;
                            return (
                              <Pressable
                                onPress={whisper.onPress}
                                style={({ pressed }) => [
                                  styles.whisperPill,
                                  { backgroundColor: whisper!.bg },
                                  pressed && { opacity: 0.78 },
                                ]}
                              >
                                <Ionicons name={whisper.icon} size={14} color={whisper.iconColor} />
                                <Text
                                  style={[styles.whisperPillText, { color: whisper.textColor }]}
                                  numberOfLines={1}
                                >
                                  {whisper.text}
                                </Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                                  <Text style={[styles.whisperPillAction, { color: whisper.actionColor }]}>
                                    {whisper.actionLabel}
                                  </Text>
                                  <Ionicons name="chevron-forward" size={12} color={whisper.actionColor} />
                                </View>
                              </Pressable>
                            );
                          })()}
                        </View>
                      );
                    })}
                  </View>
                );
              })
            )}

            {/* Other Coordinators' Active Carts (Read-Only so private store checkouts never mix!) */}
            {otherCoordinatorsCarts.length > 0 ? (
              <View style={{ gap: 10 }}>
                <Text style={[styles.sectionMiniLabel, { marginLeft: 2 }]}>
                  IN OTHER COORDINATORS&apos; CARTS ({otherCoordinatorsCarts.reduce((s, g) => s + g.items.length, 0)})
                </Text>
                {otherCoordinatorsCarts.map((grp) => (
                  <Card
                    key={grp.ownerId}
                    style={[
                      styles.storeCard,
                      {
                        borderWidth: 1,
                        borderColor: '#BAE6FD',
                        backgroundColor: '#F8FBFF',
                        gap: 8,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <AttributionChip
                        name={grp.ownerName}
                        suffix="is ordering"
                        tone={resolveAttributionTone(coordinators, grp.ownerName, grp.ownerId)}
                      />
                      <Pressable
                        onPress={() => {
                          const moved = moveCartItemsToMe(grp.items.map((i) => i.id));
                          showToast(`Moved ${moved} item(s) to your cart`, 'info');
                        }}
                        style={{ paddingHorizontal: 10, paddingVertical: 4.5, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#BAE6FD' }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#0369A1' }}>
                          Move to my cart
                        </Text>
                      </Pressable>
                    </View>
                    <Text style={{ fontSize: 11.5, color: '#475569' }}>
                      {grp.items.length} item{grp.items.length === 1 ? '' : 's'} on {grp.ownerName}&apos;s private store account ({grp.stores.join(' · ')}) — won&apos;t mix with your checkout.
                    </Text>
                    <View style={{ gap: 5, paddingTop: 2 }}>
                      {grp.items.map((it) => (
                        <View
                          key={it.id}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingVertical: 5,
                            borderTopWidth: 1,
                            borderTopColor: '#E0F2FE',
                          }}
                        >
                          <Text style={{ fontSize: 12.5, fontWeight: '600', color: COLORS.textPrimary, flex: 1, paddingRight: 8 }} numberOfLines={1}>
                            {it.shortLabel} × {it.qty}
                          </Text>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#0369A1' }}>
                            {STORE_META[it.store]?.name || it.store}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </Card>
                ))}
              </View>
            ) : null}

            {/* Skipped by Care Rules Section */}
            {skippedItems.length > 0 ? (
              <Card style={[styles.storeCard, { borderWidth: 1, borderColor: '#FDE68A', backgroundColor: '#FFFBEB' }]}>
                <Text style={styles.storeTitle}>Skipped by Care Rules ({skippedItems.length})</Text>
                {skippedItems.map((item) => (
                  <View key={item.id} style={styles.reqRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemName}>{item.name}</Text>
                      <Text style={styles.itemMeta}>{item.conflictMessage || item.whySuggested}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {item.swapOptionName ? (
                        <Pressable onPress={() => toggleBasketSwap(item.id)} style={styles.buildBtn}>
                          <Text style={styles.buildBtnText}>Use Swap</Text>
                        </Pressable>
                      ) : null}
                      <Pressable onPress={() => restoreSkippedItem(item.id)} style={styles.secondaryPill}>
                        <Text style={styles.secondaryPillText}>Restore</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </Card>
            ) : null}
          </View>
        ) : null}

        {/* TAB 2: Voice Notes (Active on Top + Previous 3 + History Toggle) */}
        {tab === 'requests' ? (
          <View style={{ gap: 10 }}>
            {__DEV__ ? (
              <Pressable
                onPress={() => {
                  void syncVoiceNotesFromBackend().then((count) => {
                    showToast(
                      count > 0
                        ? `Synced ${count} voice note${count === 1 ? '' : 's'} from backend`
                        : 'No pending notes on backend',
                      'info'
                    );
                  });
                }}
                style={styles.simulateBar}
              >
                <Ionicons name="refresh-outline" size={16} color="#0F766E" />
                <Text style={styles.simulateBarText}>Sync WhatsApp Notes from Backend</Text>
              </Pressable>
            ) : null}

            {/* Active (Unparsed) Voice Notes on Top */}
            {pendingNotes.length > 0 ? (
              <Card style={[styles.storeCard, { borderWidth: 1, borderColor: '#99F6E4' }]}>
                <Text style={styles.sectionMiniLabel}>ACTIVE VOICE NOTES ({pendingNotes.length})</Text>
                {(() => {
                  const isClaimedByOther = (note: (typeof pendingNotes)[number]) => {
                    const who = note.handledBy?.trim() || '';
                    if (!who) return false;
                    if (note.claimedByCoordinatorId && activeCoordinator?.id) {
                      return note.claimedByCoordinatorId !== activeCoordinator.id;
                    }
                    return who.toLowerCase() !== (activeCoordinator?.name || childName || '').trim().toLowerCase();
                  };
                  const orderedPending = [...pendingNotes].sort(
                    (a, b) => Number(isClaimedByOther(a)) - Number(isClaimedByOther(b))
                  );
                  return orderedPending.map((note) => {
                    const otherHandling = isClaimedByOther(note);
                    const currentHandler = note.handledBy?.trim() || '';
                    const selfLabel = activeCoordinator?.name?.trim() || childName?.trim() || 'You';
                    const selfHandling = Boolean(currentHandler) && !otherHandling;
                    const assignMenuOpen = assignMenuNoteId === note.id;
                    const otherCoordinators = coordinators.filter((c) => c.id !== activeCoordinator?.id);
                    const fallbackSiblings = familyMembers
                      .filter((m) => m.relationTag === 'Sibling' || m.relationTag === 'Spouse')
                      .map((m) => ({ label: m.callName, value: m.callName, coordinatorId: null as string | null }));
                    const assignOptions =
                      otherCoordinators.length > 0
                        ? otherCoordinators.map((c) => ({ label: c.name, value: c.name, coordinatorId: c.id }))
                        : fallbackSiblings;
                    const shareClaimText = () => {
                      const itemsList = note.items.map((i) => i.spokenPhrase).join(', ');
                      const who = currentHandler || selfLabel;
                      return `${who} is handling ${note.sender}'s request (${itemsList}) via ${APP_CONFIG.appName} — no need for anyone else to order!`;
                    };
                    return (
                  <View
                    key={note.id}
                    style={[
                      styles.voiceCard,
                      otherHandling && {
                        borderWidth: 1,
                        borderColor: '#BAE6FD',
                        backgroundColor: '#F8FBFF',
                      },
                      selfHandling && {
                        borderWidth: 1,
                        borderColor: '#99F6E4',
                        backgroundColor: '#F7FEFC',
                      },
                    ]}
                  >
                    <View style={styles.reqHeader}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={styles.itemName}>
                            {note.sender} · {note.messageType === 'text' ? 'WhatsApp Text' : note.duration} · {note.receivedAt}
                          </Text>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 3,
                              paddingHorizontal: 7,
                              paddingVertical: 2,
                              borderRadius: 999,
                              backgroundColor: note.messageType === 'text' ? '#DBEAFE' : '#CCFBF1',
                            }}
                          >
                            <Ionicons
                              name={note.messageType === 'text' ? 'chatbubble-ellipses' : 'mic'}
                              size={10}
                              color={note.messageType === 'text' ? '#1D4ED8' : '#0F766E'}
                            />
                            <Text
                              style={{
                                fontSize: 10,
                                fontWeight: '800',
                                color: note.messageType === 'text' ? '#1D4ED8' : '#0F766E',
                              }}
                            >
                              {note.messageType === 'text' ? 'TEXT' : 'VOICE'}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.itemMeta}>“{note.transcript}”</Text>
                      </View>
                      <Pressable
                        onPress={() => {
                          // Route Voice Notes strictly through real catalog search -> Live Agent!
                          const notePin = getPinForTarget(note.sender);
                          setOnDemandFor(note.sender);
                          setSelectedPin(notePin);
                          setPinOverridden(false);
                          setOnDemandText(note.transcript);
                          setActiveSourceNoteId(note.id);
                          setSwappedOrigins({});
                          setSearchError(null);
                          setEditingListInput(false);
                          setPinPickerOpen(false);
                          setSelectedGeneric(null);
                          setOnDemandOpen(true);
                          void handleRunPlatformSearch(note.transcript, notePin, note.id);
                        }}
                        style={[
                          styles.buildBtn,
                          otherHandling && {
                            backgroundColor: '#FFFFFF',
                            borderWidth: 1,
                            borderColor: '#BAE6FD',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.buildBtnText,
                            otherHandling && { color: '#0369A1' },
                          ]}
                        >
                          {otherHandling ? 'View list' : 'Check Live'}
                        </Text>
                      </Pressable>
                    </View>
                    <View style={styles.chipRow}>
                      {note.items.map((item) => (
                        <View key={item.id} style={styles.detectedChip}>
                          <Text style={styles.detectedChipText}>{item.spokenPhrase}</Text>
                        </View>
                      ))}
                    </View>
                    {/* Clean, calm ownership strip — 1 clear state at a time */}
                    <View style={{ marginTop: 8, paddingTop: 9, borderTopWidth: 1, borderTopColor: otherHandling ? '#E0F2FE' : '#F1F5F9', gap: 8 }}>
                      {!currentHandler ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <Pressable
                            onPress={() => {
                              claimVoiceNote(note.id, selfLabel, activeCoordinator?.id ?? null);
                              setAssignMenuNoteId(null);
                              showToast(`You're now handling ${note.sender}'s request`, 'success');
                            }}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 5,
                              paddingHorizontal: 12,
                              paddingVertical: 6.5,
                              borderRadius: 999,
                              backgroundColor: '#0F766E',
                            }}
                          >
                            <Ionicons name="hand-left-outline" size={13} color="#FFFFFF" />
                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF' }}>
                              I&apos;ll handle this
                            </Text>
                          </Pressable>
                          {assignOptions.length > 0 ? (
                            <Pressable
                              onPress={() => setAssignMenuNoteId(assignMenuOpen ? null : note.id)}
                              hitSlop={8}
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 5 }}
                            >
                              <Text style={{ fontSize: 12, fontWeight: '700', color: '#475569' }}>
                                Assign
                              </Text>
                              <Ionicons
                                name={assignMenuOpen ? 'chevron-up' : 'chevron-down'}
                                size={13}
                                color="#475569"
                              />
                            </Pressable>
                          ) : null}
                        </View>
                      ) : selfHandling ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                          <AttributionChip
                            name={currentHandler}
                            suffix="is handling"
                            tone={resolveAttributionTone(
                              coordinators,
                              currentHandler,
                              note.claimedByCoordinatorId
                            )}
                          />
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <Pressable
                              onPress={() => {
                                const msg = shareClaimText();
                                void Clipboard.setStringAsync(msg).catch(() => undefined);
                                Linking.openURL(`https://wa.me/?text=${encodeURIComponent(msg)}`).catch(() => {
                                  showToast('Copied update — paste in WhatsApp', 'info');
                                });
                              }}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                                paddingHorizontal: 10,
                                paddingVertical: 5,
                                borderRadius: 999,
                                backgroundColor: '#16A34A',
                              }}
                            >
                              <Ionicons name="logo-whatsapp" size={12} color="#FFFFFF" />
                              <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF' }}>Tell Family</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                claimVoiceNote(note.id, null, null);
                                showToast('Unassigned — open for anyone', 'info');
                              }}
                              hitSlop={8}
                            >
                              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#64748B' }}>
                                Release
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                          <AttributionChip
                            name={currentHandler}
                            suffix="is handling this"
                            tone={resolveAttributionTone(
                              coordinators,
                              currentHandler,
                              note.claimedByCoordinatorId
                            )}
                          />
                          <Pressable
                            onPress={() => {
                              claimVoiceNote(note.id, selfLabel, activeCoordinator?.id ?? null);
                              showToast(`Switched to you — ${currentHandler}'s name removed`, 'info');
                            }}
                            hitSlop={8}
                            style={{ paddingHorizontal: 9, paddingVertical: 4.5, borderRadius: 999, borderWidth: 1, borderColor: '#BAE6FD', backgroundColor: '#FFFFFF' }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#0369A1' }}>
                              Switch to me
                            </Text>
                          </Pressable>
                        </View>
                      )}

                      {!currentHandler && assignMenuOpen && assignOptions.length > 0 ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 2 }}>
                          {assignOptions.map((opt) => (
                            <Pressable
                              key={opt.value}
                              onPress={() => {
                                claimVoiceNote(note.id, opt.value, opt.coordinatorId);
                                setAssignMenuNoteId(null);
                                showToast(`Assigned to ${opt.value}`, 'success');
                              }}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 5,
                                paddingHorizontal: 10,
                                paddingVertical: 5,
                                borderRadius: 999,
                                borderWidth: 1,
                                borderColor: '#CBD5E1',
                                backgroundColor: '#FFFFFF',
                              }}
                            >
                              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#334155' }}>
                                Assign to {opt.label}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  </View>
                    );
                  });
                })()}
              </Card>
            ) : (
              <Card style={styles.storeCard}>
                <Text style={styles.emptySub}>All incoming voice notes are handled ✓</Text>
              </Card>
            )}

            {/* Previous 3 Handled Notes + Full History Toggle */}
            {handledNotes.length > 0 ? (
              <Card style={styles.storeCard}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.sectionMiniLabel}>
                    PREVIOUS NOTES ({visibleHandledNotes.length} of {handledNotes.length})
                  </Text>
                  {handledNotes.length > 3 ? (
                    <Pressable onPress={() => setShowAllVoiceHistory((v) => !v)}>
                      <Text style={styles.swapLink}>
                        {showAllVoiceHistory ? 'Show less' : 'See all history'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                {visibleHandledNotes.map((note) => (
                  <View key={note.id} style={styles.voiceCard}>
                    <View style={styles.reqHeader}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={styles.itemName}>
                            {note.sender} · {note.messageType === 'text' ? 'WhatsApp Text' : note.duration} · {note.receivedAt}
                          </Text>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 3,
                              paddingHorizontal: 7,
                              paddingVertical: 2,
                              borderRadius: 999,
                              backgroundColor: note.messageType === 'text' ? '#DBEAFE' : '#CCFBF1',
                            }}
                          >
                            <Ionicons
                              name={note.messageType === 'text' ? 'chatbubble-ellipses' : 'mic'}
                              size={10}
                              color={note.messageType === 'text' ? '#1D4ED8' : '#0F766E'}
                            />
                            <Text
                              style={{
                                fontSize: 10,
                                fontWeight: '800',
                                color: note.messageType === 'text' ? '#1D4ED8' : '#0F766E',
                              }}
                            >
                              {note.messageType === 'text' ? 'TEXT' : 'VOICE'}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.itemMeta}>“{note.transcript}”</Text>
                      </View>
                      <Pressable onPress={() => setTab('active')} style={styles.handledBadge}>
                        <Text style={styles.handledBadgeText}>Added ✓</Text>
                      </Pressable>
                    </View>
                    <View style={styles.chipRow}>
                      {note.items.map((item) => (
                        <View key={item.id} style={styles.detectedChip}>
                          <Text style={styles.detectedChipText}>{item.spokenPhrase}</Text>
                        </View>
                      ))}
                      {note.handledBy ? (
                        <AttributionChip
                          compact
                          prefix="Handled by"
                          name={note.handledBy}
                          tone={resolveAttributionTone(
                            coordinators,
                            note.handledBy,
                            note.claimedByCoordinatorId
                          )}
                        />
                      ) : null}
                    </View>
                  </View>
                ))}
              </Card>
            ) : null}
          </View>
        ) : null}

        {/* TAB 3: Past Orders */}
        {tab === 'history' ? (
          <View style={{ gap: 12 }}>
            {(() => {
              const paidBillsAsSpend = bills
                .filter((b) => b.status === 'paid' && (b.lastPaidAmountInr ?? b.currentAmountInr ?? 0) > 0)
                .map((b) => ({
                  total: b.lastPaidAmountInr ?? b.currentAmountInr ?? 0,
                  monthKey: b.paidMonthKey || 'Dec',
                  handledBy: b.paidByName || b.claimedByName || null,
                  placedByCoordinatorId: b.paidByCoordinatorId || b.claimedByCoordinatorId || null,
                  placedByName: b.paidByName || b.claimedByName || null,
                }));
              const combinedSpendItems = [...orderHistory, ...paidBillsAsSpend];
              if (combinedSpendItems.length === 0) return null;
              const availableMonths = getAvailableOrderMonths(combinedSpendItems);
              const activeMonth =
                selectedSpendMonth && availableMonths.includes(selectedSpendMonth)
                  ? selectedSpendMonth
                  : availableMonths[0] || null;
              const summary = summarizeMonthlyCareSpend(
                combinedSpendItems,
                activeMonth,
                activeCoordinator?.name || childName || 'You',
                coordinators,
                monthlyCareBudgetInr
              );
              const shareSpendSummary = () => {
                const text = formatMonthlyCareSpendWhatsApp(summary, APP_CONFIG.appName);
                void Clipboard.setStringAsync(text).catch(() => undefined);
                Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`).catch(() => {
                  showToast('Copied summary — paste in WhatsApp', 'info');
                });
              };
              return (
                <Card style={[styles.storeCard, { backgroundColor: '#F0FDFA', borderColor: '#99F6E4', borderWidth: 1, gap: 10 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#0F766E', letterSpacing: 0.4 }}>
                        MONTHLY CARE SPEND{activeMonth ? ` · ${activeMonth.toUpperCase()}` : ''}
                      </Text>
                      <Text style={{ fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginTop: 1 }}>
                        ₹{summary.totalSpend}
                        {summary.householdBudgetInr ? (
                          <Text style={{ fontSize: 12.5, fontWeight: '600', color: '#64748B' }}>
                            {` of ₹${summary.householdBudgetInr}`}
                          </Text>
                        ) : null}
                        {` across ${summary.totalOrders} order${summary.totalOrders === 1 ? '' : 's'}`}
                      </Text>
                    </View>
                    <Pressable
                      onPress={shareSpendSummary}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor: '#16A34A',
                      }}
                    >
                      <Ionicons name="logo-whatsapp" size={13} color="#FFFFFF" />
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF' }}>Share Summary</Text>
                    </Pressable>
                  </View>

                  {availableMonths.length > 1 ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {availableMonths.map((mk) => {
                        const isSelected = mk === activeMonth;
                        return (
                          <Pressable
                            key={mk}
                            onPress={() => setSelectedSpendMonth(mk)}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 3,
                              borderRadius: 999,
                              backgroundColor: isSelected ? '#0F766E' : '#FFFFFF',
                              borderWidth: 1,
                              borderColor: isSelected ? '#0F766E' : '#99F6E4',
                            }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '700', color: isSelected ? '#FFFFFF' : '#0F766E' }}>
                              {mk}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}

                  {summary.householdBudgetInr ? (
                    <View style={{ gap: 4 }}>
                      <View style={{ height: 6, borderRadius: 999, backgroundColor: '#CCFBF1', overflow: 'hidden' }}>
                        <View
                          style={{
                            width: `${Math.min(100, Math.round((summary.totalSpend / summary.householdBudgetInr) * 100))}%`,
                            height: '100%',
                            borderRadius: 999,
                            backgroundColor:
                              summary.totalSpend > summary.householdBudgetInr ? '#F59E0B' : '#0F766E',
                          }}
                        />
                      </View>
                      <Text style={{ fontSize: 10.5, fontWeight: '600', color: summary.totalSpend > summary.householdBudgetInr ? '#92400E' : '#0F766E' }}>
                        {Math.round((summary.totalSpend / summary.householdBudgetInr) * 100)}% of monthly care budget
                      </Text>
                    </View>
                  ) : null}

                  <View style={{ gap: 7 }}>
                    {summary.contributors.map((c) => (
                      <View
                        key={c.key}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 8,
                          borderRadius: RADIUS.md,
                          backgroundColor: '#FFFFFF',
                          borderWidth: 1,
                          borderColor: '#CCFBF1',
                          gap: 5,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                            <Text style={{ fontSize: 12.5, fontWeight: '800', color: COLORS.textPrimary }}>
                              {c.name}
                            </Text>
                            {c.plannedSharePct !== null ? (
                              <Text style={{ fontSize: 10.5, fontWeight: '700', color: c.isAutoShare ? '#475569' : '#0F766E' }}>
                                {c.plannedAmountInr !== null
                                  ? `Plan ${c.plannedSharePct}% (₹${c.plannedAmountInr})${c.isAutoShare ? ' · auto' : ''}`
                                  : `Plan ${c.plannedSharePct}% · Actual ${c.sharePct}%${c.isAutoShare ? ' · auto' : ''}`}
                              </Text>
                            ) : null}
                          </View>
                          <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F766E' }}>
                            ₹{c.totalSpend}
                            <Text style={{ fontSize: 10.5, fontWeight: '600', color: '#64748B' }}>
                              {` · ${c.orderCount} order${c.orderCount === 1 ? '' : 's'}`}
                            </Text>
                          </Text>
                        </View>
                        <View style={{ height: 5, borderRadius: 999, backgroundColor: '#E2E8F0', overflow: 'hidden' }}>
                          <View
                            style={{
                              width: `${Math.max(
                                4,
                                c.plannedAmountInr
                                  ? Math.min(100, Math.round((c.totalSpend / c.plannedAmountInr) * 100))
                                  : c.sharePct
                              )}%`,
                              height: '100%',
                              borderRadius: 999,
                              backgroundColor:
                                c.plannedAmountInr && c.totalSpend > c.plannedAmountInr
                                  ? '#F59E0B'
                                  : '#0D9488',
                            }}
                          />
                        </View>
                      </View>
                    ))}
                  </View>
                </Card>
              );
            })()}

            <Card style={styles.storeCard}>
              {orderHistory.length === 0 ? (
                <View style={{ alignItems: 'center', paddingVertical: 18, gap: 6 }}>
                  <Ionicons name="receipt-outline" size={28} color="#94A3B8" />
                  <Text style={styles.emptyTitle}>No placed orders yet</Text>
                  <Text style={styles.emptySub}>
                    Verify live prices and complete a checkout to see real order history &amp; savings here.
                  </Text>
                </View>
              ) : (
                orderHistory.map((ord) => (
                  <View key={ord.id} style={styles.reqRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemName}>{ord.title}</Text>
                      <Text style={styles.itemMeta}>
                        {ord.date} · {ord.stores.join(' · ')} · {ord.itemCount} items
                        {ord.pincode ? ` · PIN ${ord.pincode}` : ''}
                      </Text>
                      {(ord.placedByName || ord.handledBy) ? (
                        <View style={{ marginTop: 5 }}>
                          <AttributionChip
                            compact
                            prefix="Ordered by"
                            name={(ord.placedByName || ord.handledBy || '').trim()}
                            tone={resolveAttributionTone(
                              coordinators,
                              ord.placedByName || ord.handledBy,
                              ord.placedByCoordinatorId
                            )}
                          />
                        </View>
                      ) : null}
                      {ord.externalOrderId ? (
                        <Text style={{ fontSize: 10.5, fontWeight: '600', color: '#0F766E' }}>
                          Ref: {ord.externalOrderId}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text style={styles.itemName}>₹{ord.total}</Text>
                      {ord.saved > 0 ? (
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#059669' }}>
                          Saved ₹{ord.saved}
                        </Text>
                      ) : null}
                      <Pressable
                        onPress={() => {
                          const count = reorderPastOrder(ord.id);
                          setTab('active');
                          showToast(`Added ${count} item(s) back to Active Cart`, 'success');
                        }}
                        style={styles.reorderBtn}
                      >
                        <Text style={styles.reorderBtnText}>Reorder</Text>
                      </Pressable>
                    </View>
                  </View>
                ))
              )}
            </Card>
          </View>
        ) : null}
      </ScrollView>

      {/* Product Detail & AI Confidence Modal */}
      <Modal
        visible={Boolean(selectedProduct)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedProduct(null)}
      >
        {selectedProduct ? (() => {
          const liveItem = cartBasket.find((i) => i.id === selectedProduct.id) || selectedProduct;
          const isSwapped = liveItem.status === 'swapped' && liveItem.swapApplied;
          const displayName = isSwapped && liveItem.swapOptionName ? liveItem.swapOptionName : liveItem.name;
          const displayPrice = isSwapped && liveItem.swapOptionPrice ? liveItem.swapOptionPrice : liveItem.price;
          const meta = STORE_META[liveItem.store];
          const pred = getPredictionDetails(liveItem);
          const contents = getProductContents(liveItem);
          const isMed = liveItem.category === 'Medicine';
          const detailCareFit = evaluateItemCareFit(displayName, liveItem.category, {
            ...activeCartCareCtx,
            targetName: liveItem.forMemberName || 'Everyone',
          });
          const detailPackHint = isMed
            ? analyzePackSizeValue(displayName, liveItem.packLabel, displayPrice, liveItem.priceVerified)
            : null;
          const detailGeneric =
            (isMed ? findGenericAlt(displayName) : undefined) ||
            (detailCareFit.swapSuggestion?.kind === 'exact_salt_doctor'
              ? detailCareFit.swapSuggestion.genericAlt
              : undefined);
          return (
            <View style={styles.modalBackdrop}>
              <View style={styles.modalSheet}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Item Care &amp; Details</Text>
                  <Pressable onPress={() => setSelectedProduct(null)}>
                    <Ionicons name="close-circle" size={26} color="#94A3B8" />
                  </Pressable>
                </View>

                <ScrollView showsVerticalScrollIndicator={false}>
                <View style={[styles.productHero, { backgroundColor: isMed ? '#E6F7F4' : '#FEF3C7' }]}>
                  <View style={[styles.productImageFrame, { borderColor: isMed ? '#99F6E4' : '#FDE68A' }]}>
                    <Ionicons name={isMed ? 'medkit' : 'basket'} size={34} color={isMed ? '#0F766E' : '#D97706'} />
                    <Text style={{ fontSize: 9, fontWeight: '800', color: isMed ? '#0F766E' : '#B45309', marginTop: 2 }}>
                      {isMed ? 'PHARMA' : 'FRESH'}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.productHeroName}>{displayName}</Text>
                    <Text style={styles.itemMeta}>
                      {liveItem.packLabel} · {meta.name} · For {liveItem.forMemberName || 'Everyone'}
                    </Text>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: meta.color, marginTop: 2 }}>
                      {meta.eta}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                      <Text style={{ fontSize: 20, fontWeight: '800', color: COLORS.obsidian }}>₹{displayPrice}</Text>
                      {liveItem.mrp > displayPrice ? <Text style={styles.struck}>₹{liveItem.mrp}</Text> : null}
                      {liveItem.mrp > displayPrice ? (
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#059669' }}>
                          Save ₹{Math.max(0, liveItem.mrp - displayPrice)}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </View>

                {/* Full CareGraph 360 Detail Card inside Item Sheet */}
                {detailCareFit.badges.length > 0 || detailCareFit.whyNote ? (
                  <View style={[styles.confidenceBox, { borderColor: '#A7F3D0', backgroundColor: '#F0FDFA' }]}>
                    <Text style={[styles.sectionMiniLabel, { color: '#0F766E' }]}>
                      {APP_CONFIG.engines.brainName.toUpperCase()} · SAVED RECORD CHECK
                    </Text>
                    {detailCareFit.badges.length > 0 ? (
                      <View style={styles.careBadgeRow}>
                        {detailCareFit.badges.map((b) => {
                          const tone = getCareBadgeStyle(b.tone);
                          return (
                            <View
                              key={`det-${b.label}`}
                              style={[styles.careBadge, { backgroundColor: '#FFFFFF', borderColor: tone.border }]}
                            >
                              <Ionicons name={b.icon} size={11.5} color={tone.fg} />
                              <Text style={[styles.careBadgeText, { color: tone.fg }]}>{b.label}</Text>
                            </View>
                          );
                        })}
                      </View>
                    ) : null}
                    {detailCareFit.whyNote ? (
                      <Text style={{ fontSize: 12.5, color: '#0F172A', lineHeight: 18, fontWeight: '500' }}>
                        {detailCareFit.whyNote}
                      </Text>
                    ) : null}
                    <Text style={{ fontSize: 10.5, color: '#64748B', lineHeight: 14 }}>
                      {INFORMATION_ONLY_DISCLAIMER}
                    </Text>
                  </View>
                ) : null}

                {detailPackHint ? (
                  <View style={[styles.confidenceBox, { backgroundColor: '#F8FAFC' }]}>
                    <Text style={[styles.sectionMiniLabel, { color: '#0F766E' }]}>
                      {APP_CONFIG.engines.costName.toUpperCase()} · PACK VALUE TIP
                    </Text>
                    <Text style={{ fontSize: 12.5, color: '#0F172A', fontWeight: '600', lineHeight: 18 }}>
                      Switching to {detailPackHint.recommendedPackLabel} typically saves ~{detailPackHint.estimatedMonthlySavingsPct}% per tablet on regular refills.
                    </Text>
                  </View>
                ) : null}

                {detailGeneric ? (
                  <Pressable
                    onPress={() => {
                      setSelectedProduct(null);
                      setTimeout(() => setSelectedGeneric(detailGeneric), 260);
                    }}
                    style={[styles.editorialDoctorStrip, { marginBottom: 10 }]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.editorialDoctorKicker}>
                        {APP_CONFIG.engines.pillName.toUpperCase()} · EXACT-SALT REFERENCE
                      </Text>
                      <Text style={styles.editorialDoctorTitle}>
                        Save ~₹{detailGeneric.savingsInr}/mo on {detailGeneric.saltComposition}
                      </Text>
                    </View>
                    <View style={styles.askDoctorOutlineBtn}>
                      <Text style={styles.askDoctorOutlineText}>Ask Doctor</Text>
                    </View>
                  </Pressable>
                ) : null}

                {detailCareFit.swapSuggestion && detailCareFit.swapSuggestion.kind !== 'exact_salt_doctor' ? (
                  <Pressable
                    onPress={() => {
                      const sw = detailCareFit.swapSuggestion!;
                      setSelectedProduct(null);
                      setTimeout(
                        () => setHealthSwapSheet({ source: 'cart', cartItemId: liveItem.id, currentName: displayName, swap: sw }),
                        260
                      );
                    }}
                    style={[styles.primaryCta, { marginBottom: 10 }]}
                  >
                    <Text style={styles.primaryCtaText}>
                      Review Preference Swap → {detailCareFit.swapSuggestion.targetName}
                    </Text>
                  </Pressable>
                ) : null}

                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                  <View style={styles.detailChip}>
                    <Text style={styles.detailChipLabel}>Category</Text>
                    <Text style={styles.detailChipVal}>{liveItem.category}</Text>
                  </View>
                  <View style={styles.detailChip}>
                    <Text style={styles.detailChipLabel}>Search Mode</Text>
                    <Text style={styles.detailChipVal}>{pred.searchMode}</Text>
                  </View>
                </View>

                <View style={styles.confidenceBox}>
                  <Text style={styles.sectionMiniLabel}>ITEM CONTENTS &amp; DETAILS (GATHERED)</Text>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.obsidian }}>
                    {contents.summary}
                  </Text>
                  <View style={{ gap: 4, marginTop: 2 }}>
                    {contents.highlights.map((h) => (
                      <Text key={h} style={{ fontSize: 12, color: '#475569' }}>
                        • {h}
                      </Text>
                    ))}
                  </View>
                </View>

                <View style={styles.confidenceBox}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={styles.sectionMiniLabel}>PLATFORM MATCH CONFIDENCE</Text>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: '#047857' }}>
                      {pred.confidence}% match
                    </Text>
                  </View>
                  <View style={styles.confTrack}>
                    <View style={{ width: `${pred.confidence}%`, height: '100%', borderRadius: 999, backgroundColor: '#10B981' }} />
                  </View>
                  <View style={{ gap: 6, marginTop: 4 }}>
                    {pred.steps.map((st) => (
                      <View key={st.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="checkmark-circle" size={14} color="#10B981" />
                        <Text style={{ fontSize: 12, color: '#334155', flex: 1 }}>
                          <Text style={{ fontWeight: '700', color: COLORS.obsidian }}>{st.label}: </Text>
                          {st.detail}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>

                {liveItem.swapOptionName ? (
                  <Pressable
                    onPress={() => toggleBasketSwap(liveItem.id)}
                    style={[styles.primaryCta, isSwapped && { backgroundColor: '#475569' }]}
                  >
                    <Text style={styles.primaryCtaText}>
                      {isSwapped ? 'Undo Smart Swap' : `Swap to ${liveItem.swapOptionName} (₹${liveItem.swapOptionPrice})`}
                    </Text>
                  </Pressable>
                ) : null}
                </ScrollView>
              </View>
            </View>
          );
        })() : null}
      </Modal>

      {/* Unified Consumer "Cart Check & Savings" Drawer (Health Notes · Store Split · Same-Salt Rx) */}
      <Modal
        visible={insightsSheetTab !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setInsightsSheetTab(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={{ flex: 0.14 }} onPress={() => setInsightsSheetTab(null)} />
          <View style={[styles.modalSheet, { maxHeight: '86%' }]}>
            <View style={styles.sheetDragHandle} />
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={styles.sheetHeaderOrb}>
                  <Ionicons
                    name={
                      insightsSheetTab === 'split'
                        ? 'git-branch-outline'
                        : insightsSheetTab === 'generics'
                        ? 'sparkles-outline'
                        : 'shield-checkmark-outline'
                    }
                    size={19}
                    color="#0F766E"
                  />
                </View>
                <View>
                  <Text style={styles.modalTitle}>Cart Check &amp; Savings</Text>
                  <Text style={{ fontSize: 12, color: '#64748B', marginTop: 1 }}>
                    {insightsSheetTab === 'split'
                      ? 'Total cost across stores including delivery'
                      : insightsSheetTab === 'generics'
                      ? 'Same-salt monthly refill savings (ask doctor)'
                      : 'Checks from your saved family records'}
                  </Text>
                </View>
              </View>
              <Pressable onPress={() => setInsightsSheetTab(null)} hitSlop={8}>
                <Ionicons name="close-circle" size={26} color="#94A3B8" />
              </Pressable>
            </View>

            <View style={{ marginBottom: 12 }}>
              <SegmentedTabs
                value={insightsSheetTab || 'care'}
                onChange={(k) => setInsightsSheetTab(k as 'care' | 'split' | 'generics')}
                options={[
                  {
                    key: 'care',
                    label: 'Health Notes',
                    count: cartInsightsSummary.cautionCount + cartInsightsSummary.positiveCount,
                  },
                  {
                    key: 'split',
                    label: 'Store Split',
                  },
                  {
                    key: 'generics',
                    label: 'Same-Salt Rx',
                    count: cartInsightsSummary.genericMatches.length,
                  },
                ]}
              />
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 18 }}>
              {/* TAB A: CareGraph 360 */}
              {insightsSheetTab === 'care' ? (
                <>
                  {cartContextReminders.length > 0 ? (
                    <View style={styles.sheetSectionBoxAmber}>
                      <Text style={[styles.sectionMiniLabel, { color: '#92400E' }]}>
                        HOUSEHOLD LAB &amp; SYMPTOM CONTEXT ({cartContextReminders.length})
                      </Text>
                      {cartContextReminders.map((rem) => (
                        <View key={rem.id} style={{ gap: 2, paddingTop: 4 }}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: '#78350F' }}>
                            {rem.title}
                          </Text>
                          <Text style={{ fontSize: 12, color: '#92400E', lineHeight: 17 }}>
                            {rem.detail}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  {cartInsightsSummary.careFindings.length === 0 ? (
                    <View style={styles.sheetSectionBoxEmerald}>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: '#065F46' }}>
                        All items clear against saved household records
                      </Text>
                      <Text style={{ fontSize: 12, color: '#047857', lineHeight: 17 }}>
                        No allergy, Rx timing, or dietary notes triggered for this cart.
                      </Text>
                    </View>
                  ) : (
                    cartInsightsSummary.careFindings.map((f) => {
                      const tone = getCareBadgeStyle(f.tone);
                      const accent =
                        f.tone === 'rose'
                          ? '#E11D48'
                          : f.tone === 'amber'
                          ? '#D97706'
                          : f.tone === 'sky'
                          ? '#0284C7'
                          : '#059669';
                      return (
                        <Pressable
                          key={`ins-care-${f.item.id}`}
                          onPress={() => {
                            setInsightsSheetTab(null);
                            if (f.swapSuggestion && f.swapSuggestion.kind !== 'exact_salt_doctor') {
                              setTimeout(
                                () =>
                                  setHealthSwapSheet({
                                    source: 'cart',
                                    cartItemId: f.item.id,
                                    currentName: f.displayName,
                                    swap: f.swapSuggestion!,
                                  }),
                                260
                              );
                            } else {
                              setTimeout(() => setSelectedProduct(f.item), 260);
                            }
                          }}
                          style={[
                            styles.sheetFindingCard,
                            {
                              backgroundColor: f.tone === 'emerald' ? '#ECFDF5' : tone.bg,
                              borderColor: f.tone === 'emerald' ? '#6EE7B7' : tone.border,
                              borderLeftColor: accent,
                            },
                          ]}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0F172A', flex: 1 }} numberOfLines={1}>
                              {f.displayName}
                            </Text>
                            <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: '#FFFFFF' }}>
                              <Text style={{ fontSize: 10.5, fontWeight: '800', color: tone.fg }}>
                                For {f.memberLabel}
                              </Text>
                            </View>
                          </View>
                          <View style={styles.careBadgeRow}>
                            {f.badges.map((b) => {
                              const bt = getCareBadgeStyle(b.tone);
                              return (
                                <View
                                  key={`sh-${f.item.id}-${b.label}`}
                                  style={[styles.careBadge, { backgroundColor: '#FFFFFF', borderColor: bt.border }]}
                                >
                                  <Ionicons name={b.icon} size={11} color={bt.fg} />
                                  <Text style={[styles.careBadgeText, { color: bt.fg }]}>{b.label}</Text>
                                </View>
                              );
                            })}
                          </View>
                          {f.whyNote ? (
                            <Text style={{ fontSize: 12, color: '#334155', lineHeight: 17, fontWeight: '500' }}>
                              {f.whyNote}
                            </Text>
                          ) : null}
                        </Pressable>
                      );
                    })
                  )}

                  <Text style={{ fontSize: 11, color: '#64748B', textAlign: 'center', lineHeight: 15, marginTop: 4 }}>
                    {INFORMATION_ONLY_DISCLAIMER}
                  </Text>
                </>
              ) : null}

              {/* TAB B: Store Split Breakdown */}
              {insightsSheetTab === 'split' ? (
                <>
                  {landedCostPlan ? (
                    <LinearGradient
                      colors={['#F0FDFA', '#FFFFFF']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.splitLightHero}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Ionicons name="git-branch-outline" size={15} color="#0F766E" />
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#0F766E', letterSpacing: 0.4 }}>
                            STORE SPLIT BREAKDOWN
                          </Text>
                        </View>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#0D9488' }}>
                          ₹0 app fee
                        </Text>
                      </View>
                      <Text style={{ fontSize: 16, fontWeight: '800', color: '#0F172A', letterSpacing: -0.2 }}>
                        {landedCostPlan.headline}
                      </Text>
                      <Text style={{ fontSize: 12.5, color: '#475569', lineHeight: 18 }}>
                        {landedCostPlan.reason}
                      </Text>

                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                        <View style={styles.splitLightTile}>
                          <Text style={styles.splitCompareKicker}>SPLIT CART TOTAL</Text>
                          <Text style={styles.splitComparePrice}>
                            ₹{landedCostPlan.optimalSplit.landedTotalInr.toLocaleString('en-IN')}
                          </Text>
                          <Text style={styles.splitCompareSub}>
                            Items ₹{landedCostPlan.optimalSplit.itemsSubtotalInr} + Est. store delivery ₹{landedCostPlan.optimalSplit.totalDeliveryFeesInr}
                          </Text>
                        </View>
                        {landedCostPlan.bestSingleStore ? (
                          <View style={styles.splitLightTile}>
                            <Text style={styles.splitCompareKicker}>BUYING AT 1 STORE</Text>
                            <Text style={styles.splitComparePrice}>
                              ₹{landedCostPlan.bestSingleStore.landedTotalInr.toLocaleString('en-IN')}
                            </Text>
                            <Text style={styles.splitCompareSub}>
                              {landedCostPlan.bestSingleStore.storeLabel} (est. deliv. ₹{landedCostPlan.bestSingleStore.estimatedDeliveryFeeInr + landedCostPlan.bestSingleStore.estimatedHandlingFeeInr})
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </LinearGradient>
                  ) : null}

                  {smallBasketAlerts.length > 0 ? (
                    <View style={styles.sheetSectionBoxAmber}>
                      <Text style={[styles.sectionMiniLabel, { color: '#92400E' }]}>
                        DELIVERY FEE WATCH
                      </Text>
                      {smallBasketAlerts.map((a) => (
                        <Text key={a.storeKey} style={{ fontSize: 12, color: '#78350F', lineHeight: 17 }}>
                          • {a.message}
                        </Text>
                      ))}
                    </View>
                  ) : null}

                  {cartInsightsSummary.packHints.length > 0 ? (
                    <View style={styles.sheetSectionBoxNeutral}>
                      <Text style={[styles.sectionMiniLabel, { color: '#0F766E' }]}>
                        PACK-SIZE VALUE TIPS ({cartInsightsSummary.packHints.length})
                      </Text>
                      {cartInsightsSummary.packHints.map((ph) => (
                        <View key={`ph-${ph.item.id}`} style={{ paddingVertical: 4 }}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: '#0F172A' }}>
                            {ph.displayName}
                          </Text>
                          <Text style={{ fontSize: 12, color: '#475569', lineHeight: 17 }}>
                            {ph.recommendedPackLabel} typically saves ~{ph.estimatedMonthlySavingsPct}% per tablet on recurring refills.
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </>
              ) : null}

              {/* TAB C: Same-Salt Monthly Rx Savings */}
              {insightsSheetTab === 'generics' ? (
                <>
                  <View style={styles.sheetSectionBoxEmerald}>
                    <Text style={[styles.sectionMiniLabel, { color: '#047857' }]}>
                      SAME-SALT REFILL OPTIONS (NEVER AUTO-SWAPPED)
                    </Text>
                    <Text style={{ fontSize: 15, fontWeight: '900', color: '#065F46' }}>
                      Potential savings: ~₹{cartInsightsSummary.totalGenericSavingsInr}/mo
                    </Text>
                    <Text style={{ fontSize: 12, color: '#047857', lineHeight: 17 }}>
                      Exact-salt generic price references for medicines in your cart. Always check with your doctor before switching.
                    </Text>
                  </View>

                  {cartInsightsSummary.genericMatches.length === 0 ? (
                    <Text style={{ fontSize: 12.5, color: '#64748B', textAlign: 'center', paddingVertical: 14 }}>
                      No chronic generic price references matched for medicines currently in your cart.
                    </Text>
                  ) : (
                    <>
                      {cartInsightsSummary.genericMatches.map((m) => {
                        const confirmed = Boolean(m.isDoctorConfirmed);
                        return (
                          <View key={`gen-sh-${m.alt.id}`} style={styles.sheetSectionBoxNeutral}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                              <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0F172A' }}>
                                  {m.alt.brandedName} → {m.alt.genericName}
                                </Text>
                                <Text style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>
                                  {m.alt.saltComposition} · ₹{m.alt.brandedPriceInr} → ₹{m.alt.genericPriceInr} (Save ₹{m.alt.savingsInr})
                                </Text>
                              </View>
                              <Pressable
                                onPress={() => {
                                  setInsightsSheetTab(null);
                                  setTimeout(() => setSelectedGeneric(m.alt), 260);
                                }}
                                style={styles.askDoctorOutlineBtn}
                              >
                                <Text style={styles.askDoctorOutlineText}>Details</Text>
                              </Pressable>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#E2E8F0' }}>
                              <Text style={{ fontSize: 11.5, fontWeight: '700', color: confirmed ? '#047857' : '#64748B' }}>
                                {confirmed ? 'Doctor confirmed for future orders' : 'Mark doctor confirmed'}
                              </Text>
                              <Switch
                                value={confirmed}
                                onValueChange={(v: boolean) =>
                                  toggleDoctorConfirmedGeneric(cartInsightsSummary.primaryMedMemberId, m.alt, v)
                                }
                                trackColor={{ false: '#CBD5E1', true: '#10B981' }}
                                thumbColor="#FFFFFF"
                              />
                            </View>
                          </View>
                        );
                      })}

                      <Pressable
                        onPress={() => {
                          const targetName =
                            activeItems.find((i) => i.category === 'Medicine' && i.forMemberName)?.forMemberName ||
                            familyMembers[0]?.callName ||
                            'Family';
                          const draft = buildBatchedGenericWhatsAppDraft(
                            APP_CONFIG.appName,
                            targetName,
                            cartInsightsSummary.genericMatches
                          );
                          Linking.openURL(`https://wa.me/?text=${encodeURIComponent(draft)}`).catch(() => {
                            showToast('Draft copied — share with your doctor on WhatsApp', 'info');
                          });
                        }}
                        style={styles.editorialPrimaryCta}
                      >
                        <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                        <Text style={styles.editorialPrimaryCtaText}>
                          Ask Doctor All on WhatsApp ({cartInsightsSummary.genericMatches.length})
                        </Text>
                      </Pressable>
                    </>
                  )}
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Feature 1: Same-Salt Smart Swap Confirmation Sheet (standalone only when Create Cart is closed to avoid iOS double-Modal issues) */}
      <Modal
        visible={Boolean(selectedGeneric) && !onDemandOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedGeneric(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setSelectedGeneric(null)} />
          {selectedGeneric && !onDemandOpen ? renderGenericSheetBody(selectedGeneric) : null}
        </View>
      </Modal>

      {/* Side-by-Side Swap Comparison Modal */}
      <Modal
        visible={Boolean(swapCompareItem)}
        transparent
        animationType="slide"
        onRequestClose={() => setSwapCompareItem(null)}
      >
        {swapCompareItem ? (() => {
          const live = cartBasket.find((i) => i.id === swapCompareItem.id) || swapCompareItem;
          const isSwapped = live.status === 'swapped' && live.swapApplied;
          const origContents = getProductContents({ ...live, swapApplied: false });
          const swapContents = getProductContents({
            ...live,
            swapApplied: true,
            name: live.swapOptionName || live.name,
            price: live.swapOptionPrice ?? live.price,
          });
          return (
            <View style={styles.modalBackdrop}>
              <View style={styles.modalSheet}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Compare Swap</Text>
                  <Pressable onPress={() => setSwapCompareItem(null)}>
                    <Ionicons name="close-circle" size={26} color="#94A3B8" />
                  </Pressable>
                </View>

                <ScrollView showsVerticalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                    {/* Original Column */}
                    <View style={styles.cmpCol}>
                      <Text style={styles.cmpKicker}>ORIGINAL</Text>
                      <Text style={styles.cmpName}>{live.name}</Text>
                      <Text style={styles.cmpPrice}>₹{live.price}</Text>
                      <Text style={styles.cmpSummary}>{origContents.summary}</Text>
                      {origContents.highlights.map((h) => (
                        <Text key={`orig-${h}`} style={styles.cmpBullet}>• {h}</Text>
                      ))}
                    </View>

                    {/* Suggested Swap Column */}
                    <View style={[styles.cmpCol, styles.cmpColRecommended]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={[styles.cmpKicker, { color: '#047857' }]}>SUGGESTED</Text>
                        <Text style={styles.confBadge}>{getPredictionDetails(live).confidence}% match</Text>
                      </View>
                      <Text style={styles.cmpName}>{live.swapOptionName}</Text>
                      <Text style={[styles.cmpPrice, { color: '#047857' }]}>₹{live.swapOptionPrice}</Text>
                      <Text style={styles.cmpSummary}>{swapContents.summary}</Text>
                      {swapContents.highlights.map((h) => (
                        <Text key={`swap-${h}`} style={styles.cmpBullet}>• {h}</Text>
                      ))}
                    </View>
                  </View>

                  <View style={styles.confidenceBox}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <Text style={styles.sectionMiniLabel}>WHY WE SUGGEST THIS SWAP</Text>
                      {live.conflictRule ? (
                        <View style={styles.filterBadge}>
                          <Ionicons name="filter" size={10} color="#065F46" />
                          <Text style={styles.filterBadgeText}>
                            {rules.find((r) => r.key === live.conflictRule)?.label || live.conflictRule}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={{ fontSize: 13, color: COLORS.obsidian, lineHeight: 19 }}>
                      {live.conflictMessage || live.whySuggested}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => {
                      toggleBasketSwap(live.id);
                      setSwapCompareItem(null);
                    }}
                    style={[styles.primaryCta, isSwapped && { backgroundColor: '#475569' }]}
                  >
                    <Text style={styles.primaryCtaText}>
                      {isSwapped
                        ? 'Keep Original (Undo Swap)'
                        : `Apply Swap → ${live.swapOptionName} (₹${live.swapOptionPrice})`}
                    </Text>
                  </Pressable>
                </ScrollView>
              </View>
            </View>
          );
        })() : null}
      </Modal>

      {/* Source Voice Note Viewer Modal */}
      <Modal
        visible={Boolean(viewingNoteId)}
        transparent
        animationType="fade"
        onRequestClose={() => setViewingNoteId(null)}
      >
        {(() => {
          const note = voiceNotes.find((n) => n.id === viewingNoteId);
          if (!note) return null;
          return (
            <View style={styles.modalBackdrop}>
              <View style={styles.modalSheet}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Source Voice Note</Text>
                  <Pressable onPress={() => setViewingNoteId(null)}>
                    <Ionicons name="close-circle" size={26} color="#94A3B8" />
                  </Pressable>
                </View>
                <View style={{ gap: 8, paddingVertical: 6 }}>
                  <Text style={styles.itemName}>
                    {note.sender} · {note.duration} · {note.receivedAt}
                  </Text>
                  <View style={styles.confidenceBox}>
                    <Text style={{ fontSize: 14, color: COLORS.obsidian, lineHeight: 21 }}>
                      “{note.transcript}”
                    </Text>
                  </View>
                  <Text style={styles.sectionMiniLabel}>DETECTED ITEMS</Text>
                  <View style={styles.chipRow}>
                    {note.items.map((it) => (
                      <View key={it.id} style={styles.detectedChip}>
                        <Text style={styles.detectedChipText}>{it.spokenPhrase}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            </View>
          );
        })()}
      </Modal>

      {/* Compare Value & Care Fit Modal (Real Verified Prices + Care Brain) */}
      <Modal visible={compareOpen} transparent animationType="slide" onRequestClose={() => setCompareOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.modalTitle}>Compare Store Prices</Text>
                <Text style={{ fontSize: 11.5, color: '#64748B', fontWeight: '600', marginTop: 1 }}>
                  Verified store prices paired with your family&apos;s health checks
                </Text>
              </View>
              <Pressable onPress={() => setCompareOpen(false)}>
                <Ionicons name="close-circle" size={26} color="#94A3B8" />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Bot-Safe Savings #1: Small-Basket Delivery Fee Guardrail */}
              {smallBasketAlerts.length > 0 ? (
                <View style={{ marginBottom: 10, padding: 11, borderRadius: 12, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="cube-outline" size={14} color="#B45309" />
                    <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#92400E', letterSpacing: 0.4 }}>
                      DELIVERY FEE GUARDRAIL
                    </Text>
                  </View>
                  {smallBasketAlerts.map((al) => (
                    <Text key={`cmp-fee-${al.storeKey}`} style={{ fontSize: 12, color: '#78350F', lineHeight: 17 }}>
                      <Text style={{ fontWeight: '800' }}>{al.storeName}:</Text> {al.message}
                    </Text>
                  ))}
                </View>
              ) : null}

              {/* Bot-Safe Savings #2: Batched Exact-Salt Generic Doctor WhatsApp (0 store requests!) */}
              {batchedCartGenericMatches.length > 0 ? (() => {
                const totalGenSave = batchedCartGenericMatches.reduce((s, m) => s + Math.max(0, m.alt.savingsInr), 0);
                return (
                  <View style={{ marginBottom: 12, padding: 12, borderRadius: 12, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', gap: 7 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#047857', letterSpacing: 0.4 }}>
                          GENERIC ALTERNATIVES · ASK YOUR DOCTOR
                        </Text>
                        <Text style={{ fontSize: 13, fontWeight: '800', color: '#065F46', marginTop: 1 }}>
                          Save ~₹{totalGenSave} with {batchedCartGenericMatches.length} same-salt option{batchedCartGenericMatches.length === 1 ? '' : 's'}
                        </Text>
                      </View>
                      <Pressable
                        onPress={async () => {
                          const draft = buildBatchedGenericWhatsAppDraft(
                            APP_CONFIG.appName,
                            onDemandFor || 'my family',
                            batchedCartGenericMatches
                          );
                          await Clipboard.setStringAsync(draft).catch(() => undefined);
                          Linking.openURL(`https://wa.me/?text=${encodeURIComponent(draft)}`).catch(() => {
                            showToast('Copied doctor message — paste in WhatsApp', 'info');
                          });
                        }}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, backgroundColor: '#0F766E' }}
                      >
                        <Ionicons name="logo-whatsapp" size={13} color="#FFFFFF" />
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' }}>
                          Ask Doctor ({batchedCartGenericMatches.length})
                        </Text>
                      </Pressable>
                    </View>
                    <Text style={{ fontSize: 11, color: '#047857', lineHeight: 15 }}>
                      Bundles all eligible medicines into one WhatsApp ask. Never auto-swapped.
                    </Text>
                  </View>
                );
              })() : null}

              {activeItems.length === 0 ? (
                <Text style={styles.emptySub}>Add items to your Active Cart to compare real verified prices and care fit.</Text>
              ) : (
                activeItems.map((item) => {
                  const hist = compareHistory[item.id];
                  const realOffers = hist?.verifiedOffers || [];
                  const displayName = item.swapApplied && item.swapOptionName ? item.swapOptionName : item.name;
                  const careFit = evaluateItemCareFit(displayName, item.category, {
                    ...activeCartCareCtx,
                    targetName: item.forMemberName || 'Everyone',
                  });
                  return (
                    <View key={item.id} style={styles.compareBlock}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={[styles.itemName, { flex: 1 }]}>{displayName}</Text>
                        <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#64748B' }}>
                          {item.category}
                        </Text>
                      </View>
                      <Text style={styles.itemMeta}>
                        PIN {selectedPin} · {hist?.history?.length || 0} real price observation{(hist?.history?.length || 0) === 1 ? '' : 's'}
                      </Text>
                      <View style={{ gap: 6, marginTop: 6 }}>
                        {realOffers.length === 0 ? (
                          <View style={styles.offerRow}>
                            <Text style={styles.offerStore}>
                              No prices checked yet for {selectedPin}
                            </Text>
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#0F766E' }}>
                              Check live
                            </Text>
                          </View>
                        ) : (
                          realOffers
                            .slice()
                            .sort((a, b) => (a.last_seen_price ?? 999999) - (b.last_seen_price ?? 999999))
                            .map((offer, idx) => {
                              const ageLabel = formatRelativeAge(offer.last_synced_at);
                              const fresh = isPriceFresh(offer.last_synced_at, 24);
                              const unitInfo = parseUnitPrice(
                                displayName,
                                offer.pack_label || item.packLabel,
                                offer.last_seen_price ?? 0,
                                offer.last_seen_price !== null
                              );
                              return (
                                <View
                                  key={`${item.id}-${offer.id}`}
                                  style={[styles.offerRow, idx === 0 && styles.offerRowBest]}
                                >
                                  <View style={{ flex: 1 }}>
                                    <Text style={[styles.offerStore, idx === 0 && { color: '#065F46' }]}>
                                      {offer.sub_store || SEARCH_PLATFORM_LABELS[offer.platform] || offer.platform} · {offer.pack_label || item.packLabel}
                                    </Text>
                                    <Text style={{ fontSize: 10, fontWeight: '600', color: fresh ? '#059669' : '#64748B', marginTop: 1 }}>
                                      {fresh ? `Fresh${ageLabel ? ` · ${ageLabel}` : ''}` : ageLabel ? `Checked ${ageLabel}` : 'Cached'}
                                      {unitInfo ? ` · ${unitInfo.display}` : ''}
                                    </Text>
                                  </View>
                                  <Text style={[styles.offerPrice, idx === 0 && { color: '#047857' }]}>
                                    ₹{offer.last_seen_price} {idx === 0 ? '· Lowest ✓' : ''}
                                  </Text>
                                </View>
                              );
                            })
                        )}
                        {/* Manual-only single-item comparison (never auto-runs — keeps traffic human!) */}
                        {(() => {
                          const otherStore: StoreKeyLocal =
                            item.store === 'tata_1mg' ? 'amazon_pharmacy' : 'tata_1mg';
                          const otherLabel = STORE_META[otherStore].name;
                          const searchUrl =
                            otherStore === 'tata_1mg'
                              ? `https://www.1mg.com/search/all?name=${encodeURIComponent(displayName)}`
                              : `https://www.amazon.in/s?k=${encodeURIComponent(displayName)}`;
                          return (
                            <Pressable
                              onPress={() => {
                                setCompareOpen(false);
                                openBrowserFromSheet({
                                  url: searchUrl,
                                  title: `${otherLabel} · ${displayName}`,
                                  subtitle: 'Live store price check',
                                  platform: otherStore === 'tata_1mg' ? 'tata1mg' : 'amazon_pharmacy',
                                  pincode: selectedPin,
                                  canonicalId: item.canonicalId,
                                });
                              }}
                              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 6, borderRadius: 9, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' }}
                            >
                              <Ionicons name="open-outline" size={12} color="#0F766E" />
                              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#0F766E' }}>
                                Check {otherLabel} manually
                              </Text>
                            </Pressable>
                          );
                        })()}
                      </View>
                      <View style={styles.compareCareBox}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <Ionicons name="shield-checkmark-outline" size={13} color="#0F766E" />
                          <Text style={styles.compareCareKicker}>
                            {APP_CONFIG.engines.brainName.toUpperCase()} FIT
                          </Text>
                        </View>
                        {careFit.badges.length > 0 ? (
                          <View style={[styles.careBadgeRow, { marginTop: 4 }]}>
                            {careFit.badges.map((b) => {
                              const tone = getCareBadgeStyle(b.tone);
                              return (
                                <View
                                  key={`${item.id}-cmp-${b.label}`}
                                  style={[styles.careBadge, { backgroundColor: tone.bg, borderColor: tone.border }]}
                                >
                                  <Ionicons name={b.icon} size={11} color={tone.fg} />
                                        <Text style={[styles.careBadgeText, { color: tone.fg }]}>{b.label}</Text>
                                </View>
                              );
                            })}
                          </View>
                        ) : null}
                        <Text style={styles.compareCareNote}>
                          {careFit.whyNote || 'No conflicting dietary rules or allergy flags found for this item.'}
                        </Text>
                        {careFit.swapSuggestion ? (
                          <Pressable
                            onPress={() => {
                              const swap = careFit.swapSuggestion!;
                              setCompareOpen(false);
                              if (swap.kind === 'exact_salt_doctor' && swap.genericAlt) {
                                setTimeout(() => setSelectedGeneric(swap.genericAlt!), 240);
                                return;
                              }
                              setTimeout(() => {
                                setHealthSwapSheet({
                                  source: 'cart',
                                  cartItemId: item.id,
                                  currentName: displayName,
                                  swap,
                                });
                              }, 240);
                            }}
                            style={styles.compareCareActionBtn}
                          >
                            <Ionicons
                              name={
                                careFit.swapSuggestion.kind === 'exact_salt_doctor'
                                  ? 'logo-whatsapp'
                                  : 'swap-horizontal'
                              }
                              size={12}
                              color="#FFFFFF"
                            />
                            <Text style={styles.compareCareActionText}>
                              {careFit.swapSuggestion.kind === 'exact_salt_doctor'
                                ? 'Review Exact-Salt Alternative (Ask Doctor)'
                                : `Check Swap Live: ${careFit.swapSuggestion.targetName}`}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Base Cart Builder Modal */}
      <Modal visible={baseCartOpen} transparent animationType="slide" onRequestClose={() => setBaseCartOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Preferences &amp; Refills</Text>
              <Pressable onPress={() => setBaseCartOpen(false)}>
                <Ionicons name="close-circle" size={26} color="#94A3B8" />
              </Pressable>
            </View>
            <ScrollView>
              {rules.map((r) => (
                <Pressable key={r.key} onPress={() => toggleRule(r.key)} style={styles.reqRow}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={styles.itemName}>{r.label}</Text>
                    <Text style={styles.itemMeta}>{r.description}</Text>
                  </View>
                  <Ionicons
                    name={r.enabled ? 'checkmark-circle' : 'ellipse-outline'}
                    size={22}
                    color={r.enabled ? '#10B981' : '#CBD5E1'}
                  />
                </Pressable>
              ))}
            </ScrollView>
            <Pressable
              onPress={() => {
                const added = rebuildBaseCart();
                setBaseCartOpen(false);
                setTab('active');
                showToast(
                  added > 0
                    ? `Rules applied · Added ${added} due refill(s) to Active Cart`
                    : 'Active Cart updated with your rules',
                  'success'
                );
              }}
              style={styles.primaryCta}
            >
              <Text style={styles.primaryCtaText}>Apply Rules &amp; Sync Due Refills</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Create On-Demand Cart Modal (iOS Keyboard-Safe) */}
      <Modal
        visible={onDemandOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          Keyboard.dismiss();
          setOnDemandOpen(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable
            style={{ flex: 1 }}
            onPress={() => {
              Keyboard.dismiss();
              setOnDemandOpen(false);
            }}
          />
          <View style={[styles.createCartSheet, Boolean(searchResult && !editingListInput) && styles.createCartSheetExpanded]}>
            <View style={styles.sheetDragHandle} />
            <View style={styles.createCartHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Text style={styles.createCartTitle}>Create Cart</Text>
                {searchHealth && (!searchHealth.reachable || searchHealth.status === 'degraded') ? (
                  <View style={[styles.searchStatusPill, { backgroundColor: '#FEF3C7' }]}>
                    <View style={[styles.searchStatusDot, { backgroundColor: '#F59E0B' }]} />
                    <Text style={[styles.searchStatusText, { color: '#92400E' }]}>
                      {!searchHealth.reachable ? 'Offline' : 'Some stores paused'}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setOnDemandOpen(false);
                }}
                hitSlop={8}
              >
                <Ionicons name="close-circle" size={26} color="#94A3B8" />
              </Pressable>
            </View>

            {searchResult && !editingListInput ? (() => {
              const plan = buildLiveCheckPlan(searchResult);
              const totalItemCount = searchResult.results.length;
              return (
                <View style={{ flex: 1 }}>
                  {/* Compact Context Bar: For Whom · PIN · Schedule · Edit */}
                  <View style={styles.contextBarWrap}>
                    <Pressable
                      onPress={() => {
                        const nextOpen = !pinPickerOpen;
                        setPinPickerOpen(nextOpen);
                        if (nextOpen) setTimeout(() => pinInputRef.current?.focus(), 80);
                        else pinInputRef.current?.blur();
                      }}
                      style={[styles.contextPill, pinHighlight && styles.contextPillHighlighted]}
                    >
                      <Ionicons name="location" size={14} color="#0F766E" />
                      <Text style={styles.contextPillText} numberOfLines={1}>
                        {onDemandFor === 'Myself' ? 'Myself' : `For ${onDemandFor}`} · {selectedPin}
                      </Text>
                      <Ionicons name={pinPickerOpen ? 'chevron-up' : 'chevron-down'} size={13} color="#0F766E" />
                    </Pressable>

                    {onDemandSchedule !== 'One-time' ? (
                      <View style={styles.contextMetaPill}>
                        <Text style={styles.contextMetaPillText}>{onDemandSchedule}</Text>
                      </View>
                    ) : null}

                    <Pressable
                      onPress={() => {
                        setPinPickerOpen(false);
                        setEditingListInput(true);
                      }}
                      style={styles.contextEditBtn}
                      hitSlop={6}
                    >
                      <Ionicons name="create-outline" size={14} color="#475569" />
                      <Text style={styles.contextEditText}>Edit</Text>
                    </Pressable>
                  </View>

                  {/* Collapsible inline Member + PIN Switcher (keeps Smart List visible!) */}
                  {pinPickerOpen ? (
                    <View style={styles.inlinePickerDrawer}>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                        contentContainerStyle={{ gap: 6 }}
                      >
                        {forTargets.map((target) => {
                          const active = onDemandFor === target;
                          const targetPin = getPinForTarget(target);
                          return (
                            <Pressable
                              key={target}
                              onPress={() => {
                                pinInputRef.current?.blur();
                                setOnDemandFor(target);
                                setSelectedPin(targetPin);
                                setPinOverridden(false);
                                triggerPinHighlight(targetPin, true);
                              }}
                              style={[styles.forPill, active && styles.forPillActive]}
                            >
                              <Text style={[styles.forPillText, active && { color: '#FFFFFF' }]}>
                                {target === 'Myself' ? 'Myself' : `For ${target}`}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                      <View style={[styles.pinSummaryRow, { marginBottom: 0 }, pinHighlight && styles.pinSummaryRowHighlighted]}>
                        <Ionicons name="location" size={15} color="#0F766E" />
                        <TextInput
                          ref={pinInputRef}
                          value={selectedPin}
                          onChangeText={(txt) => {
                            const clean = txt.replace(/[^0-9]/g, '').slice(0, 6);
                            setSelectedPin(clean);
                            setPinOverridden(clean !== getPinForTarget(onDemandFor));
                          }}
                          onBlur={() => {
                            if (/^\d{6}$/.test(selectedPin) && selectedPin !== lastSearchedPinRef.current) {
                              triggerPinHighlight(selectedPin, true);
                            }
                          }}
                          onSubmitEditing={() => {
                            pinInputRef.current?.blur();
                            triggerPinHighlight(selectedPin, true);
                          }}
                          returnKeyType="done"
                          keyboardType="number-pad"
                          maxLength={6}
                          placeholder="PIN"
                          placeholderTextColor="#94A3B8"
                          style={[styles.pinInlineInput, pinHighlight && { color: '#0F766E' }]}
                        />
                        <Text style={styles.pinAreaText} numberOfLines={1}>
                          {getPinAreaLabel(selectedPin)}
                        </Text>
                        {pinHighlight ? (
                          <View style={styles.pinUpdatedBadge}>
                            <Text style={styles.pinUpdatedBadgeText}>Updated</Text>
                          </View>
                        ) : null}
                        <Pressable onPress={() => setPinPickerOpen(false)} hitSlop={8}>
                          <Text style={styles.pinChangeLink}>Done</Text>
                        </Pressable>
                      </View>
                      {savedPincodeOptions.length > 0 ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {savedPincodeOptions.map((p) => {
                            const active = selectedPin === p.code;
                            return (
                              <Pressable
                                key={p.code}
                                onPress={() => {
                                  pinInputRef.current?.blur();
                                  setSelectedPin(p.code);
                                  setPinOverridden(p.code !== getPinForTarget(onDemandFor));
                                  setPinPickerOpen(false);
                                  triggerPinHighlight(p.code, true);
                                }}
                                style={[styles.forPill, active && { backgroundColor: '#0F766E' }]}
                              >
                                <Text style={[styles.forPillText, active && { color: '#FFFFFF' }]}>{p.label}</Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  {/* Scrollable Hero Smart List */}
                  <ScrollView
                    style={{ flex: 1, minHeight: 180 }}
                    contentContainerStyle={{ paddingBottom: 18, gap: 10, flexGrow: 1 }}
                    showsVerticalScrollIndicator={false}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="on-drag"
                  >
                    {searchResult.summary.degradedPlatforms.length > 0 ? (
                      <View style={styles.degradedBanner}>
                        <Ionicons name="alert-circle" size={14} color="#B45309" />
                        <Text style={styles.degradedBannerText}>
                          {searchResult.summary.degradedPlatforms.map((p) => SEARCH_PLATFORM_LABELS[p] || p).join(', ')} temporarily unavailable — other stores ready.
                        </Text>
                      </View>
                    ) : null}

                    <View style={styles.smartListCard}>
                      <LinearGradient
                        colors={['#ECF8F4', '#F8FCFB', '#FFFFFF']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.smartListHeader}
                      >
                        <View style={{ flex: 1, gap: 2 }}>
                          <View style={styles.smartListKickerRow}>
                            <Ionicons name="sparkles" size={13} color="#0F766E" />
                            <Text style={styles.smartListKicker}>SMART LIST</Text>
                          </View>
                          <Text style={styles.smartListTitle} numberOfLines={2}>
                            {careProfileSummary.targetName === 'Everyone'
                              ? 'Personalized for everyone'
                              : careProfileSummary.targetName === 'Myself'
                              ? 'Personalized for you'
                              : `Personalized for ${careProfileSummary.targetName}`}
                            <Text style={styles.smartListPin}> · {searchResult.request.pincode}</Text>
                          </Text>
                          <Text style={styles.smartListSub} numberOfLines={2}>
                            {careProfileSummary.chips.length > 0
                              ? `Tailored using ${careProfileSummary.chips.slice(0, 4).join(', ')}`
                              : careProfileSummary.headline}
                          </Text>
                        </View>
                        <View style={styles.unifiedPlanCountPill}>
                          <Text style={styles.unifiedPlanCount}>
                            {totalItemCount} item{totalItemCount === 1 ? '' : 's'}
                          </Text>
                        </View>
                      </LinearGradient>

                      {careProfileSummary.isHouseholdMode ? (() => {
                        const conflictCount = searchResult.results.filter((g) => {
                          const nm = g.catalogItem?.canonicalName || g.intent.canonicalQuery;
                          return Boolean(evaluateItemCareFit(nm, g.intent.type, careCtx).collisionNote);
                        }).length;
                        return (
                          <View style={styles.priorityRuleBanner}>
                            <Ionicons name="layers-outline" size={13} color="#0F766E" />
                            <Text style={styles.priorityRuleText} numberOfLines={2}>
                              <Text style={{ fontWeight: '800' }}>{careProfileSummary.priorityOrderLabel}</Text>
                              {conflictCount > 0
                                ? ` · ${conflictCount} conflict${conflictCount === 1 ? '' : 's'} resolved`
                                : ''}
                            </Text>
                          </View>
                        );
                      })() : null}

                      <View style={styles.carePreviewList}>
                        {searchLoading ? (
                          <View style={{ alignItems: 'center', paddingVertical: 20, gap: 8 }}>
                            <ActivityIndicator size="small" color="#0F766E" />
                            <Text style={{ fontSize: 12.5, fontWeight: '600', color: '#64748B' }}>
                              Updating your smart list…
                            </Text>
                          </View>
                        ) : searchResult.results.length === 0 ? (
                          <View style={{ alignItems: 'center', paddingVertical: 18, gap: 8 }}>
                            <Text style={{ fontSize: 13, fontWeight: '700', color: '#334155', textAlign: 'center' }}>
                              No items could be parsed from this message.
                            </Text>
                            <Pressable
                              onPress={() => setEditingListInput(true)}
                              style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4' }}
                            >
                              <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0F766E' }}>Edit list</Text>
                            </Pressable>
                          </View>
                        ) : null}
                        {searchResult.results.map((group, idx) => {
                          const itemName = group.catalogItem?.canonicalName || group.intent.canonicalQuery;
                          const fit = evaluateItemCareFit(itemName, group.intent.type, careCtx);
                          const platformList = Array.isArray(group.platformResults) ? group.platformResults : [];
                          const bestVerified = platformList
                            .filter((pr) => pr.status === 'ok' && pr.lastSeenPrice !== null)
                            .sort((a, b) => (a.lastSeenPrice ?? 999999) - (b.lastSeenPrice ?? 999999))[0];
                          const topBadge = fit.badges[0];
                          const badgeTone = topBadge ? getCareBadgeStyle(topBadge.tone) : null;
                          const isMed = group.intent.type === 'medicine';
                          const hasDoctorSwap = Boolean(
                            group.smartSwapSuggestion ||
                              (fit.swapSuggestion?.kind === 'exact_salt_doctor' && fit.swapSuggestion.genericAlt)
                          );
                          const hasHealthSwap =
                            !hasDoctorSwap && fit.swapSuggestion?.kind === 'health_swap';
                          const doctorGeneric =
                            group.smartSwapSuggestion
                              ? {
                                  savings: group.smartSwapSuggestion.savingsEstimateInr,
                                  salt: group.smartSwapSuggestion.saltComposition,
                                }
                              : fit.swapSuggestion?.kind === 'exact_salt_doctor' && fit.swapSuggestion.genericAlt
                              ? {
                                  savings: fit.swapSuggestion.genericAlt.savingsInr,
                                  salt: fit.swapSuggestion.genericAlt.saltComposition,
                                }
                              : null;
                          const swapOrigin = swappedOrigins[idx];
                          const isLast = idx === totalItemCount - 1;
                          return (
                            <View
                              key={`preview-${idx}-${itemName}`}
                              style={[styles.carePreviewRow, isLast && { borderBottomWidth: 0, paddingBottom: 2 }]}
                            >
                              <View style={styles.carePreviewTopLine}>
                                <View
                                  style={[
                                    styles.carePreviewDot,
                                    { backgroundColor: isMed ? '#0F766E' : '#D97706' },
                                  ]}
                                />
                                <View style={{ flex: 1, gap: 2 }}>
                                  <Text style={styles.carePreviewName} numberOfLines={2}>
                                    {itemName}
                                    <Text style={styles.carePreviewQty}> · {group.intent.qty}</Text>
                                  </Text>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    {bestVerified ? (
                                      <Text style={styles.carePreviewPrice}>₹{bestVerified.lastSeenPrice}</Text>
                                    ) : null}
                                    {bestVerified && isPriceFresh(bestVerified.lastSyncedAt, 24) ? (
                                      <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' }}>
                                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#047857' }}>
                                          Fresh{formatRelativeAge(bestVerified.lastSyncedAt) ? ` · ${formatRelativeAge(bestVerified.lastSyncedAt)}` : ''}
                                        </Text>
                                      </View>
                                    ) : null}
                                    {topBadge && badgeTone ? (
                                      <View
                                        style={[
                                          styles.carePreviewBadge,
                                          { backgroundColor: badgeTone.bg, borderColor: badgeTone.border },
                                        ]}
                                      >
                                        <Ionicons name={topBadge.icon} size={11} color={badgeTone.fg} />
                                        <Text style={[styles.carePreviewBadgeText, { color: badgeTone.fg }]}>
                                          {topBadge.label}
                                        </Text>
                                      </View>
                                    ) : null}
                                  </View>
                                  {/* Waze-style cached cross-store comparison (0 extra requests!) */}
                                  {(() => {
                                    const cachedOffers = platformList
                                      .filter((pr) => pr.lastSeenPrice !== null && (pr.lastSeenPrice ?? 0) > 0)
                                      .sort((a, b) => (a.lastSeenPrice ?? 999999) - (b.lastSeenPrice ?? 999999));
                                    if (cachedOffers.length < 2) return null;
                                    const win = cachedOffers[0];
                                    const runner = cachedOffers[1];
                                    const diff = (runner.lastSeenPrice ?? 0) - (win.lastSeenPrice ?? 0);
                                    const age = formatRelativeAge(win.lastSyncedAt);
                                    const wLabel = SEARCH_PLATFORM_LABELS[win.platform] || win.platform;
                                    const rLabel = SEARCH_PLATFORM_LABELS[runner.platform] || runner.platform;
                                    return (
                                      <Text style={{ fontSize: 11, fontWeight: '600', color: '#0F766E', marginTop: 2 }}>
                                        Last seen: {wLabel} ₹{win.lastSeenPrice} vs {rLabel} ₹{runner.lastSeenPrice}
                                        {diff > 0 ? ` (₹${diff} lower)` : ''}
                                        {age ? ` · ${age}` : ''}
                                      </Text>
                                    );
                                  })()}
                                </View>
                                <Pressable
                                  onPress={() => removeItemFromSmartList(idx)}
                                  hitSlop={10}
                                  style={styles.removeItemBtn}
                                >
                                  <Ionicons name="close" size={16} color="#94A3B8" />
                                </Pressable>
                              </View>

                              {swapOrigin ? (
                                <View style={styles.swappedUndoRow}>
                                  <Ionicons name="swap-horizontal" size={13} color="#64748B" />
                                  <Text style={styles.swappedUndoLabel} numberOfLines={1}>
                                    Replaced <Text style={{ fontWeight: '700', color: '#334155' }}>{swapOrigin.fromName}</Text>
                                  </Text>
                                  <Pressable
                                    onPress={() => undoInPlaceSearchSwap(idx)}
                                    style={({ pressed }) => [styles.undoSwapPill, pressed && { opacity: 0.72 }]}
                                    hitSlop={6}
                                  >
                                    <Ionicons name="arrow-undo-outline" size={12} color="#334155" />
                                    <Text style={styles.undoSwapPillText}>Undo</Text>
                                  </Pressable>
                                </View>
                              ) : null}

                              {(() => {
                                const highlightBadge =
                                  fit.badges.find((b) => b.tone === 'rose') ||
                                  fit.badges.find((b) => b.tone === 'amber') ||
                                  fit.badges.find((b) => b.tone === 'sky' && /hrs?\b|apart/i.test(b.label)) ||
                                  fit.badges.find((b) => b.tone === 'emerald');
                                if (!fit.whyNote || !highlightBadge) return null;
                                const calloutTone = getCareBadgeStyle(highlightBadge.tone);
                                const isGood = highlightBadge.tone === 'emerald';
                                const leftAccent =
                                  highlightBadge.tone === 'rose'
                                    ? '#E11D48'
                                    : highlightBadge.tone === 'amber'
                                    ? '#D97706'
                                    : highlightBadge.tone === 'sky'
                                    ? '#0284C7'
                                    : '#059669';
                                const kickerText =
                                  highlightBadge.tone === 'rose'
                                    ? `${APP_CONFIG.engines.brainName.toUpperCase()} · ALLERGY NOTE`
                                    : highlightBadge.tone === 'amber'
                                    ? `${APP_CONFIG.engines.brainName.toUpperCase()} · LABEL × RX NOTE`
                                    : highlightBadge.tone === 'sky'
                                    ? `${APP_CONFIG.engines.brainName.toUpperCase()} · TIMING NOTE`
                                    : `${APP_CONFIG.engines.brainName.toUpperCase()} · SAVED LAB & CARE FIT`;
                                return (
                                  <View
                                    style={{
                                      marginTop: 7,
                                      paddingHorizontal: 11,
                                      paddingVertical: 9,
                                      borderRadius: 12,
                                      backgroundColor: isGood ? '#ECFDF5' : calloutTone.bg,
                                      borderWidth: 1,
                                      borderColor: isGood ? '#6EE7B7' : calloutTone.border,
                                      borderLeftWidth: 3.5,
                                      borderLeftColor: leftAccent,
                                      gap: 4,
                                    }}
                                  >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                      <Ionicons
                                        name={
                                          highlightBadge.tone === 'sky'
                                            ? 'time'
                                            : isGood
                                            ? 'sparkles'
                                            : 'information-circle'
                                        }
                                        size={13}
                                        color={calloutTone.fg}
                                      />
                                      <Text
                                        style={{
                                          fontSize: 9.5,
                                          fontWeight: '800',
                                          letterSpacing: 0.45,
                                          color: calloutTone.fg,
                                        }}
                                      >
                                        {kickerText}
                                      </Text>
                                    </View>
                                    <Text
                                      style={{
                                        fontSize: 12,
                                        lineHeight: 17,
                                        fontWeight: '600',
                                        color:
                                          highlightBadge.tone === 'rose'
                                            ? '#881337'
                                            : highlightBadge.tone === 'sky'
                                            ? '#0C4A6E'
                                            : isGood
                                            ? '#065F46'
                                            : '#78350F',
                                      }}
                                    >
                                      {fit.whyNote}
                                    </Text>
                                  </View>
                                );
                              })()}

                              {fit.collisionNote ? (
                                <View style={styles.collisionNoteRow}>
                                  <Ionicons
                                    name="git-compare-outline"
                                    size={12}
                                    color={fit.priorityRank === 1 ? '#BE123C' : '#0369A1'}
                                  />
                                  <Text
                                    style={[
                                      styles.collisionNoteText,
                                      fit.priorityRank === 1 && { color: '#BE123C' },
                                    ]}
                                  >
                                    {fit.collisionNote}
                                  </Text>
                                </View>
                              ) : null}

                              {hasDoctorSwap && doctorGeneric ? (
                                <Pressable
                                  onPress={() => {
                                    if (group.smartSwapSuggestion) {
                                      const s = group.smartSwapSuggestion;
                                      setSelectedGeneric({
                                        id: `swap-${group.catalogItem?.id || s.brandedName}`,
                                        brandedName: s.brandedName,
                                        brandedStore: 'tata_1mg',
                                        saltComposition: s.saltComposition,
                                        genericName: s.genericName,
                                        genericManufacturer: s.manufacturer,
                                        brandedPriceInr: s.genericPriceInr + s.savingsEstimateInr,
                                        genericPriceInr: s.genericPriceInr,
                                        savingsInr: s.savingsEstimateInr,
                                        packLabel: s.packSize,
                                        inStock: s.inStock,
                                        requiresDoctorConfirm: true,
                                      });
                                    } else if (fit.swapSuggestion?.kind === 'exact_salt_doctor' && fit.swapSuggestion.genericAlt) {
                                      setSelectedGeneric(fit.swapSuggestion.genericAlt);
                                    }
                                  }}
                                  style={styles.doctorTipBanner}
                                >
                                  <View style={styles.doctorTipIconWrap}>
                                    <Ionicons name="sparkles" size={13} color="#059669" />
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.doctorTipTitle}>
                                      Same-salt savings tip
                                      {doctorGeneric.savings > 0 ? ` · Save ~₹${doctorGeneric.savings}` : ''}
                                    </Text>
                                    <Text style={styles.doctorTipSub}>
                                      {doctorGeneric.salt} · Ask your doctor before switching
                                    </Text>
                                  </View>
                                  <Ionicons name="chevron-forward" size={16} color="#059669" />
                                </Pressable>
                              ) : hasHealthSwap && fit.swapSuggestion ? (
                                <Pressable
                                  onPress={() =>
                                    setHealthSwapSheet({
                                      source: 'search',
                                      groupIndex: idx,
                                      currentName: itemName,
                                      swap: fit.swapSuggestion!,
                                    })
                                  }
                                  style={styles.previewAmberSwapBar}
                                >
                                  <Ionicons name="swap-horizontal" size={15} color="#D97706" />
                                  <Text style={styles.previewAmberSwapText}>
                                    {fit.swapSuggestion.label}
                                  </Text>
                                  <Ionicons name="chevron-forward" size={15} color="#B45309" />
                                </Pressable>
                              ) : null}
                            </View>
                          );
                        })}
                      </View>
                    </View>

                    {searchResult.summary.kiranaFallbackRecommended ? (
                      <View style={styles.kiranaCard}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Ionicons name="storefront-outline" size={20} color="#065F46" />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.kiranaTitle}>No 10-min delivery apps here yet</Text>
                            <Text style={styles.kiranaSub}>
                              All quick-commerce stores are unavailable for PIN {searchResult.request.pincode}. Send this list to a local kirana on WhatsApp.
                            </Text>
                          </View>
                        </View>
                        <Pressable
                          onPress={async () => {
                            const draft =
                              searchResult.summary.kiranaShareText ||
                              `Namaste, please share availability & total bill for delivery to PIN ${searchResult.request.pincode}:\n${onDemandText}`;
                            await Clipboard.setStringAsync(draft).catch(() => undefined);
                            Linking.openURL(`https://wa.me/?text=${encodeURIComponent(draft)}`).catch(() => undefined);
                            showToast('WhatsApp Kirana list ready!', 'success');
                          }}
                          style={styles.kiranaWaBtn}
                        >
                          <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                          <Text style={styles.kiranaWaBtnText}>Send List to Local Kirana on WhatsApp</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            openBrowserFromSheet({
                              url: `https://blinkit.com/s/?q=${encodeURIComponent(onDemandText || 'groceries')}`,
                              title: 'Blinkit',
                              subtitle: `Re-check PIN ${searchResult.request.pincode}`,
                              platform: 'blinkit',
                              pincode: searchResult.request.pincode,
                              showServiceabilityPrompt: true,
                            });
                          }}
                          style={{ alignSelf: 'center', paddingVertical: 4 }}
                        >
                          <Text style={styles.kiranaRecheckLink}>Re-check 10-min delivery availability</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </ScrollView>

                  {/* Pinned Sticky Bottom Dock — ALWAYS thumb-reachable! */}
                  {plan.tasks.length > 0 ? (
                    <View style={styles.stickyDock}>
                      <Text style={styles.smartListFooterLabel}>
                        Recommended stores for live price &amp; stock
                      </Text>
                      <View style={styles.storeStripRow}>
                        {plan.recommendedStores.map((st) => {
                          const sess = getStoreSession(st.platform);
                          const ready = sess.connected && sess.activePin === plan.pincode;
                          return (
                            <View key={st.platform} style={styles.storeMiniChip}>
                              <PlatformLogo platformKey={st.platform} size={20} />
                              <Text style={styles.storeMiniChipText}>
                                {st.label} ({st.itemCount})
                              </Text>
                              {ready ? (
                                <Ionicons name="checkmark-circle" size={15} color="#059669" />
                              ) : null}
                            </View>
                          );
                        })}
                      </View>
                      {plan.recommendedStores.some((s) => Boolean(s.evidenceNote)) ? (
                        <Text style={styles.storeEvidenceTiny} numberOfLines={2}>
                          {plan.recommendedStores
                            .filter((s) => Boolean(s.evidenceNote))
                            .map((s) => `${s.label}: ${s.evidenceNote}`)
                            .join(' · ')}
                        </Text>
                      ) : null}
                      {plan.skippedStores.length > 0 ? (
                        <Text style={styles.livePilotSkipped}>
                          {plan.skippedStores.map((s) => s.label).join(', ')} unavailable in {plan.pincode}
                        </Text>
                      ) : null}
                      <Pressable
                        onPress={() => {
                          setOnDemandOpen(false);
                          setTimeout(() => {
                            setLiveCheckSession({
                              pincode: plan.pincode,
                              tasks: plan.tasks,
                            });
                          }, 320);
                        }}
                        style={styles.smartListCta}
                      >
                        <Text style={styles.smartListCtaText}>
                          {plan.recommendedStores.length === 1
                            ? `Check live price & stock on ${plan.recommendedStores[0].label} →`
                            : `Check live price & stock (${plan.recommendedStores.length} stores) →`}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={handleQueueCartOnly}
                        style={({ pressed }) => [styles.dockSecondaryBtn, pressed && { opacity: 0.78 }]}
                      >
                        <Ionicons name="bookmark-outline" size={15} color="#334155" />
                        <Text style={styles.dockSecondaryBtnText}>Save to cart for later</Text>
                      </Pressable>
                      <Text style={styles.planReassureCentered}>
                        Nothing is ordered until you approve
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })() : (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                onScrollBeginDrag={() => pinInputRef.current?.blur()}
                contentContainerStyle={{ paddingBottom: 16 }}
              >
                <Pressable onPress={() => pinInputRef.current?.blur()} accessible={false}>
                  <Text style={[styles.sectionMiniLabel, { marginBottom: 6 }]}>FOR WHOM</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ gap: 6, marginBottom: 12 }}
                  >
                    {forTargets.map((target) => {
                      const active = onDemandFor === target;
                      const targetPin = getPinForTarget(target);
                      return (
                        <Pressable
                          key={target}
                          onPress={() => {
                            pinInputRef.current?.blur();
                            setOnDemandFor(target);
                            setSelectedPin(targetPin);
                            setPinOverridden(false);
                            triggerPinHighlight(targetPin, false);
                          }}
                          style={[styles.forPill, active && styles.forPillActive]}
                        >
                          <Text style={[styles.forPillText, active && { color: '#FFFFFF' }]}>
                            {target === 'Myself' ? 'Myself' : `For ${target}`}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <View style={[styles.pinSummaryRow, pinHighlight && styles.pinSummaryRowHighlighted]}>
                    <Ionicons name="location" size={15} color="#0F766E" />
                    <TextInput
                      ref={pinInputRef}
                      value={selectedPin}
                      onChangeText={(txt) => {
                        const clean = txt.replace(/[^0-9]/g, '').slice(0, 6);
                        setSelectedPin(clean);
                        setPinOverridden(clean !== getPinForTarget(onDemandFor));
                      }}
                      onBlur={() => {
                        if (/^\d{6}$/.test(selectedPin)) {
                          triggerPinHighlight(selectedPin, false);
                        }
                      }}
                      onSubmitEditing={() => {
                        pinInputRef.current?.blur();
                        triggerPinHighlight(selectedPin, false);
                      }}
                      returnKeyType="done"
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholder="PIN"
                      placeholderTextColor="#94A3B8"
                      style={[styles.pinInlineInput, pinHighlight && { color: '#0F766E' }]}
                    />
                    <Text style={styles.pinAreaText} numberOfLines={1}>
                      {getPinAreaLabel(selectedPin)}
                      {pinOverridden ? ' · edited' : ` · ${onDemandFor}`}
                    </Text>
                    {pinHighlight ? (
                      <View style={styles.pinUpdatedBadge}>
                        <Text style={styles.pinUpdatedBadgeText}>Updated</Text>
                      </View>
                    ) : null}
                    <Pressable
                      onPress={() => {
                        const nextOpen = !pinPickerOpen;
                        setPinPickerOpen(nextOpen);
                        if (nextOpen) setTimeout(() => pinInputRef.current?.focus(), 80);
                        else pinInputRef.current?.blur();
                      }}
                      hitSlop={8}
                    >
                      <Text style={styles.pinChangeLink}>{pinPickerOpen ? 'Done' : 'Change'}</Text>
                    </Pressable>
                  </View>

                  {pinPickerOpen && savedPincodeOptions.length > 0 ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                      {savedPincodeOptions.map((p) => {
                        const active = selectedPin === p.code;
                        return (
                          <Pressable
                            key={p.code}
                            onPress={() => {
                              pinInputRef.current?.blur();
                              setSelectedPin(p.code);
                              setPinOverridden(p.code !== getPinForTarget(onDemandFor));
                              setPinPickerOpen(false);
                              triggerPinHighlight(p.code, false);
                            }}
                            style={[styles.forPill, active && { backgroundColor: '#0F766E' }]}
                          >
                            <Text style={[styles.forPillText, active && { color: '#FFFFFF' }]}>{p.label}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}

                  <View style={styles.carePreSearchStrip}>
                    <Ionicons name="shield-checkmark" size={14} color="#0F766E" />
                    <Text style={styles.carePreSearchText} numberOfLines={2}>
                      {careProfileSummary.headline}
                      {careProfileSummary.chips.length > 0
                        ? ` · ${careProfileSummary.chips.slice(0, 3).join(' · ')}`
                        : ''}
                    </Text>
                  </View>

                  <Text style={[styles.sectionMiniLabel, { marginBottom: 6 }]}>FREQUENCY</Text>
                  <View style={styles.segmentedRow}>
                    {(['One-time', 'Weekly', 'Monthly'] as const).map((freq) => {
                      const active = onDemandSchedule === freq;
                      return (
                        <Pressable
                          key={freq}
                          onPress={() => setOnDemandSchedule(freq)}
                          style={[styles.segmentedBtn, active && styles.segmentedBtnActive]}
                        >
                          <Text style={[styles.segmentedText, active && styles.segmentedTextActive]}>
                            {freq}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Text style={[styles.sectionMiniLabel, { marginBottom: 6 }]}>WHAT DO YOU NEED?</Text>
                  <View style={styles.composerInputWrap}>
                    <TextInput
                      value={onDemandText}
                      onChangeText={setOnDemandText}
                      multiline
                      returnKeyType="done"
                      blurOnSubmit
                      onSubmitEditing={() => Keyboard.dismiss()}
                      placeholder="Type medicines or groceries separated by commas..."
                      placeholderTextColor="#94A3B8"
                      style={styles.composerTextArea}
                    />
                    {onDemandText.length > 0 ? (
                      <Pressable onPress={() => setOnDemandText('')} hitSlop={8} style={styles.composerClearBtn}>
                        <Ionicons name="close-circle" size={18} color="#94A3B8" />
                      </Pressable>
                    ) : null}
                  </View>

                  {quickSearchSuggestions.length > 0 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      contentContainerStyle={{ gap: 6, marginTop: 10 }}
                    >
                      {quickSearchSuggestions.map((sample) => (
                        <Pressable
                          key={sample}
                          onPress={() => void handleRunPlatformSearch(sample)}
                          style={styles.sampleQueryPill}
                        >
                          <Ionicons name="sparkles-outline" size={12} color="#0F766E" />
                          <Text style={styles.sampleQueryText} numberOfLines={1}>
                            {sample}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  ) : null}

                  {searchError ? (
                    <View style={styles.searchErrorBox}>
                      <Ionicons name="warning-outline" size={15} color="#B45309" />
                      <Text style={styles.searchErrorText}>{searchError}</Text>
                    </View>
                  ) : null}

                  <Pressable
                    disabled={onDemandText.trim().length < 2 || searchLoading}
                    onPress={() => void handleRunPlatformSearch()}
                    style={[
                      styles.buildSmartListCta,
                      (onDemandText.trim().length < 2 || searchLoading) && { backgroundColor: '#CBD5E1' },
                    ]}
                  >
                    {searchLoading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="sparkles" size={15} color="#FFFFFF" />
                    )}
                    <Text style={styles.smartListCtaText}>
                      {searchLoading ? 'Building Smart List…' : 'Build Smart List →'}
                    </Text>
                  </Pressable>

                  {searchResult && editingListInput ? (
                    <Pressable
                      onPress={() => setEditingListInput(false)}
                      style={{ alignItems: 'center', paddingVertical: 12 }}
                    >
                      <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#475569' }}>
                        Back to Smart List
                      </Text>
                    </Pressable>
                  ) : null}
                </Pressable>
              </ScrollView>
            )}
          </View>
          {healthSwapSheet && healthSwapSheet.source === 'search' ? (
            <View style={styles.inlineSheetBackdrop}>
              <Pressable style={{ flex: 1 }} onPress={() => setHealthSwapSheet(null)} />
              {renderHealthSwapSheetBody(healthSwapSheet)}
            </View>
          ) : selectedGeneric && onDemandOpen ? (
            <View style={styles.inlineSheetBackdrop}>
              <Pressable style={{ flex: 1 }} onPress={() => setSelectedGeneric(null)} />
              {renderGenericSheetBody(selectedGeneric)}
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>

      {/* Standalone Health Swap Review Sheet (when opened from Active Cart or Compare modal) */}
      <Modal
        visible={Boolean(healthSwapSheet && healthSwapSheet.source === 'cart')}
        transparent
        animationType="slide"
        onRequestClose={() => setHealthSwapSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setHealthSwapSheet(null)} />
          {healthSwapSheet && healthSwapSheet.source === 'cart'
            ? renderHealthSwapSheetBody(healthSwapSheet)
            : null}
        </View>
      </Modal>

      {/* Adapter Health & Sync Status Modal */}
      <Modal
        visible={healthModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setHealthModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Store Status &amp; Price History</Text>
              <Pressable onPress={() => setHealthModalOpen(false)}>
                <Ionicons name="close-circle" size={26} color="#94A3B8" />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.sectionMiniLabel, { marginBottom: 6 }]}>SAVED PRICE OVERVIEW</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                <View style={styles.detailChip}>
                  <Text style={styles.detailChipLabel}>Items</Text>
                  <Text style={styles.detailChipVal}>{cacheOverview?.itemsCount ?? '–'}</Text>
                </View>
                <View style={styles.detailChip}>
                  <Text style={styles.detailChipLabel}>PINs</Text>
                  <Text style={styles.detailChipVal}>{cacheOverview?.pincodes.length ?? '–'}</Text>
                </View>
                <View style={styles.detailChip}>
                  <Text style={styles.detailChipLabel}>Verified</Text>
                  <Text style={styles.detailChipVal}>{cacheOverview?.verifiedOffersCount ?? '–'}</Text>
                </View>
                <View style={styles.detailChip}>
                  <Text style={styles.detailChipLabel}>History</Text>
                  <Text style={styles.detailChipVal}>{cacheOverview?.historyCount ?? '–'}</Text>
                </View>
              </View>
              {(cacheOverview?.pincodes.length || 0) > 0 ? (
                <View style={{ gap: 5, marginBottom: 12 }}>
                  <Text style={styles.sectionMiniLabel}>DELIVERY AREAS</Text>
                  {cacheOverview!.pincodes.map((pc) => (
                    <View key={pc.pincode} style={styles.searchPlatformRow}>
                      <Ionicons name="location-outline" size={16} color="#0F766E" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.searchPlatformName}>
                          {pc.pincode} · {pc.area_label}
                        </Text>
                        <Text style={styles.searchPlatformDetail}>
                          {pc.verified_platforms.length > 0
                            ? `Checked on: ${pc.verified_platforms.map((p) => SEARCH_PLATFORM_LABELS[p] || p).join(', ')}`
                            : 'Not checked yet'}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
              {(cacheOverview?.recentHistory.length || 0) > 0 ? (
                <View style={{ gap: 5, marginBottom: 12 }}>
                  <Text style={styles.sectionMiniLabel}>RECENT PRICE HISTORY ({cacheOverview!.recentHistory.length})</Text>
                  {cacheOverview!.recentHistory.slice(0, 6).map((h) => (
                    <View key={h.id} style={styles.searchPlatformRow}>
                      <PlatformLogo platformKey={h.platform} size={24} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.searchPlatformName} numberOfLines={1}>
                          {h.item_id} · {h.sub_store || SEARCH_PLATFORM_LABELS[h.platform] || h.platform}
                        </Text>
                        <Text style={styles.searchPlatformDetail}>
                          PIN {h.pincode} · {h.pack_label || '–'} · {formatSyncTime(h.observed_at)}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#047857' }}>
                        {h.price !== null ? `₹${h.price}` : h.in_stock === false ? 'Out of stock' : '–'}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {savedPincodeOptions.length > 0 ? (
                <>
                  <Text style={[styles.sectionMiniLabel, { marginBottom: 6 }]}>LAST CHECKED BY AREA</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                    {savedPincodeOptions.map((p) => (
                      <View key={p.code} style={styles.detailChip}>
                        <Text style={styles.detailChipLabel}>{p.label}</Text>
                        <Text style={styles.detailChipVal}>
                          {formatSyncTime(searchHealth?.lastSyncedByPincode?.[p.code])}
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : null}
              <Text style={[styles.sectionMiniLabel, { marginBottom: 6 }]}>CONNECTED STORES ({searchHealth?.adapters.length || 7})</Text>
              <View style={{ gap: 6 }}>
                {(searchHealth?.adapters || []).length === 0 ? (
                  <Text style={styles.emptySub}>
                    Can&apos;t reach the price server right now. Check that your local backend is running.
                  </Text>
                ) : (
                  searchHealth!.adapters.map((a) => (
                    <View
                      key={a.platform}
                      style={[
                        styles.searchPlatformRow,
                        a.state === 'degraded' && styles.searchPlatformRowDown,
                      ]}
                    >
                      <PlatformLogo platformKey={a.platform} size={28} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.searchPlatformName}>
                          {SEARCH_PLATFORM_LABELS[a.platform] || a.platform}
                        </Text>
                        <Text style={styles.searchPlatformDetail}>
                          {a.state === 'degraded'
                            ? a.last_error || `Temporarily paused (${a.consecutive_failures} issues)`
                            : `Updated ${formatSyncTime(a.last_success_at)}`}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.searchTypeBadge,
                          { backgroundColor: a.state === 'degraded' ? '#FEF3C7' : '#DCFCE7' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.searchTypeBadgeText,
                            { color: a.state === 'degraded' ? '#B45309' : '#047857' },
                          ]}
                        >
                          {a.state === 'degraded' ? 'Paused' : 'Available'}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
              <Text style={[styles.sectionMiniLabel, { marginTop: 14, marginBottom: 6 }]}>
                SIGN-IN SESSIONS
              </Text>
              <Pressable
                onPress={() => {
                  resetStoreSession('amazon_now');
                  resetStoreSession('amazon_pharmacy');
                  setHealthModalOpen(false);
                  showToast('Signed out of Amazon — opening Amazon sign-out…', 'info');
                  setTimeout(() => {
                    setInAppBrowser({
                      url: 'https://www.amazon.in/gp/flex/sign-out.html?path=%2Fgp%2Fyourstore%2Fhome&useRedirectOnSuccess=1&signIn=1&action=sign-out',
                      title: 'Amazon Sign Out',
                      subtitle: 'Signs you out of Amazon inside this app',
                      platform: 'amazon_now',
                      showServiceabilityPrompt: false,
                      reopenCreateCart: false,
                    });
                  }, 320);
                }}
                style={styles.resetSessionBtn}
              >
                <PlatformLogo platformKey="amazon_now" size={22} />
                <Text style={styles.resetSessionBtnText}>Sign Out &amp; Reset Amazon Session</Text>
                <Ionicons name="log-out-outline" size={16} color="#B45309" />
              </Pressable>
              <Pressable
                onPress={() => {
                  resetStoreSession('tata1mg');
                  setHealthModalOpen(false);
                  showToast('Tata 1mg session reset — opening login page…', 'info');
                  setTimeout(() => {
                    setInAppBrowser({
                      url: 'https://www.1mg.com/cart',
                      title: 'Tata 1mg Session',
                      subtitle: 'Refresh or re-login to your Tata 1mg account',
                      platform: 'tata1mg',
                      showServiceabilityPrompt: false,
                      reopenCreateCart: false,
                    });
                  }, 320);
                }}
                style={[styles.resetSessionBtn, { marginTop: 8 }]}
              >
                <PlatformLogo platformKey="tata1mg" size={22} />
                <Text style={styles.resetSessionBtnText}>Reset Tata 1mg Session</Text>
                <Ionicons name="refresh-outline" size={16} color="#B45309" />
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {liveCheckSession ? (
        <LiveCheckWebViewModal
          visible={Boolean(liveCheckSession)}
          pincode={liveCheckSession.pincode}
          tasks={liveCheckSession.tasks}
          onSnapshotCaptured={(item: LiveCheckResultItem) => {
            const pin = liveCheckSession.pincode;
            const cluster = resolveClusterForPin(pin);
            // Never auto-poison Firestore serviceability from a mobile-web guest/fallback screen.
            if (item.status === 'not_serviceable') return;
            const stableCanonicalId =
              item.task.canonicalId && !/^swap-\d+-\d+$/.test(item.task.canonicalId)
                ? item.task.canonicalId
                : toCanonicalSlugId(item.task.category, item.task.itemName);
            const discoveryAliases = Array.from(
              new Set(
                [item.task.itemName, item.task.query, item.matchedTitle]
                  .filter((v): v is string => Boolean(v && v.trim().length >= 2))
                  .map((v) => v.trim())
              )
            );
            if (
              item.status === 'captured' &&
              item.price !== null &&
              /^https:\/\//i.test(item.sourceUrl)
            ) {
              catalogApi.submitSnapshot({
                canonicalId: stableCanonicalId,
                itemName: item.task.itemName,
                category: item.task.category,
                aliases: discoveryAliases,
                platform: item.task.platform,
                subStore: item.subStoreLabel,
                packLabel: item.matchedPack || item.task.packLabel || null,
                confirmedPin: item.confirmedPin || pin,
                pincode: pin,
                pincodeCluster: cluster,
                price: item.price,
                mrpPrice: item.mrpPrice ?? item.price,
                inStock: item.inStock !== false,
                availableQty: item.availableQty,
                maxOrderQty: item.maxOrderQty,
                sourceUrl: item.sourceUrl,
              });
              emitFlywheelEvent('stock_outcome', {
                storeKey: mapSearchPlatformToStore(item.task.platform),
                inStock: item.inStock !== false,
                itemName: item.task.itemName,
              });
            } else if (item.status === 'out_of_stock') {
              catalogApi.submitSnapshot({
                canonicalId: stableCanonicalId,
                itemName: item.task.itemName,
                category: item.task.category,
                aliases: discoveryAliases,
                platform: item.task.platform,
                subStore: item.subStoreLabel,
                packLabel: item.matchedPack || item.task.packLabel || null,
                confirmedPin: item.confirmedPin || pin,
                pincode: pin,
                pincodeCluster: cluster,
                availableQty: 0,
                inStock: false,
              });
              emitFlywheelEvent('stock_outcome', {
                storeKey: mapSearchPlatformToStore(item.task.platform),
                inStock: false,
                itemName: item.task.itemName,
              });
            }
          }}
          onComplete={(results, addToCart) => {
            const pin = liveCheckSession.pincode;
            const targetMemberId = resolveTargetMemberId(onDemandFor);
            setLiveCheckSession(null);
            if (addToCart) {
              let added = 0;
              results.forEach((r) => {
                if (r.status === 'captured' && r.price !== null) {
                  const addQty = Math.max(1, r.recommendedQty || 1);
                  const viaStore = r.subStoreLabel || r.task.platformLabel;
                  const pinNote = r.confirmedPin || pin;
                  addResolvedCartItem({
                    canonicalId: r.task.canonicalId,
                    sourceNoteId: activeSourceNoteId || undefined,
                    category: r.task.category === 'medicine' ? 'Medicine' : 'Grocery',
                    name: r.matchedTitle || r.task.itemName,
                    packLabel: r.matchedPack || r.task.requestedQty,
                    store: mapSearchPlatformToStore(r.task.platform),
                    subStoreLabel: viaStore,
                    confirmedPin: pinNote,
                    price: r.price,
                    mrp: r.mrpPrice ?? r.price,
                    priceVerified: true,
                    qty: addQty,
                    replaceQty: true,
                    url: r.sourceUrl,
                    originalSpoken: r.task.itemName,
                    forMemberId: targetMemberId,
                    forMemberName: onDemandFor,
                    whySuggested: `Verified live on ${viaStore} (${pinNote})${
                      r.quantityNote && addQty > 1 ? ` · ${r.quantityNote}` : ''
                    }`,
                  });
                  added += 1;
                }
              });
              if (added > 0) {
                if (activeSourceNoteId) {
                  markVoiceNoteParsed(activeSourceNoteId);
                  setActiveSourceNoteId(null);
                }
                setTab('active');
                showToast(`Added ${added} verified item${added === 1 ? '' : 's'} to Cart`, 'success');
              }
            } else {
              setTimeout(() => setOnDemandOpen(true), 320);
            }
            if (onDemandText.trim().length >= 2) {
              setTimeout(() => {
                void handleRunPlatformSearch(onDemandText, pin);
              }, 350);
            }
          }}
          onClose={() => {
            const pin = liveCheckSession.pincode;
            setLiveCheckSession(null);
            setTimeout(() => setOnDemandOpen(true), 320);
            if (onDemandText.trim().length >= 2) {
              setTimeout(() => {
                void handleRunPlatformSearch(onDemandText, pin);
              }, 350);
            }
          }}
        />
      ) : null}

      {inAppBrowser ? (
        <InAppBrowserModal
          visible={Boolean(inAppBrowser)}
          url={inAppBrowser.url}
          title={inAppBrowser.title}
          subtitle={inAppBrowser.subtitle}
          pincode={inAppBrowser.pincode}
          expectedPrice={inAppBrowser.expectedPrice}
          requestedPacks={inAppBrowser.requestedPacks}
          packLabel={inAppBrowser.packLabel}
          showServiceabilityPrompt={Boolean(inAppBrowser.showServiceabilityPrompt)}
          onConfirmOrder={
            inAppBrowser.isCheckoutStore
              ? () => {
                  const store = inAppBrowser.isCheckoutStore!;
                  const order = completeStoreOrder(store, {
                    confirmedVia: 'webview_manual_confirm',
                    pincode: inAppBrowser.pincode || selectedPin,
                  });
                  setInAppBrowser(null);
                  setTab('history');
                  showToast(
                    order
                      ? `Order saved to History · ₹${order.total}${order.saved > 0 ? ` (Saved ₹${order.saved})` : ''}`
                      : 'Order recorded!',
                    'success'
                  );
                }
              : undefined
          }
          onReportStockCap={
            inAppBrowser.platform && inAppBrowser.pincode && inAppBrowser.canonicalId
              ? (maxQty) => {
                  const plat = inAppBrowser.platform!;
                  const pin = inAppBrowser.pincode!;
                  const canonicalId = inAppBrowser.canonicalId!;
                  const cluster = resolveClusterForPin(pin);
                  catalogApi.submitSnapshot({
                    canonicalId,
                    platform: plat,
                    pincode: pin,
                    pincodeCluster: cluster,
                    maxOrderQty: maxQty,
                    availableQty: maxQty,
                    inStock: maxQty > 0,
                  });
                  showToast(
                    maxQty === 0
                      ? `${inAppBrowser.title} marked out of stock (30 min)`
                      : `Saved ${inAppBrowser.title} limit: max ${maxQty} — split rest`,
                    'info'
                  );
                  if (onDemandText.trim().length >= 2) {
                    setTimeout(() => {
                      void handleRunPlatformSearch(onDemandText, pin);
                    }, 350);
                  }
                }
              : undefined
          }
          onVerifyServiceability={
            inAppBrowser.platform &&
            inAppBrowser.pincode &&
            /^[1-9]\d{5}$/.test(inAppBrowser.pincode)
              ? (delivers) => {
                  const plat = inAppBrowser.platform!;
                  const pin = inAppBrowser.pincode!;
                  const label = inAppBrowser.title;

                  // 1. Optimistic local state update (instant UI feedback + Kirana fallback trigger)
                  setSearchResult((prev) => {
                    if (!prev) return prev;
                    const qcSet = new Set<CatalogPlatformKey>(['blinkit', 'zepto', 'firstclub', 'flipkart']);
                    const qcStatus = new Map<CatalogPlatformKey, string>();
                    const updatedResults = prev.results.map((g) => {
                      const updatedPlatforms = g.platformResults.map((pr) => {
                        const nextPr =
                          pr.platform === plat
                            ? {
                                ...pr,
                                status: (delivers ? 'ok' : 'not_serviceable') as typeof pr.status,
                                serviceable: delivers,
                                confidence: 'verified_webview' as const,
                                verificationSource: 'webview_verified' as const,
                                error: delivers ? undefined : `${label} marked unavailable for ${pin}`,
                              }
                            : pr;
                        if (qcSet.has(nextPr.platform)) {
                          qcStatus.set(nextPr.platform, nextPr.status);
                        }
                        return nextPr;
                      });
                      return { ...g, platformResults: updatedPlatforms };
                    });
                    const allQcDown =
                      qcStatus.size >= 4 &&
                      ['blinkit', 'zepto', 'firstclub', 'flipkart'].every(
                        (p) => qcStatus.get(p as CatalogPlatformKey) === 'not_serviceable'
                      );
                    return {
                      ...prev,
                      results: updatedResults,
                      summary: {
                        ...prev.summary,
                        kiranaFallbackRecommended: allQcDown,
                      },
                    };
                  });

                  showToast(
                    delivers
                      ? `${label} confirmed for ${pin}`
                      : `${label} marked unavailable for ${pin}`,
                    delivers ? 'success' : 'info'
                  );

                  // 2. Persist via POST /api/v1/catalog/snapshot (sets 30-day TTL on false, clears on true)
                  catalogApi
                    .submitServiceabilitySnapshot({
                      platform: plat,
                      pincode: pin,
                      serviceable: delivers,
                    })
                    .then(() => {
                      catalogApi.health().then((h) => setSearchHealth(h)).catch(() => undefined);
                      if (onDemandText.trim().length >= 2) {
                        void handleRunPlatformSearch(onDemandText, pin);
                      }
                    });
                }
              : undefined
          }
          onAutoDetected={
            inAppBrowser.platform &&
            inAppBrowser.pincode &&
            /^[1-9]\d{5}$/.test(inAppBrowser.pincode)
              ? (signal) => {
                  const plat = inAppBrowser.platform!;
                  const pin = inAppBrowser.pincode!;
                  if (signal.serviceable !== null) {
                    catalogApi
                      .updateServiceability({
                        platform: plat,
                        pincode: pin,
                        status: signal.serviceable ? 'serviceable' : 'not_serviceable',
                        verificationSource: 'webview_auto',
                        note: `Auto-detected inside WebView for PIN ${pin}.`,
                      })
                      .then(() => {
                        catalogApi.health().then((h) => setSearchHealth(h)).catch(() => undefined);
                      })
                      .catch(() => undefined);
                  }
                  if (
                    (signal.detectedPrice ||
                      signal.availableQty !== null ||
                      signal.maxOrderQty !== null ||
                      signal.inStock === false) &&
                    inAppBrowser.canonicalId &&
                    /^https:\/\//i.test(signal.sourceUrl)
                  ) {
                    const cluster = resolveClusterForPin(pin);
                    catalogApi.submitSnapshot({
                      canonicalId: inAppBrowser.canonicalId,
                      platform: plat,
                      pincode: pin,
                      pincodeCluster: cluster,
                      price: signal.detectedPrice ?? undefined,
                      availableQty: signal.availableQty,
                      maxOrderQty: signal.maxOrderQty,
                      inStock: signal.inStock !== false && signal.serviceable !== false,
                      sourceUrl: signal.sourceUrl,
                    });
                    if (
                      (signal.availableQty !== null || signal.maxOrderQty !== null) &&
                      onDemandText.trim().length >= 2
                    ) {
                      setTimeout(() => {
                        void handleRunPlatformSearch(onDemandText, pin);
                      }, 350);
                    }
                  }
                }
              : undefined
          }
          onClose={() => {
            const shouldReopen = Boolean(inAppBrowser.reopenCreateCart);
            setInAppBrowser(null);
            if (shouldReopen) {
              setTimeout(() => setOnDemandOpen(true), 320);
            }
          }}
        />
      ) : null}

      {activeAssistPlatform ? (() => {
        const pocKey: PoCPlatformKey =
          activeAssistPlatform === 'tata_1mg' ? 'tata_1mg' : 'amazon_pharmacy';
        const config =
          activeAssistPlatform === 'amazon_now'
            ? {
                ...POC_PLATFORMS.amazon_pharmacy,
                displayName: 'Amazon',
                launchButtonLabel: 'Open Amazon & Add Items',
              }
            : POC_PLATFORMS[pocKey];
        const realCartUrl =
          pocKey === 'tata_1mg'
            ? 'https://www.1mg.com/cart'
            : 'https://www.amazon.in/gp/cart/view.html';
        return (
        <CoPilotWebViewModal
          visible={Boolean(activeAssistPlatform)}
          platformConfig={config}
          selectedItems={activeAssistItems}
          quantities={activeAssistQuantities}
          itemUrls={Object.fromEntries(activeAssistItems.map((i) => [i.id, i.defaultUrl]))}
          cartUrl={realCartUrl}
          pinCode={selectedPin || parentPinCode || DEFAULT_PARENT_PIN}
          onUpdateItemUrl={() => undefined}
          onClose={() => setActiveAssistPlatform(null)}
          onSwitchPlatform={(next) => setActiveAssistPlatform(next)}
          onUrlLoaded={() => undefined}
          onAutoAddAttempt={() => undefined}
          onManualMarkAdded={() => undefined}
          onUpiIntent={() => undefined}
          onGoToCart={() => undefined}
          onOrderConfirmed={(_platform, source, orderId) => {
            const order = completeStoreOrder(activeAssistPlatform, {
              externalOrderId: orderId,
              confirmedVia: source,
              pincode: selectedPin,
            });
            setActiveAssistPlatform(null);
            setTab('history');
            showToast(
              order
                ? `Order saved · ₹${order.total}${order.saved > 0 ? ` (Saved ₹${order.saved})` : ''}!`
                : 'Order assist completed!',
              'success'
            );
          }}
        />
        );
      })() : null}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 120, gap: 12 },
  cartHeroCard: {
    borderRadius: 22,
    padding: 18,
    gap: 14,
    ...SHADOWS.card,
  },
  cartHeroKicker: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.78)',
    letterSpacing: 0.7,
  },
  cartHeroAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.7,
    marginTop: 2,
  },
  cartHeroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  cartHeroPillText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F766E',
  },
  cartHeroStats: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.16)',
    paddingTop: 12,
  },
  cartHeroStatNum: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  cartHeroStatLbl: {
    fontSize: 11.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.76)',
  },
  cartHeroDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  heroCard: { borderRadius: 18, padding: 16 },
  heroRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroKicker: { color: 'rgba(255,255,255,0.72)', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  heroValue: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', marginTop: 2 },
  heroSubValue: { color: '#A7F3D0', fontSize: 18, fontWeight: '800', marginTop: 2 },
  heroFooter: { flexDirection: 'row', gap: 10, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.14)' },
  heroMetaLabel: { color: 'rgba(255,255,255,0.68)', fontSize: 11 },
  heroMetaVal: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  intelStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#ECFDF5', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#A7F3D0' },
  intelIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#10B981', alignItems: 'center', justifyContent: 'center' },
  intelTitle: { fontSize: 12.5, fontWeight: '800', color: '#065F46' },
  intelSub: { fontSize: 11.5, color: '#047857', marginTop: 1 },
  tuneLink: { fontSize: 12, fontWeight: '800', color: '#065F46' },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 11, borderWidth: 1, borderColor: '#E2E8F0' },
  actionBtnPrimary: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  actionBtnText: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  headerNewCartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#0F766E',
    borderWidth: 1,
    borderTopColor: '#2DD4BF',
    borderColor: '#0D655E',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 4,
  },
  headerNewCartText: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
  quietStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  quietStripText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#115E59' },
  quietStripLink: { fontSize: 12, fontWeight: '700', color: '#0F766E' },
  tabs: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 14,
    backgroundColor: '#EAF0ED',
  },
  tabPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabPillActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  tabText: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  tabTextActive: { color: '#0F172A' },
  storeCard: {
    borderRadius: 20,
    padding: 15,
    gap: 11,
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderWidth: 1,
    borderTopColor: '#FFFFFF',
    borderColor: COLORS.cardBorder,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.09,
    shadowRadius: 20,
    elevation: 3,
  },
  emptyCard: {
    borderRadius: 20,
    padding: 26,
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderTopColor: '#FFFFFF',
    borderColor: COLORS.cardBorder,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.07,
    shadowRadius: 18,
    elevation: 2,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: COLORS.obsidian, marginTop: 4 },
  emptySub: { fontSize: 12.5, color: '#64748B', textAlign: 'center' },
  storeHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  storeLogoFrame: {
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  storeLogoFallback: { borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  storeLogoText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: -0.3 },
  storeDot: { width: 10, height: 10, borderRadius: 5 },
  storeTitle: { fontSize: 15, fontWeight: '800', color: COLORS.obsidian },
  assistBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  assistBtnText: { fontSize: 12, fontWeight: '700' },
  itemCard: {
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#FBFEFD',
    borderWidth: 1,
    borderTopColor: '#FFFFFF',
    borderColor: 'rgba(15, 118, 110, 0.10)',
    gap: 10,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  itemTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  itemThumb: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  itemActionBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6, borderTopWidth: 1, borderTopColor: '#F1F5F9', gap: 8 },
  swapStrip: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filterBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#DCFCE7', borderWidth: 1, borderColor: '#6EE7B7' },
  filterBadgeText: { fontSize: 10.5, fontWeight: '800', color: '#065F46' },
  itemRowSwapSuggested: { backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderTopColor: '#FDE68A', marginVertical: 3, paddingVertical: 10, paddingHorizontal: 10 },
  itemRowSwapApplied: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#6EE7B7', borderTopColor: '#6EE7B7', marginVertical: 3, paddingVertical: 10, paddingHorizontal: 10 },
  itemName: { fontSize: 14, fontWeight: '700', color: COLORS.obsidian },
  pricePendingPill: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', marginTop: 2 },
  pricePendingText: { fontSize: 11.5, fontWeight: '700', color: '#B45309' },
  itemMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  struck: { textDecorationLine: 'line-through', color: '#94A3B8' },
  pctBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: 'rgba(16,185,129,0.25)' },
  pctBadgeText: { fontSize: 11, fontWeight: '800', color: '#A7F3D0' },
  heroMrp: { color: 'rgba(255,255,255,0.58)', fontSize: 11, textDecorationLine: 'line-through', marginTop: 1 },
  confBadge: { fontSize: 10.5, fontWeight: '800', color: '#047857', backgroundColor: '#ECFDF5', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  sourcePill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#F1F5F9' },
  sourcePillVoice: { backgroundColor: '#E6F7F4', borderWidth: 1, borderColor: '#99F6E4' },
  sourcePillText: { fontSize: 10.5, fontWeight: '700', color: '#475569' },
  sectionMiniLabel: { fontSize: 10.5, fontWeight: '800', color: '#64748B', letterSpacing: 0.5 },
  productHero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, marginBottom: 12 },
  productImageFrame: { width: 72, height: 80, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  detailChip: { flex: 1, backgroundColor: '#F8FAFC', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: '#E2E8F0' },
  detailChipLabel: { fontSize: 10, fontWeight: '700', color: '#64748B', textTransform: 'uppercase' },
  detailChipVal: { fontSize: 12.5, fontWeight: '700', color: COLORS.obsidian, marginTop: 2 },
  productIconBox: { width: 64, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  productHeroName: { fontSize: 16, fontWeight: '800', color: COLORS.obsidian },
  confidenceBox: { backgroundColor: '#F8FAFC', borderRadius: 14, padding: 12, gap: 6, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 8 },
  confTrack: { height: 8, borderRadius: 999, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  swapPill: { marginTop: 6, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: '#FEF3C7', borderWidth: 1.5, borderColor: '#F59E0B' },
  swapPillApplied: { backgroundColor: '#DCFCE7', borderColor: '#10B981' },
  swapLink: { fontSize: 12, fontWeight: '800', color: '#92400E' },
  compareSwapBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 10, backgroundColor: '#E6F7F4', borderWidth: 1, borderColor: '#99F6E4' },
  compareSwapBtnText: { fontSize: 11.5, fontWeight: '700', color: '#0F766E' },
  genericBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  genericBadgeText: { flex: 1, fontSize: 11.5, fontWeight: '700', color: '#0F766E' },
  guardrailCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  guardrailKicker: { fontSize: 9.5, fontWeight: '800', color: '#B45309', letterSpacing: 0.4 },
  guardrailText: { fontSize: 11.5, fontWeight: '600', color: '#78350F', marginTop: 1 },
  guardrailAddBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#0F766E' },
  guardrailAddText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
  cmpCol: { flex: 1, backgroundColor: '#F8FAFC', borderRadius: 14, padding: 11, borderWidth: 1, borderColor: '#E2E8F0', gap: 4 },
  cmpColRecommended: { backgroundColor: '#ECFDF5', borderColor: '#10B981', borderWidth: 1.5 },
  cmpKicker: { fontSize: 10, fontWeight: '800', color: '#64748B', letterSpacing: 0.5 },
  cmpName: { fontSize: 13.5, fontWeight: '800', color: COLORS.obsidian },
  cmpPrice: { fontSize: 16, fontWeight: '800', color: COLORS.obsidian },
  cmpSummary: { fontSize: 11.5, fontWeight: '600', color: '#334155', marginTop: 2 },
  cmpBullet: { fontSize: 11, color: '#475569' },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 999,
    padding: 3,
    gap: 2,
  },
  qtyStepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyStepBtnPlus: {
    backgroundColor: '#0F766E',
    borderColor: '#0F766E',
  },
  qtyText: { fontSize: 14, fontWeight: '800', color: COLORS.obsidian, minWidth: 28, textAlign: 'center' },
  simulateBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' },
  simulateBarText: { fontSize: 12.5, fontWeight: '700', color: '#047857' },
  voiceCard: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9', gap: 8 },
  reqHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  detectedChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#F1F5F9' },
  detectedChipText: { fontSize: 11, fontWeight: '600', color: '#334155' },
  reqRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9', gap: 10 },
  buildBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#ECFDF5' },
  buildBtnText: { fontSize: 12, fontWeight: '700', color: '#047857' },
  handledBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#F1F5F9' },
  handledBadgeText: { fontSize: 11.5, fontWeight: '700', color: '#475569' },
  secondaryPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1' },
  secondaryPillText: { fontSize: 11.5, fontWeight: '700', color: '#334155' },
  reorderBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#F1F5F9' },
  reorderBtnText: { fontSize: 11.5, fontWeight: '700', color: COLORS.obsidian },
  compareBlock: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  offerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: '#F8FAFC' },
  offerRowBest: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' },
  offerStore: { fontSize: 12.5, fontWeight: '600', color: '#475569' },
  offerPrice: { fontSize: 13, fontWeight: '800', color: COLORS.obsidian },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '78%' },
  createCartSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 18, paddingTop: 10, maxHeight: '92%' },
  createCartSheetExpanded: { height: '90%', flexShrink: 0 },
  sheetDragHandle: { width: 38, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1', alignSelf: 'center', marginBottom: 10 },
  createCartHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  createCartTitle: { fontSize: 20, fontWeight: '800', color: COLORS.obsidian, letterSpacing: -0.4 },
  contextBarWrap: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 10 },
  contextPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4', flexShrink: 1 },
  contextPillHighlighted: { backgroundColor: '#CCFBF1', borderColor: '#0F766E' },
  contextPillText: { fontSize: 12.5, fontWeight: '700', color: '#0F766E' },
  contextMetaPill: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 999, backgroundColor: '#F1F5F9' },
  contextMetaPillText: { fontSize: 11.5, fontWeight: '700', color: '#475569' },
  contextEditBtn: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  contextEditText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  inlinePickerDrawer: { padding: 11, borderRadius: 14, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', gap: 9, marginBottom: 10 },
  segmentedRow: { flexDirection: 'row', backgroundColor: '#F1F5F9', padding: 3, borderRadius: 12, marginBottom: 14 },
  segmentedBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  segmentedBtnActive: { backgroundColor: '#FFFFFF', ...SHADOWS.card },
  segmentedText: { fontSize: 12.5, fontWeight: '600', color: '#64748B' },
  segmentedTextActive: { color: COLORS.obsidian, fontWeight: '800' },
  composerInputWrap: { position: 'relative' },
  composerTextArea: { borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: 15, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, paddingRight: 36, minHeight: 96, fontSize: 15, lineHeight: 21, color: COLORS.obsidian, backgroundColor: '#F8FAFC', textAlignVertical: 'top' },
  composerClearBtn: { position: 'absolute', top: 10, right: 10 },
  buildSmartListCta: { marginTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: '#0F766E', borderWidth: 1, borderTopColor: '#2DD4BF', borderColor: '#0D655E', borderRadius: 15, paddingVertical: 15, shadowColor: '#0F766E', shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  stickyDock: { marginHorizontal: -18, paddingHorizontal: 18, paddingTop: 14, paddingBottom: Platform.OS === 'ios' ? 24 : 16, backgroundColor: 'rgba(255,255,255,0.98)', borderTopWidth: 1.2, borderTopColor: 'rgba(15,118,110,0.14)', gap: 9, shadowColor: '#0F766E', shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: -6 }, elevation: 10 },
  dockSecondaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 13, paddingVertical: 11 },
  dockSecondaryBtnText: { fontSize: 13.5, fontWeight: '700', color: '#334155' },
  planReassureCentered: { fontSize: 12, color: '#64748B', textAlign: 'center', lineHeight: 16, marginTop: 1 },
  removeItemBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  swappedUndoRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  swappedUndoLabel: { flex: 1, fontSize: 11.5, color: '#64748B', fontWeight: '500' },
  undoSwapPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1' },
  undoSwapPillText: { fontSize: 11.5, fontWeight: '700', color: '#334155' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.obsidian },
  forPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#F1F5F9' },
  forPillActive: { backgroundColor: COLORS.obsidian },
  forPillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  pinInput: { width: 82, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#F8FAFC', fontSize: 12, fontWeight: '700', color: COLORS.obsidian, textAlign: 'center' },
  pinSummaryRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1.5, borderColor: '#E2E8F0' },
  pinSummaryRowHighlighted: { backgroundColor: '#F0FDFA', borderColor: '#0F766E' },
  pinUpdatedBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: '#CCFBF1' },
  pinUpdatedBadgeText: { fontSize: 9.5, fontWeight: '800', color: '#0F766E' },
  pinInlineInput: { fontSize: 13, fontWeight: '800', color: COLORS.obsidian, minWidth: 58, paddingVertical: 0 },
  pinAreaText: { flex: 1, fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  pinChangeLink: { fontSize: 11.5, fontWeight: '800', color: '#0F766E' },
  textArea: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 14, padding: 12, minHeight: 84, fontSize: 14, color: COLORS.obsidian, backgroundColor: '#F8FAFC', textAlignVertical: 'top' },
  primaryCta: { marginTop: 12, backgroundColor: '#0F766E', borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  primaryCtaText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  searchStatusPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  searchStatusDot: { width: 6, height: 6, borderRadius: 3 },
  searchStatusText: { fontSize: 11.5, fontWeight: '700' },
  sampleQueryPill: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 250, paddingHorizontal: 11, paddingVertical: 6.5, borderRadius: 999, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4' },
  sampleQueryText: { fontSize: 12, fontWeight: '600', color: '#0F766E' },
  searchPlatformsBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 13, borderRadius: 14, backgroundColor: '#F0FDFA', borderWidth: 1.5, borderColor: '#0F766E' },
  searchPlatformsBtnText: { fontSize: 13.5, fontWeight: '800', color: '#0F766E' },
  searchErrorBox: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' },
  searchErrorText: { flex: 1, fontSize: 11.5, color: '#92400E', fontWeight: '600' },
  searchResultsWrap: { marginTop: 14, gap: 10, paddingBottom: 8 },
  degradedBanner: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8, borderRadius: 10, backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FCD34D' },
  degradedBannerText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#92400E' },
  partialBanner: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 10, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FCD34D' },
  partialBannerText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#92400E', lineHeight: 15 },
  searchGroupCard: { padding: 12, borderRadius: 14, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', gap: 7 },
  searchGroupTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.obsidian },
  searchGroupMeta: { fontSize: 11, color: '#64748B', marginTop: 1 },
  searchTypeBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  searchTypeBadgeText: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.4 },
  searchFlagPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#DCFCE7' },
  searchFlagText: { fontSize: 10.5, fontWeight: '700', color: '#065F46' },
  searchSwapHint: { flexDirection: 'row', alignItems: 'center', gap: 5, padding: 8, borderRadius: 10, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4' },
  searchSwapHintText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#0F766E' },
  searchPlatformRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  searchPlatformRowDown: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  searchPlatformRowMuted: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0', opacity: 0.82 },
  searchNotServTag: { fontSize: 9, fontWeight: '800', color: '#64748B', backgroundColor: '#E2E8F0', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },
  searchUnknownTag: { fontSize: 9, fontWeight: '800', color: '#1D4ED8', backgroundColor: '#DBEAFE', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },
  basketSummaryCard: { padding: 11, borderRadius: 12, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' },
  basketSummaryCardMuted: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 10, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  basketSummaryMutedText: { flex: 1, fontSize: 11, fontWeight: '600', color: '#475569', lineHeight: 15 },
  basketSummaryKicker: { fontSize: 10, fontWeight: '800', color: '#065F46', letterSpacing: 0.4 },
  basketSummaryTotal: { fontSize: 13, fontWeight: '800', color: '#047857' },
  basketSummaryRowText: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  estimateMicroLine: { fontSize: 10.5, color: '#64748B', fontStyle: 'italic', marginTop: 1, paddingHorizontal: 2 },
  collapseToggle: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, paddingHorizontal: 2 },
  collapseToggleText: { fontSize: 11.5, fontWeight: '700', color: '#0F766E' },
  collapseToggleMuted: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 3, paddingHorizontal: 2 },
  collapseToggleMutedText: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  livePilotCard: { padding: 13, borderRadius: 16, backgroundColor: '#F0FDFA', borderWidth: 1.5, borderColor: '#5EEAD4', gap: 8 },
  livePilotKicker: { fontSize: 10, fontWeight: '800', color: '#0F766E', letterSpacing: 0.5 },
  livePilotMeta: { fontSize: 10.5, fontWeight: '700', color: '#0F766E' },
  livePilotStoreRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#99F6E4' },
  livePilotStoreText: { fontSize: 12.5, fontWeight: '800', color: COLORS.obsidian },
  livePilotStoreReason: { fontSize: 11.5, fontWeight: '600', color: '#0F766E', marginTop: 1 },
  livePilotEvidence: { fontSize: 10.5, color: '#64748B', fontWeight: '600', marginTop: 2 },
  liveReadyPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: '#DCFCE7' },
  liveReadyPillText: { fontSize: 9.5, fontWeight: '800', color: '#047857' },
  livePilotSkipped: { fontSize: 12, color: '#64748B', fontWeight: '500', lineHeight: 16.5 },
  livePilotSub: { fontSize: 11, color: '#115E59', lineHeight: 15 },
  livePilotCta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#0F766E', borderRadius: 12, paddingVertical: 11 },
  livePilotCtaText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  careCheckBanner: { padding: 13, borderRadius: 16, backgroundColor: '#F8FAFC', borderWidth: 1.5, borderColor: '#CBD5E1', gap: 6 },
  careCheckIconWrap: { width: 22, height: 22, borderRadius: 7, backgroundColor: '#0F766E', alignItems: 'center', justifyContent: 'center' },
  careCheckKicker: { fontSize: 10, fontWeight: '800', color: '#0F766E', letterSpacing: 0.6 },
  careTargetPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: '#E2E8F0' },
  careTargetPillText: { fontSize: 10, fontWeight: '800', color: '#334155' },
  careCheckTitle: { fontSize: 13, fontWeight: '800', color: COLORS.obsidian },
  careProfileChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' },
  careProfileChipText: { fontSize: 10.5, fontWeight: '700', color: '#065F46' },
  careCheckFooter: { fontSize: 10.5, color: '#64748B', lineHeight: 14.5 },
  unifiedPlanCard: { padding: 14, borderRadius: 16, backgroundColor: '#F8FAFC', borderWidth: 1.5, borderColor: '#CBD5E1', gap: 12 },
  unifiedPlanHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  unifiedPlanTitle: { fontSize: 14, fontWeight: '800', color: COLORS.obsidian },
  unifiedPlanCount: { fontSize: 12, fontWeight: '700', color: '#475569' },
  unifiedPlanCountPill: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  smartListCard: { borderRadius: 22, backgroundColor: '#FFFFFF', borderWidth: 1, borderTopColor: '#FFFFFF', borderColor: 'rgba(15,118,110,0.14)', flexShrink: 0, overflow: 'hidden', shadowColor: '#0F766E', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.10, shadowRadius: 22, elevation: 4 },
  smartListHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(15,118,110,0.10)' },
  smartListKickerRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 3 },
  smartListKicker: { fontSize: 11.5, fontWeight: '800', color: '#0F766E', letterSpacing: 0.8 },
  smartListTitle: { fontSize: 15.5, fontWeight: '800', color: '#0B1F1E', letterSpacing: -0.25, lineHeight: 21 },
  smartListPin: { fontSize: 14, fontWeight: '600', color: '#5E7572' },
  smartListSub: { fontSize: 12.5, color: '#526B68', fontWeight: '500', lineHeight: 18, marginTop: 1 },
  smartListFooter: { backgroundColor: '#F6FBFA', borderTopWidth: 1, borderTopColor: 'rgba(15,118,110,0.10)', paddingHorizontal: 16, paddingVertical: 15, gap: 9 },
  smartListFooterLabel: { fontSize: 13.5, fontWeight: '800', color: '#0B1F1E', letterSpacing: -0.1 },
  storeStripRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  storeMiniChip: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingVertical: 7.5, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(15,118,110,0.18)', shadowColor: '#0F766E', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 1 },
  storeMiniChipText: { fontSize: 13, fontWeight: '700', color: '#0B1F1E' },
  storeEvidenceTiny: { fontSize: 12, color: '#0F766E', fontWeight: '600', lineHeight: 17 },
  smartListCta: { marginTop: 4, backgroundColor: '#0F766E', borderWidth: 1, borderTopColor: '#2DD4BF', borderColor: '#0D655E', borderRadius: 15, paddingVertical: 14.5, alignItems: 'center', justifyContent: 'center', shadowColor: '#0F766E', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.28, shadowRadius: 14, elevation: 4 },
  smartListCtaText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.1 },
  planStepSection: { gap: 6 },
  planStepDivider: { borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 11, gap: 4 },
  planStepHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  planStepNum: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#CCFBF1', alignItems: 'center', justifyContent: 'center' },
  planStepNumText: { fontSize: 11, fontWeight: '800', color: '#0F766E' },
  planStepLabel: { fontSize: 10.5, fontWeight: '800', color: '#0F766E', letterSpacing: 0.5 },
  planStepSub: { fontSize: 11, color: '#475569', fontWeight: '500', marginTop: 1, lineHeight: 15 },
  priorityRuleBanner: { flexDirection: 'row', alignItems: 'center', gap: 7, marginHorizontal: 16, marginTop: 12, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4' },
  priorityRuleText: { flex: 1, fontSize: 11.5, color: '#115E59', fontWeight: '600', lineHeight: 16 },
  priorityConflictCount: { fontSize: 11.5, color: '#0369A1', fontWeight: '700' },
  collisionNoteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5, marginTop: 2 },
  collisionNoteText: { flex: 1, fontSize: 11.5, color: '#0369A1', fontWeight: '600', lineHeight: 16 },
  planReassureNote: { fontSize: 12, color: '#64748B', lineHeight: 17 },
  carePreviewList: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, gap: 13, flexShrink: 0 },
  carePreviewRow: { gap: 8, paddingBottom: 13, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  carePreviewTopLine: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  carePreviewDot: { width: 8, height: 8, borderRadius: 4 },
  carePreviewName: { fontSize: 15, fontWeight: '800', color: COLORS.obsidian, letterSpacing: -0.2, lineHeight: 20 },
  carePreviewQty: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  carePreviewSwapLink: { fontSize: 12, fontWeight: '700', color: '#0F766E', marginTop: 1 },
  carePreviewPrice: { fontSize: 14.5, fontWeight: '800', color: COLORS.obsidian },
  carePreviewBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  carePreviewBadgeText: { fontSize: 11, fontWeight: '700' },
  previewAmberSwapBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 13, backgroundColor: '#FFFBEB', borderWidth: 1, borderTopColor: '#FFFFFF', borderColor: '#F59E0B', shadowColor: '#D97706', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.10, shadowRadius: 8, elevation: 1 },
  previewAmberSwapText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: '#92400E', lineHeight: 17 },
  doctorTipBanner: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 13, backgroundColor: '#FFFDF4', borderLeftWidth: 3.5, borderLeftColor: '#D97706', borderWidth: 1, borderColor: '#F7DF9A', shadowColor: '#D97706', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6, elevation: 1 },
  doctorTipIconWrap: { width: 28, height: 28, borderRadius: 9, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' },
  doctorTipTitle: { fontSize: 12.5, fontWeight: '800', color: '#78350F', lineHeight: 17 },
  doctorTipSub: { fontSize: 11.5, color: '#92400E', fontWeight: '500', marginTop: 1, lineHeight: 16 },
  inlineSheetBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(15,23,42,0.50)', justifyContent: 'flex-end', zIndex: 100, elevation: 60 },
  swapSheetCard: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 4, zIndex: 101, elevation: 62 },
  editorialSheetCard: { backgroundColor: '#FFFFFF', borderTopWidth: 1, borderColor: COLORS.cardBorder, paddingTop: 10 },
  editorialSheetHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1', marginBottom: 10 },
  editorialSheetTitle: { fontSize: 19, fontWeight: '800', color: '#0F172A', letterSpacing: -0.3 },
  editorialSheetSub: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  editorialProfileBlock: { gap: 6, marginBottom: 12 },
  editorialProfileKicker: { fontSize: 10, fontWeight: '800', color: '#64748B', letterSpacing: 0.7 },
  editorialProfileChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  editorialChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4.5, borderRadius: 999, borderWidth: 1, maxWidth: '100%' },
  editorialChipEmerald: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  editorialChipRose: { backgroundColor: '#FFF1F2', borderColor: '#FECDD3' },
  editorialChipSky: { backgroundColor: '#F0F9FF', borderColor: '#BAE6FD' },
  editorialChipText: { fontSize: 11, fontWeight: '700', flexShrink: 1 },
  careRibbonWrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 2 },
  careRibbonPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 },
  inlineSwapCard: { backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 14, padding: 12, gap: 6, marginTop: 4 },
  inlineSwapCardSoft: { backgroundColor: '#F0FDFA', borderColor: '#99F6E4' },
  inlineSwapTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  inlineSwapTag: { paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: 6, backgroundColor: '#FEF3C7' },
  inlineSwapTagText: { fontSize: 9.5, fontWeight: '800', color: '#B45309', letterSpacing: 0.5 },
  inlineSwapWhyLink: { fontSize: 11.5, fontWeight: '700', color: '#0F766E' },
  inlineSwapTitle: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  inlineSwapReason: { fontSize: 11.5, fontWeight: '500', color: '#475569', lineHeight: 16 },
  inlineSwapCta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#0F766E', borderWidth: 1, borderTopColor: '#2DD4BF', borderColor: '#0D655E', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, marginTop: 2, shadowColor: '#0F766E', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.22, shadowRadius: 8, elevation: 2 },
  inlineSwapCtaText: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
  editorialDoctorStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.ivoryGoldBg, borderWidth: 1, borderTopColor: '#FFFFFF', borderColor: COLORS.ivoryGoldBorder, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, marginTop: 4, shadowColor: '#D97706', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6, elevation: 1 },
  editorialDoctorKicker: { fontSize: 9.5, fontWeight: '800', color: '#B45309', letterSpacing: 0.5 },
  editorialDoctorTitle: { fontSize: 12, fontWeight: '700', color: '#0F172A', lineHeight: 16 },
  askDoctorOutlineBtn: { paddingHorizontal: 11, paddingVertical: 6.5, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#0F766E' },
  askDoctorOutlineText: { fontSize: 11.5, fontWeight: '800', color: '#0F766E' },
  editorialGoldEyebrow: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 3.5, borderRadius: 999, backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FDE68A', marginBottom: 2 },
  editorialGoldEyebrowText: { fontSize: 9.5, fontWeight: '800', color: '#92400E', letterSpacing: 0.5 },
  editorialGuardPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 3.5, borderRadius: 999, marginBottom: 2 },
  editorialGuardPillAmber: { backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FDE68A' },
  editorialGuardPillEmerald: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' },
  editorialGuardPillText: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.5 },
  editorialCmpCol: { flex: 1, backgroundColor: '#F8FAFC', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#E2E8F0', gap: 4 },
  editorialCmpColRecommended: { backgroundColor: '#ECFDF5', borderColor: '#6EE7B7', borderWidth: 1.4 },
  editorialCmpKicker: { fontSize: 10, fontWeight: '800', color: '#64748B', letterSpacing: 0.6 },
  editorialCmpName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  editorialCmpPrice: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  editorialCmpBullet: { fontSize: 11.5, color: '#475569', lineHeight: 16 },
  editorialGoldCallout: { backgroundColor: COLORS.ivoryGoldBg, borderWidth: 1, borderColor: COLORS.ivoryGoldBorder, borderRadius: 14, padding: 13, gap: 3, marginBottom: 12 },
  editorialGoldCalloutKicker: { fontSize: 10, fontWeight: '800', color: '#B45309', letterSpacing: 0.6 },
  editorialGoldCalloutVal: { fontSize: 20, fontWeight: '900', color: '#0F172A' },
  editorialGoldCalloutSub: { fontSize: 12, color: '#78350F', lineHeight: 17, fontWeight: '500' },
  editorialReasonBox: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 14, padding: 13, gap: 5, marginBottom: 12 },
  editorialReasonKicker: { fontSize: 10, fontWeight: '800', color: '#0F766E', letterSpacing: 0.6 },
  editorialReasonText: { fontSize: 13, color: '#0F172A', lineHeight: 19, fontWeight: '600' },
  editorialReasonHint: { fontSize: 11.5, color: '#64748B', lineHeight: 16 },
  editorialPrimaryCta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: '#0F766E', borderWidth: 1, borderTopColor: '#2DD4BF', borderColor: '#0D655E', borderRadius: 15, paddingVertical: 14.5, paddingHorizontal: 14, shadowColor: '#0F766E', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.26, shadowRadius: 12, elevation: 4 },
  editorialPrimaryCtaText: { fontSize: 14.5, fontWeight: '800', color: '#FFFFFF' },
  editorialSecondaryBtn: { alignItems: 'center', justifyContent: 'center', paddingVertical: 12, marginTop: 6, borderRadius: 14, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0' },
  editorialSecondaryBtnText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  swapSheetIconCircle: { width: 34, height: 34, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  detailsDisclosureRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  detailsDisclosureBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailsDisclosureText: { fontSize: 11.5, fontWeight: '700', color: '#475569' },
  carePreSearchStrip: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 12, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 11, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#CCFBF1' },
  carePreSearchText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#115E59', lineHeight: 17 },
  careFitBlock: { gap: 4, marginTop: 2 },
  actionSummaryCard: {
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.07)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 2,
    overflow: 'hidden',
  },
  actionSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  actionIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSummaryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  actionSummarySub: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  actionSummaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingLeft: 4,
  },
  actionSummaryCtaText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  actionDivider: {
    height: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.06)',
    marginLeft: 61,
  },
  allClearBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  allClearBarText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#115E59',
  },
  sectionUtilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginTop: 2,
    marginBottom: -4,
  },
  sectionUtilityTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.7,
  },
  sectionUtilityLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sectionUtilityLinkText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F766E',
  },
  sheetHeaderOrb: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#E6F7F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitLightHero: {
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: '#CCFBF1',
    gap: 7,
  },
  splitLightTile: {
    flex: 1,
    borderRadius: 13,
    padding: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 2,
  },
  modernStoreSheet: {
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.06)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.055,
    shadowRadius: 18,
    elevation: 2,
    gap: 4,
  },
  modernStoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(15, 23, 42, 0.06)',
  },
  modernStoreTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  modernStoreSub: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  storeDeliveryLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  storeDeliveryText: {
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  modernCheckoutBtn: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#0F766E',
  },
  modernCheckoutBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.1,
  },
  modernSoftAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#FFF9EB',
  },
  modernSoftAlertText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#92400E',
    lineHeight: 16,
  },
  modernItemRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(15, 23, 42, 0.06)',
    gap: 8,
  },
  modernItemTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  modernItemName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
    lineHeight: 20,
  },
  itemMetaLine: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  itemMemberStrong: {
    fontWeight: '700',
    color: '#334155',
  },
  modernPriceText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  modernStruckPrice: {
    fontSize: 11.5,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
    marginTop: 1,
  },
  modernPendingPrice: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#B45309',
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
  },
  modernControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modernSourceLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  modernSourceLinkText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0F766E',
  },
  modernStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    height: 30,
    paddingHorizontal: 3,
  },
  modernStepperBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modernStepperVal: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    minWidth: 22,
    textAlign: 'center',
  },
  modernGhostDelete: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whisperPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7.5,
    borderRadius: 11,
  },
  whisperPillText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  whisperPillAction: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  insightsRail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  insightPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  insightPillAmber: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  insightPillEmerald: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  insightPillTeal: {
    backgroundColor: '#F0FDFA',
    borderColor: '#99F6E4',
  },
  insightPillNeutral: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  insightPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  unifiedInsightStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderLeftWidth: 3.5,
  },
  unifiedInsightTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  unifiedInsightSub: {
    fontSize: 11,
    fontWeight: '500',
    opacity: 0.85,
  },
  unifiedInsightCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  unifiedInsightCtaText: {
    fontSize: 11,
    fontWeight: '800',
  },
  extraInsightCountPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.08)',
  },
  extraInsightCountText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#334155',
  },
  sheetSectionBoxAmber: {
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 5,
  },
  sheetSectionBoxTeal: {
    borderRadius: 14,
    padding: 13,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    gap: 6,
  },
  sheetSectionBoxEmerald: {
    borderRadius: 14,
    padding: 13,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    gap: 4,
  },
  sheetSectionBoxNeutral: {
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  sheetFindingCard: {
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    gap: 6,
  },
  splitCompareTile: {
    flex: 1,
    borderRadius: 11,
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    gap: 2,
  },
  splitCompareKicker: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.4,
  },
  splitComparePrice: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0B1F1E',
  },
  splitCompareSub: {
    fontSize: 10.5,
    color: '#475569',
    fontWeight: '600',
  },
  careFitCalloutCard: {
    marginTop: 6,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 13,
    borderWidth: 1,
    borderLeftWidth: 3.5,
    gap: 6,
  },
  careFitCalloutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  careFitCalloutIconWrap: {
    width: 21,
    height: 21,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  careFitCalloutKicker: {
    flex: 1,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.45,
  },
  careFitCalloutBody: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  careBadgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  careBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8.5, paddingVertical: 3.5, borderRadius: 999, borderWidth: 1 },
  careBadgeText: { fontSize: 10.5, fontWeight: '800' },
  careWhyNote: { fontSize: 11, color: '#475569', lineHeight: 15, fontWeight: '500' },
  healthSwapPill: { backgroundColor: '#FFFBEB', borderColor: '#FCD34D' },
  swapSubReason: { fontSize: 10, color: '#64748B', fontWeight: '500', marginTop: 1 },
  compareCareBox: { marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', gap: 4 },
  compareCareKicker: { fontSize: 9.5, fontWeight: '800', color: '#0F766E', letterSpacing: 0.5 },
  compareCareNote: { fontSize: 11, color: '#475569', lineHeight: 15 },
  compareCareActionBtn: { marginTop: 4, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#0F766E' },
  compareCareActionText: { fontSize: 10.5, fontWeight: '800', color: '#FFFFFF' },
  resetSessionBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' },
  resetSessionBtnText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: '#92400E' },
  kiranaCard: { marginTop: 4, padding: 14, borderRadius: 14, backgroundColor: '#ECFDF5', borderWidth: 1.5, borderColor: '#6EE7B7', gap: 10 },
  kiranaTitle: { fontSize: 13.5, fontWeight: '800', color: '#065F46' },
  kiranaSub: { fontSize: 11.5, color: '#047857', marginTop: 2, lineHeight: 16 },
  kiranaWaBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#0F766E', borderRadius: 12, paddingVertical: 11 },
  kiranaWaBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  kiranaRecheckLink: { fontSize: 11.5, fontWeight: '700', color: '#0F766E', textDecorationLine: 'underline' },
  searchPlatformName: { fontSize: 12, fontWeight: '800', color: COLORS.obsidian },
  searchLatencyText: { fontSize: 10.5, fontWeight: '600', color: '#64748B' },
  searchCircuitTag: { fontSize: 9.5, fontWeight: '800', color: '#B45309', backgroundColor: '#FEF3C7', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },
  searchPlatformDetail: { fontSize: 11, color: '#475569', marginTop: 1 },
  searchAddBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#0F766E' },
  searchAddBtnText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
  searchFallbackBtn: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#0F766E' },
  searchFallbackBtnText: { fontSize: 11, fontWeight: '800', color: '#0F766E' },
  refreshCacheBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4' },
  refreshCacheText: { fontSize: 10, fontWeight: '800', color: '#0F766E' },
  searchCacheBadgeHit: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: '#DBEAFE' },
  searchCacheBadgeHitText: { fontSize: 9, fontWeight: '800', color: '#1D4ED8', letterSpacing: 0.3 },
  searchCacheBadgeMiss: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: '#F1F5F9' },
  searchCacheBadgeMissText: { fontSize: 9, fontWeight: '800', color: '#475569', letterSpacing: 0.3 },
  searchStaleTag: { fontSize: 9.5, fontWeight: '700', color: '#B45309', backgroundColor: '#FEF3C7', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },
  headerHealthPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  headerHealthText: { fontSize: 11, fontWeight: '800' },
});
