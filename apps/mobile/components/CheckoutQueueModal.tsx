import React, { useEffect, useState } from 'react';
import { APP_CONFIG } from '../services/apiClient';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, GRADIENTS, RADIUS, SPACING } from '../theme/colors';
import { Badge } from './Badge';
import { Button } from './Button';

export interface PlatformCartGroup {
  id: 'tata1mg' | 'amazon' | 'blinkit';
  platformName: string;
  categoryLabel: string;
  modeLabel: 'In-App Cart' | 'Deep-Link App';
  eta: string;
  subtotal: number;
  savings: number;
  items: Array<{ id: string; name: string; qtyLabel: string; price: number }>;
  routingNote?: string;
}

interface CheckoutQueueModalProps {
  visible: boolean;
  groups: PlatformCartGroup[];
  deliveryAddressLabel: string;
  userName?: string;
  familySummary?: string;
  onClose: () => void;
  onComplete: (paidTotal: number, savedTotal: number, orderCount: number) => void;
}

const UPI_APPS = ['GPay', 'PhonePe', 'Paytm UPI'] as const;

export const CheckoutQueueModal: React.FC<CheckoutQueueModalProps> = ({
  visible,
  groups,
  deliveryAddressLabel,
  userName = 'Arjun',
  familySummary = 'Amma & Appa',
  onClose,
  onComplete,
}) => {
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [prepItemIdx, setPrepItemIdx] = useState(0);
  const [payingSheetOpen, setPayingSheetOpen] = useState(false);
  const [selectedUpi, setSelectedUpi] = useState<(typeof UPI_APPS)[number]>('GPay');
  const [allDone, setAllDone] = useState(false);
  const [otpRefreshOpen, setOtpRefreshOpen] = useState(false);
  const [refreshOtp, setRefreshOtp] = useState('');
  const [sessionRefreshedMap, setSessionRefreshedMap] = useState<Record<string, boolean>>({});

  const currentGroup = groups[activeStepIdx] ?? groups[0];

  // Reset cleanly every time the modal opens
  useEffect(() => {
    if (visible) {
      setActiveStepIdx(0);
      setOrderedIds([]);
      setSkippedIds([]);
      setPayingSheetOpen(false);
      setAllDone(false);
      setPreparing(true);
      setPrepItemIdx(0);
    }
  }, [visible, groups.length]);

  // Brief snappy mock agent progress animation per item when entering a step
  useEffect(() => {
    if (!visible || !preparing || allDone || !currentGroup) return;
    const itemCount = Math.max(1, currentGroup.items.length);
    if (prepItemIdx >= itemCount) {
      const doneTimer = setTimeout(() => setPreparing(false), 180);
      return () => clearTimeout(doneTimer);
    }
    const timer = setTimeout(() => {
      setPrepItemIdx((i) => i + 1);
    }, 260);
    return () => clearTimeout(timer);
  }, [visible, preparing, prepItemIdx, allDone, currentGroup]);

  if (!visible || !currentGroup) return null;

  const advanceOrFinish = (nextOrdered: string[], nextSkipped: string[]) => {
    const nextIdx = activeStepIdx + 1;
    if (nextIdx >= groups.length) {
      setAllDone(true);
      const paidTotal = groups
        .filter((g) => nextOrdered.includes(g.id))
        .reduce((s, g) => s + g.subtotal, 0);
      const savedTotal = groups
        .filter((g) => nextOrdered.includes(g.id))
        .reduce((s, g) => s + g.savings, 0);
      onComplete(paidTotal, savedTotal, nextOrdered.length);
      return;
    }
    setActiveStepIdx(nextIdx);
    setPrepItemIdx(0);
    setOtpRefreshOpen(false);
    setRefreshOtp('');
    setPreparing(true);
  };

  const handleConfirmUpiPayment = () => {
    const nextOrdered = orderedIds.includes(currentGroup.id)
      ? orderedIds
      : [...orderedIds, currentGroup.id];
    setOrderedIds(nextOrdered);
    setPayingSheetOpen(false);
    advanceOrFinish(nextOrdered, skippedIds);
  };

  const handleSkipStep = () => {
    const nextSkipped = [...skippedIds, currentGroup.id];
    setSkippedIds(nextSkipped);
    setPayingSheetOpen(false);
    advanceOrFinish(orderedIds, nextSkipped);
  };

  const totalOrderedPaid = groups
    .filter((g) => orderedIds.includes(g.id))
    .reduce((s, g) => s + g.subtotal, 0);
  const totalOrderedSaved = groups
    .filter((g) => orderedIds.includes(g.id))
    .reduce((s, g) => s + g.savings, 0);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.headRow}>
            <View style={{ flex: 1 }}>
              <Badge
                compact
                tone="primary"
                icon="shield-checkmark"
                label="Zero Auto-Pay • Human Approval Gate"
              />
              <Text style={styles.title}>
                {allDone
                  ? 'Checkout Queue Complete'
                  : payingSheetOpen
                  ? `${currentGroup.platformName} Checkout`
                  : `Prepare & Checkout (${groups.length} ${groups.length === 1 ? 'Cart' : 'Carts'})`}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={COLORS.textMuted} />
            </Pressable>
          </View>

          {/* Step Tracker */}
          {!allDone ? (
            <View style={styles.trackerRow}>
              {groups.map((grp, idx) => {
                const isDone = orderedIds.includes(grp.id);
                const isSkip = skippedIds.includes(grp.id);
                const isActive = idx === activeStepIdx && !isDone && !isSkip;
                return (
                  <View
                    key={grp.id}
                    style={[
                      styles.trackerPill,
                      isDone && styles.trackerDone,
                      isActive && styles.trackerActive,
                    ]}
                  >
                    <Ionicons
                      name={isDone ? 'checkmark-circle' : isSkip ? 'remove-circle' : 'ellipse'}
                      size={12}
                      color={isDone ? COLORS.emerald : isActive ? '#FFFFFF' : COLORS.textMuted}
                    />
                    <Text
                      style={[
                        styles.trackerText,
                        isDone && { color: COLORS.emerald },
                        isActive && { color: '#FFFFFF' },
                      ]}
                      numberOfLines={1}
                    >
                      {idx + 1}. {grp.platformName}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}

          {/* COMPLETION VIEW */}
          {allDone ? (
            <View style={styles.doneBox}>
              <LinearGradient colors={GRADIENTS.heroEmerald} style={styles.doneIcon}>
                <Ionicons name="checkmark" size={38} color="#FFFFFF" />
              </LinearGradient>
              <Text style={styles.doneHeadline}>
                {orderedIds.length === 1
                  ? 'Order placed!'
                  : `All ${orderedIds.length} orders placed!`}{' '}
                Saved ₹{totalOrderedSaved}
              </Text>
              <Text style={styles.doneSub}>
                Budget & Health Hub updated automatically • ₹{totalOrderedPaid.toLocaleString()} logged against this month’s cap.
              </Text>

              <View style={styles.doneList}>
                {groups.map((grp) => {
                  const ordered = orderedIds.includes(grp.id);
                  return (
                    <View key={grp.id} style={styles.doneRow}>
                      <Ionicons
                        name={ordered ? 'checkmark-circle' : 'time-outline'}
                        size={18}
                        color={ordered ? COLORS.emerald : COLORS.textMuted}
                      />
                      <Text style={styles.doneRowName}>{grp.platformName}</Text>
                      <Text style={styles.doneRowMeta}>
                        {ordered ? `Ordered • ₹${grp.subtotal}` : 'Skipped for later'}
                      </Text>
                    </View>
                  );
                })}
              </View>

              <Button label="Done • Return to Cart" onPress={onClose} fullWidth size="lg" />
            </View>
          ) : payingSheetOpen ? (
            /* SIMULATED PLATFORM UPI CHECKOUT SHEET */
            <ScrollView style={styles.bodyScroll} showsVerticalScrollIndicator={false}>
              <View style={styles.mockPayCard}>
                <View style={styles.mockPayHead}>
                  <Text style={styles.mockPayBrand}>{currentGroup.platformName}</Text>
                  <Badge compact tone="neutral" label={currentGroup.modeLabel} />
                </View>
                <Text style={styles.mockPayAddr}>
                  Deliver to: {deliveryAddressLabel} • {currentGroup.eta}
                </Text>

                <View style={styles.mockItemsList}>
                  {currentGroup.items.map((it) => (
                    <View key={it.id} style={styles.mockItemLine}>
                      <Text style={styles.mockItemName} numberOfLines={1}>
                        {it.name} ({it.qtyLabel})
                      </Text>
                      <Text style={styles.mockItemPrice}>₹{it.price}</Text>
                    </View>
                  ))}
                </View>

                <View style={styles.mockTotalRow}>
                  <Text style={styles.mockTotalLabel}>Payable via UPI</Text>
                  <Text style={styles.mockTotalVal}>₹{currentGroup.subtotal}</Text>
                </View>
              </View>

              <Text style={styles.kicker}>SELECT UPI APP (SIMULATED)</Text>
              <View style={styles.upiRow}>
                {UPI_APPS.map((app) => {
                  const active = selectedUpi === app;
                  return (
                    <Pressable
                      key={app}
                      onPress={() => setSelectedUpi(app)}
                      style={[styles.upiChip, active && styles.upiChipActive]}
                    >
                      <Text style={[styles.upiText, active && { color: '#FFFFFF' }]}>
                        {app}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.trustBox}>
                <Ionicons name="lock-closed" size={14} color={COLORS.primaryDark} />
                <Text style={styles.trustText}>
                  Verify delivery slot & pay via {selectedUpi} — {APP_CONFIG.appName} never stores your UPI PIN.
                </Text>
              </View>

              <Button
                label={`Confirm UPI Payment • ₹${currentGroup.subtotal}`}
                icon="checkmark-circle-outline"
                onPress={handleConfirmUpiPayment}
                fullWidth
                size="lg"
                style={{ marginBottom: 8 }}
              />
              <Button
                label="Back to Queue"
                variant="ghost"
                size="sm"
                onPress={() => setPayingSheetOpen(false)}
                fullWidth
              />
            </ScrollView>
          ) : (
            /* ACTIVE QUEUE STEP VIEW */
            <ScrollView style={styles.bodyScroll} showsVerticalScrollIndicator={false}>
              {/* Previous completed steps summary */}
              {groups
                .filter((g) => orderedIds.includes(g.id))
                .map((doneGrp) => (
                  <View key={`done-${doneGrp.id}`} style={styles.completedChip}>
                    <Ionicons name="checkmark-circle" size={16} color={COLORS.emerald} />
                    <Text style={styles.completedChipText}>
                      ✓ {doneGrp.platformName} — Ordered (₹{doneGrp.subtotal})
                    </Text>
                  </View>
                ))}

              {/* One-Time Login / Native App Handoff Clarity Badge */}
              {currentGroup.id === 'blinkit' ? (
                <View style={styles.nativeHandoffBadge}>
                  <Ionicons name="open-outline" size={14} color={COLORS.textSecondary} />
                  <Text style={styles.nativeHandoffText}>
                    Handing off to your Blinkit app (already logged in) pinned to {familySummary}’s address.
                  </Text>
                </View>
              ) : (
                <View style={styles.sessionWrap}>
                  <View style={styles.sessionBadge}>
                    <Ionicons name="checkmark-circle" size={14} color={COLORS.emerald} />
                    <Text style={styles.sessionBadgeText}>
                      Signed in as {userName} (+91 ••••• 4321) — Session Saved
                      {sessionRefreshedMap[currentGroup.id] ? ' (Refreshed)' : ''}
                    </Text>
                  </View>
                  {otpRefreshOpen ? (
                    <View style={styles.otpMiniCard}>
                      <Text style={styles.otpMiniLabel}>
                        Mock 4-digit OTP sent to +91 ••••• 4321
                      </Text>
                      <View style={styles.otpMiniRow}>
                        <TextInput
                          value={refreshOtp}
                          onChangeText={(txt) => setRefreshOtp(txt.replace(/[^0-9]/g, '').slice(0, 4))}
                          placeholder="1234"
                          placeholderTextColor={COLORS.textMuted}
                          keyboardType="number-pad"
                          maxLength={4}
                          style={styles.otpMiniInput}
                        />
                        <Pressable
                          onPress={() => {
                            setRefreshOtp('1234');
                            setTimeout(() => {
                              setSessionRefreshedMap((prev) => ({ ...prev, [currentGroup.id]: true }));
                              setOtpRefreshOpen(false);
                              setRefreshOtp('');
                            }, 160);
                          }}
                          style={styles.otpVerifyBtn}
                        >
                          <Text style={styles.otpVerifyText}>Verify OTP</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => {
                        setRefreshOtp('1234');
                        setOtpRefreshOpen(true);
                      }}
                      style={styles.refreshLinkBtn}
                    >
                      <Text style={styles.refreshLinkText}>Session expired? Refresh OTP</Text>
                    </Pressable>
                  )}
                </View>
              )}

              <View style={styles.activeCard}>
                <View style={styles.activeHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.activePlatform}>{currentGroup.platformName}</Text>
                    <Text style={styles.activeMeta}>
                      {currentGroup.categoryLabel} • {currentGroup.eta} • {currentGroup.modeLabel}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.activeAmount}>₹{currentGroup.subtotal}</Text>
                    {currentGroup.savings > 0 ? (
                      <Text style={styles.activeSave}>Save ₹{currentGroup.savings}</Text>
                    ) : null}
                  </View>
                </View>

                {/* Agent Progress Animation */}
                {preparing ? (
                  <View style={styles.prepBox}>
                    <ActivityIndicator size="small" color={COLORS.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.prepTitle}>Preparing cart on {currentGroup.platformName}...</Text>
                      <Text style={styles.prepSub}>
                        Adding {currentGroup.items[Math.min(prepItemIdx, currentGroup.items.length - 1)]?.name}...
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.readyItems}>
                    {currentGroup.items.map((it) => (
                      <View key={it.id} style={styles.readyLine}>
                        <Ionicons name="checkmark-circle" size={14} color={COLORS.emerald} />
                        <Text style={styles.readyName} numberOfLines={1}>
                          {it.name}
                        </Text>
                        <Text style={styles.readyPrice}>₹{it.price}</Text>
                      </View>
                    ))}
                  </View>
                )}

                {currentGroup.routingNote ? (
                  <Text style={styles.routingNote}>ℹ {currentGroup.routingNote}</Text>
                ) : null}
              </View>

              {/* Mandatory Human Control Notice */}
              <View style={styles.trustBox}>
                <Ionicons name="shield-checkmark" size={15} color={COLORS.primaryDark} />
                <Text style={styles.trustText}>
                  Cart ready. Verify delivery slot & pay via UPI — {APP_CONFIG.appName} never stores your UPI PIN.
                </Text>
              </View>

              <Button
                label={preparing ? 'Preparing cart...' : 'Open & Pay (Mock Sheet)'}
                icon="card-outline"
                disabled={preparing}
                onPress={() => setPayingSheetOpen(true)}
                fullWidth
                size="lg"
                style={{ marginBottom: 8 }}
              />
              <Button
                label="Skip this cart for later"
                variant="ghost"
                size="sm"
                onPress={handleSkipStep}
                fullWidth
              />
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  sheet: {
    width: '100%',
    maxWidth: 404,
    maxHeight: '88%',
    backgroundColor: COLORS.surface,
    borderRadius: 26,
    padding: 16,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
    alignSelf: 'center',
    marginBottom: 10,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 5,
  },
  trackerRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  trackerPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 6,
  },
  trackerDone: {
    backgroundColor: COLORS.emeraldLight,
  },
  trackerActive: {
    backgroundColor: COLORS.obsidian,
  },
  trackerText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  bodyScroll: {
    maxHeight: 420,
  },
  completedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.emeraldLight,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginBottom: 8,
  },
  completedChipText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  sessionWrap: {
    marginBottom: 9,
    gap: 5,
  },
  sessionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.emeraldLight,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sessionBadgeText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#065F46',
  },
  refreshLinkBtn: {
    alignSelf: 'flex-end',
    paddingVertical: 2,
  },
  refreshLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    textDecorationLine: 'underline',
  },
  otpMiniCard: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 11,
    padding: 9,
    gap: 6,
  },
  otpMiniLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  otpMiniRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  otpMiniInput: {
    flex: 1,
    height: 36,
    borderRadius: 9,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.primaryMuted,
    paddingHorizontal: 10,
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: 4,
  },
  otpVerifyBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 9,
    paddingHorizontal: 14,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  otpVerifyText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  nativeHandoffBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 9,
  },
  nativeHandoffText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  activeCard: {
    backgroundColor: COLORS.background,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1.5,
    borderColor: COLORS.primaryMuted,
    marginBottom: 12,
    gap: 10,
  },
  activeHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  activePlatform: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  activeMeta: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  activeAmount: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  activeSave: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  prepBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.primaryLight,
    borderRadius: 12,
    padding: 12,
  },
  prepTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  prepSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  readyItems: {
    gap: 6,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  readyLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  readyName: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  readyPrice: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  routingNote: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  trustBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.primaryLight,
    borderRadius: 12,
    padding: 11,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.primaryMuted,
  },
  trustText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
    lineHeight: 17,
  },
  // Mock Platform UPI Sheet
  mockPayCard: {
    backgroundColor: COLORS.background,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    marginBottom: 12,
    gap: 8,
  },
  mockPayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mockPayBrand: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  mockPayAddr: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  mockItemsList: {
    gap: 5,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.borderStrong,
  },
  mockItemLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  mockItemName: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  mockItemPrice: {
    fontSize: 12,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  mockTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mockTotalLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  mockTotalVal: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  kicker: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  upiRow: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 12,
  },
  upiChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
  },
  upiChipActive: {
    backgroundColor: COLORS.obsidian,
  },
  upiText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  // Completion State
  doneBox: {
    alignItems: 'center',
    paddingVertical: 12,
    gap: 10,
  },
  doneIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  doneHeadline: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  doneSub: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  doneList: {
    width: '100%',
    backgroundColor: COLORS.background,
    borderRadius: 16,
    padding: 12,
    gap: 8,
    marginVertical: 6,
  },
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  doneRowName: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  doneRowMeta: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.emerald,
  },
});
