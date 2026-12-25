import React, { useMemo, useState } from 'react';
import {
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
import { useApp } from '../../context/AppContext';
import { CartBasketItem, useFamlyV1 } from '../../context/FamlyV1Context';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { Card } from '../../components/Card';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { CoPilotWebViewModal } from '../poc/CoPilotWebViewModal';
import {
  DEFAULT_PARENT_PIN,
  openLiveUrl,
  POC_PLATFORMS,
  PoCFixtureItem,
  PoCPlatformKey,
} from '../poc/types';
import { COLORS, GRADIENTS, RADIUS, SPACING } from '../../theme/colors';

const STORE_META = {
  tata_1mg: { name: 'Tata 1mg', short: '1mg', color: '#0F766E', bg: '#E6F7F4' },
  amazon_pharmacy: {
    name: 'Amazon Pharmacy',
    short: 'Amazon',
    color: '#B45309',
    bg: '#FEF3C7',
  },
  firstclub: {
    name: 'FirstClub',
    short: 'FirstClub',
    color: '#059669',
    bg: '#ECFDF5',
  },
} as const;

export const CartV1Screen: React.FC = () => {
  const { showToast } = useApp();
  const {
    rules,
    toggleRule,
    voiceNotes,
    simulateIncomingVoiceNote,
    parseVoiceNoteToCart,
    cartBasket,
    toggleBasketSwap,
    restoreSkippedItem,
    updateBasketQty,
    removeBasketItem,
    medicines,
    prescriptions,
    liveUrls,
    cartUrls,
    parentPinCode,
    updateLiveUrl,
    updateCartUrl,
    resetLiveUrls,
    logApproval,
  } = useFamlyV1();

  const [urlsDrawerOpen, setUrlsDrawerOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [baseCartOpen, setBaseCartOpen] = useState(false);
  const [activeAssistPlatform, setActiveAssistPlatform] =
    useState<PoCPlatformKey | null>(null);

  const latestNote = voiceNotes[0];

  const activeItems = useMemo(
    () => cartBasket.filter((i) => i.status !== 'skipped'),
    [cartBasket]
  );
  const skippedItems = useMemo(
    () => cartBasket.filter((i) => i.status === 'skipped'),
    [cartBasket]
  );
  const swappedCount = useMemo(
    () => cartBasket.filter((i) => i.status === 'swapped' && i.swapApplied).length,
    [cartBasket]
  );

  const groupedActive = useMemo(() => {
    const groups: Record<
      'tata_1mg' | 'amazon_pharmacy' | 'firstclub',
      CartBasketItem[]
    > = {
      tata_1mg: [],
      amazon_pharmacy: [],
      firstclub: [],
    };
    activeItems.forEach((item) => {
      groups[item.store].push(item);
    });
    return groups;
  }, [activeItems]);

  const totalPayable = useMemo(
    () =>
      activeItems.reduce((sum, i) => {
        const unit =
          i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
        return sum + unit * i.qty;
      }, 0),
    [activeItems]
  );

  const totalSavings = useMemo(
    () =>
      activeItems.reduce((sum, i) => {
        const unit =
          i.swapApplied && i.swapOptionPrice ? i.swapOptionPrice : i.price;
        return sum + Math.max(0, i.mrp - unit) * i.qty;
      }, 0),
    [activeItems]
  );

  const buildOrderAssistItems = (platform: PoCPlatformKey): PoCFixtureItem[] => {
    const basketMatches = groupedActive[platform];
    if (basketMatches.length > 0) {
      return basketMatches.map((b) => ({
        id: b.linkedHealthMedId || b.id,
        platform,
        label:
          b.swapApplied && b.swapOptionName
            ? b.swapOptionName
            : `${b.name} (${b.packLabel})`,
        shortLabel:
          b.swapApplied && b.swapOptionName ? b.swapOptionName : b.shortLabel,
        defaultUrl: b.url,
        expectedPrice:
          b.swapApplied && b.swapOptionPrice ? b.swapOptionPrice : b.price,
        mrp: b.mrp,
        priceNote: b.whySuggested,
        matchSpec: b.matchSpec || {
          requiredGroups: [],
          packTerms: [],
          forbiddenTerms: ['combo', 'pack of 2'],
        },
      }));
    }
    return medicines
      .filter((m) => m.store === platform)
      .map((m) => ({
        id: m.id,
        platform,
        label: m.name,
        shortLabel: m.shortLabel,
        defaultUrl: liveUrls[m.id] || m.defaultUrl,
        expectedPrice: m.price,
        mrp: m.mrp,
        priceNote: m.condition,
        matchSpec: m.matchSpec,
      }));
  };

  const handleOpenOrderAssist = (platform: PoCPlatformKey) => {
    const items = buildOrderAssistItems(platform);
    if (items.length === 0) return;
    if (Platform.OS === 'web') {
      openLiveUrl(items[0].defaultUrl, POC_PLATFORMS[platform].windowName);
    }
    setActiveAssistPlatform(platform);
  };

  const activeAssistItems = activeAssistPlatform
    ? buildOrderAssistItems(activeAssistPlatform)
    : [];

  const renderSmartPickCard = (item: CartBasketItem) => {
    const isSwapped = item.status === 'swapped' && item.swapApplied;
    const displayName =
      isSwapped && item.swapOptionName ? item.swapOptionName : item.name;
    const displayPrice =
      isSwapped && item.swapOptionPrice ? item.swapOptionPrice : item.price;
    const meta = STORE_META[item.store];
    const hasSwapOption = Boolean(item.swapOptionName);

    return (
      <View
        key={item.id}
        style={[styles.pickCard, isSwapped && styles.pickCardSwapped]}
      >
        <View style={styles.pickTop}>
          <View style={{ flex: 1 }}>
            {/* Before -> After visual moat indicator */}
            {isSwapped && item.originalSpoken ? (
              <View style={styles.swapTrail}>
                <Text style={styles.struck}>“{item.originalSpoken}”</Text>
                <Ionicons name="arrow-forward" size={11} color="#B45309" />
                <Text style={styles.swapTag}>Smart Swap</Text>
              </View>
            ) : null}

            <Text style={styles.pickName}>{displayName}</Text>

            <View style={styles.pickMetaRow}>
              <Text style={styles.pickPrice}>₹{displayPrice}</Text>
              <Text style={styles.pickPack}>• {item.packLabel}</Text>
              <View style={[styles.storePill, { backgroundColor: meta.bg }]}>
                <Text style={[styles.storePillText, { color: meta.color }]}>
                  {item.routingBadge ? item.routingBadge : meta.short}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.qtyBox}>
            <Pressable
              onPress={() => updateBasketQty(item.id, -1)}
              style={styles.qtyBtn}
            >
              <Ionicons name="remove" size={13} color={COLORS.textPrimary} />
            </Pressable>
            <Text style={styles.qtyText}>{item.qty}</Text>
            <Pressable
              onPress={() => updateBasketQty(item.id, 1)}
              style={styles.qtyBtn}
            >
              <Ionicons name="add" size={13} color={COLORS.textPrimary} />
            </Pressable>
          </View>
        </View>

        {/* Concise AI Reason */}
        <View style={styles.reasonStrip}>
          <Ionicons
            name={
              item.linkedHealthMedId
                ? 'medkit-outline'
                : isSwapped
                ? 'sparkles'
                : 'checkmark-circle-outline'
            }
            size={12}
            color={isSwapped ? '#B45309' : COLORS.primaryDark}
          />
          <Text style={styles.reasonText} numberOfLines={2}>
            {item.linkedHealthMedId
              ? `Matched Health Record • ${item.whySuggested}`
              : item.whySuggested}
          </Text>

          {hasSwapOption ? (
            <Pressable
              onPress={() => toggleBasketSwap(item.id)}
              style={styles.inlineAction}
            >
              <Text style={styles.inlineActionText}>
                {isSwapped ? 'Revert' : 'Use Swap'}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => removeBasketItem(item.id)}
              hitSlop={6}
            >
              <Ionicons name="close" size={14} color={COLORS.textMuted} />
            </Pressable>
          )}
        </View>
      </View>
    );
  };

  return (
    <ScreenContainer>
      <Header
        title="Cart"
        subtitle="AI picks • stops before payment"
        whatsAppThread="care"
        rightElement={
          <Pressable
            onPress={() => setUrlsDrawerOpen((v) => !v)}
            style={[
              styles.gearBtn,
              urlsDrawerOpen && { backgroundColor: COLORS.primaryLight },
            ]}
            accessibilityLabel="Edit live store URLs"
          >
            <Ionicons
              name="settings-outline"
              size={16}
              color={urlsDrawerOpen ? COLORS.primaryDark : COLORS.textSecondary}
            />
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Collapsible Live URLs Override Drawer (tucked cleanly under gear icon) */}
        {urlsDrawerOpen ? (
          <Card padding="sm" style={styles.drawerCard}>
            <View style={styles.drawerHead}>
              <Text style={styles.drawerTitle}>Live Test URLs</Text>
              <Pressable
                onPress={() => {
                  resetLiveUrls();
                  showToast('Reset to default live URLs', 'info');
                }}
              >
                <Text style={styles.resetLink}>Reset</Text>
              </Pressable>
            </View>
            {medicines.map((m) => (
              <View key={m.id} style={styles.urlRow}>
                <Text style={styles.urlLabel}>
                  {m.shortLabel} ({STORE_META[m.store].short})
                </Text>
                <TextInput
                  value={liveUrls[m.id] ?? m.defaultUrl}
                  onChangeText={(txt) => updateLiveUrl(m.id, txt)}
                  autoCapitalize="none"
                  style={styles.urlInput}
                />
              </View>
            ))}
            {(['tata_1mg', 'amazon_pharmacy'] as PoCPlatformKey[]).map((pk) => (
              <View key={pk} style={styles.urlRow}>
                <Text style={styles.urlLabel}>
                  {STORE_META[pk].name} Cart URL
                </Text>
                <TextInput
                  value={cartUrls[pk]}
                  onChangeText={(txt) => updateCartUrl(pk, txt)}
                  autoCapitalize="none"
                  style={styles.urlInput}
                />
              </View>
            ))}
          </Card>
        ) : null}

        {/* Savings Dashboard Hero Card */}
        <LinearGradient
          colors={['#0F172A', '#0F766E']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 18,
            padding: 16,
            marginBottom: 12,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 }}>
                SAVINGS ON THIS CART
              </Text>
              <Text style={{ color: '#FFFFFF', fontSize: 28, fontWeight: '800', marginTop: 2 }}>
                ₹{totalSavings}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 11, fontWeight: '700' }}>
                PAYABLE TOTAL
              </Text>
              <Text style={{ color: '#A7F3D0', fontSize: 18, fontWeight: '800', marginTop: 2 }}>
                ₹{totalPayable}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.14)' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: 'rgba(255,255,255,0.68)', fontSize: 11 }}>Smart Swaps</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>{swappedCount} applied</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: 'rgba(255,255,255,0.68)', fontSize: 11 }}>Previous Carts Saved</Text>
              <Text style={{ color: '#6EE7B7', fontSize: 14, fontWeight: '700' }}>₹1,420</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: 'rgba(255,255,255,0.68)', fontSize: 11 }}>Active Stores</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>
                {Object.values(groupedActive).filter((g) => g.length > 0).length} stores
              </Text>
            </View>
          </View>
        </LinearGradient>

        {/* Health & Preference Intelligence Strip */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            backgroundColor: '#ECFDF5',
            borderRadius: 14,
            padding: 12,
            marginBottom: 12,
            borderWidth: 1,
            borderColor: '#A7F3D0',
          }}
        >
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: '#10B981',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="shield-checkmark" size={16} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#065F46' }}>
              Medical & Preference Check Active
            </Text>
            <Text style={{ fontSize: 11.5, color: '#047857', marginTop: 1 }}>
              Analyzed {prescriptions.filter((p) => p.status === 'active').length} active Rx,{' '}
              {medicines.length} meds & {rules.filter((r) => r.enabled).length} care rules —{' '}
              {cartBasket.filter((i) => Boolean(i.swapOptionName)).length} smarter alternates ready.
            </Text>
          </View>
          <Pressable
            onPress={() => setBaseCartOpen(true)}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: '#065F46',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>Tune</Text>
          </Pressable>
        </View>

        {/* Cart Intelligence Quick Actions */}
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
          <Pressable
            onPress={() => setCompareOpen(true)}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: '#FFFFFF',
              borderRadius: 14,
              paddingVertical: 11,
              borderWidth: 1,
              borderColor: '#E2E8F0',
            }}
          >
            <Ionicons name="git-compare-outline" size={16} color="#0F766E" />
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A' }}>
              Compare Prices
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setBaseCartOpen(true)}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: '#FFFFFF',
              borderRadius: 14,
              paddingVertical: 11,
              borderWidth: 1,
              borderColor: '#E2E8F0',
            }}
          >
            <Ionicons name="sparkles-outline" size={16} color="#059669" />
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A' }}>
              Base Cart Builder
            </Text>
          </Pressable>
        </View>

        {/* Compare Prices Modal */}
        <Modal visible={compareOpen} transparent animationType="slide" onRequestClose={() => setCompareOpen(false)}>
          <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' }}>
            <View style={{ backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '75%' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <View>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: '#0F172A' }}>Compare Across Stores</Text>
                  <Text style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>Best split-cart prices across 1mg, Amazon & FirstClub</Text>
                </View>
                <Pressable onPress={() => setCompareOpen(false)}>
                  <Ionicons name="close-circle" size={26} color="#94A3B8" />
                </Pressable>
              </View>
              <ScrollView showsVerticalScrollIndicator={false}>
                {activeItems.map((item) => {
                  const unit = item.swapApplied && item.swapOptionPrice ? item.swapOptionPrice : item.price;
                  const saved = Math.max(0, item.mrp - unit);
                  return (
                    <View key={item.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: '#0F172A' }}>
                        {item.swapApplied && item.swapOptionName ? item.swapOptionName : item.name}
                      </Text>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                        <Text style={{ fontSize: 12, color: '#0F766E', fontWeight: '700' }}>
                          Best: ₹{unit} on {STORE_META[item.store].name}
                        </Text>
                        <Text style={{ fontSize: 12, color: '#059669', fontWeight: '700' }}>
                          Save ₹{saved} vs MRP ₹{item.mrp}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* Base Cart Builder Modal */}
        <Modal visible={baseCartOpen} transparent animationType="slide" onRequestClose={() => setBaseCartOpen(false)}>
          <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' }}>
            <View style={{ backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '75%' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <View>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: '#0F172A' }}>Base Cart Builder</Text>
                  <Text style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>Recommended monthly staples tuned to your care rules</Text>
                </View>
                <Pressable onPress={() => setBaseCartOpen(false)}>
                  <Ionicons name="close-circle" size={26} color="#94A3B8" />
                </Pressable>
              </View>
              <ScrollView showsVerticalScrollIndicator={false}>
                {rules.map((r) => (
                  <Pressable
                    key={r.key}
                    onPress={() => toggleRule(r.key)}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingVertical: 11,
                      borderBottomWidth: 1,
                      borderBottomColor: '#F1F5F9',
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: '#0F172A' }}>{r.label}</Text>
                      <Text style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>{r.description}</Text>
                    </View>
                    <Ionicons
                      name={r.enabled ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={r.enabled ? '#10B981' : '#CBD5E1'}
                    />
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => {
                    if (latestNote) parseVoiceNoteToCart(latestNote.id);
                    setBaseCartOpen(false);
                    showToast('Base cart refreshed with your active rules', 'success');
                  }}
                  style={{
                    marginTop: 14,
                    backgroundColor: '#0F766E',
                    borderRadius: 14,
                    paddingVertical: 12,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>
                    Rebuild Smart Cart with Rules
                  </Text>
                </Pressable>
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* Calm Voice Input Card */}
        {latestNote ? (
          <Card padding="sm" style={styles.voiceCard}>
            <View style={styles.voiceTop}>
              <View style={styles.micBadge}>
                <Ionicons name="mic" size={14} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.voiceSender}>
                  {latestNote.sender} • Voice Note ({latestNote.duration})
                </Text>
                <Text style={styles.voiceQuote}>“{latestNote.transcript}”</Text>
              </View>
              <Pressable
                onPress={() => {
                  const n = simulateIncomingVoiceNote();
                  showToast(`New voice note from ${n.sender}`, 'info');
                }}
                style={styles.simIconBtn}
                accessibilityLabel="Simulate new voice note"
              >
                <Ionicons name="add" size={17} color={COLORS.primaryDark} />
              </Pressable>
            </View>
            <Button
              label={
                latestNote.parsed
                  ? 'Re-run Recommendation Engine'
                  : '✨ Build Smart Cart from Voice Note'
              }
              onPress={() => {
                parseVoiceNoteToCart(latestNote.id);
                showToast('Smart cart built with your active rules!', 'success');
              }}
              fullWidth
            />
          </Card>
        ) : null}

        {/* Active Brain Rules Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rulesRow}
        >
          {rules.map((rule) => (
            <Pressable
              key={rule.key}
              onPress={() => {
                toggleRule(rule.key);
                showToast(
                  `${rule.label} ${rule.enabled ? 'off' : 'on'} — cart updated`,
                  'info'
                );
              }}
              style={[
                styles.rulePill,
                rule.enabled ? styles.rulePillOn : styles.rulePillOff,
              ]}
            >
              <Ionicons
                name={rule.enabled ? 'checkmark-circle' : 'ellipse-outline'}
                size={13}
                color={rule.enabled ? '#047857' : COLORS.textMuted}
              />
              <Text
                style={[
                  styles.ruleText,
                  !rule.enabled && { color: COLORS.textMuted },
                ]}
              >
                {rule.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* THE MOAT SUMMARY BANNER */}
        {activeItems.length > 0 ? (
          <LinearGradient
            colors={GRADIENTS.heroDark}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.moatSummary}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.moatSumKicker}>FAMLY BRAIN APPLIED</Text>
              <Text style={styles.moatSumMain}>
                {activeItems.length} picks ready • ₹{totalPayable}
              </Text>
            </View>
            <View style={styles.moatBadges}>
              {swappedCount > 0 ? (
                <View style={styles.moatStat}>
                  <Text style={styles.moatStatVal}>{swappedCount}</Text>
                  <Text style={styles.moatStatLbl}>Swapped</Text>
                </View>
              ) : null}
              {skippedItems.length > 0 ? (
                <View style={styles.moatStat}>
                  <Text style={styles.moatStatVal}>{skippedItems.length}</Text>
                  <Text style={styles.moatStatLbl}>Skipped</Text>
                </View>
              ) : null}
              {totalSavings > 0 ? (
                <View style={[styles.moatStat, { backgroundColor: 'rgba(110,231,183,0.22)' }]}>
                  <Text style={[styles.moatStatVal, { color: '#6EE7B7' }]}>
                    ₹{totalSavings}
                  </Text>
                  <Text style={styles.moatStatLbl}>Saved</Text>
                </View>
              ) : null}
            </View>
          </LinearGradient>
        ) : null}

        {/* Smart Picks List (Before -> After Clarity) */}
        {activeItems.length > 0 ? (
          <View style={styles.stack}>
            <Text style={styles.sectionLabel}>RECOMMENDED FOR YOUR FAMILY</Text>
            {activeItems.map(renderSmartPickCard)}
          </View>
        ) : null}

        {/* Calm Skipped Items Strip */}
        {skippedItems.length > 0 ? (
          <View style={styles.skippedBox}>
            <View style={styles.skippedHead}>
              <Ionicons name="shield-checkmark" size={14} color="#B45309" />
              <Text style={styles.skippedTitle}>
                Skipped {skippedItems.length} item{skippedItems.length > 1 ? 's' : ''} by your rules
              </Text>
            </View>
            {skippedItems.map((si) => (
              <View key={si.id} style={styles.skippedRow}>
                <Text style={styles.skippedName} numberOfLines={1}>
                  {si.name} — {si.conflictMessage || 'Rule active'}
                </Text>
                <Pressable onPress={() => restoreSkippedItem(si.id)}>
                  <Text style={styles.addAnywayText}>Add anyway</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        {/* Store Checkout Cards (Ready in Your Existing Apps) */}
        <Text style={styles.sectionLabel}>REVIEW &amp; PAY IN YOUR APPS</Text>
        <View style={styles.stack}>
          {(['tata_1mg', 'amazon_pharmacy'] as PoCPlatformKey[]).map((pk) => {
            const meta = STORE_META[pk];
            const items = groupedActive[pk];
            const fallbackMeds = medicines.filter((m) => m.store === pk);
            const displayCount = items.length > 0 ? items.length : fallbackMeds.length;
            const storeSum =
              items.length > 0
                ? items.reduce(
                    (s, i) =>
                      s +
                      (i.swapApplied && i.swapOptionPrice
                        ? i.swapOptionPrice
                        : i.price) *
                        i.qty,
                    0
                  )
                : fallbackMeds.reduce((s, m) => s + m.price, 0);

            return (
              <Card key={pk} padding="sm" style={styles.storeCard}>
                <View style={styles.storeHead}>
                  <View style={[styles.storeDot, { backgroundColor: meta.bg }]}>
                    <Ionicons
                      name={pk === 'tata_1mg' ? 'medkit' : 'cube'}
                      size={16}
                      color={meta.color}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.storeTitle}>{meta.name}</Text>
                    <Text style={styles.storeSub}>
                      {displayCount} item{displayCount > 1 ? 's' : ''} • ₹{storeSum}
                      {items.length === 0 ? ' (ready from Health)' : ''}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleOpenOrderAssist(pk)}
                    style={[styles.payBtn, { backgroundColor: meta.color }]}
                  >
                    <Text style={styles.payBtnText}>Open &amp; Pay →</Text>
                  </Pressable>
                </View>
              </Card>
            );
          })}

          {groupedActive.firstclub.length > 0 ? (
            <Card padding="sm" style={styles.storeCard}>
              <View style={styles.storeHead}>
                <View style={[styles.storeDot, { backgroundColor: '#ECFDF5' }]}>
                  <Ionicons name="leaf" size={16} color="#059669" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.storeTitle}>FirstClub</Text>
                  <Text style={styles.storeSub}>
                    {groupedActive.firstclub.length} fresh item
                    {groupedActive.firstclub.length > 1 ? 's' : ''} • Fresh Rule
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    logApproval(
                      'FirstClub Ready',
                      `${groupedActive.firstclub.length} fresh items queued`,
                      'emerald'
                    );
                    showToast('FirstClub fresh basket ready (mock)', 'success');
                  }}
                  style={[styles.payBtn, { backgroundColor: '#059669' }]}
                >
                  <Text style={styles.payBtnText}>Ready →</Text>
                </Pressable>
              </View>
            </Card>
          ) : null}
        </View>
      </ScrollView>

      {/* Embedded WebView Quick-Fill Helper (ALL exact live URLs & UPI config intact!) */}
      {activeAssistPlatform ? (
        <CoPilotWebViewModal
          visible={Boolean(activeAssistPlatform)}
          platformConfig={POC_PLATFORMS[activeAssistPlatform]}
          selectedItems={activeAssistItems}
          quantities={Object.fromEntries(activeAssistItems.map((i) => [i.id, 1]))}
          itemUrls={liveUrls}
          cartUrl={cartUrls[activeAssistPlatform]}
          pinCode={parentPinCode || DEFAULT_PARENT_PIN}
          linkedRx={
            (() => {
              const rx = prescriptions.find(
                (r) => r.status === 'active' && r.category === 'Prescription'
              );
              return rx
                ? {
                    title: rx.title,
                    doctor: rx.doctor,
                    fileName: rx.fileName,
                    date: rx.date,
                  }
                : null;
            })()
          }
          onUpdateItemUrl={updateLiveUrl}
          onClose={() => setActiveAssistPlatform(null)}
          onSwitchPlatform={(next) => setActiveAssistPlatform(next)}
          onUrlLoaded={() => {}}
          onAutoAddAttempt={(p, matched, detail) => {
            if (matched) {
              logApproval(`Added on ${STORE_META[p].name}`, detail, 'emerald');
            }
          }}
          onManualMarkAdded={(p, label) => {
            logApproval(`Marked Added`, `${label} on ${STORE_META[p].name}`, 'info');
          }}
          onUpiIntent={(p, scheme) => {
            logApproval(`UPI Hand-off`, `${STORE_META[p].name} via ${scheme}`, 'emerald');
          }}
          onGoToCart={(p) => {
            logApproval(`Opened ${STORE_META[p].name} Cart`, 'Ready for payment approval', 'info');
          }}
          onOrderConfirmed={(p, _source, orderId) => {
            logApproval(
              `Order Confirmed (${STORE_META[p].name})`,
              orderId ? `Order #${orderId}` : 'Payment confirmed',
              'emerald'
            );
            showToast(`Order placed on ${STORE_META[p].name}!`, 'success');
          }}
        />
      ) : null}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 2,
    paddingBottom: 112,
    gap: 12,
  },
  gearBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerCard: {
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderColor: COLORS.border,
    borderWidth: 1,
  },
  drawerHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  drawerTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  resetLink: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  urlRow: {
    gap: 2,
  },
  urlLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  urlInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 5,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  voiceCard: {
    gap: 10,
  },
  voiceTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  micBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  voiceSender: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  voiceQuote: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    lineHeight: 19,
    marginTop: 2,
  },
  simIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rulesRow: {
    gap: 7,
    paddingVertical: 2,
  },
  rulePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: 1,
  },
  rulePillOn: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  rulePillOff: {
    backgroundColor: COLORS.surfaceMuted,
    borderColor: COLORS.border,
  },
  ruleText: {
    fontSize: 11.2,
    fontWeight: '800',
    color: '#065F46',
  },
  moatSummary: {
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  moatSumKicker: {
    fontSize: 9,
    fontWeight: '800',
    color: '#6EE7B7',
    letterSpacing: 0.7,
  },
  moatSumMain: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 2,
  },
  moatBadges: {
    flexDirection: 'row',
    gap: 6,
  },
  moatStat: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 11,
    paddingHorizontal: 9,
    paddingVertical: 6,
    alignItems: 'center',
  },
  moatStatVal: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  moatStatLbl: {
    fontSize: 9,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.72)',
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
    marginTop: 2,
  },
  stack: {
    gap: 8,
  },
  pickCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    gap: 8,
  },
  pickCardSwapped: {
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
  },
  pickTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  swapTrail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  struck: {
    fontSize: 10.5,
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  swapTag: {
    fontSize: 9.8,
    fontWeight: '800',
    color: '#B45309',
  },
  pickName: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  pickMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 3,
  },
  pickPrice: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  pickPack: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  storePill: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  storePillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.pill,
    padding: 2,
    gap: 4,
  },
  qtyBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
    minWidth: 14,
    textAlign: 'center',
  },
  reasonStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: 'rgba(15,23,42,0.06)',
  },
  reasonText: {
    flex: 1,
    fontSize: 10.8,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  inlineAction: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  inlineActionText: {
    fontSize: 10.2,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  skippedBox: {
    backgroundColor: COLORS.amberLight,
    borderRadius: 14,
    padding: 11,
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
  },
  skippedHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  skippedTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.amber,
  },
  skippedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  skippedName: {
    flex: 1,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  addAnywayText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  storeCard: {
    borderRadius: 18,
  },
  storeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  storeDot: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  storeSub: {
    fontSize: 11.2,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  payBtn: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  payBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
