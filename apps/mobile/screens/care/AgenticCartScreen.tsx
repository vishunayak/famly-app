import React, { useMemo, useState } from 'react';
import { APP_CONFIG } from '../../services/apiClient';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AiSwapOffer, CareStackParamList } from '../../types';
import { useApp } from '../../context/AppContext';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { Card } from '../../components/Card';
import { Badge } from '../../components/Badge';
import { BaseCartBuilderModal } from '../../components/BaseCartBuilderModal';
import { ProductCompareModal } from '../../components/ProductCompareModal';
import {
  CheckoutQueueModal,
  PlatformCartGroup,
} from '../../components/CheckoutQueueModal';
import { COLORS, GRADIENTS, RADIUS, SHADOWS, SPACING } from '../../theme/colors';

type Props = NativeStackScreenProps<CareStackParamList, 'AgenticCart'>;
type CheckoutMode = 'split' | 'single';

export const AgenticCartScreen: React.FC<Props> = ({ navigation }) => {
  const {
    userName,
    verifiedFamilySummary,
    aiSwaps,
    toggleAiSwapOffer,
    addCartItemsBulk,
    parentAddress,
    householdPrefs,
    monthlyBudgetCap,
    spentThisMonth,
    savedThisMonthBase,
    recordCheckoutOrders,
  } = useApp();

  const [checkoutMode, setCheckoutMode] = useState<CheckoutMode>('split');
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({
    tata1mg: true,
    blinkit: false,
    amazon: false,
  });
  const [guardrailExpanded, setGuardrailExpanded] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderTab, setBuilderTab] = useState<'rx' | 'grocery'>('rx');
  const [compareSwap, setCompareSwap] = useState<AiSwapOffer | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [completedBanner, setCompletedBanner] = useState<string | null>(null);
  const [accountInfo, setAccountInfo] = useState<{
    name: string;
    kind: 'session' | 'native';
    body: string;
  } | null>(null);

  const swapBonusSaved = useMemo(
    () => aiSwaps.filter((s) => s.applied).reduce((s, x) => s + x.savingsAmount, 0),
    [aiSwaps]
  );

  // Split-Cart groups pinned to parent's selected city/area
  const splitGroups = useMemo<PlatformCartGroup[]>(() => {
    const medDiscount = aiSwaps.find((s) => s.id === 'swap-med-1' && s.applied) ? 309 : 0;
    const stapleDiscount = aiSwaps.find((s) => s.id === 'swap-groc-1' && s.applied) ? 45 : 0;

    return [
      {
        id: 'tata1mg',
        platformName: 'Tata 1mg',
        categoryLabel: 'Medicines',
        modeLabel: 'In-App Cart',
        eta: '1-day delivery',
        subtotal: Math.max(400, 1120 - medDiscount),
        savings: 210 + medDiscount,
        items: [
          {
            id: 't-1',
            name: medDiscount ? 'Telmisartan 40mg (Generic)' : 'Telmisartan 40mg (Telma 40)',
            qtyLabel: '2 strips',
            price: medDiscount ? 186 : 495,
          },
          { id: 't-2', name: 'Metformin SR 500mg + Vit D3', qtyLabel: '1 combo', price: 398 },
          { id: 't-3', name: 'Rosuvastatin 10mg', qtyLabel: '1 strip', price: 227 },
        ],
      },
      {
        id: 'blinkit',
        platformName: 'Blinkit',
        categoryLabel: 'Veggies, Greens & Dairy',
        modeLabel: 'Deep-Link App',
        eta: '12-min delivery',
        subtotal: 640,
        savings: 0,
        routingNote: `Zepto unavailable at this pin (${parentAddress.area}, ${parentAddress.city}) — routed to Blinkit`,
        items: [
          { id: 'b-1', name: 'Fresh Palak, Methi & Coriander', qtyLabel: '750 g', price: 145 },
          { id: 'b-2', name: 'Low-Sodium Fresh Paneer & A2 Milk', qtyLabel: '1 L + 200 g', price: 285 },
          { id: 'b-3', name: 'Seasonal Pomegranate & Papaya', qtyLabel: '1.5 kg', price: 210 },
        ],
      },
      {
        id: 'amazon',
        platformName: 'Amazon Fresh',
        categoryLabel: 'Dry Staples',
        modeLabel: 'In-App Cart',
        eta: 'Same-day slot',
        subtotal: Math.max(900, 1450 - stapleDiscount),
        savings: 250 + stapleDiscount,
        items: [
          {
            id: 'a-1',
            name: stapleDiscount ? 'Khapli Low-GI Atta + Oats' : 'Low-Sodium Atta & Oats',
            qtyLabel: '5 kg + 1 kg',
            price: stapleDiscount ? 422 : 467,
          },
          { id: 'a-2', name: 'Cold-Pressed Groundnut Oil', qtyLabel: '1 L', price: 385 },
          { id: 'a-3', name: 'California Almonds & Moong Dal', qtyLabel: '500 g + 1 kg', price: 598 },
        ],
      },
    ];
  }, [aiSwaps, parentAddress.area, parentAddress.city]);

  const splitTotal = splitGroups.reduce((s, g) => s + g.subtotal, 0);
  const splitSavings = splitGroups.reduce((s, g) => s + g.savings, 0);
  const singleExtraCost = 460;

  const singleGroups = useMemo<PlatformCartGroup[]>(() => {
    const allItems = splitGroups.flatMap((g) => g.items);
    return [
      {
        id: 'amazon',
        platformName: 'Amazon Fresh',
        categoryLabel: 'All Items (1 Consolidated Order)',
        modeLabel: 'In-App Cart',
        eta: 'Same-day slot',
        subtotal: splitTotal + singleExtraCost,
        savings: Math.max(0, splitSavings - singleExtraCost),
        items: allItems,
      },
    ];
  }, [splitGroups, splitTotal, splitSavings]);

  const activeGroups = checkoutMode === 'split' ? splitGroups : singleGroups;
  const activePayable = activeGroups.reduce((s, g) => s + g.subtotal, 0);
  const activeSavings = activeGroups.reduce((s, g) => s + g.savings, 0);
  const projectedSpend = spentThisMonth + activePayable;
  const budgetPct = Math.min(100, Math.round((projectedSpend / monthlyBudgetCap) * 100));
  const overBudgetBy = Math.max(0, projectedSpend - monthlyBudgetCap);

  const guardrailInfo = useMemo(() => {
    const blocked: Array<{ bad: string; reason: string; safe: string }> = [];
    if (householdPrefs.jain) {
      blocked.push({
        bad: 'Masala Oats Mix',
        reason: 'garlic powder',
        safe: 'Plain Steel-Cut Oats',
      });
    }
    if (householdPrefs.lowSodiumDiabetic) {
      blocked.push({
        bad: 'Salted Atta Crackers',
        reason: 'high sodium',
        safe: 'Low-Sodium Khapli Biscuits',
      });
    }
    if (blocked.length === 0) {
      return {
        headline: 'Blocked 2 items with garlic powder / high sodium — swapped with Jain & BP-safe alternatives',
        blocked: [
          { bad: 'Masala Oats Mix', reason: 'garlic powder', safe: 'Plain Steel-Cut Oats' },
          { bad: 'Salted Atta Crackers', reason: 'high sodium', safe: 'Low-Sodium Khapli Biscuits' },
        ],
      };
    }
    return {
      headline:
        blocked.length >= 2
          ? 'Blocked 2 items with garlic powder / high sodium — swapped with Jain & BP-safe alternatives'
          : `Blocked ${blocked[0].bad} (${blocked[0].reason}) — swapped with ${blocked[0].safe}`,
      blocked,
    };
  }, [householdPrefs.jain, householdPrefs.lowSodiumDiabetic]);

  const toggleExpand = (id: string) => {
    setExpandedCards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <ScreenContainer>
      <Header
        title="Agentic Cart Prep"
        subtitle={`Delivering to ${parentAddress.area}, ${parentAddress.city}`}
        showBack
        onBack={() => navigation.goBack()}
        whatsAppThread="care"
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Post-Queue Completion Confirmation Banner */}
        {completedBanner ? (
          <Card variant="emerald" padding="sm">
            <View style={styles.doneBannerRow}>
              <Ionicons name="checkmark-circle" size={18} color={COLORS.emerald} />
              <Text style={styles.doneBannerText}>{completedBanner}</Text>
            </View>
          </Card>
        ) : null}

        {/* 1. PROMINENT MODE TOGGLE: Best Savings (Split Cart) vs Single Checkout (1 App) */}
        <View style={styles.modeToggleWrap}>
          <Pressable
            onPress={() => setCheckoutMode('split')}
            style={[styles.modeCard, checkoutMode === 'split' && styles.modeCardActive]}
          >
            <View style={styles.modeTopRow}>
              <Text
                style={[styles.modeTitle, checkoutMode === 'split' && { color: '#FFFFFF' }]}
              >
                Best Savings (Split Cart)
              </Text>
              <View style={styles.savePill}>
                <Text style={styles.savePillText}>Save ₹{splitSavings}</Text>
              </View>
            </View>
            <Text
              style={[
                styles.modeSub,
                checkoutMode === 'split' && { color: 'rgba(255,255,255,0.78)' },
              ]}
            >
              3 orders across Tata 1mg, Blinkit & Amazon Fresh · ₹{splitTotal.toLocaleString()}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setCheckoutMode('single')}
            style={[styles.modeCard, checkoutMode === 'single' && styles.modeCardActive]}
          >
            <View style={styles.modeTopRow}>
              <Text
                style={[styles.modeTitle, checkoutMode === 'single' && { color: '#FFFFFF' }]}
              >
                Single Checkout (1 App)
              </Text>
              <View style={styles.extraPill}>
                <Text style={styles.extraPillText}>+₹{singleExtraCost} vs. split</Text>
              </View>
            </View>
            <Text
              style={[
                styles.modeSub,
                checkoutMode === 'single' && { color: 'rgba(255,255,255,0.78)' },
              ]}
            >
              1 order on Amazon Fresh · ₹{(splitTotal + singleExtraCost).toLocaleString()}
            </Text>
          </Pressable>
        </View>

        {/* Compact Dietary Guardrail Banner */}
        <Pressable
          onPress={() => setGuardrailExpanded((v) => !v)}
          style={styles.guardrailCard}
        >
          <View style={styles.guardrailHead}>
            <View style={styles.guardrailIcon}>
              <Ionicons name="shield-checkmark" size={14} color="#065F46" />
            </View>
            <Text style={styles.guardrailText}>{guardrailInfo.headline}</Text>
            <Ionicons
              name={guardrailExpanded ? 'chevron-up' : 'chevron-down'}
              size={15}
              color="#065F46"
            />
          </View>
          {guardrailExpanded ? (
            <View style={styles.guardrailDetails}>
              {guardrailInfo.blocked.map((b) => (
                <Text key={b.bad} style={styles.guardrailItem}>
                  • <Text style={{ textDecorationLine: 'line-through' }}>{b.bad}</Text> ({b.reason}) →{' '}
                  <Text style={{ fontWeight: '800', color: '#065F46' }}>{b.safe}</Text>
                </Text>
              ))}
            </View>
          ) : null}
        </Pressable>

        {/* Monthly Budget Cap Progress Bar */}
        <Card padding="sm" style={styles.budgetCard}>
          <View style={styles.budgetTop}>
            <Text style={styles.budgetKicker}>MONTHLY BUDGET CAP</Text>
            <Badge
              compact
              tone={overBudgetBy > 0 ? 'amber' : 'success'}
              label={`Saved ₹${savedThisMonthBase + activeSavings} total`}
            />
          </View>
          <View style={styles.budgetTrack}>
            <View
              style={[
                styles.budgetFill,
                {
                  width: `${budgetPct}%`,
                  backgroundColor: overBudgetBy > 0 ? COLORS.amber : COLORS.emerald,
                },
              ]}
            />
          </View>
          <Text style={styles.budgetMeta}>
            ₹{spentThisMonth.toLocaleString()} spent + ₹{activePayable.toLocaleString()} cart{' '}
            {overBudgetBy > 0
              ? `(₹${overBudgetBy.toLocaleString()} over ₹${monthlyBudgetCap.toLocaleString()} cap)`
              : `of ₹${monthlyBudgetCap.toLocaleString()} cap`}
          </Text>
        </Card>

        {/* Quick Base Cart Builder Row */}
        <View style={styles.builderBar}>
          <Pressable
            onPress={() => {
              setBuilderTab('rx');
              setBuilderOpen(true);
            }}
            style={styles.builderBtn}
          >
            <Ionicons name="document-text-outline" size={14} color={COLORS.info} />
            <Text style={styles.builderBtnText}>+ From Rx</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setBuilderTab('grocery');
              setBuilderOpen(true);
            }}
            style={styles.builderBtn}
          >
            <Ionicons name="search-outline" size={14} color={COLORS.emerald} />
            <Text style={styles.builderBtnText}>+ Search Groceries</Text>
          </Pressable>
        </View>

        {/* Compact Connected Accounts Row (One-Time Login vs Native App Handoff) */}
        <View style={styles.connectedWrap}>
          <Text style={styles.connectedKicker}>CONNECTED ACCOUNTS</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0, flexShrink: 0 }}
            contentContainerStyle={styles.connectedRow}
          >
            <Pressable
              onPress={() =>
                setAccountInfo({
                  name: 'Tata 1mg',
                  kind: 'session',
                  body: `One-time OTP login completed. ${APP_CONFIG.appName} reuses your encrypted session so you don't log in every week.`,
                })
              }
              style={styles.connGreenPill}
            >
              <Text style={styles.connGreenTitle}>Tata 1mg</Text>
              <Text style={styles.connGreenSub}>✓ Connected · Saved Session</Text>
            </Pressable>

            <Pressable
              onPress={() =>
                setAccountInfo({
                  name: 'Amazon Fresh',
                  kind: 'session',
                  body: `One-time OTP login completed. ${APP_CONFIG.appName} reuses your encrypted session so you don't log in every week.`,
                })
              }
              style={styles.connGreenPill}
            >
              <Text style={styles.connGreenTitle}>Amazon Fresh</Text>
              <Text style={styles.connGreenSub}>✓ Connected · Saved Session</Text>
            </Pressable>

            <Pressable
              onPress={() =>
                setAccountInfo({
                  name: 'Blinkit',
                  kind: 'native',
                  body: 'Opens directly in the Blinkit app on your phone—no extra login needed.',
                })
              }
              style={styles.connSlatePill}
            >
              <Text style={styles.connSlateTitle}>Blinkit</Text>
              <Text style={styles.connSlateSub}>↗ Native App · Already Logged In</Text>
            </Pressable>
          </ScrollView>
        </View>

        {/* 2. CLEAR SPLIT-CART (OR SINGLE) BREAKDOWN CARDS */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionLabel}>
            {checkoutMode === 'split'
              ? `Split Cart Breakdown (3 Platforms • ${parentAddress.city})`
              : `Single Order Breakdown (Amazon Fresh)`}
          </Text>
        </View>

        <View style={{ gap: 9 }}>
          {activeGroups.map((group) => {
            const isOpen = expandedCards[group.id] ?? checkoutMode === 'single';
            return (
              <Card key={`${checkoutMode}-${group.id}`} padding="sm" style={styles.platformCard}>
                <Pressable onPress={() => toggleExpand(group.id)} style={styles.platHead}>
                  <View
                    style={[
                      styles.platIcon,
                      {
                        backgroundColor:
                          group.id === 'tata1mg'
                            ? COLORS.infoLight
                            : group.id === 'blinkit'
                            ? COLORS.amberLight
                            : COLORS.emeraldLight,
                      },
                    ]}
                  >
                    <Ionicons
                      name={
                        group.id === 'tata1mg'
                          ? 'medkit'
                          : group.id === 'blinkit'
                          ? 'flash'
                          : 'basket'
                      }
                      size={18}
                      color={
                        group.id === 'tata1mg'
                          ? COLORS.info
                          : group.id === 'blinkit'
                          ? COLORS.amber
                          : COLORS.emerald
                      }
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.platTitleRow}>
                      <Text style={styles.platName}>{group.platformName}</Text>
                      <Badge
                        compact
                        tone={group.modeLabel === 'In-App Cart' ? 'primary' : 'amber'}
                        label={group.modeLabel}
                      />
                    </View>
                    <Text style={styles.platSub}>
                      {group.categoryLabel} · {group.eta}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.platPrice}>₹{group.subtotal.toLocaleString()}</Text>
                    {group.savings > 0 ? (
                      <Text style={styles.platSave}>Saved ₹{group.savings}</Text>
                    ) : null}
                  </View>
                  <Ionicons
                    name={isOpen ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={COLORS.textMuted}
                  />
                </Pressable>

                {group.routingNote ? (
                  <View style={styles.routingBanner}>
                    <Ionicons name="location-outline" size={12} color={COLORS.amber} />
                    <Text style={styles.routingText}>{group.routingNote}</Text>
                  </View>
                ) : null}

                {isOpen ? (
                  <View style={styles.platItems}>
                    {group.items.map((it) => (
                      <View key={it.id} style={styles.platItemLine}>
                        <Text style={styles.platItemName} numberOfLines={1}>
                          • {it.name} <Text style={{ color: COLORS.textMuted }}>({it.qtyLabel})</Text>
                        </Text>
                        <Text style={styles.platItemPrice}>₹{it.price}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>

        {/* AI Smart Swaps with Compare Sources */}
        <Text style={styles.sectionLabel}>
          AI Replacements (Compare Before Switching)
        </Text>
        <View style={{ gap: 8 }}>
          {aiSwaps.slice(0, 2).map((swap) => (
            <View
              key={swap.id}
              style={[styles.swapCard, swap.applied && styles.swapCardApplied]}
            >
              <View style={styles.swapTop}>
                <Badge
                  compact
                  tone={swap.applied ? 'success' : 'primary'}
                  icon={swap.applied ? 'checkmark-circle' : 'sparkles'}
                  label={swap.applied ? 'Swapped ✓' : swap.reasonBadge}
                />
                <Text style={styles.swapSave}>Save ₹{swap.savingsAmount}</Text>
              </View>
              <Text style={styles.swapLine}>
                <Text style={{ textDecorationLine: 'line-through', color: COLORS.textMuted }}>
                  {swap.fromName}
                </Text>{' '}
                → <Text style={{ fontWeight: '800', color: COLORS.textPrimary }}>{swap.toName}</Text>
              </Text>
              <View style={styles.swapFoot}>
                <Pressable
                  onPress={() => setCompareSwap(swap)}
                  style={styles.compareBtn}
                >
                  <Ionicons name="analytics-outline" size={12} color={COLORS.primaryDark} />
                  <Text style={styles.compareBtnText}>Compare Sources</Text>
                </Pressable>
                <Pressable
                  onPress={() => toggleAiSwapOffer(swap.id)}
                  style={[styles.swapBtn, swap.applied && styles.swapBtnUndo]}
                >
                  <Text style={[styles.swapBtnText, swap.applied && { color: COLORS.textSecondary }]}>
                    {swap.applied ? 'Undo' : 'Apply Swap'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>

        {/* 3. PRIMARY CTA CARD — LAUNCHES SEQUENTIAL QUEUE MODAL */}
        <LinearGradient
          colors={GRADIENTS.heroDark}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.ctaBar}
        >
          <View style={styles.ctaRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.ctaKicker}>
                ZERO AUTO-PAY • {checkoutMode === 'split' ? 'SAVE ₹' + splitSavings : '+₹' + singleExtraCost + ' VS SPLIT'}
              </Text>
              <Text style={styles.ctaTotal}>₹{activePayable.toLocaleString()}</Text>
            </View>
            <Pressable
              onPress={() => setQueueOpen(true)}
              style={({ pressed }) => [styles.prepareBtn, pressed && { opacity: 0.88 }]}
            >
              <Ionicons name="layers-outline" size={16} color="#06201E" />
              <Text style={styles.prepareBtnText}>
                {checkoutMode === 'split' ? 'Prepare 3 Carts' : 'Prepare 1 Cart'}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.ctaHint}>
            Stops strictly before payment — you verify delivery slot & pay via UPI.
          </Text>
        </LinearGradient>
      </ScrollView>

      {/* Hero Moment: Sequential Prepare & Checkout Queue Modal */}
      <CheckoutQueueModal
        visible={queueOpen}
        groups={activeGroups}
        deliveryAddressLabel={`${parentAddress.flat.split(',')[0]}, ${parentAddress.area}, ${parentAddress.city}`}
        userName={userName || 'Arjun'}
        familySummary={verifiedFamilySummary || 'Amma & Appa'}
        onClose={() => setQueueOpen(false)}
        onComplete={(paid, saved, orderCount) => {
          recordCheckoutOrders(paid, saved, orderCount);
          setCompletedBanner(
            `${orderCount === 1 ? 'Order placed!' : `All ${orderCount} orders placed!`} Saved ₹${saved} · Budget & Health Hub updated.`
          );
        }}
      />

      {/* Connected Account Info Modal */}
      <Modal
        visible={Boolean(accountInfo)}
        transparent
        animationType="fade"
        onRequestClose={() => setAccountInfo(null)}
      >
        <View style={styles.infoModalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setAccountInfo(null)} />
          {accountInfo ? (
            <View style={styles.infoModalCard}>
              <View style={styles.infoModalHead}>
                <View
                  style={[
                    styles.infoModalIcon,
                    {
                      backgroundColor:
                        accountInfo.kind === 'session'
                          ? COLORS.emeraldLight
                          : COLORS.surfaceMuted,
                    },
                  ]}
                >
                  <Ionicons
                    name={accountInfo.kind === 'session' ? 'lock-closed' : 'open-outline'}
                    size={18}
                    color={accountInfo.kind === 'session' ? COLORS.emerald : COLORS.textSecondary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoModalTitle}>{accountInfo.name}</Text>
                  <Text style={styles.infoModalBadge}>
                    {accountInfo.kind === 'session'
                      ? '✓ Connected · Saved Session'
                      : '↗ Native App · Already Logged In'}
                  </Text>
                </View>
                <Pressable onPress={() => setAccountInfo(null)} hitSlop={8}>
                  <Ionicons name="close" size={20} color={COLORS.textMuted} />
                </Pressable>
              </View>
              <Text style={styles.infoModalBody}>{accountInfo.body}</Text>
              <Pressable
                onPress={() => setAccountInfo(null)}
                style={styles.infoModalBtn}
              >
                <Text style={styles.infoModalBtnText}>Got it</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>

      <BaseCartBuilderModal
        visible={builderOpen}
        initialTab={builderTab}
        onClose={() => setBuilderOpen(false)}
        onConfirm={(items, scheduleLabel) => addCartItemsBulk(items, scheduleLabel)}
      />

      <ProductCompareModal
        swap={compareSwap}
        onClose={() => setCompareSwap(null)}
        onToggleSwap={toggleAiSwapOffer}
      />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 4,
    paddingBottom: 102,
    gap: 10,
  },
  doneBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  doneBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  modeToggleWrap: {
    gap: 7,
  },
  modeCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    gap: 3,
    ...SHADOWS.soft,
  },
  modeCardActive: {
    backgroundColor: COLORS.obsidian,
    borderColor: '#34D399',
  },
  modeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modeTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  modeSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  savePill: {
    backgroundColor: '#6EE7B7',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  savePillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#06201E',
  },
  extraPill: {
    backgroundColor: COLORS.amberLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  extraPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.amber,
  },
  guardrailCard: {
    backgroundColor: '#E7FAF2',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 6,
  },
  guardrailHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  guardrailIcon: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guardrailText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#065F46',
    lineHeight: 16,
  },
  guardrailDetails: {
    paddingLeft: 32,
    gap: 3,
  },
  guardrailItem: {
    fontSize: 11,
    color: '#0F4C3A',
    lineHeight: 15.5,
  },
  budgetCard: {
    gap: 6,
  },
  budgetTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  budgetKicker: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
  },
  budgetTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
  },
  budgetFill: {
    height: '100%',
    borderRadius: 4,
  },
  budgetMeta: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  builderBar: {
    flexDirection: 'row',
    gap: 8,
  },
  builderBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    paddingVertical: 8,
    ...SHADOWS.soft,
  },
  builderBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  sectionHeaderRow: {
    marginTop: 2,
  },
  connectedWrap: {
    gap: 6,
  },
  connectedKicker: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
  },
  connectedRow: {
    gap: 7,
    alignItems: 'center',
  },
  connGreenPill: {
    backgroundColor: COLORS.emeraldLight,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  connGreenTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#065F46',
  },
  connGreenSub: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.emerald,
    marginTop: 1,
  },
  connSlatePill: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  connSlateTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  connSlateSub: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  infoModalBackdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  infoModalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 18,
    gap: 12,
  },
  infoModalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  infoModalIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  infoModalBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.emerald,
    marginTop: 1,
  },
  infoModalBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  infoModalBtn: {
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.pill,
    paddingVertical: 11,
    alignItems: 'center',
  },
  infoModalBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#6EE7B7',
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  platformCard: {
    gap: 8,
  },
  platHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  platIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  platTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  platName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  platSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  platPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  platSave: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  routingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.amberLight,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  routingText: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.amber,
  },
  platItems: {
    gap: 5,
    paddingTop: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  platItemLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  platItemName: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  platItemPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  swapCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 15,
    padding: 11,
    borderWidth: 1,
    borderColor: COLORS.primaryMuted,
    gap: 6,
  },
  swapCardApplied: {
    backgroundColor: '#F3FCF7',
    borderColor: '#6EE7B7',
  },
  swapTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  swapSave: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  swapLine: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textPrimary,
  },
  swapFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  compareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  compareBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  swapBtn: {
    backgroundColor: '#6EE7B7',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  swapBtnUndo: {
    backgroundColor: COLORS.surfaceMuted,
  },
  swapBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#06201E',
  },
  ctaBar: {
    borderRadius: 20,
    padding: 15,
    gap: 6,
    marginTop: 2,
    ...SHADOWS.floating,
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  ctaKicker: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#6EE7B7',
    letterSpacing: 0.7,
  },
  ctaTotal: {
    fontSize: 23,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  prepareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#6EE7B7',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  prepareBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#06201E',
  },
  ctaHint: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.72)',
    fontWeight: '600',
  },
});
