import React, { useEffect, useMemo, useState } from 'react';
import { RouteProp, useRoute } from '@react-navigation/native';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { MainTabParamList } from '../../types';
import { useApp } from '../../context/AppContext';
import { CartBasketItem, useFamlyV1 } from '../../context/FamlyV1Context';
import { apiClient } from '../../services/apiClient';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { PlatformLogo } from '../../components/PlatformLogo';
import { Card } from '../../components/Card';
import { CoPilotWebViewModal } from '../poc/CoPilotWebViewModal';
import {
  DEFAULT_PARENT_PIN,
  openLiveUrl,
  POC_PLATFORMS,
  PoCFixtureItem,
  PoCPlatformKey,
} from '../poc/types';
import { COLORS, RADIUS, SHADOWS } from '../../theme/colors';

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

function buildMultiStoreOffers(item: CartBasketItem) {
  const activeUnit = item.swapApplied && item.swapOptionPrice ? item.swapOptionPrice : item.price;
  const stores: StoreKeyLocal[] =
    item.category === 'Medicine'
      ? ['tata_1mg', 'amazon_pharmacy']
      : ['firstclub', 'amazon_pharmacy'];

  return stores
    .map((store) => {
      const price =
        store === item.store
          ? activeUnit
          : Math.min(item.mrp, activeUnit + (store === 'amazon_pharmacy' ? 14 : 22));
      const eta =
        store === 'firstclub' ? '2 hrs' : store === 'tata_1mg' ? 'Same day' : 'Next day';
      return {
        store,
        storeName: STORE_META[store].name,
        price,
        eta,
        isBest: store === item.store,
      };
    })
    .sort((a, b) => a.price - b.price);
}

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
  const lower = (item.swapApplied && item.swapOptionName ? item.swapOptionName : item.name).toLowerCase();
  if (lower.includes('telma')) {
    return {
      summary: 'Telmisartan (40mg) • Rx Antihypertensive Tablet',
      highlights: ['Strip of 15 tablets', 'Brand: Glenmark Pharmaceuticals', 'Schedule H (prescription required)'],
    };
  }
  if (lower.includes('ecosprin')) {
    return {
      summary: 'Aspirin (75mg) • Gastro-resistant Tablet',
      highlights: ['Strip of 14 tablets', 'Brand: USV Pvt Ltd', 'Take after meals as advised'],
    };
  }
  if (lower.includes('shelcal')) {
    return {
      summary: 'Elemental Calcium (500mg) + Vitamin D3 (250 IU)',
      highlights: ['Strip of 15 tablets', 'Brand: Torrent Pharma', 'Bone & calcium supplement'],
    };
  }
  if (lower.includes('accu-chek') || lower.includes('strip')) {
    return {
      summary: '50 Blood Glucose Test Strips • Active Series',
      highlights: ['Box of 50 strips', 'Brand: Roche Diabetes Care', 'Compatible with Accu-Chek Active meter'],
    };
  }
  if (lower.includes('almond') && (lower.includes('yogurt') || lower.includes('curd'))) {
    return {
      summary: 'Almond milk base, live vegan cultures, unsweetened',
      highlights: ['Dairy-free & lactose-free', 'Zero added sugar', 'Matches your No Curd preference'],
    };
  }
  if (lower.includes('curd') || lower.includes('dahi')) {
    return {
      summary: 'Pasteurised toned cow milk, active lactic cultures',
      highlights: ['400 g cup', 'Contains dairy & lactose', 'Flagged by your No Curd preference'],
    };
  }
  if (lower.includes('gluten-free') && lower.includes('atta')) {
    return {
      summary: 'Jowar, bajra, ragi & besan multigrain blend (0% wheat)',
      highlights: ['2 kg bag', 'Naturally gluten-free', 'Higher fibre & diabetic friendly'],
    };
  }
  if (lower.includes('wheat atta') || lower.includes('normal atta')) {
    return {
      summary: '100% whole wheat chakki flour (contains gluten)',
      highlights: ['2 kg bag', 'Contains gluten', 'Flagged by your Gluten-Free preference'],
    };
  }
  if (lower.includes('khapli') || lower.includes('low-sodium')) {
    return {
      summary: 'Khapli wheat flour, cold-pressed oil, low sodium (<0.2g/100g)',
      highlights: ['200 g pack', 'No refined maida', 'BP-friendly lower sodium profile'],
    };
  }
  if (lower.includes('biscuit')) {
    return {
      summary: 'Refined wheat flour, vegetable oil, added salt (1.2g/100g)',
      highlights: ['200 g pack', 'High sodium warning for BP care', 'Crisp savoury snack'],
    };
  }
  if (lower.includes('methi') || lower.includes('palak')) {
    return {
      summary: 'Fresh leafy greens • Washed & sorted daily produce',
      highlights: [item.packLabel, 'Source: FirstClub partner farms', 'Best consumed within 2–3 days'],
    };
  }
  if (lower.includes('salt lite') || lower.includes('low sodium')) {
    return {
      summary: 'Iodised low-sodium salt (~15% less sodium than regular)',
      highlights: ['1 kg pack', 'Brand: Tata Consumer Products', 'Recommended for BP management'],
    };
  }
  if (lower.includes('milk')) {
    return {
      summary: 'Double toned fresh pasteurised milk (1.5% fat)',
      highlights: ['1 L pack', 'No added preservatives', 'Keep refrigerated'],
    };
  }
  return {
    summary: `${item.category} item • ${item.packLabel}`,
    highlights: [item.packLabel, `Listed on ${STORE_META[item.store].name}`],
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
    familyMembers,
    rules,
    toggleRule,
    voiceNotes,
    simulateIncomingVoiceNote,
    parseVoiceNoteToCart,
    cartBasket,
    orderHistory,
    completeStoreOrder,
    reorderPastOrder,
    addCustomRequestToCart,
    rebuildBaseCart,
    toggleBasketSwap,
    restoreSkippedItem,
    updateBasketQty,
    removeBasketItem,
    medicines,
    prescriptions,
    parentPinCode,
  } = useFamlyV1();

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
  const [onDemandFor, setOnDemandFor] = useState('Everyone');
  const [onDemandSchedule, setOnDemandSchedule] = useState<'One-time' | 'Weekly' | 'Monthly'>('One-time');
  const [activeAssistPlatform, setActiveAssistPlatform] = useState<PoCPlatformKey | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<CartBasketItem | null>(null);
  const [swapCompareItem, setSwapCompareItem] = useState<CartBasketItem | null>(null);
  const [viewingNoteId, setViewingNoteId] = useState<string | null>(null);
  const [showAllVoiceHistory, setShowAllVoiceHistory] = useState(false);

  const activeItems = useMemo(() => cartBasket.filter((i) => i.status !== 'skipped'), [cartBasket]);
  const skippedItems = useMemo(() => cartBasket.filter((i) => i.status === 'skipped'), [cartBasket]);
  const swappedCount = useMemo(
    () => cartBasket.filter((i) => i.status === 'swapped' && i.swapApplied).length,
    [cartBasket]
  );
  const pendingNotesCount = useMemo(() => voiceNotes.filter((n) => !n.parsed).length, [voiceNotes]);

  const groupedActive = useMemo(() => {
    const groups: Record<StoreKeyLocal, CartBasketItem[]> = {
      tata_1mg: [],
      amazon_pharmacy: [],
      firstclub: [],
    };
    activeItems.forEach((item) => groups[item.store].push(item));
    return groups;
  }, [activeItems]);

  const totalMrp = useMemo(
    () => activeItems.reduce((sum, i) => sum + i.mrp * i.qty, 0),
    [activeItems]
  );

  const totalPayable = useMemo(
    () =>
      activeItems.reduce((sum, i) => {
        const unit = i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
        return sum + unit * i.qty;
      }, 0),
    [activeItems]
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

  const buildOrderAssistItems = (platform: PoCPlatformKey): PoCFixtureItem[] =>
    groupedActive[platform].map((b) => ({
      id: b.linkedHealthMedId || b.id,
      platform,
      label: b.swapApplied && b.swapOptionName ? b.swapOptionName : `${b.name} (${b.packLabel})`,
      shortLabel: b.swapApplied && b.swapOptionName ? b.swapOptionName : b.shortLabel,
      defaultUrl: b.url,
      expectedPrice: b.swapApplied && b.swapOptionPrice ? b.swapOptionPrice : b.price,
      mrp: b.mrp,
      priceNote: b.whySuggested,
      matchSpec: b.matchSpec || { requiredGroups: [], packTerms: [], forbiddenTerms: ['combo', 'pack of 2'] },
    }));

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
    if (Platform.OS === 'web') {
      openLiveUrl(items[0].defaultUrl, POC_PLATFORMS[storeKey].windowName);
    }
    setActiveAssistPlatform(storeKey);
  };

  const handleCreateOnDemandCart = () => {
    const text = onDemandText.trim();
    if (text.length < 2) return;
    const activeRules = rules.filter((r) => r.enabled).map((r) => r.label);
    const addedCount = addCustomRequestToCart(
      onDemandSchedule === 'One-time' ? onDemandFor : `${onDemandFor} · ${onDemandSchedule}`,
      text
    );
    setOnDemandText('');
    setOnDemandSchedule('One-time');
    setOnDemandOpen(false);
    setTab('active');
    showToast(
      `Created ${onDemandSchedule.toLowerCase()} cart (${addedCount} item${addedCount === 1 ? '' : 's'}) for ${onDemandFor}`,
      'success'
    );
    apiClient
      .parseVoiceNote({
        householdId: 'demo-household',
        transcript: text,
        activeRules,
        source: 'mobile',
      })
      .catch(() => undefined);
  };

  const forTargets = useMemo(
    () => ['Everyone', ...familyMembers.map((m) => m.callName)],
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
      <Header title="Cart" subtitle="Review, compare & checkout" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Hero Savings Summary (Cart-Focused — Zero Duplication with Home) */}
        <LinearGradient colors={['#0F172A', '#0F766E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroCard}>
          <View style={styles.heroRow}>
            <View>
              <Text style={styles.heroKicker}>SAVING ON THIS CART</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <Text style={styles.heroValue}>₹{totalSavings}</Text>
                {savingsPct > 0 ? (
                  <View style={styles.pctBadge}>
                    <Text style={styles.pctBadgeText}>{savingsPct}% off</Text>
                  </View>
                ) : null}
              </View>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.heroKicker}>TO PAY</Text>
              <Text style={styles.heroSubValue}>₹{totalPayable}</Text>
              {totalMrp > totalPayable ? (
                <Text style={styles.heroMrp}>MRP ₹{totalMrp}</Text>
              ) : null}
            </View>
          </View>
          <View style={styles.heroFooter}>
            <View style={{ flex: 1.25 }}>
              <Text style={styles.heroMetaLabel}>Swaps</Text>
              <Text style={styles.heroMetaVal}>
                {totalSwapOptions > 0
                  ? `${swappedCount} applied · ${totalSwapOptions} suggested`
                  : '0 suggested'}
              </Text>
            </View>
            <View style={{ flex: 0.9 }}>
              <Text style={styles.heroMetaLabel}>Items in Cart</Text>
              <Text style={styles.heroMetaVal}>
                {activeItems.length} · {activeStoreCount} store{activeStoreCount === 1 ? '' : 's'}
              </Text>
            </View>
            <Pressable style={{ flex: 0.85, alignItems: 'flex-end' }} onPress={() => setTab('requests')}>
              <Text style={styles.heroMetaLabel}>Active Notes</Text>
              <Text style={[styles.heroMetaVal, { color: pendingNotesCount > 0 ? '#FDE68A' : '#6EE7B7' }]}>
                {pendingNotesCount > 0 ? `${pendingNotesCount} pending` : 'All done ✓'}
              </Text>
            </Pressable>
          </View>
        </LinearGradient>

        {/* Smart Health & Swap Check Strip */}
        <Pressable style={styles.intelStrip} onPress={() => setBaseCartOpen(true)}>
          <View style={styles.intelIcon}>
            <Ionicons name="shield-checkmark" size={16} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.intelTitle}>
              {totalSwapOptions - swappedCount > 0
                ? `${totalSwapOptions - swappedCount} smarter swap${totalSwapOptions - swappedCount === 1 ? '' : 's'} available`
                : 'Checked against active Rx & preferences'}
            </Text>
            <Text style={styles.intelSub}>
              {rules.filter((r) => r.enabled).length > 0
                ? `${rules.filter((r) => r.enabled).length} preference(s) active · Tap to adjust`
                : 'No preferences enabled · Tap to choose'}
            </Text>
          </View>
          <Text style={styles.tuneLink}>Tune →</Text>
        </Pressable>

        {/* Primary Action Row */}
        <View style={styles.actionRow}>
          <Pressable onPress={() => setCompareOpen(true)} style={styles.actionBtn}>
            <Ionicons name="git-compare-outline" size={16} color="#0F766E" />
            <Text style={styles.actionBtnText}>Compare</Text>
          </Pressable>
          <Pressable onPress={() => setBaseCartOpen(true)} style={styles.actionBtn}>
            <Ionicons name="options-outline" size={16} color="#059669" />
            <Text style={styles.actionBtnText}>Preferences</Text>
          </Pressable>
          <Pressable onPress={() => setOnDemandOpen(true)} style={[styles.actionBtn, styles.actionBtnPrimary]}>
            <Ionicons name="add-circle-outline" size={16} color="#FFFFFF" />
            <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>Create Cart</Text>
          </Pressable>
        </View>

        {/* Clear 3-Tab Switcher */}
        <View style={styles.tabs}>
          {(
            [
              { key: 'active', label: `Carts (${activeItems.length})` },
              {
                key: 'requests',
                label: pendingNotesCount > 0 ? `Voice Notes (${pendingNotesCount})` : `Voice Notes`,
              },
              { key: 'history', label: `Past Orders (${orderHistory.length})` },
            ] as Array<{ key: CartTab; label: string }>
          ).map((t) => (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              style={[styles.tabPill, tab === t.key && styles.tabPillActive]}
            >
              <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* TAB 1: Active Cart Grouped by Store */}
        {tab === 'active' ? (
          <View style={{ gap: 12 }}>
            {activeItems.length === 0 ? (
              <Card style={styles.emptyCard}>
                <Ionicons name="cart-outline" size={30} color="#94A3B8" />
                <Text style={styles.emptyTitle}>Your active cart is empty</Text>
                <Text style={styles.emptySub}>
                  Load due refills &amp; essentials via Base Cart or add items with New Cart.
                </Text>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                  <Pressable
                    onPress={() => {
                      const added = rebuildBaseCart();
                      showToast(added > 0 ? `Added ${added} refill(s) to Active Cart` : 'Base rules refreshed', 'success');
                    }}
                    style={styles.buildBtn}
                  >
                    <Text style={styles.buildBtnText}>Load Base Cart</Text>
                  </Pressable>
                  <Pressable onPress={() => setOnDemandOpen(true)} style={[styles.buildBtn, { backgroundColor: '#0F766E' }]}>
                    <Text style={[styles.buildBtnText, { color: '#FFFFFF' }]}>+ New Cart</Text>
                  </Pressable>
                </View>
              </Card>
            ) : (
              (['tata_1mg', 'amazon_pharmacy', 'firstclub'] as StoreKeyLocal[]).map((storeKey) => {
                const items = groupedActive[storeKey];
                if (items.length === 0) return null;
                const meta = STORE_META[storeKey];
                const storeSubtotal = items.reduce((sum, i) => {
                  const u = i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
                  return sum + u * i.qty;
                }, 0);
                const storeSaved = items.reduce((sum, i) => {
                  const u = i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
                  return sum + Math.max(0, i.mrp - u) * i.qty;
                }, 0);
                return (
                  <Card key={storeKey} style={styles.storeCard}>
                    <View style={styles.storeHeader}>
                      <PlatformLogo platformKey={storeKey} size={40} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.storeTitle}>
                          {meta.name} ({items.length})
                        </Text>
                        <Text style={{ fontSize: 11.5, color: '#64748B' }}>
                          ₹{storeSubtotal} · Save ₹{storeSaved} · {meta.checkoutHint}
                        </Text>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: meta.color, marginTop: 1 }}>
                          {meta.eta}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => handleCheckoutStore(storeKey)}
                        style={[styles.assistBtn, { backgroundColor: '#0F766E' }]}
                      >
                        <Text style={[styles.assistBtnText, { color: '#FFFFFF' }]}>
                          Checkout →
                        </Text>
                      </Pressable>
                    </View>
                    {items.map((item) => {
                      const isSwapped = item.status === 'swapped' && item.swapApplied;
                      const name = isSwapped && item.swapOptionName ? item.swapOptionName : item.name;
                      const price = isSwapped && item.swapOptionPrice ? item.swapOptionPrice : item.price;
                      const saved = Math.max(0, item.mrp - price) * item.qty;
                      const sourceInfo = getSourceInfo(item, voiceNotes);
                      const isMed = item.category === 'Medicine';
                      return (
                        <View key={item.id} style={styles.itemCard}>
                          {/* Top Row: Thumbnail + Title + Match % + Price */}
                          <Pressable onPress={() => setSelectedProduct(item)} style={styles.itemTopRow}>
                            <View
                              style={[
                                styles.itemThumb,
                                { backgroundColor: isMed ? '#E6F7F4' : '#FEF3C7' },
                              ]}
                            >
                              <Ionicons
                                name={isMed ? 'medkit' : 'basket'}
                                size={18}
                                color={isMed ? '#0F766E' : '#D97706'}
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Text style={[styles.itemName, { flex: 1 }]} numberOfLines={2}>
                                  {name}
                                </Text>
                              </View>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                                <Text style={{ fontSize: 14, fontWeight: '800', color: COLORS.obsidian }}>
                                  ₹{price * item.qty}
                                </Text>
                                <Text style={styles.struck}>₹{item.mrp * item.qty}</Text>
                                {saved > 0 ? (
                                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#059669' }}>
                                    Save ₹{saved}
                                  </Text>
                                ) : null}
                              </View>
                            </View>
                          </Pressable>

                          {/* Middle Row: Source Pill (left) + Quantity Stepper (right) */}
                          <View style={styles.itemActionBar}>
                            <Pressable
                              disabled={sourceInfo.kind !== 'voice' || !sourceInfo.note}
                              onPress={() => {
                                if (sourceInfo.note) setViewingNoteId(sourceInfo.note.id);
                              }}
                              style={[
                                styles.sourcePill,
                                sourceInfo.kind === 'voice' && styles.sourcePillVoice,
                              ]}
                            >
                              <Ionicons
                                name={
                                  sourceInfo.kind === 'voice'
                                    ? sourceInfo.note?.messageType === 'text'
                                      ? 'chatbubble-ellipses'
                                      : 'mic'
                                    : sourceInfo.kind === 'refill'
                                    ? 'medkit-outline'
                                    : 'add-circle-outline'
                                }
                                size={11}
                                color={sourceInfo.kind === 'voice' ? '#0F766E' : '#475569'}
                              />
                              <Text
                                style={[
                                  styles.sourcePillText,
                                  sourceInfo.kind === 'voice' && { color: '#0F766E' },
                                ]}
                              >
                                {sourceInfo.kind === 'voice'
                                  ? `${sourceInfo.label} · View`
                                  : sourceInfo.label}
                              </Text>
                            </Pressable>

                            <View style={styles.qtyBox}>
                              <Pressable onPress={() => updateBasketQty(item.id, -1)} hitSlop={6}>
                                <Ionicons name="remove-circle-outline" size={22} color="#64748B" />
                              </Pressable>
                              <Text style={styles.qtyText}>{item.qty}</Text>
                              <Pressable onPress={() => updateBasketQty(item.id, 1)} hitSlop={6}>
                                <Ionicons name="add-circle-outline" size={22} color="#0F766E" />
                              </Pressable>
                              <Pressable onPress={() => removeBasketItem(item.id)} hitSlop={6} style={{ marginLeft: 6 }}>
                                <Ionicons name="trash-outline" size={18} color="#EF4444" />
                              </Pressable>
                            </View>
                          </View>

                          {/* Bottom Row: Dedicated Swap + Compare Strip (never collides with qty!) */}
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
                        </View>
                      );
                    })}
                  </Card>
                );
              })
            )}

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
            <Pressable
              onPress={() => {
                const created = simulateIncomingVoiceNote();
                showToast(`New voice note received from ${created.sender}`, 'info');
              }}
              style={styles.simulateBar}
            >
              <Ionicons name="mic-outline" size={16} color="#0F766E" />
              <Text style={styles.simulateBarText}>Simulate Incoming WhatsApp Voice Note</Text>
            </Pressable>

            {/* Active (Unparsed) Voice Notes on Top */}
            {pendingNotes.length > 0 ? (
              <Card style={[styles.storeCard, { borderWidth: 1, borderColor: '#99F6E4' }]}>
                <Text style={styles.sectionMiniLabel}>ACTIVE VOICE NOTES ({pendingNotes.length})</Text>
                {pendingNotes.map((note) => (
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
                      <Pressable
                        onPress={() => {
                          parseVoiceNoteToCart(note.id);
                          setTab('active');
                          showToast(
                            `Added ${note.items.length} items from ${note.sender} to Carts`,
                            'success'
                          );
                        }}
                        style={styles.buildBtn}
                      >
                        <Text style={styles.buildBtnText}>Build Cart</Text>
                      </Pressable>
                    </View>
                    <View style={styles.chipRow}>
                      {note.items.map((item) => (
                        <View key={item.id} style={styles.detectedChip}>
                          <Text style={styles.detectedChipText}>{item.spokenPhrase}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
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
                    </View>
                  </View>
                ))}
              </Card>
            ) : null}
          </View>
        ) : null}

        {/* TAB 3: Past Orders */}
        {tab === 'history' ? (
          <Card style={styles.storeCard}>
            {orderHistory.map((ord) => (
              <View key={ord.id} style={styles.reqRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{ord.title}</Text>
                  <Text style={styles.itemMeta}>
                    {ord.date} · {ord.stores.join(' · ')} · {ord.itemCount} items
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={styles.itemName}>₹{ord.total}</Text>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#059669' }}>Saved ₹{ord.saved}</Text>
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
            ))}
          </Card>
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
          return (
            <View style={styles.modalBackdrop}>
              <View style={styles.modalSheet}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Product Details</Text>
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
                      {liveItem.packLabel} · {meta.name}
                    </Text>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: meta.color, marginTop: 2 }}>
                      {meta.eta}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                      <Text style={{ fontSize: 20, fontWeight: '800', color: COLORS.obsidian }}>₹{displayPrice}</Text>
                      <Text style={styles.struck}>₹{liveItem.mrp}</Text>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#059669' }}>
                        Save ₹{Math.max(0, liveItem.mrp - displayPrice)}
                      </Text>
                    </View>
                  </View>
                </View>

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
                      <Text style={styles.sectionMiniLabel}>WHY FAMLY SUGGESTS THIS SWAP</Text>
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

      {/* Compare Prices Modal (Multi-Store Side-by-Side) */}
      <Modal visible={compareOpen} transparent animationType="slide" onRequestClose={() => setCompareOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Compare Across Stores</Text>
              <Pressable onPress={() => setCompareOpen(false)}>
                <Ionicons name="close-circle" size={26} color="#94A3B8" />
              </Pressable>
            </View>
            <ScrollView>
              {activeItems.length === 0 ? (
                <Text style={styles.emptySub}>Add items to your Active Cart to compare prices.</Text>
              ) : (
                activeItems.map((item) => {
                  const offers = buildMultiStoreOffers(item);
                  const displayName = item.swapApplied && item.swapOptionName ? item.swapOptionName : item.name;
                  return (
                    <View key={item.id} style={styles.compareBlock}>
                      <Text style={styles.itemName}>{displayName}</Text>
                      <Text style={styles.itemMeta}>MRP ₹{item.mrp}</Text>
                      <View style={{ gap: 6, marginTop: 6 }}>
                        {offers.map((offer) => (
                          <View
                            key={`${item.id}-${offer.store}`}
                            style={[styles.offerRow, offer.isBest && styles.offerRowBest]}
                          >
                            <Text style={[styles.offerStore, offer.isBest && { color: '#065F46' }]}>
                              {offer.storeName} · {offer.eta}
                            </Text>
                            <Text style={[styles.offerPrice, offer.isBest && { color: '#047857' }]}>
                              ₹{offer.price} {offer.isBest ? '· Best ✓' : ''}
                            </Text>
                          </View>
                        ))}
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
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create Cart</Text>
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setOnDemandOpen(false);
                }}
              >
                <Ionicons name="close-circle" size={26} color="#94A3B8" />
              </Pressable>
            </View>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={[styles.sectionMiniLabel, { marginBottom: 6 }]}>FOR WHOM</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 6, marginBottom: 10 }}
              >
                {forTargets.map((target) => {
                  const active = onDemandFor === target;
                  return (
                    <Pressable
                      key={target}
                      onPress={() => setOnDemandFor(target)}
                      style={[styles.forPill, active && styles.forPillActive]}
                    >
                      <Text style={[styles.forPillText, active && { color: '#FFFFFF' }]}>For {target}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <Text style={[styles.sectionMiniLabel, { marginBottom: 6 }]}>SCHEDULE &amp; RECURRENCE</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                {(['One-time', 'Weekly', 'Monthly'] as const).map((freq) => {
                  const active = onDemandSchedule === freq;
                  return (
                    <Pressable
                      key={freq}
                      onPress={() => setOnDemandSchedule(freq)}
                      style={[styles.forPill, active && { backgroundColor: '#0F766E' }]}
                    >
                      <Text style={[styles.forPillText, active && { color: '#FFFFFF' }]}>{freq}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                value={onDemandText}
                onChangeText={setOnDemandText}
                multiline
                returnKeyType="done"
                blurOnSubmit
                onSubmitEditing={() => Keyboard.dismiss()}
                placeholder="e.g. milk, salt, biscuits, BP tablets, sugar strips"
                placeholderTextColor="#94A3B8"
                style={styles.textArea}
              />
              <Pressable
                disabled={onDemandText.trim().length < 2}
                onPress={() => {
                  Keyboard.dismiss();
                  handleCreateOnDemandCart();
                }}
                style={[styles.primaryCta, onDemandText.trim().length < 2 && { backgroundColor: '#CBD5E1' }]}
              >
                <Text style={styles.primaryCtaText}>
                  {onDemandSchedule === 'One-time' ? 'Create Cart →' : `Create ${onDemandSchedule} Cart →`}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {activeAssistPlatform ? (
        <CoPilotWebViewModal
          visible={Boolean(activeAssistPlatform)}
          platformConfig={POC_PLATFORMS[activeAssistPlatform]}
          selectedItems={activeAssistItems}
          quantities={activeAssistQuantities}
          itemUrls={Object.fromEntries(activeAssistItems.map((i) => [i.id, i.defaultUrl]))}
          cartUrl={activeAssistItems[0]?.defaultUrl || ''}
          pinCode={parentPinCode || DEFAULT_PARENT_PIN}
          onUpdateItemUrl={() => undefined}
          onClose={() => setActiveAssistPlatform(null)}
          onSwitchPlatform={(next) => setActiveAssistPlatform(next)}
          onUrlLoaded={() => undefined}
          onAutoAddAttempt={() => undefined}
          onManualMarkAdded={() => undefined}
          onUpiIntent={() => undefined}
          onGoToCart={() => undefined}
          onOrderConfirmed={() => {
            const order = completeStoreOrder(activeAssistPlatform);
            setActiveAssistPlatform(null);
            setTab('history');
            showToast(
              order
                ? `Order confirmed · Saved ₹${order.saved}!`
                : 'Order assist completed!',
              'success'
            );
          }}
        />
      ) : null}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 110, gap: 12 },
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
  tabs: { flexDirection: 'row', gap: 8 },
  tabPill: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center', backgroundColor: '#F1F5F9' },
  tabPillActive: { backgroundColor: COLORS.obsidian },
  tabText: { fontSize: 11.5, fontWeight: '700', color: '#475569' },
  tabTextActive: { color: '#FFFFFF' },
  storeCard: { borderRadius: RADIUS.lg, padding: 14, gap: 10, ...SHADOWS.card },
  emptyCard: { borderRadius: RADIUS.lg, padding: 24, alignItems: 'center', gap: 6, ...SHADOWS.card },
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
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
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
  cmpCol: { flex: 1, backgroundColor: '#F8FAFC', borderRadius: 14, padding: 11, borderWidth: 1, borderColor: '#E2E8F0', gap: 4 },
  cmpColRecommended: { backgroundColor: '#ECFDF5', borderColor: '#10B981', borderWidth: 1.5 },
  cmpKicker: { fontSize: 10, fontWeight: '800', color: '#64748B', letterSpacing: 0.5 },
  cmpName: { fontSize: 13.5, fontWeight: '800', color: COLORS.obsidian },
  cmpPrice: { fontSize: 16, fontWeight: '800', color: COLORS.obsidian },
  cmpSummary: { fontSize: 11.5, fontWeight: '600', color: '#334155', marginTop: 2 },
  cmpBullet: { fontSize: 11, color: '#475569' },
  qtyBox: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  qtyText: { fontSize: 14, fontWeight: '700', color: COLORS.obsidian, minWidth: 16, textAlign: 'center' },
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
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.obsidian },
  forPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#F1F5F9' },
  forPillActive: { backgroundColor: COLORS.obsidian },
  forPillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  textArea: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 14, padding: 12, minHeight: 84, fontSize: 14, color: COLORS.obsidian, backgroundColor: '#F8FAFC', textAlignVertical: 'top' },
  primaryCta: { marginTop: 12, backgroundColor: '#0F766E', borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  primaryCtaText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
