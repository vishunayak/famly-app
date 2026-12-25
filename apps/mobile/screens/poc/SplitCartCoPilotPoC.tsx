import React, { useMemo, useState } from 'react';
import {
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
import * as Clipboard from 'expo-clipboard';
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../../context/AppContext';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { Card } from '../../components/Card';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { COLORS, GRADIENTS, RADIUS, SPACING } from '../../theme/colors';
import { CoPilotWebViewModal } from './CoPilotWebViewModal';
import {
  CANONICAL_CATALOG,
  CanonicalSku,
  CATALOG_PLATFORMS,
  CatalogOffer,
  CatalogPlatformKey,
  QUICK_SEARCH_CHIPS,
} from './catalog';
import {
  createEmptyTelemetry,
  DEFAULT_PARENT_PIN,
  formatSpikeReport,
  openLiveUrl,
  OrderConfirmSource,
  POC_PLATFORMS,
  PoCFixtureItem,
  PoCPlatformKey,
  PoCTelemetryRecord,
} from './types';

interface SelectedCartEntry {
  sku: CanonicalSku;
  offer: CatalogOffer;
  qty: number;
  overrideUrl?: string;
}

type PoCTab = 'search' | 'cart';

interface CheckboxRowProps {
  label: string;
  checked: boolean;
  onToggle: () => void;
}

const CheckboxRow: React.FC<CheckboxRowProps> = ({
  label,
  checked,
  onToggle,
}) => (
  <Pressable onPress={onToggle} style={styles.checkRow}>
    <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
      {checked ? <Ionicons name="checkmark" size={12} color="#FFFFFF" /> : null}
    </View>
    <Text style={styles.checkLabel}>{label}</Text>
  </Pressable>
);

const INITIAL_SELECTED_PLATFORMS: Record<CatalogPlatformKey, boolean> = {
  tata_1mg: true,
  amazon_pharmacy: true,
  apollo: true,
  blinkit: false,
};

/**
 * Simple bigram + prefix similarity score so typos like "copsil" -> "cofsils"
 * or "otrivine" -> "otrivin" still surface all closest cached SKU matches.
 */
const bigramSimilarity = (a: string, b: string): number => {
  if (!a || !b) return 0;
  if (b.includes(a) || a.includes(b)) return 1;
  const bigrams = (str: string) => {
    const s = new Set<string>();
    for (let i = 0; i < str.length - 1; i++) s.add(str.slice(i, i + 2));
    return s;
  };
  const ba = bigrams(a);
  const bb = bigrams(b);
  if (ba.size === 0 || bb.size === 0) return 0;
  let overlap = 0;
  ba.forEach((bg) => {
    if (bb.has(bg)) overlap++;
  });
  return (2 * overlap) / (ba.size + bb.size);
};

const scoreSkuMatch = (sku: CanonicalSku, rawQuery: string): number => {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;
  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = [
    sku.canonicalName,
    sku.shortLabel,
    sku.category,
    sku.packSize,
    sku.dosageForm,
    ...sku.keywords,
  ]
    .join(' ')
    .toLowerCase();
  const words = haystack.split(/[^a-z0-9]+/).filter(Boolean);

  let total = 0;
  for (const tok of tokens) {
    if (haystack.includes(tok)) {
      total += 1.0;
      continue;
    }
    let best = 0;
    for (const w of words) {
      const sim = bigramSimilarity(tok, w);
      if (sim > best) best = sim;
    }
    total += best;
  }
  const avg = total / tokens.length;
  // Subtle boost to single strips over combo packs so exact singles rank first
  const singleBoost = sku.isCombo ? -0.15 : 0.05;
  return avg + singleBoost;
};

// Start empty so the user searches, inspects all closest variants, and picks exact SKUs!
const INITIAL_CART: SelectedCartEntry[] = [];

export const SplitCartCoPilotPoC: React.FC = () => {
  const navigation = useNavigation();
  const { householdPrefs, familyMembers, parentAddress } = useApp();

  const [tab, setTab] = useState<PoCTab>('search');
  const [pinCode, setPinCode] = useState(DEFAULT_PARENT_PIN);
  const [searchQuery, setSearchQuery] = useState('');
  // Show all closest variants (including combo packs clearly badged) so the user chooses exact single strip
  const [hideCombos, setHideCombos] = useState(false);
  const [parentSafeOnly, setParentSafeOnly] = useState(false);
  const [enabledPlatforms, setEnabledPlatforms] = useState<
    Record<CatalogPlatformKey, boolean>
  >(INITIAL_SELECTED_PLATFORMS);

  const [cartEntries, setCartEntries] = useState<SelectedCartEntry[]>(INITIAL_CART);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [customUrls, setCustomUrls] = useState<Record<string, string>>({});

  const [activeCoPilotPlatform, setActiveCoPilotPlatform] =
    useState<PoCPlatformKey | null>(null);
  const [telemetry, setTelemetry] = useState<Record<PoCPlatformKey, PoCTelemetryRecord>>({
    tata_1mg: createEmptyTelemetry('tata_1mg'),
    amazon_pharmacy: createEmptyTelemetry('amazon_pharmacy'),
  });
  const [copiedBanner, setCopiedBanner] = useState(false);
  const [reportPreviewOpen, setReportPreviewOpen] = useState(false);

  const activePlatformList = useMemo(
    () =>
      (Object.keys(enabledPlatforms) as CatalogPlatformKey[]).filter(
        (k) => enabledPlatforms[k]
      ),
    [enabledPlatforms]
  );

  // Fuzzy-rank catalog by closest match (handles typos like "copsil" -> "cofsils")
  const filteredSkus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const scored = CANONICAL_CATALOG.filter((sku) => {
      if (hideCombos && sku.isCombo) return false;
      if (parentSafeOnly && sku.parentFit !== 'recommended') return false;
      const visibleOffers = sku.offers.filter((o) => enabledPlatforms[o.platform]);
      if (visibleOffers.length === 0) return false;
      return true;
    })
      .map((sku) => ({
        sku,
        score: scoreSkuMatch(sku, q),
      }))
      .filter((entry) => (!q ? true : entry.score >= 0.52))
      .sort((a, b) => b.score - a.score);

    return scored.map((entry) => entry.sku);
  }, [searchQuery, hideCombos, parentSafeOnly, enabledPlatforms]);

  // Cart totals & grouped by platform
  const cartByPlatform = useMemo(() => {
    const grouped: Partial<Record<CatalogPlatformKey, SelectedCartEntry[]>> = {};
    cartEntries.forEach((entry) => {
      const key = entry.offer.platform;
      grouped[key] = [...(grouped[key] || []), entry];
    });
    return grouped;
  }, [cartEntries]);

  const cartTotals = useMemo(() => {
    return cartEntries.reduce(
      (acc, e) => ({
        price: acc.price + e.offer.price * e.qty,
        mrp: acc.mrp + e.offer.mrp * e.qty,
        count: acc.count + e.qty,
      }),
      { price: 0, mrp: 0, count: 0 }
    );
  }, [cartEntries]);

  const cartSavings = Math.max(0, cartTotals.mrp - cartTotals.price);

  const findInCart = (skuId: string) =>
    cartEntries.find((e) => e.sku.id === skuId);

  const handleAddOrSelectOffer = (sku: CanonicalSku, offer: CatalogOffer) => {
    setCartEntries((prev) => {
      const idx = prev.findIndex((e) => e.sku.id === sku.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], offer };
        return next;
      }
      return [...prev, { sku, offer, qty: 1 }];
    });
  };

  const handleSmartAltSwap = (currentSku: CanonicalSku) => {
    if (!currentSku.smartAltId) return;
    const alt = CANONICAL_CATALOG.find((s) => s.id === currentSku.smartAltId);
    if (!alt) return;
    const bestOffer = alt.offers
      .filter((o) => enabledPlatforms[o.platform])
      .sort((a, b) => a.price - b.price)[0] || alt.offers[0];
    setCartEntries((prev) => {
      const withoutOld = prev.filter((e) => e.sku.id !== currentSku.id);
      if (withoutOld.some((e) => e.sku.id === alt.id)) return withoutOld;
      return [...withoutOld, { sku: alt, offer: bestOffer, qty: 1 }];
    });
    setSearchQuery(alt.canonicalName.split(' ')[0]);
  };

  const handleUpdateQty = (skuId: string, delta: number) => {
    setCartEntries((prev) =>
      prev
        .map((e) => (e.sku.id === skuId ? { ...e, qty: e.qty + delta } : e))
        .filter((e) => e.qty > 0)
    );
  };

  const handleRemoveCartItem = (skuId: string) => {
    setCartEntries((prev) => prev.filter((e) => e.sku.id !== skuId));
  };

  const buildFixtureItemsForPlatform = (platform: PoCPlatformKey): PoCFixtureItem[] => {
    const entries = cartByPlatform[platform] || [];
    return entries.map((e) => ({
      id: e.sku.id,
      platform,
      label: `${e.sku.canonicalName} (${e.sku.packSize})`,
      shortLabel: e.sku.shortLabel,
      defaultUrl: customUrls[e.sku.id] || e.offer.exactUrl,
      expectedPrice: e.offer.price,
      mrp: e.offer.mrp,
      priceNote: `${e.sku.packSize} • ${e.sku.parentFitLabel}`,
      matchSpec: e.sku.matchSpec,
    }));
  };

  const buildUrlsMap = (items: PoCFixtureItem[]) => {
    const map: Record<string, string> = {};
    items.forEach((i) => {
      map[i.id] = customUrls[i.id] || i.defaultUrl;
    });
    return map;
  };

  const buildQuantitiesMap = (platform: PoCPlatformKey) => {
    const map: Record<string, number> = {};
    (cartByPlatform[platform] || []).forEach((e) => {
      map[e.sku.id] = e.qty;
    });
    return map;
  };

  const updateRecord = (
    platform: PoCPlatformKey,
    updater: (prev: PoCTelemetryRecord) => PoCTelemetryRecord
  ) => {
    setTelemetry((prev) => ({
      ...prev,
      [platform]: {
        ...updater(prev[platform]),
        lastUpdatedAt: new Date().toLocaleTimeString(),
      },
    }));
  };

  const handleUrlLoaded = (platform: PoCPlatformKey, url: string) => {
    const clean = (url || '').trim();
    if (!clean) return;
    updateRecord(platform, (r) => ({
      ...r,
      exactUrlTested: r.exactUrlTested.includes(clean)
        ? r.exactUrlTested
        : [...r.exactUrlTested, clean],
    }));
  };

  const handleAutoAddAttempt = (
    platform: PoCPlatformKey,
    matched: boolean,
    _detail: string
  ) => {
    updateRecord(platform, (r) => ({
      ...r,
      autoAddAttempted: true,
      autoAddAttempts: r.autoAddAttempts + 1,
      autoAddMatched: r.autoAddMatched || matched,
      autoAddMatches: matched ? r.autoAddMatches + 1 : r.autoAddMatches,
    }));
  };

  const handleManualMarkAdded = (platform: PoCPlatformKey) => {
    updateRecord(platform, (r) => ({
      ...r,
      manualFallbackUsed: true,
      manualFallbacks: r.manualFallbacks + 1,
    }));
  };

  const handleUpiIntent = (platform: PoCPlatformKey, schemePrefix: string) => {
    updateRecord(platform, (r) => ({
      ...r,
      upiIntentIntercepted: true,
      upiSchemePrefixes: r.upiSchemePrefixes.includes(schemePrefix)
        ? r.upiSchemePrefixes
        : [...r.upiSchemePrefixes, schemePrefix],
    }));
  };

  const handleGoToCart = (platform: PoCPlatformKey, elapsedSeconds: number) => {
    updateRecord(platform, (r) => ({
      ...r,
      totalSecondsToCart:
        r.totalSecondsToCart === null ? elapsedSeconds : r.totalSecondsToCart,
    }));
  };

  const handleOrderConfirmed = (
    platform: PoCPlatformKey,
    source: OrderConfirmSource,
    orderId: string | null,
    elapsedSeconds: number
  ) => {
    updateRecord(platform, (r) => ({
      ...r,
      orderConfirmed: true,
      orderConfirmedVia: source,
      orderId: orderId || r.orderId,
      totalSecondsToCart:
        r.totalSecondsToCart === null ? elapsedSeconds : r.totalSecondsToCart,
    }));
  };

  const handleLaunchCoPilot = (platform: PoCPlatformKey) => {
    const items = buildFixtureItemsForPlatform(platform);
    if (items.length === 0) return;
    if (Platform.OS === 'web') {
      openLiveUrl(items[0].defaultUrl, POC_PLATFORMS[platform].windowName);
      handleUrlLoaded(platform, items[0].defaultUrl);
    }
    setActiveCoPilotPlatform(platform);
  };

  const spikeReportText = useMemo(
    () => formatSpikeReport(pinCode, telemetry),
    [pinCode, telemetry]
  );

  const handleCopyReport = async () => {
    let copied = false;
    try {
      await Clipboard.setStringAsync(spikeReportText);
      copied = true;
    } catch {
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard?.writeText
      ) {
        try {
          await navigator.clipboard.writeText(spikeReportText);
          copied = true;
        } catch {
          copied = false;
        }
      }
    }
    if (copied) {
      setCopiedBanner(true);
      setTimeout(() => setCopiedBanner(false), 2400);
    } else {
      setReportPreviewOpen(true);
    }
  };

  const activeParentNames =
    familyMembers.length > 0
      ? familyMembers
          .slice(0, 2)
          .map((m) => m.name)
          .join(' & ')
      : 'Amma & Appa';

  const activePrefTags = [
    householdPrefs.pureVeg ? 'Pure Veg' : null,
    householdPrefs.jain ? 'Jain' : null,
    householdPrefs.lowSodiumDiabetic ? 'Diabetic/BP' : null,
  ].filter(Boolean) as string[];

  const modalItems = activeCoPilotPlatform
    ? buildFixtureItemsForPlatform(activeCoPilotPlatform)
    : [];

  return (
    <ScreenContainer>
      <Header
        title="Smart Search & Split Cart"
        subtitle={`Compare & pick exact SKUs • ${parentAddress.city || 'Pune'}`}
        showBack
        onBack={() => navigation.goBack()}
      />

      {/* Segmented Tabs: 1. Search & Add | 2. Split Cart (X) */}
      <View style={styles.tabWrap}>
        <View style={styles.segmented}>
          <Pressable
            onPress={() => setTab('search')}
            style={[styles.segBtn, tab === 'search' && styles.segBtnActive]}
          >
            <Ionicons
              name="search"
              size={14}
              color={tab === 'search' ? '#FFFFFF' : COLORS.textSecondary}
            />
            <Text style={[styles.segText, tab === 'search' && styles.segTextActive]}>
              1. Search &amp; Compare
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setTab('cart')}
            style={[styles.segBtn, tab === 'cart' && styles.segBtnActive]}
          >
            <Ionicons
              name="cart"
              size={14}
              color={tab === 'cart' ? '#FFFFFF' : COLORS.textSecondary}
            />
            <Text style={[styles.segText, tab === 'cart' && styles.segTextActive]}>
              2. Split Cart ({cartTotals.count})
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Onboarding Platform Picker + Parent Health Context */}
        <LinearGradient
          colors={GRADIENTS.heroDark}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.contextHero}
        >
          <View style={styles.contextTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.contextKicker}>PARENT-AWARE FILTERING</Text>
              <Text style={styles.contextTitle}>
                {activeParentNames} • BP &amp; HbA1c 7.1%
              </Text>
            </View>
            <View style={styles.pinPillBox}>
              <Ionicons name="location" size={11} color="#6EE7B7" />
              <TextInput
                value={pinCode}
                onChangeText={(txt) =>
                  setPinCode(txt.replace(/[^0-9]/g, '').slice(0, 6))
                }
                keyboardType="number-pad"
                style={styles.pinInlineInput}
              />
            </View>
          </View>

          {activePrefTags.length > 0 ? (
            <View style={styles.prefRow}>
              {activePrefTags.map((tag) => (
                <View key={tag} style={styles.prefPill}>
                  <Text style={styles.prefPillText}>{tag}</Text>
                </View>
              ))}
              <Text style={styles.prefNote}>
                Combos &amp; conflicts flagged before checkout
              </Text>
            </View>
          ) : null}

          {/* Onboarding Platforms Toggle */}
          <Text style={styles.onboardLbl}>
            YOUR SELECTED PLATFORMS ({activePlatformList.length}/4)
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.hScrollFixed}
            contentContainerStyle={{ gap: 6 }}
          >
            {(Object.keys(CATALOG_PLATFORMS) as CatalogPlatformKey[]).map((key) => {
              const p = CATALOG_PLATFORMS[key];
              const active = enabledPlatforms[key];
              return (
                <Pressable
                  key={key}
                  onPress={() =>
                    setEnabledPlatforms((prev) => ({
                      ...prev,
                      [key]: !prev[key],
                    }))
                  }
                  style={[styles.platChip, active && styles.platChipActive]}
                >
                  <Ionicons
                    name={active ? 'checkmark-circle' : 'add-circle-outline'}
                    size={13}
                    color={active ? '#064E3B' : 'rgba(255,255,255,0.65)'}
                  />
                  <Text
                    style={[
                      styles.platChipText,
                      active && { color: '#064E3B', fontWeight: '800' },
                    ]}
                  >
                    {p.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </LinearGradient>

        {tab === 'search' ? (
          <>
            {/* Search Input */}
            <View style={styles.searchBox}>
              <Ionicons name="search" size={18} color={COLORS.textMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search Cofsils, Otrivin, Telma, Shelcal..."
                placeholderTextColor={COLORS.textMuted}
                style={styles.searchInput}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {searchQuery ? (
                <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
                </Pressable>
              ) : null}
            </View>

            {/* Quick Search Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.hScrollFixed}
              contentContainerStyle={{ gap: 6 }}
            >
              {QUICK_SEARCH_CHIPS.map((chip) => {
                const active =
                  searchQuery.trim().toLowerCase() === chip.toLowerCase();
                return (
                  <Pressable
                    key={chip}
                    onPress={() => setSearchQuery(active ? '' : chip)}
                    style={[styles.quickChip, active && styles.quickChipActive]}
                  >
                    <Text
                      style={[
                        styles.quickChipText,
                        active && { color: '#FFFFFF' },
                      ]}
                    >
                      {chip}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Smart Filter Toggles */}
            <View style={styles.filterRow}>
              <Pressable
                onPress={() => setHideCombos((v) => !v)}
                style={[styles.filterPill, hideCombos && styles.filterPillOn]}
              >
                <Ionicons
                  name={hideCombos ? 'shield-checkmark' : 'layers-outline'}
                  size={13}
                  color={hideCombos ? '#047857' : COLORS.textSecondary}
                />
                <Text
                  style={[
                    styles.filterPillText,
                    hideCombos && { color: '#047857' },
                  ]}
                >
                  Hide Combos {hideCombos ? '(ON)' : '(OFF)'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setParentSafeOnly((v) => !v)}
                style={[styles.filterPill, parentSafeOnly && styles.filterPillOn]}
              >
                <Ionicons
                  name={parentSafeOnly ? 'heart' : 'heart-outline'}
                  size={13}
                  color={parentSafeOnly ? '#047857' : COLORS.textSecondary}
                />
                <Text
                  style={[
                    styles.filterPillText,
                    parentSafeOnly && { color: '#047857' },
                  ]}
                >
                  Parent-Safe Only
                </Text>
              </Pressable>
            </View>

            <Text style={styles.resultMeta}>
              {searchQuery.trim()
                ? `${filteredSkus.length} closest match${
                    filteredSkus.length === 1 ? '' : 'es'
                  } for "${searchQuery.trim()}" (single strips ranked first)`
                : `Cached catalog: ${filteredSkus.length} SKUs across ${activePlatformList.length} platform${
                    activePlatformList.length === 1 ? '' : 's'
                  } — search to pick your items`}
            </Text>

            {/* Deduplicated Canonical Product Cards */}
            {filteredSkus.length === 0 ? (
              <Card style={styles.emptyCard}>
                <Ionicons name="search-outline" size={28} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>No matching single SKUs</Text>
                <Text style={styles.emptySub}>
                  Try clearing search, enabling more platforms, or toggling off
                  Parent-Safe Only.
                </Text>
              </Card>
            ) : (
              filteredSkus.map((sku) => {
                const offers = sku.offers
                  .filter((o) => enabledPlatforms[o.platform])
                  .sort((a, b) => a.price - b.price);
                const lowestPrice = offers[0]?.price ?? 0;
                const inCart = findInCart(sku.id);

                const fitTone =
                  sku.parentFit === 'recommended'
                    ? 'success'
                    : sku.parentFit === 'caution'
                    ? 'amber'
                    : 'coral';

                return (
                  <Card
                    key={sku.id}
                    style={[
                      styles.skuCard,
                      sku.isCombo && styles.skuCardCombo,
                      inCart && styles.skuCardInCart,
                    ]}
                  >
                    <View style={styles.skuTop}>
                      <View style={{ flex: 1 }}>
                        <View style={styles.skuBadgeRow}>
                          <Badge compact tone={fitTone} label={sku.parentFitLabel} />
                          <View
                            style={[
                              styles.packTypePill,
                              sku.isCombo && styles.packTypeCombo,
                            ]}
                          >
                            <Text
                              style={[
                                styles.packTypeText,
                                sku.isCombo && { color: '#9F1239' },
                              ]}
                            >
                              {sku.isCombo ? 'Combo Pack' : 'Single Pack'}
                            </Text>
                          </View>
                          <Text style={styles.skuCategory}>{sku.category}</Text>
                        </View>
                        <Text style={styles.skuName}>{sku.canonicalName}</Text>
                        <Text style={styles.skuMeta}>
                          {sku.packSize} • {sku.dosageForm} • {sku.forMemberHint}
                        </Text>
                      </View>
                    </View>

                    {/* Parent Intelligence Callout */}
                    <View
                      style={[
                        styles.intelBox,
                        sku.parentFit === 'recommended' && styles.intelGreen,
                        sku.parentFit === 'caution' && styles.intelAmber,
                        sku.parentFit === 'avoid' && styles.intelCoral,
                      ]}
                    >
                      <Ionicons
                        name={
                          sku.parentFit === 'recommended'
                            ? 'sparkles'
                            : sku.parentFit === 'caution'
                            ? 'warning'
                            : 'close-circle'
                        }
                        size={14}
                        color={
                          sku.parentFit === 'recommended'
                            ? '#047857'
                            : sku.parentFit === 'caution'
                            ? '#B45309'
                            : '#BE123C'
                        }
                      />
                      <Text style={styles.intelText}>{sku.intelligenceNote}</Text>
                    </View>

                    {/* Smart Safer / Cheaper Alternative Swap */}
                    {sku.smartAltId && sku.smartAltLabel ? (
                      <Pressable
                        onPress={() => handleSmartAltSwap(sku)}
                        style={styles.smartAltBtn}
                      >
                        <Ionicons name="swap-horizontal" size={13} color={COLORS.primaryDark} />
                        <Text style={styles.smartAltText}>
                          {sku.smartAltLabel}
                        </Text>
                        <Ionicons name="arrow-forward" size={13} color={COLORS.primaryDark} />
                      </Pressable>
                    ) : null}

                    {/* Platform Comparison Rows (Only Onboarding-Selected Platforms) */}
                    <View style={styles.offerList}>
                      {offers.map((offer, idx) => {
                        const meta = CATALOG_PLATFORMS[offer.platform];
                        const isBest = idx === 0 && offers.length > 1;
                        const isPickedOffer =
                          inCart?.offer.platform === offer.platform;

                        return (
                          <View
                            key={offer.platform}
                            style={[
                              styles.offerRow,
                              isPickedOffer && styles.offerRowPicked,
                            ]}
                          >
                            <View
                              style={[
                                styles.offerDot,
                                { backgroundColor: meta.accent },
                              ]}
                            />
                            <View style={{ flex: 1 }}>
                              <View style={styles.offerTitleRow}>
                                <Text style={styles.offerStore}>{meta.name}</Text>
                                {isBest ? (
                                  <View style={styles.bestPill}>
                                    <Text style={styles.bestPillText}>BEST</Text>
                                  </View>
                                ) : null}
                              </View>
                              <Text style={styles.offerEta}>{offer.eta}</Text>
                            </View>

                            <View style={{ alignItems: 'flex-end', marginRight: 8 }}>
                              <Text
                                style={[
                                  styles.offerPrice,
                                  offer.price === lowestPrice && {
                                    color: '#047857',
                                  },
                                ]}
                              >
                                ₹{offer.price}
                              </Text>
                              {offer.mrp > offer.price ? (
                                <Text style={styles.offerMrp}>MRP ₹{offer.mrp}</Text>
                              ) : null}
                            </View>

                            <Pressable
                              onPress={() => handleAddOrSelectOffer(sku, offer)}
                              style={[
                                styles.addOfferBtn,
                                isPickedOffer && styles.addOfferBtnPicked,
                              ]}
                            >
                              <Ionicons
                                name={isPickedOffer ? 'checkmark' : 'add'}
                                size={14}
                                color={isPickedOffer ? '#FFFFFF' : COLORS.primaryDark}
                              />
                              <Text
                                style={[
                                  styles.addOfferText,
                                  isPickedOffer && { color: '#FFFFFF' },
                                ]}
                              >
                                {isPickedOffer
                                  ? `In Cart (${inCart.qty})`
                                  : inCart
                                  ? 'Switch'
                                  : 'Add'}
                              </Text>
                            </Pressable>
                          </View>
                        );
                      })}
                    </View>
                  </Card>
                );
              })
            )}
          </>
        ) : (
          <>
            {/* Split Cart Summary */}
            <Card style={styles.cartSummaryCard}>
              <View style={styles.cartSumTop}>
                <View>
                  <Text style={styles.cartSumLbl}>
                    SPLIT CART • {cartTotals.count} ITEM
                    {cartTotals.count === 1 ? '' : 'S'}
                  </Text>
                  <Text style={styles.cartSumVal}>
                    ₹{cartTotals.price.toFixed(0)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Badge
                    compact
                    tone="success"
                    icon="sparkles"
                    label={`Save ₹${cartSavings.toFixed(0)} vs MRP`}
                  />
                  <Text style={styles.cartSumMeta}>
                    {Object.keys(cartByPlatform).length} platform order
                    {Object.keys(cartByPlatform).length === 1 ? '' : 's'}
                  </Text>
                </View>
              </View>
              <Text style={styles.cartSumHint}>
                Every item below is a single user-picked SKU — zero search-page
                combos or duplicate adds.
              </Text>
            </Card>

            {cartEntries.length === 0 ? (
              <Card style={styles.emptyCard}>
                <Ionicons name="cart-outline" size={30} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>Your split cart is empty</Text>
                <Button
                  label="Search & Add Products"
                  icon="search"
                  onPress={() => setTab('search')}
                  style={{ marginTop: 6 }}
                />
              </Card>
            ) : (
              (Object.keys(cartByPlatform) as CatalogPlatformKey[]).map((platKey) => {
                const entries = cartByPlatform[platKey] || [];
                const meta = CATALOG_PLATFORMS[platKey];
                const subtotal = entries.reduce(
                  (sum, e) => sum + e.offer.price * e.qty,
                  0
                );
                const liveCapable =
                  platKey === 'tata_1mg' || platKey === 'amazon_pharmacy';

                return (
                  <Card key={platKey} style={styles.platCartCard}>
                    <View style={styles.platCartHeader}>
                      <View
                        style={[styles.platIconBox, { backgroundColor: meta.bg }]}
                      >
                        <Ionicons
                          name={platKey === 'tata_1mg' ? 'medkit' : 'bag-handle'}
                          size={17}
                          color={meta.accent}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.platCartName}>{meta.name}</Text>
                        <Text style={styles.platCartMeta}>
                          {entries.length} SKU{entries.length === 1 ? '' : 's'} • Est. ₹
                          {subtotal.toFixed(0)}
                        </Text>
                      </View>
                      {liveCapable ? (
                        <Badge compact tone="success" label="WebView Ready" />
                      ) : (
                        <Badge compact tone="neutral" label="Compare Only" />
                      )}
                    </View>

                    {entries.map((entry) => (
                      <View key={entry.sku.id} style={styles.cartItemRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.cartItemName}>
                            {entry.sku.canonicalName}
                          </Text>
                          <Text style={styles.cartItemMeta}>
                            {entry.sku.packSize} • ₹{entry.offer.price} each •{' '}
                            {entry.sku.parentFitLabel}
                          </Text>
                        </View>
                        <View style={styles.qtyBox}>
                          <Pressable
                            onPress={() => handleUpdateQty(entry.sku.id, -1)}
                            style={styles.qtyBtn}
                          >
                            <Text style={styles.qtyBtnText}>−</Text>
                          </Pressable>
                          <Text style={styles.qtyVal}>{entry.qty}</Text>
                          <Pressable
                            onPress={() => handleUpdateQty(entry.sku.id, 1)}
                            style={styles.qtyBtn}
                          >
                            <Text style={styles.qtyBtnText}>+</Text>
                          </Pressable>
                        </View>
                        <Pressable
                          onPress={() => handleRemoveCartItem(entry.sku.id)}
                          hitSlop={8}
                          style={{ paddingLeft: 4 }}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={16}
                            color={COLORS.textMuted}
                          />
                        </Pressable>
                      </View>
                    ))}

                    {liveCapable ? (
                      <Button
                        label={`Open ${meta.shortName} Co-Pilot (${entries.length} SKU${
                          entries.length === 1 ? '' : 's'
                        })`}
                        icon="open-outline"
                        variant={platKey === 'tata_1mg' ? 'primary' : 'dark'}
                        fullWidth
                        onPress={() => handleLaunchCoPilot(platKey)}
                      />
                    ) : (
                      <Button
                        label={`Open ${meta.name} Link`}
                        icon="open-outline"
                        variant="outline"
                        fullWidth
                        onPress={() =>
                          openLiveUrl(entries[0].offer.exactUrl, `famly_${platKey}`)
                        }
                      />
                    )}
                  </Card>
                );
              })
            )}

            {/* Collapsible Override Live URLs */}
            <Card style={styles.overrideCard}>
              <Pressable
                onPress={() => setOverrideOpen((v) => !v)}
                style={styles.overrideToggle}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="link-outline" size={17} color={COLORS.primary} />
                  <Text style={styles.overrideTitle}>Override Live URLs / ASINs</Text>
                </View>
                <Ionicons
                  name={overrideOpen ? 'chevron-up' : 'chevron-down'}
                  size={17}
                  color={COLORS.textSecondary}
                />
              </Pressable>
              {overrideOpen ? (
                <View style={{ marginTop: 10, gap: 8 }}>
                  {cartEntries.map((entry) => (
                    <View key={entry.sku.id} style={{ gap: 2 }}>
                      <Text style={styles.overrideLbl}>{entry.sku.shortLabel}</Text>
                      <TextInput
                        value={customUrls[entry.sku.id] ?? entry.offer.exactUrl}
                        onChangeText={(txt) =>
                          setCustomUrls((prev) => ({ ...prev, [entry.sku.id]: txt }))
                        }
                        autoCapitalize="none"
                        autoCorrect={false}
                        style={styles.urlInput}
                      />
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>

            {/* Telemetry & Spike Report */}
            <Text style={styles.sectionTitle}>Live Spike Telemetry</Text>
            {(['tata_1mg', 'amazon_pharmacy'] as PoCPlatformKey[]).map((key) => {
              const r = telemetry[key];
              return (
                <Card key={key} style={styles.telemetryCard}>
                  <View style={styles.telemetryHeader}>
                    <Text style={styles.telemetryTitle}>
                      {POC_PLATFORMS[key].displayName}
                    </Text>
                    <Text style={styles.telemetryCode}>{r.platform}</Text>
                  </View>
                  <View style={styles.metricGrid}>
                    <View style={styles.metricBox}>
                      <Text style={styles.metricLbl}>Auto-Add</Text>
                      <Text style={styles.metricVal}>
                        {r.autoAddAttempted
                          ? r.autoAddMatched
                            ? `Matched (${r.autoAddMatches}/${r.autoAddAttempts})`
                            : `Miss (0/${r.autoAddAttempts})`
                          : 'Pending'}
                      </Text>
                    </View>
                    <View style={styles.metricBox}>
                      <Text style={styles.metricLbl}>Time to Cart</Text>
                      <Text style={styles.metricVal}>
                        {r.totalSecondsToCart !== null
                          ? `${r.totalSecondsToCart}s`
                          : '—'}
                      </Text>
                    </View>
                    <View style={[styles.metricBox, { width: '100%' }]}>
                      <Text style={styles.metricLbl}>Order Confirmation</Text>
                      <Text
                        style={[
                          styles.metricVal,
                          r.orderConfirmed && { color: '#047857' },
                        ]}
                      >
                        {r.orderConfirmed
                          ? `✓ Placed (${r.orderConfirmedVia || 'confirmed'}${
                              r.orderId ? ` · #${r.orderId}` : ''
                            })`
                          : 'Pending checkout'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.checksWrap}>
                    <CheckboxRow
                      label="sessionPersistedAfterRestart"
                      checked={r.sessionPersistedAfterRestart}
                      onToggle={() =>
                        updateRecord(key, (prev) => ({
                          ...prev,
                          sessionPersistedAfterRestart:
                            !prev.sessionPersistedAfterRestart,
                        }))
                      }
                    />
                    <CheckboxRow
                      label={`pinCodeMatched (${pinCode || DEFAULT_PARENT_PIN})`}
                      checked={r.pinCodeMatched}
                      onToggle={() =>
                        updateRecord(key, (prev) => ({
                          ...prev,
                          pinCodeMatched: !prev.pinCodeMatched,
                        }))
                      }
                    />
                  </View>
                </Card>
              );
            })}

            <Button
              label={copiedBanner ? 'Spike Report Copied!' : 'Copy Spike Report'}
              icon={copiedBanner ? 'checkmark-circle' : 'copy-outline'}
              variant={copiedBanner ? 'dark' : 'primary'}
              fullWidth
              onPress={handleCopyReport}
            />
            <Pressable
              onPress={() => setReportPreviewOpen((v) => !v)}
              style={{ alignSelf: 'center', paddingVertical: 4 }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.primary }}>
                {reportPreviewOpen ? 'Hide report preview' : 'Preview plain-text report'}
              </Text>
            </Pressable>
            {reportPreviewOpen ? (
              <Card style={{ backgroundColor: COLORS.obsidian }}>
                <Text selectable style={styles.reportMono}>
                  {spikeReportText}
                </Text>
              </Card>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Sticky Proceed to Split Cart Pill while on Search tab */}
      {tab === 'search' && cartTotals.count > 0 ? (
        <View style={styles.stickyCartBarWrap}>
          <Pressable
            onPress={() => setTab('cart')}
            style={({ pressed }) => [
              styles.stickyCartBar,
              pressed && { opacity: 0.92 },
            ]}
          >
            <View>
              <Text style={styles.stickyCartTitle}>
                {cartTotals.count} item{cartTotals.count === 1 ? '' : 's'} picked • ₹
                {cartTotals.price.toFixed(0)}
              </Text>
              <Text style={styles.stickyCartSub}>
                Saved ₹{cartSavings.toFixed(0)} across{' '}
                {Object.keys(cartByPlatform).length} platform
                {Object.keys(cartByPlatform).length === 1 ? '' : 's'}
              </Text>
            </View>
            <View style={styles.stickyCartCta}>
              <Text style={styles.stickyCartCtaText}>Review Cart</Text>
              <Ionicons name="arrow-forward" size={14} color="#064E3B" />
            </View>
          </Pressable>
        </View>
      ) : null}

      {activeCoPilotPlatform && modalItems.length > 0 ? (
        <CoPilotWebViewModal
          visible={Boolean(activeCoPilotPlatform)}
          platformConfig={{
            ...POC_PLATFORMS[activeCoPilotPlatform],
            items: modalItems,
          }}
          selectedItems={modalItems}
          quantities={buildQuantitiesMap(activeCoPilotPlatform)}
          itemUrls={buildUrlsMap(modalItems)}
          cartUrl={POC_PLATFORMS[activeCoPilotPlatform].defaultCartUrl}
          pinCode={pinCode || DEFAULT_PARENT_PIN}
          onUpdateItemUrl={(id, newUrl) =>
            setCustomUrls((prev) => ({ ...prev, [id]: newUrl }))
          }
          onClose={() => setActiveCoPilotPlatform(null)}
          onSwitchPlatform={(next) => {
            if ((cartByPlatform[next] || []).length > 0) {
              setActiveCoPilotPlatform(next);
            } else {
              setActiveCoPilotPlatform(null);
              setTab('cart');
            }
          }}
          onUrlLoaded={handleUrlLoaded}
          onAutoAddAttempt={handleAutoAddAttempt}
          onManualMarkAdded={handleManualMarkAdded}
          onUpiIntent={handleUpiIntent}
          onGoToCart={handleGoToCart}
          onOrderConfirmed={handleOrderConfirmed}
        />
      ) : null}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  tabWrap: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 8,
    backgroundColor: COLORS.background,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
  },
  segBtnActive: {
    backgroundColor: COLORS.obsidian,
  },
  segText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  segTextActive: {
    color: '#FFFFFF',
  },
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 4,
    paddingBottom: 156,
    gap: 12,
  },
  hScrollFixed: {
    flexGrow: 0,
    flexShrink: 0,
  },
  contextHero: {
    borderRadius: RADIUS.lg,
    padding: SPACING.md + 2,
    gap: 8,
  },
  contextTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contextKicker: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#6EE7B7',
    letterSpacing: 0.7,
  },
  contextTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 1,
  },
  pinPillBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  pinInlineInput: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    width: 52,
    paddingVertical: 0,
    textAlign: 'center',
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  prefPill: {
    backgroundColor: 'rgba(110,231,183,0.2)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  prefPillText: {
    fontSize: 9.8,
    fontWeight: '700',
    color: '#A7F3D0',
  },
  prefNote: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.68)',
  },
  onboardLbl: {
    fontSize: 9.5,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  platChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  platChipActive: {
    backgroundColor: '#6EE7B7',
    borderColor: '#6EE7B7',
  },
  platChipText: {
    fontSize: 11.2,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.88)',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.textPrimary,
    paddingVertical: 0,
  },
  quickChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  quickChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  quickChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  filterPillOn: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  resultMeta: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  skuCard: {
    gap: 9,
  },
  skuCardCombo: {
    borderWidth: 1,
    borderColor: COLORS.coralBorder,
  },
  skuCardInCart: {
    borderWidth: 1.5,
    borderColor: '#10B981',
  },
  skuTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  skuBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  skuCategory: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
  },
  packTypePill: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  packTypeCombo: {
    backgroundColor: '#FFE4E6',
  },
  packTypeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  skuName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  skuMeta: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  intelBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderWidth: 1,
  },
  intelGreen: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  intelAmber: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  intelCoral: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD6',
  },
  intelText: {
    flex: 1,
    fontSize: 11.2,
    color: COLORS.textPrimary,
    lineHeight: 15.5,
  },
  smartAltBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingVertical: 7,
  },
  smartAltText: {
    fontSize: 11.8,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  offerList: {
    gap: 6,
  },
  offerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  offerRowPicked: {
    backgroundColor: '#F0FDF9',
    borderColor: '#6EE7B7',
  },
  offerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  offerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  offerStore: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  bestPill: {
    backgroundColor: '#D1FAE5',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  bestPillText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#047857',
  },
  offerEta: {
    fontSize: 10.5,
    color: COLORS.textMuted,
  },
  offerPrice: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  offerMrp: {
    fontSize: 9.8,
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  addOfferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  addOfferBtnPicked: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  addOfferText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  emptyCard: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 22,
  },
  emptyTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  emptySub: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  cartSummaryCard: {
    gap: 6,
    backgroundColor: '#F0FDF9',
    borderColor: '#6EE7B7',
    borderWidth: 1,
  },
  cartSumTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cartSumLbl: {
    fontSize: 10,
    fontWeight: '800',
    color: '#047857',
    letterSpacing: 0.6,
  },
  cartSumVal: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  cartSumMeta: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 4,
    fontWeight: '600',
  },
  cartSumHint: {
    fontSize: 11.5,
    color: '#065F46',
  },
  platCartCard: {
    gap: 10,
  },
  platCartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  platIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  platCartName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  platCartMeta: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  cartItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  cartItemName: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  cartItemMeta: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    overflow: 'hidden',
  },
  qtyBtn: {
    width: 24,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceMuted,
  },
  qtyBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  qtyVal: {
    width: 22,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  overrideCard: {
    paddingVertical: 12,
  },
  overrideToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  overrideTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  overrideLbl: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  urlInput: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 9,
    paddingVertical: 6,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginTop: 4,
  },
  telemetryCard: {
    gap: 10,
  },
  telemetryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  telemetryTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  telemetryCode: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textMuted,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricBox: {
    width: '48%',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  metricLbl: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
  },
  metricVal: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  checksWrap: {
    gap: 8,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  checkLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  reportMono: {
    fontSize: 10.5,
    color: '#D1FAE5',
    lineHeight: 16,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  stickyCartBarWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 86,
  },
  stickyCartBar: {
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(110,231,183,0.3)',
  },
  stickyCartTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  stickyCartSub: {
    fontSize: 10.8,
    color: 'rgba(255,255,255,0.72)',
  },
  stickyCartCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#6EE7B7',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  stickyCartCtaText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#064E3B',
  },
});
