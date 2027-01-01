import React, { useMemo, useState } from 'react';
import { APP_CONFIG } from '../services/apiClient';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../context/AppContext';
import {
  CANONICAL_CATALOG,
  CanonicalSku,
  CATALOG_PLATFORMS,
  CatalogOffer,
  CatalogPlatformKey,
  GROCERY_QUICK_CHIPS,
  MEDICINE_QUICK_CHIPS,
} from '../screens/poc/catalog';
import { PoCPlatformKey } from '../screens/poc/types';
import {
  BucketRecurrence,
  CarePickedEntry,
  LinkedRxDoc,
} from '../screens/care/careSetupStore';
import { Badge } from './Badge';
import { Button } from './Button';
import { Card } from './Card';
import { COLORS, GRADIENTS, RADIUS, SPACING } from '../theme/colors';

interface CareGuidedOnboardingProps {
  initialStep?: 1 | 2 | 3 | 4;
  selectedPlatforms: Record<CatalogPlatformKey, boolean>;
  pickedEntries: CarePickedEntry[];
  medicineRecurrence: BucketRecurrence;
  groceryRecurrence: BucketRecurrence;
  linkedRx: LinkedRxDoc | null;
  onTogglePlatform: (key: CatalogPlatformKey) => void;
  onSetMedicineRecurrence: (r: BucketRecurrence) => void;
  onSetGroceryRecurrence: (r: BucketRecurrence) => void;
  onDeriveFromRx: () => void;
  onAddOrSelectOffer: (sku: CanonicalSku, offer: CatalogOffer) => void;
  onReplacePickedEntry: (oldSkuId: string, newEntry: CarePickedEntry) => void;
  onUpdateQty: (skuId: string, delta: number) => void;
  onRemoveEntry: (skuId: string) => void;
  onComplete: () => void;
  onLaunchCoPilot: (platform: PoCPlatformKey) => void;
}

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
  if (!q) return sku.parentFit === 'recommended' ? 1.2 : sku.isCombo ? 0.2 : 0.8;
  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = [
    sku.canonicalName,
    sku.shortLabel,
    sku.category,
    sku.packSize,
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
  return total / tokens.length + (sku.isCombo ? -0.15 : 0.05);
};

const STORE_DESCRIPTIONS: Record<CatalogPlatformKey, string> = {
  tata_1mg: 'Best for chronic Rx & generics',
  amazon_pharmacy: 'Best for OTC, strips & staples',
  apollo: 'Fast same-day pharmacy option',
  blinkit: '12-min veggies, greens & dairy',
};

export const CareGuidedOnboarding: React.FC<CareGuidedOnboardingProps> = ({
  initialStep = 1,
  selectedPlatforms,
  pickedEntries,
  medicineRecurrence,
  groceryRecurrence,
  linkedRx,
  onTogglePlatform,
  onSetMedicineRecurrence,
  onSetGroceryRecurrence,
  onDeriveFromRx,
  onAddOrSelectOffer,
  onReplacePickedEntry,
  onUpdateQty,
  onRemoveEntry,
  onComplete,
  onLaunchCoPilot,
}) => {
  const {
    householdPrefs,
    toggleHouseholdPref,
    monthlyBudgetCap,
    setMonthlyBudgetCap,
    familyMembers,
    parentAddress,
  } = useApp();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(initialStep);
  const [searchBucket, setSearchBucket] = useState<'medicine' | 'grocery'>('medicine');
  const [searchQuery, setSearchQuery] = useState('');

  const parentLabel =
    familyMembers.length > 0
      ? familyMembers
          .slice(0, 2)
          .map((m) => m.name)
          .join(' & ')
      : 'Amma & Appa';

  const activePlatformKeys = (Object.keys(selectedPlatforms) as CatalogPlatformKey[]).filter(
    (k) => selectedPlatforms[k]
  );

  const matchingSkus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CANONICAL_CATALOG.filter((sku) => {
      const isGro = sku.category === 'Grocery';
      if (searchBucket === 'grocery' ? !isGro : isGro) return false;
      if (!q && sku.isCombo) return false;
      return sku.offers.some((o) => selectedPlatforms[o.platform]);
    })
      .map((sku) => ({ sku, score: scoreSkuMatch(sku, q) }))
      .filter((x) => (!q ? true : x.score >= 0.52))
      .sort((a, b) => b.score - a.score)
      .map((x) => x.sku);
  }, [searchQuery, searchBucket, selectedPlatforms]);

  const groupedCart = useMemo(() => {
    const map: Partial<Record<CatalogPlatformKey, CarePickedEntry[]>> = {};
    pickedEntries.forEach((e) => {
      const k = e.offer.platform;
      map[k] = [...(map[k] || []), e];
    });
    return map;
  }, [pickedEntries]);

  const totals = useMemo(() => {
    return pickedEntries.reduce(
      (acc, e) => ({
        price: acc.price + e.offer.price * e.qty,
        mrp: acc.mrp + e.offer.mrp * e.qty,
        count: acc.count + e.qty,
      }),
      { price: 0, mrp: 0, count: 0 }
    );
  }, [pickedEntries]);

  const savings = Math.max(0, totals.mrp - totals.price);

  const handleSmartSwap = (sku: CanonicalSku) => {
    if (!sku.smartAltId) return;
    const alt = CANONICAL_CATALOG.find((s) => s.id === sku.smartAltId);
    if (!alt) return;
    const bestOffer =
      alt.offers
        .filter((o) => selectedPlatforms[o.platform])
        .sort((a, b) => a.price - b.price)[0] || alt.offers[0];
    onReplacePickedEntry(sku.id, { sku: alt, offer: bestOffer, qty: 1 });
  };

  return (
    <View style={styles.root}>
      {/* Calm Progress Header */}
      <View style={styles.topRow}>
        {step > 1 ? (
          <Pressable
            onPress={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
            hitSlop={10}
            style={styles.backBtn}
          >
            <Ionicons name="chevron-back" size={19} color={COLORS.textPrimary} />
          </Pressable>
        ) : (
          <View style={styles.stepLogoPill}>
            <Ionicons name="basket" size={14} color={COLORS.primary} />
            <Text style={styles.stepLogoText}>Care Setup</Text>
          </View>
        )}

        <View style={styles.dotsRow}>
          {[1, 2, 3, 4].map((d) => (
            <View
              key={d}
              style={[
                styles.dot,
                d === step && styles.dotActive,
                d < step && styles.dotDone,
              ]}
            />
          ))}
        </View>

        <Pressable onPress={onComplete} hitSlop={8}>
          <Text style={styles.skipText}>Skip</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* STEP 1: Choose Preferred Stores */}
        {step === 1 ? (
          <>
            <LinearGradient
              colors={GRADIENTS.heroDark}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.promptCard}
            >
              <Text style={styles.promptKicker}>STEP 1 OF 4</Text>
              <Text style={styles.promptTitle}>
                Which apps do you already use to order for {parentLabel}?
              </Text>
              <Text style={styles.promptSub}>
                Pick your existing / preferred shopping apps — {APP_CONFIG.appName} will only compare prices there and pin delivery to {parentAddress.area}, {parentAddress.city}. {parentLabel} never need any app.
              </Text>
            </LinearGradient>

            <View style={styles.storeGrid}>
              {(Object.keys(CATALOG_PLATFORMS) as CatalogPlatformKey[]).map((key) => {
                const meta = CATALOG_PLATFORMS[key];
                const active = selectedPlatforms[key];
                return (
                  <Pressable
                    key={key}
                    onPress={() => onTogglePlatform(key)}
                    style={[styles.storeCard, active && styles.storeCardActive]}
                  >
                    <View style={styles.storeTop}>
                      <View
                        style={[styles.storeIcon, { backgroundColor: meta.bg }]}
                      >
                        <Ionicons
                          name={
                            key === 'blinkit'
                              ? 'flash'
                              : key === 'tata_1mg'
                              ? 'medkit'
                              : 'bag-handle'
                          }
                          size={19}
                          color={meta.accent}
                        />
                      </View>
                      <View
                        style={[
                          styles.checkCircle,
                          active && styles.checkCircleActive,
                        ]}
                      >
                        {active ? (
                          <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                        ) : null}
                      </View>
                    </View>
                    <Text style={styles.storeName}>{meta.name}</Text>
                    <Text style={styles.storeDesc}>{STORE_DESCRIPTIONS[key]}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.quietHint}>
              Your existing logins stay on your phone — update preferred apps anytime later.
            </Text>
          </>
        ) : null}

        {/* STEP 2: Food, Health Rules & Monthly Budget */}
        {step === 2 ? (
          <>
            <LinearGradient
              colors={GRADIENTS.heroDark}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.promptCard}
            >
              <Text style={styles.promptKicker}>STEP 2 OF 4</Text>
              <Text style={styles.promptTitle}>
                Any food rules or monthly budget to keep in mind?
              </Text>
              <Text style={styles.promptSub}>
                {APP_CONFIG.appName} uses this once to flag sugar, high sodium, or wrong pack
                sizes before anything goes into their cart.
              </Text>
            </LinearGradient>

            <Text style={styles.groupLabel}>TAP WHAT APPLIES</Text>
            <View style={styles.ruleGrid}>
              {(
                [
                  { key: 'pureVeg', label: 'Pure Veg', icon: 'leaf-outline', desc: 'Hide meat & egg' },
                  { key: 'jain', label: 'Jain (No O/G)', icon: 'flower-outline', desc: 'No onion / garlic' },
                  { key: 'lowSodiumDiabetic', label: 'BP & Diabetic Safe', icon: 'heart-outline', desc: 'Flag sugar & salt' },
                  { key: 'regionalStaples', label: `${parentAddress.city} Staples`, icon: 'location-outline', desc: 'Local greens & grains' },
                ] as Array<{
                  key: keyof typeof householdPrefs;
                  label: string;
                  icon: keyof typeof Ionicons.glyphMap;
                  desc: string;
                }>
              ).map((item) => {
                const active = householdPrefs[item.key];
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => toggleHouseholdPref(item.key)}
                    style={[styles.ruleCard, active && styles.ruleCardActive]}
                  >
                    <Ionicons
                      name={item.icon}
                      size={20}
                      color={active ? '#047857' : COLORS.textSecondary}
                    />
                    <Text
                      style={[
                        styles.ruleTitle,
                        active && { color: '#065F46' },
                      ]}
                    >
                      {item.label}
                    </Text>
                    <Text style={styles.ruleDesc}>{item.desc}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.groupLabel, { marginTop: 8 }]}>
              COMFORTABLE MONTHLY BUDGET
            </Text>
            <View style={styles.budgetRow}>
              {[5000, 8000, 12000, 15000].map((cap) => {
                const active = monthlyBudgetCap === cap;
                return (
                  <Pressable
                    key={cap}
                    onPress={() => setMonthlyBudgetCap(cap)}
                    style={[styles.budgetPill, active && styles.budgetPillActive]}
                  >
                    <Text
                      style={[
                        styles.budgetPillText,
                        active && { color: '#FFFFFF' },
                      ]}
                    >
                      ₹{(cap / 1000).toFixed(0)}k
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {/* STEP 3: Build First Cart (Typo-Tolerant Search + Parent Alerts) */}
        {step === 3 ? (
          <>
            <View style={styles.step3Header}>
              <Text style={styles.step3Kicker}>STEP 3 OF 4 • PREPARE FIRST CART</Text>
              <Text style={styles.step3Title}>
                What should we add for {parentLabel} first?
              </Text>
              <Text style={styles.step3Sub}>
                Search any item — we’ll show the closest matches across your{' '}
                {activePlatformKeys.length} store
                {activePlatformKeys.length === 1 ? '' : 's'} with health &amp; price checks.
              </Text>
            </View>

            {/* Clear Medicines vs Groceries Bucket Switcher */}
            <View style={styles.bucketSwitch}>
              <Pressable
                onPress={() => {
                  setSearchBucket('medicine');
                  setSearchQuery('');
                }}
                style={[
                  styles.bucketBtn,
                  searchBucket === 'medicine' && styles.bucketBtnActive,
                ]}
              >
                <Ionicons
                  name="medkit"
                  size={14}
                  color={searchBucket === 'medicine' ? '#FFFFFF' : COLORS.textSecondary}
                />
                <Text
                  style={[
                    styles.bucketBtnText,
                    searchBucket === 'medicine' && { color: '#FFFFFF' },
                  ]}
                >
                  Medicines &amp; OTC
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setSearchBucket('grocery');
                  setSearchQuery('');
                }}
                style={[
                  styles.bucketBtn,
                  searchBucket === 'grocery' && styles.bucketBtnActive,
                ]}
              >
                <Ionicons
                  name="leaf"
                  size={14}
                  color={searchBucket === 'grocery' ? '#FFFFFF' : COLORS.textSecondary}
                />
                <Text
                  style={[
                    styles.bucketBtnText,
                    searchBucket === 'grocery' && { color: '#FFFFFF' },
                  ]}
                >
                  Groceries
                </Text>
              </Pressable>
            </View>

            {/* 1-Tap Derive From Prescription (Upload Once) */}
            {searchBucket === 'medicine' ? (
              <Pressable
                onPress={onDeriveFromRx}
                style={({ pressed }) => [
                  styles.rxCardBtn,
                  linkedRx && styles.rxCardBtnDone,
                  pressed && { opacity: 0.88 },
                ]}
              >
                <Ionicons
                  name={linkedRx ? 'checkmark-circle' : 'document-text-outline'}
                  size={18}
                  color={linkedRx ? '#047857' : COLORS.primaryDark}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rxCardTitle}>
                    {linkedRx
                      ? `Rx Linked: ${linkedRx.doctor}`
                      : 'Auto-fill from Prescription (Rx)'}
                  </Text>
                  <Text style={styles.rxCardSub}>
                    {linkedRx
                      ? `Added qty & Monthly refill • Reminder ${linkedRx.nextReminder}`
                      : `Upload once in ${APP_CONFIG.appName} — auto-sets qty, schedule & attaches at checkout`}
                  </Text>
                </View>
                {!linkedRx ? (
                  <Text style={styles.rxCardCta}>Use Rx</Text>
                ) : null}
              </Pressable>
            ) : null}

            <View style={styles.searchBox}>
              <Ionicons name="search" size={18} color={COLORS.textMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={
                  searchBucket === 'medicine'
                    ? 'Try "Copsil", "Otrivin", "Telma"...'
                    : 'Try "Atta", "Oats", "Milk"...'
                }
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

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.hScrollFixed}
              contentContainerStyle={{ gap: 6 }}
            >
              {(searchBucket === 'medicine'
                ? MEDICINE_QUICK_CHIPS
                : GROCERY_QUICK_CHIPS
              ).map((chip) => {
                const active = searchQuery.trim().toLowerCase() === chip.toLowerCase();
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

            <Text style={styles.resultHint}>
              {searchQuery.trim()
                ? `${matchingSkus.length} closest match${
                    matchingSkus.length === 1 ? '' : 'es'
                  } (single packs ranked first)`
                : `Recommended starters for ${parentLabel}`}
            </Text>

            {matchingSkus.slice(0, searchQuery.trim() ? 6 : 4).map((sku) => {
              const offers = sku.offers
                .filter((o) => selectedPlatforms[o.platform])
                .sort((a, b) => a.price - b.price);
              const inCart = pickedEntries.find((e) => e.sku.id === sku.id);
              const fitTone =
                sku.parentFit === 'recommended'
                  ? 'success'
                  : sku.parentFit === 'caution'
                  ? 'amber'
                  : 'coral';

              return (
                <Card
                  key={sku.id}
                  padding="sm"
                  style={[styles.skuCard, inCart && styles.skuCardPicked]}
                >
                  <View style={styles.skuHeadRow}>
                    <Badge compact tone={fitTone} label={sku.parentFitLabel} />
                    <View
                      style={[
                        styles.packBadge,
                        sku.isCombo && { backgroundColor: '#FFE4E6' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.packBadgeText,
                          sku.isCombo && { color: '#9F1239' },
                        ]}
                      >
                        {sku.isCombo ? 'Combo' : 'Single'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.skuName}>{sku.canonicalName}</Text>
                  <Text style={styles.skuSub}>
                    {sku.packSize} • {sku.intelligenceNote}
                  </Text>

                  {sku.smartAltId && sku.smartAltLabel ? (
                    <Pressable
                      onPress={() => handleSmartSwap(sku)}
                      style={styles.swapPill}
                    >
                      <Ionicons name="sparkles" size={12} color={COLORS.primaryDark} />
                      <Text style={styles.swapPillText}>{sku.smartAltLabel}</Text>
                    </Pressable>
                  ) : null}

                  <View style={styles.offerList}>
                    {offers.map((offer, idx) => {
                      const meta = CATALOG_PLATFORMS[offer.platform];
                      const picked = inCart?.offer.platform === offer.platform;
                      return (
                        <View
                          key={offer.platform}
                          style={[styles.offerRow, picked && styles.offerRowPicked]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.offerStore}>
                              {meta.name}{' '}
                              {idx === 0 && offers.length > 1 ? (
                                <Text style={styles.bestTag}>• BEST</Text>
                              ) : null}
                            </Text>
                            <Text style={styles.offerEta}>{offer.eta}</Text>
                          </View>
                          <Text style={styles.offerPrice}>₹{offer.price}</Text>
                          <Pressable
                            onPress={() => onAddOrSelectOffer(sku, offer)}
                            style={[styles.addBtn, picked && styles.addBtnPicked]}
                          >
                            <Text
                              style={[
                                styles.addBtnText,
                                picked && { color: '#FFFFFF' },
                              ]}
                            >
                              {picked ? `✓ Added (${inCart.qty})` : inCart ? 'Switch' : '+ Add'}
                            </Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                </Card>
              );
            })}
          </>
        ) : null}

        {/* STEP 4: Ready Split Cart Summary */}
        {step === 4 ? (
          <>
            <LinearGradient
              colors={GRADIENTS.heroEmerald}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.promptCard}
            >
              <Text style={styles.promptKicker}>STEP 4 OF 4 • ALL SET</Text>
              <Text style={styles.promptTitle}>
                {totals.count > 0
                  ? `Your cart is ready (₹${totals.price.toFixed(0)})`
                  : 'Care is set up for your parents!'}
              </Text>
              <Text style={styles.promptSub}>
                {totals.count > 0
                  ? `Saving ₹${savings.toFixed(0)} vs MRP (split across ${
                      Object.keys(groupedCart).length
                    } app${
                      Object.keys(groupedCart).length === 1 ? '' : 's'
                    } for best price). You approve & pay directly — zero auto-pay.`
                  : 'You can search, add items, or set recurring WhatsApp refills anytime inside Care.'}
              </Text>
            </LinearGradient>

            {pickedEntries.length > 0 ? (
              <>
                <Card padding="sm" style={styles.summaryCard}>
                  <Text style={styles.groupLabel}>RECURRENCE PER BUCKET</Text>
                  <View style={styles.recRow}>
                    <Text style={styles.recName}>Medicines</Text>
                    <View style={styles.recPills}>
                      {(['One-time', 'Weekly', 'Monthly', 'Quarterly'] as BucketRecurrence[]).map((r) => (
                        <Pressable
                          key={r}
                          onPress={() => onSetMedicineRecurrence(r)}
                          style={[
                            styles.recPill,
                            medicineRecurrence === r && styles.recPillActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.recPillText,
                              medicineRecurrence === r && { color: '#FFFFFF' },
                            ]}
                          >
                            {r}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                  <View style={styles.recRow}>
                    <Text style={styles.recName}>Groceries</Text>
                    <View style={styles.recPills}>
                      {(['One-time', 'Weekly', 'Bi-weekly', 'Monthly'] as BucketRecurrence[]).map((r) => (
                        <Pressable
                          key={r}
                          onPress={() => onSetGroceryRecurrence(r)}
                          style={[
                            styles.recPill,
                            groceryRecurrence === r && styles.recPillActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.recPillText,
                              groceryRecurrence === r && { color: '#FFFFFF' },
                            ]}
                          >
                            {r}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                </Card>

                {(Object.keys(groupedCart) as CatalogPlatformKey[]).map((key) => {
                const meta = CATALOG_PLATFORMS[key];
                const entries = groupedCart[key] || [];
                const liveCapable = key === 'tata_1mg' || key === 'amazon_pharmacy';
                return (
                  <Card key={key} style={styles.summaryCard}>
                    <View style={styles.sumHeader}>
                      <Text style={styles.sumStore}>{meta.name}</Text>
                      <Badge
                        compact
                        tone={liveCapable ? 'success' : 'neutral'}
                        label={`${entries.length} item${entries.length === 1 ? '' : 's'}`}
                      />
                    </View>
                    {entries.map((entry) => (
                      <View key={entry.sku.id} style={styles.sumItemRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.sumItemName}>
                            {entry.sku.canonicalName}
                          </Text>
                          <Text style={styles.sumItemMeta}>
                            {entry.sku.packSize} • ₹{entry.offer.price}
                          </Text>
                        </View>
                        <View style={styles.qtyBox}>
                          <Pressable
                            onPress={() => onUpdateQty(entry.sku.id, -1)}
                            style={styles.qtyBtn}
                          >
                            <Text style={styles.qtyBtnText}>−</Text>
                          </Pressable>
                          <Text style={styles.qtyVal}>{entry.qty}</Text>
                          <Pressable
                            onPress={() => onUpdateQty(entry.sku.id, 1)}
                            style={styles.qtyBtn}
                          >
                            <Text style={styles.qtyBtnText}>+</Text>
                          </Pressable>
                        </View>
                        <Pressable
                          onPress={() => onRemoveEntry(entry.sku.id)}
                          hitSlop={8}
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
                        label={`Open ${meta.shortName} Co-Pilot Now`}
                        variant="secondary"
                        size="sm"
                        icon="open-outline"
                        fullWidth
                        onPress={() => onLaunchCoPilot(key)}
                      />
                    ) : null}
                  </Card>
                );
              })}
              </>
            ) : (
              <Card style={styles.emptySummaryCard}>
                <Ionicons name="checkmark-circle" size={32} color={COLORS.emerald} />
                <Text style={styles.emptySumTitle}>Preferences Saved</Text>
                <Text style={styles.emptySumSub}>
                  {activePlatformKeys.length} stores • ₹
                  {(monthlyBudgetCap / 1000).toFixed(0)}k/mo cap • ready whenever
                  you want to build a cart.
                </Text>
              </Card>
            )}
          </>
        ) : null}
      </ScrollView>

      {/* Single Calm Bottom Action Bar */}
      <View style={styles.footerBar}>
        {step < 4 ? (
          <Button
            label={
              step === 1
                ? activePlatformKeys.length === 0
                  ? 'Pick at least 1 store'
                  : `Continue with ${activePlatformKeys.length} store${
                      activePlatformKeys.length === 1 ? '' : 's'
                    } →`
                : step === 2
                ? 'Next: Pick First Items →'
                : totals.count > 0
                ? `Review Cart (${totals.count} • ₹${totals.price.toFixed(0)}) →`
                : 'Continue Without Items →'
            }
            disabled={step === 1 && activePlatformKeys.length === 0}
            fullWidth
            onPress={() => setStep((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4)}
          />
        ) : (
          <Button
            label="Finish & Open Care Dashboard →"
            fullWidth
            onPress={onComplete}
          />
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: 8,
    paddingBottom: 10,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLogoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stepLogoText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.borderStrong,
  },
  dotActive: {
    width: 24,
    backgroundColor: COLORS.primary,
  },
  dotDone: {
    backgroundColor: '#10B981',
  },
  skipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 150,
    gap: 12,
  },
  hScrollFixed: {
    flexGrow: 0,
    flexShrink: 0,
  },
  promptCard: {
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    gap: 8,
  },
  promptKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A7F3D0',
    letterSpacing: 0.9,
  },
  promptTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 27,
    letterSpacing: -0.4,
  },
  promptSub: {
    fontSize: 12.8,
    color: 'rgba(255,255,255,0.82)',
    lineHeight: 18,
  },
  storeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  storeCard: {
    width: '48.3%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    gap: 6,
  },
  storeCardActive: {
    borderColor: '#10B981',
    backgroundColor: '#F0FDF9',
  },
  storeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  storeIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  storeName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  storeDesc: {
    fontSize: 11.2,
    color: COLORS.textSecondary,
    lineHeight: 15,
  },
  quietHint: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 4,
  },
  groupLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
    marginTop: 4,
  },
  ruleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  ruleCard: {
    width: '48.3%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    gap: 4,
  },
  ruleCardActive: {
    borderColor: '#10B981',
    backgroundColor: '#F0FDF9',
  },
  ruleTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  ruleDesc: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  budgetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  budgetPill: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
  },
  budgetPillActive: {
    backgroundColor: COLORS.obsidian,
    borderColor: COLORS.obsidian,
  },
  budgetPillText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  step3Header: {
    gap: 3,
  },
  step3Kicker: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.7,
  },
  step3Title: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
  },
  step3Sub: {
    fontSize: 12.2,
    color: COLORS.textSecondary,
    lineHeight: 17,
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
  bucketSwitch: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 4,
  },
  bucketBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
  },
  bucketBtnActive: {
    backgroundColor: COLORS.obsidian,
  },
  bucketBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  rxCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  rxCardBtnDone: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  rxCardTitle: {
    fontSize: 12.2,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  rxCardSub: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  rxCardCta: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  recRow: {
    gap: 6,
    marginTop: 4,
  },
  recName: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  recPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  recPill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  recPillActive: {
    backgroundColor: COLORS.obsidian,
  },
  recPillText: {
    fontSize: 10.8,
    fontWeight: '700',
    color: COLORS.textSecondary,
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
  resultHint: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  skuCard: {
    gap: 6,
  },
  skuCardPicked: {
    borderWidth: 1.5,
    borderColor: '#10B981',
  },
  skuHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  packBadge: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  packBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  skuName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  skuSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    lineHeight: 15,
  },
  swapPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: COLORS.primaryMuted,
  },
  swapPillText: {
    fontSize: 10.8,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  offerList: {
    gap: 5,
    marginTop: 2,
  },
  offerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  offerRowPicked: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#6EE7B7',
  },
  offerStore: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  bestTag: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#047857',
  },
  offerEta: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  offerPrice: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  addBtn: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: COLORS.primaryMuted,
  },
  addBtnPicked: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  addBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  summaryCard: {
    gap: 9,
  },
  sumHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sumStore: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  sumItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  sumItemName: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  sumItemMeta: {
    fontSize: 10.8,
    color: COLORS.textSecondary,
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
  emptySummaryCard: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 24,
  },
  emptySumTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  emptySumSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 17,
  },
  footerBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 78,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 10,
    backgroundColor: 'rgba(243,246,244,0.96)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.borderStrong,
  },
});
