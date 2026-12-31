import React, { useEffect, useMemo, useState } from 'react';
import { RouteProp, useRoute } from '@react-navigation/native';
import {
  Alert,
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { BillCategory, HouseholdBill, UtilityAccount } from '@famly/shared';
import { MainTabParamList } from '../../types';
import { useApp } from '../../context/AppContext';
import { useFamlyV1 } from '../../context/FamlyV1Context';
import { APP_CONFIG } from '../../services/apiClient';
import {
  buildOfficialGasWhatsAppUrl,
  findMatchingUtilityAccount,
  findProviderByKey,
  suggestProvidersForPin,
  validateConsumerId,
  type BillProviderDef,
} from '../../services/billProviders';
import {
  BILL_CATEGORY_META,
  buildBillWhatsAppUpdate,
  parseBillTextOrOcr,
  type ParsedBillDraft,
} from '../../services/billScanner';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { ScreenHero } from '../../components/ui/ScreenHero';
import { SegmentedTabs } from '../../components/ui/SegmentedTabs';
import { AttributionChip, resolveAttributionTone } from '../../components/AttributionChip';
import { COLORS, GRADIENTS, RADIUS, SHADOWS } from '../../theme/colors';

type BillsSegment = 'upcoming' | 'accounts' | 'history';
type SheetMode = 'add' | 'scan';

const SAMPLE_SMS_OPTIONS = [
  {
    label: 'BESCOM Electricity',
    text: 'BESCOM Bill for Account ID 4920184712: Amt Rs. 1,850 due on 05 Jan 2027. Pay before due date.',
  },
  {
    label: 'Indane LPG Gas',
    text: 'Indane Gas refill reminder for LPG ID 7210948271. Estimated Rs 903.',
  },
  {
    label: 'ACT Broadband',
    text: 'ACT Fibernet bill of INR 1,178 due by 12 Jan 2027. Account No. 10293847.',
  },
];

const ALL_CATEGORIES: BillCategory[] = [
  'electricity',
  'gas',
  'broadband',
  'mobile',
  'water',
  'society',
  'dth',
  'other',
];

function categoryIcon(cat: BillCategory): keyof typeof Ionicons.glyphMap {
  switch (cat) {
    case 'electricity':
      return 'flash-outline';
    case 'gas':
      return 'flame-outline';
    case 'broadband':
      return 'wifi-outline';
    case 'mobile':
      return 'call-outline';
    case 'water':
      return 'water-outline';
    case 'society':
      return 'business-outline';
    case 'dth':
      return 'tv-outline';
    default:
      return 'receipt-outline';
  }
}

export const BillsV1Screen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<MainTabParamList, 'BillsTab'>>();
  const { showToast } = useApp();
  const {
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
    familyMembers,
    parentPinCode,
    coordinators,
    activeCoordinator,
  } = useFamlyV1();

  const [segment, setSegment] = useState<BillsSegment>('upcoming');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState<SheetMode>('add');
  const [saveAccountOnly, setSaveAccountOnly] = useState(false);
  const [rememberAccount, setRememberAccount] = useState(true);

  const [category, setCategory] = useState<BillCategory>('electricity');
  const [selectedProviderKey, setSelectedProviderKey] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [providerName, setProviderName] = useState('');
  const [consumerNumber, setConsumerNumber] = useState('');
  const [bookingPhone, setBookingPhone] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>(familyMembers[0]?.id || '');

  const [rawScanText, setRawScanText] = useState('');
  const [scanDraft, setScanDraft] = useState<ParsedBillDraft | null>(null);
  const [matchedAccountId, setMatchedAccountId] = useState<string | null>(null);

  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [paidAmountDraft, setPaidAmountDraft] = useState('');
  const [paidViaDraft, setPaidViaDraft] = useState('Own UPI / Bank app');

  useEffect(() => {
    const params = route.params;
    if (!params) return;
    if (params.initialTab) {
      setSegment(params.initialTab);
    }
    if (params.openScan) {
      setSaveAccountOnly(false);
      setSheetMode('scan');
      setSheetOpen(true);
    } else if (params.openAdd) {
      setSaveAccountOnly(false);
      setSheetMode('add');
      setSheetOpen(true);
    }
  }, [route.params]);

  useEffect(() => {
    if (!selectedMemberId && familyMembers[0]?.id) {
      setSelectedMemberId(familyMembers[0].id);
    }
  }, [familyMembers, selectedMemberId]);

  const upcomingBills = useMemo(() => bills.filter((b) => b.status === 'upcoming'), [bills]);
  const paidBills = useMemo(() => bills.filter((b) => b.status === 'paid'), [bills]);

  const selectedMember = useMemo(
    () => familyMembers.find((m) => m.id === selectedMemberId) || familyMembers[0],
    [familyMembers, selectedMemberId]
  );
  const activePin = selectedMember?.pinCode || parentPinCode || '';

  const suggestedProviders = useMemo(
    () => suggestProvidersForPin(activePin, category),
    [activePin, category]
  );

  const selectedProviderDef: BillProviderDef | undefined = useMemo(
    () => findProviderByKey(selectedProviderKey),
    [selectedProviderKey]
  );

  const consumerIdValidation = useMemo(
    () => validateConsumerId(selectedProviderDef, consumerNumber),
    [selectedProviderDef, consumerNumber]
  );

  const matchedSavedAccount: UtilityAccount | null = useMemo(() => {
    if (!matchedAccountId) return null;
    return utilityAccounts.find((a) => a.id === matchedAccountId) || null;
  }, [matchedAccountId, utilityAccounts]);

  const memberName = (memberId?: string) =>
    familyMembers.find((m) => m.id === memberId)?.callName || 'Home';

  const isClaimedByOther = (b: HouseholdBill) => {
    if (!b.claimedByName?.trim()) return false;
    if (b.claimedByCoordinatorId && activeCoordinator?.id) {
      return b.claimedByCoordinatorId !== activeCoordinator.id;
    }
    return b.claimedByName.trim().toLowerCase() !== activeCoordinator.name.trim().toLowerCase();
  };

  const resetForm = () => {
    setSelectedProviderKey(null);
    setTitle('');
    setProviderName('');
    setConsumerNumber('');
    setBookingPhone('');
    setDueDate('');
    setAmountInput('');
    setRawScanText('');
    setScanDraft(null);
    setMatchedAccountId(null);
    setSaveAccountOnly(false);
    setRememberAccount(true);
  };

  const openAddSheet = (mode: SheetMode = 'add', cat?: BillCategory, accountOnly = false) => {
    resetForm();
    if (cat) setCategory(cat);
    setSaveAccountOnly(accountOnly);
    setSheetMode(mode);
    setSheetOpen(true);
  };

  const handlePickProvider = (def: BillProviderDef) => {
    setSelectedProviderKey(def.key);
    setCategory(def.category);
    setProviderName(def.name);
    setTitle(def.category === 'gas' ? def.name : def.shortName);
    setBookingPhone(def.bookingPhone || '');
  };

  const handleRunScan = (inputText?: string) => {
    const text = (inputText ?? rawScanText).trim();
    if (!text) {
      showToast('Paste a bill SMS or WhatsApp text first', 'warning');
      return;
    }
    const draft = parseBillTextOrOcr(text);
    const matched = findMatchingUtilityAccount(utilityAccounts, draft, selectedMemberId);
    setScanDraft(draft);
    setMatchedAccountId(matched?.id ?? null);
    setCategory(matched?.category ?? draft.category);
    setSelectedProviderKey(matched?.providerKey ?? draft.providerKey);
    setProviderName(matched?.providerName ?? draft.provider);
    setTitle(matched?.label || draft.title);
    setConsumerNumber(draft.consumerNumber || matched?.consumerNumber || '');
    setBookingPhone(draft.bookingPhone || matched?.bookingPhone || '');
    setDueDate(draft.dueDate || '');
    setAmountInput(draft.amountInr !== null ? String(draft.amountInr) : '');
    showToast(
      matched
        ? `Matched saved account ${matched.providerName} — review before saving`
        : `Scanned (${draft.confidence} confidence) — review before saving`,
      draft.confidence === 'low' && !matched ? 'warning' : 'success'
    );
  };

  const handleSave = (source: HouseholdBill['source']) => {
    const meta = BILL_CATEGORY_META[category];
    const cleanProvider = providerName.trim() || selectedProviderDef?.name || meta.shortTitle;
    const cleanTitle = title.trim() || cleanProvider || meta.shortTitle;
    const cleanConsumer = consumerNumber.trim() || undefined;
    const numericAmt = amountInput.trim() ? Number(amountInput.replace(/[^0-9]/g, '')) : null;

    if (saveAccountOnly) {
      saveUtilityAccount({
        memberId: selectedMember?.id,
        category,
        providerKey: selectedProviderKey || category,
        providerName: cleanProvider,
        label: cleanTitle,
        consumerNumber: cleanConsumer,
        bookingPhone: bookingPhone.trim() || selectedProviderDef?.bookingPhone || undefined,
        pinCode: activePin || undefined,
        cycleDays: selectedProviderDef?.defaultCycleDays ?? 30,
      });
      showToast(`Saved ${cleanTitle} for 1-tap monthly bills`, 'success');
      resetForm();
      setSheetOpen(false);
      setSegment('accounts');
      return;
    }

    addBill(
      {
        memberId: selectedMember?.id,
        utilityAccountId: matchedAccountId ?? null,
        category,
        title: cleanTitle,
        providerKey: selectedProviderKey ?? null,
        provider: cleanProvider,
        consumerNumber: cleanConsumer,
        bookingPhone: bookingPhone.trim() || selectedProviderDef?.bookingPhone || undefined,
        dueDate: dueDate.trim() || undefined,
        currentAmountInr: numericAmt && numericAmt > 0 ? Math.round(numericAmt) : null,
        status: 'upcoming',
        source,
        rawSnippet: source !== 'manual' ? rawScanText.trim().slice(0, 240) : undefined,
        claimedByCoordinatorId: activeCoordinator.id,
        claimedByName: activeCoordinator.name,
      },
      {
        saveAccount: rememberAccount,
        pinCode: activePin || undefined,
      }
    );
    showToast(`Saved ${cleanTitle} reminder`, 'success');
    resetForm();
    setSheetOpen(false);
    setSegment('upcoming');
  };

  const openExternalUrl = (url: string, fallbackToast: string) => {
    Linking.openURL(url).catch(() => {
      showToast(fallbackToast, 'info');
    });
  };

  const copyConsumerId = (value: string) => {
    void Clipboard.setStringAsync(value).catch(() => undefined);
    showToast(`Copied ${value} — paste in your own UPI app`, 'success');
  };

  return (
    <ScreenContainer>
      <Header
        title="Bills"
        subtitle="Utilities, gas & bookings"
        showCart={false}
        rightElement={
          <Pressable
            onPress={() => openAddSheet('add')}
            style={styles.headerAddBtn}
            accessibilityRole="button"
            accessibilityLabel="Add bill"
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.headerAddText}>Add</Text>
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Unified Calm ScreenHero */}
        {(() => {
          const totalDueInr = upcomingBills.reduce((sum, b) => sum + (b.currentAmountInr || 0), 0);
          const openCount = upcomingBills.filter((b) => !b.claimedByName).length;
          const claimedCount = upcomingBills.length - openCount;
          const totalPaidInr = paidBills.reduce((sum, b) => sum + (b.lastPaidAmountInr || 0), 0);
          return (
            <ScreenHero
              kicker={segment === 'history' ? 'TOTAL PAID' : 'UPCOMING BILLS'}
              title={`₹${(segment === 'history' ? totalPaidInr : totalDueInr).toLocaleString('en-IN')}`}
              icon={segment === 'history' ? 'checkmark-done-outline' : 'receipt-outline'}
              action={{
                label: 'Paste SMS',
                icon: 'document-text-outline',
                onPress: () => openAddSheet('scan'),
              }}
              stats={[
                { label: 'Open', value: openCount, tone: openCount > 0 ? 'amber' : 'default' },
                { label: 'Handled', value: claimedCount, tone: claimedCount > 0 ? 'teal' : 'default' },
                { label: 'Saved IDs', value: utilityAccounts.length },
              ]}
            />
          );
        })()}

        {/* Unified 3-tab segmented switcher */}
        <SegmentedTabs
          value={segment}
          onChange={setSegment}
          options={[
            { key: 'upcoming', label: 'Upcoming', count: upcomingBills.length },
            { key: 'accounts', label: 'Saved', count: utilityAccounts.length },
            { key: 'history', label: 'History', count: paidBills.length },
          ]}
        />

        {/* TAB 1: UPCOMING BILLS & BOOKINGS */}
        {segment === 'upcoming' ? (
          <View style={{ gap: 12 }}>
            {upcomingBills.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="receipt-outline" size={24} color="#0F766E" />
                </View>
                <Text style={styles.emptyTitle}>No upcoming bills yet</Text>
                <Text style={styles.emptySub}>
                  {utilityAccounts.length > 0
                    ? 'Tap "Saved" to start a new bill or LPG refill in 1 tap from your saved accounts.'
                    : 'Save your household electricity, LPG gas, or WiFi ID once — never re-type it every month.'}
                </Text>
                <View style={styles.quickGrid}>
                  {(['electricity', 'gas', 'broadband'] as BillCategory[]).map((cat) => (
                    <Pressable
                      key={cat}
                      onPress={() => openAddSheet('add', cat)}
                      style={styles.quickChip}
                    >
                      <Ionicons name={categoryIcon(cat)} size={13} color="#0F766E" />
                      <Text style={styles.quickChipText}>{BILL_CATEGORY_META[cat].label}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {upcomingBills.map((bill) => {
              const otherHandling = isClaimedByOther(bill);
              const selfHandling = Boolean(bill.claimedByName) && !otherHandling;
              const meta = BILL_CATEGORY_META[bill.category];
              const providerDef = findProviderByKey(bill.providerKey);
              const isPaying = payingBillId === bill.id;
              const officialGasUrl =
                bill.category === 'gas'
                  ? buildOfficialGasWhatsAppUrl(
                      bill.bookingPhone || providerDef?.bookingPhone,
                      bill.providerKey
                    )
                  : null;
              const portalUrl = providerDef?.officialPortalUrl || null;

              const railColor = otherHandling
                ? COLORS.railSky
                : selfHandling
                ? COLORS.railEmerald
                : COLORS.railAmber;

              return (
                <View
                  key={bill.id}
                  style={[
                    styles.card,
                    { borderLeftWidth: 4, borderLeftColor: railColor },
                    otherHandling && { borderColor: '#BAE6FD', backgroundColor: '#F8FBFF' },
                    selfHandling && { borderColor: '#A7F3D0', backgroundColor: '#F7FEFC' },
                  ]}
                >
                  <View style={styles.cardTop}>
                    <View style={styles.catIconBox}>
                      <Ionicons name={categoryIcon(bill.category)} size={18} color="#0F766E" />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.titleLine}>
                        <Text style={styles.billTitle} numberOfLines={2}>
                          {bill.title}
                        </Text>
                        <View style={styles.catBadge}>
                          <Text style={styles.catBadgeText}>{meta.label}</Text>
                        </View>
                        {bill.source !== 'manual' ? (
                          <View style={[styles.catBadge, { backgroundColor: '#DBEAFE' }]}>
                            <Text style={[styles.catBadgeText, { color: '#1D4ED8' }]}>
                              {bill.source === 'whatsapp_photo' ? 'Photo scan' : 'SMS scan'}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.billMeta} numberOfLines={2}>
                        For {memberName(bill.memberId)}
                        {bill.dueDate ? ` · Due ${bill.dueDate}` : ''}
                      </Text>
                      {bill.consumerNumber ? (
                        <Text style={styles.idLine}>ID: {bill.consumerNumber}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.billAmount}>
                      {bill.currentAmountInr ? `₹${bill.currentAmountInr}` : '—'}
                    </Text>
                  </View>

                  <View style={styles.chipActions}>
                    {bill.consumerNumber ? (
                      <Pressable
                        onPress={() => copyConsumerId(bill.consumerNumber || '')}
                        style={styles.outlineBtn}
                      >
                        <Ionicons name="copy-outline" size={13} color="#0F766E" />
                        <Text style={styles.outlineBtnText}>Copy ID</Text>
                      </Pressable>
                    ) : null}
                    {officialGasUrl ? (
                      <Pressable
                        onPress={() => openExternalUrl(officialGasUrl, 'Could not open WhatsApp')}
                        style={[styles.outlineBtn, { borderColor: '#86EFAC', backgroundColor: '#F0FDF4' }]}
                      >
                        <Ionicons name="logo-whatsapp" size={13} color="#15803D" />
                        <Text style={[styles.outlineBtnText, { color: '#15803D' }]}>
                          Book on WhatsApp
                        </Text>
                      </Pressable>
                    ) : null}
                    {portalUrl ? (
                      <Pressable
                        onPress={() => openExternalUrl(portalUrl, 'Could not open provider portal')}
                        style={styles.neutralBtn}
                      >
                        <Ionicons name="open-outline" size={13} color="#334155" />
                        <Text style={styles.neutralBtnText}>Portal</Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => {
                        if (isPaying) {
                          setPayingBillId(null);
                          return;
                        }
                        setPayingBillId(bill.id);
                        setPaidAmountDraft(
                          bill.currentAmountInr ? String(bill.currentAmountInr) : ''
                        );
                        setPaidViaDraft(
                          bill.category === 'gas'
                            ? 'Official WhatsApp / UPI'
                            : 'Own UPI / Bank app'
                        );
                      }}
                      style={styles.paidBtn}
                    >
                      <Ionicons name="checkmark-circle-outline" size={14} color="#FFFFFF" />
                      <Text style={styles.paidBtnText}>Mark Paid</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        Alert.alert(
                          `Remove "${bill.title}"?`,
                          'This removes the bill reminder from your list.',
                          [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'Remove',
                              style: 'destructive',
                              onPress: () => deleteBill(bill.id),
                            },
                          ]
                        );
                      }}
                      hitSlop={10}
                    >
                      <Ionicons name="trash-outline" size={17} color="#94A3B8" />
                    </Pressable>
                  </View>

                  {isPaying ? (
                    <View style={styles.payBox}>
                      <Text style={styles.payHint}>
                        Confirm only after paying via your own UPI or bank app:
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TextInput
                          value={paidAmountDraft}
                          onChangeText={(t) =>
                            setPaidAmountDraft(t.replace(/[^0-9]/g, '').slice(0, 7))
                          }
                          placeholder="Paid ₹"
                          placeholderTextColor="#94A3B8"
                          keyboardType="number-pad"
                          style={[styles.input, { flex: 1, backgroundColor: '#FFFFFF', paddingVertical: 8 }]}
                        />
                        <TextInput
                          value={paidViaDraft}
                          onChangeText={setPaidViaDraft}
                          placeholder="Paid via (e.g. GPay)"
                          placeholderTextColor="#94A3B8"
                          style={[styles.input, { flex: 1.4, backgroundColor: '#FFFFFF', paddingVertical: 8 }]}
                        />
                      </View>
                      <Pressable
                        style={[styles.primaryFullBtn, { paddingVertical: 10 }]}
                        onPress={() => {
                          const amt = paidAmountDraft.trim() ? Number(paidAmountDraft) : null;
                          markBillPaid(bill.id, amt, paidViaDraft.trim() || 'Own UPI / Bank app');
                          const msg = buildBillWhatsAppUpdate({
                            action: 'paid',
                            actorName: activeCoordinator.name,
                            title: bill.title,
                            amountInr: amt ?? bill.currentAmountInr ?? null,
                            appName: APP_CONFIG.appName,
                          });
                          void Clipboard.setStringAsync(msg).catch(() => undefined);
                          setPayingBillId(null);
                          showToast(
                            `Marked paid by ${activeCoordinator.name} (update copied)`,
                            'success'
                          );
                        }}
                      >
                        <Text style={styles.primaryFullBtnText}>
                          Confirm Paid by {activeCoordinator.name}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}

                  {/* 1-state calm claim strip */}
                  <View style={styles.claimStrip}>
                    {!bill.claimedByName ? (
                      <Pressable
                        onPress={() => {
                          claimBill(bill.id, activeCoordinator.name, activeCoordinator.id);
                          showToast(`You're handling ${bill.title}`, 'success');
                        }}
                        style={styles.claimBtn}
                      >
                        <Ionicons name="hand-left-outline" size={12} color="#FFFFFF" />
                        <Text style={styles.claimBtnText}>I&apos;ll handle this</Text>
                      </Pressable>
                    ) : selfHandling ? (
                      <View style={styles.claimRow}>
                        <AttributionChip
                          compact
                          name={bill.claimedByName}
                          suffix="is handling"
                          tone={resolveAttributionTone(
                            coordinators,
                            bill.claimedByName,
                            bill.claimedByCoordinatorId
                          )}
                        />
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <Pressable
                            onPress={() => {
                              const msg = buildBillWhatsAppUpdate({
                                action: 'claimed',
                                actorName: activeCoordinator.name,
                                title: bill.title,
                                appName: APP_CONFIG.appName,
                              });
                              void Clipboard.setStringAsync(msg).catch(() => undefined);
                              openExternalUrl(
                                `https://wa.me/?text=${encodeURIComponent(msg)}`,
                                'Copied update — paste in WhatsApp'
                              );
                            }}
                            style={styles.waMiniBtn}
                          >
                            <Ionicons name="logo-whatsapp" size={11} color="#FFFFFF" />
                            <Text style={styles.waMiniText}>Tell Family</Text>
                          </Pressable>
                          <Pressable onPress={() => claimBill(bill.id, null, null)} hitSlop={8}>
                            <Text style={styles.mutedLink}>Release</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <View style={styles.claimRow}>
                        <AttributionChip
                          compact
                          name={bill.claimedByName}
                          suffix="is handling this"
                          tone={resolveAttributionTone(
                            coordinators,
                            bill.claimedByName,
                            bill.claimedByCoordinatorId
                          )}
                        />
                        <Pressable
                          onPress={() => {
                            claimBill(bill.id, activeCoordinator.name, activeCoordinator.id);
                            showToast(`Switched ${bill.title} to you`, 'info');
                          }}
                          style={styles.switchBtn}
                        >
                          <Text style={styles.switchBtnText}>Switch to me</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {/* TAB 2: SAVE-ONCE UTILITY ACCOUNTS */}
        {segment === 'accounts' ? (
          <View style={{ gap: 12 }}>
            {utilityAccounts.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="bookmark-outline" size={24} color="#0F766E" />
                </View>
                <Text style={styles.emptyTitle}>No saved utility accounts yet</Text>
                <Text style={styles.emptySub}>
                  Add your electricity board, LPG provider, or WiFi ID once — every month becomes a 1-tap reminder without re-typing IDs.
                </Text>
                <Pressable
                  onPress={() => openAddSheet('add', 'electricity', true)}
                  style={styles.scanPrimaryBtn}
                >
                  <Ionicons name="add" size={16} color="#FFFFFF" />
                  <Text style={styles.scanPrimaryText}>Save First Account</Text>
                </Pressable>
              </View>
            ) : (
              utilityAccounts.map((acc) => {
                const providerDef = findProviderByKey(acc.providerKey);
                const meta = BILL_CATEGORY_META[acc.category];
                const officialGasUrl =
                  acc.category === 'gas'
                    ? buildOfficialGasWhatsAppUrl(
                        acc.bookingPhone || providerDef?.bookingPhone,
                        acc.providerKey
                      )
                    : null;
                return (
                  <View key={acc.id} style={styles.card}>
                    <View style={styles.cardTop}>
                      <View style={styles.catIconBox}>
                        <Ionicons name={categoryIcon(acc.category)} size={18} color="#0F766E" />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={styles.titleLine}>
                          <Text style={styles.billTitle} numberOfLines={2}>
                            {acc.label || acc.providerName}
                          </Text>
                          <View style={styles.catBadge}>
                            <Text style={styles.catBadgeText}>{meta.label}</Text>
                          </View>
                        </View>
                        <Text style={styles.billMeta} numberOfLines={2}>
                          For {memberName(acc.memberId)}
                          {acc.pinCode ? ` · PIN ${acc.pinCode}` : ''}
                          {acc.cycleDays ? ` · ~${acc.cycleDays}d cycle` : ''}
                        </Text>
                        {acc.consumerNumber ? (
                          <Text style={styles.idLine}>ID: {acc.consumerNumber}</Text>
                        ) : null}
                        {acc.lastPaidDate ? (
                          <Text style={styles.lastPaidText}>
                            Last paid {acc.lastPaidDate}
                            {acc.lastPaidAmountInr ? ` · ₹${acc.lastPaidAmountInr}` : ''}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    <View style={styles.chipActions}>
                      <Pressable
                        onPress={() => {
                          const created = createBillFromAccount(acc.id);
                          if (created) {
                            showToast(
                              `Created ${created.title} from saved account`,
                              'success'
                            );
                            setSegment('upcoming');
                          }
                        }}
                        style={styles.paidBtn}
                      >
                        <Ionicons name="add-circle-outline" size={14} color="#FFFFFF" />
                        <Text style={styles.paidBtnText}>
                          {acc.category === 'gas' ? 'Book Refill' : 'New Bill'}
                        </Text>
                      </Pressable>
                      {acc.consumerNumber ? (
                        <Pressable
                          onPress={() => copyConsumerId(acc.consumerNumber || '')}
                          style={styles.outlineBtn}
                        >
                          <Ionicons name="copy-outline" size={13} color="#0F766E" />
                          <Text style={styles.outlineBtnText}>Copy ID</Text>
                        </Pressable>
                      ) : null}
                      {officialGasUrl ? (
                        <Pressable
                          onPress={() =>
                            openExternalUrl(officialGasUrl, 'Could not open WhatsApp')
                          }
                          style={[
                            styles.outlineBtn,
                            { borderColor: '#86EFAC', backgroundColor: '#F0FDF4' },
                          ]}
                        >
                          <Ionicons name="logo-whatsapp" size={13} color="#15803D" />
                          <Text style={[styles.outlineBtnText, { color: '#15803D' }]}>
                            WhatsApp Bot
                          </Text>
                        </Pressable>
                      ) : null}
                      <Pressable
                        onPress={() => {
                          Alert.alert(
                            `Remove "${acc.label}"?`,
                            'Your saved consumer ID will be removed.',
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Remove',
                                style: 'destructive',
                                onPress: () => deleteUtilityAccount(acc.id),
                              },
                            ]
                          );
                        }}
                        hitSlop={10}
                      >
                        <Ionicons name="trash-outline" size={17} color="#94A3B8" />
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        ) : null}

        {/* TAB 3: PAID HISTORY */}
        {segment === 'history' ? (
          <View style={{ gap: 10 }}>
            {paidBills.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="checkmark-done-outline" size={24} color="#0F766E" />
                </View>
                <Text style={styles.emptyTitle}>No paid bills logged yet</Text>
                <Text style={styles.emptySub}>
                  When a coordinator pays a bill on their own UPI or bank app and marks it paid, it appears here and in Monthly Care Spend.
                </Text>
              </View>
            ) : (
              paidBills.map((bill) => (
                <View key={bill.id} style={styles.paidRow}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.billTitle}>{bill.title}</Text>
                    <Text style={styles.billMeta}>
                      {memberName(bill.memberId)} · {bill.lastPaidDate || 'Paid'}
                      {bill.paidViaNote ? ` · ${bill.paidViaNote}` : ''}
                    </Text>
                    {bill.paidByName ? (
                      <AttributionChip
                        compact
                        prefix="Paid by"
                        name={bill.paidByName}
                        tone={resolveAttributionTone(
                          coordinators,
                          bill.paidByName,
                          bill.paidByCoordinatorId
                        )}
                      />
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    <Text style={styles.billAmount}>
                      {bill.lastPaidAmountInr ? `₹${bill.lastPaidAmountInr}` : 'Paid'}
                    </Text>
                    <Pressable onPress={() => reopenBill(bill.id)} hitSlop={8}>
                      <Text style={styles.mutedLink}>Reopen</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* Quiet Trust Footer */}
        <View style={styles.trustFooter}>
          <Ionicons name="shield-checkmark-outline" size={13} color={COLORS.textMuted} />
          <Text style={styles.trustFooterText}>
            No payments inside {APP_CONFIG.appName} — pay via PhonePe, GPay, bank, or official gas WhatsApp.
          </Text>
        </View>
      </ScrollView>

      {/* Add / Save-Once / Scan Bottom Sheet */}
      <Modal
        visible={sheetOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setSheetOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <Pressable style={{ flex: 0.12 }} onPress={() => setSheetOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>
                  {sheetMode === 'scan'
                    ? 'Paste Bill SMS / Text'
                    : saveAccountOnly
                    ? 'Save Utility Account'
                    : 'Add Bill or Booking'}
                </Text>
                <Text style={styles.sheetSub}>
                  {sheetMode === 'scan'
                    ? 'Auto-matches saved accounts so you never get duplicates.'
                    : activePin
                    ? `Showing local providers first for PIN ${activePin}.`
                    : 'Select a category and provider to pre-fill ID rules.'}
                </Text>
              </View>
              <Pressable onPress={() => setSheetOpen(false)} hitSlop={10}>
                <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
              </Pressable>
            </View>

            <View style={styles.segRow}>
              <Pressable
                onPress={() => setSheetMode('add')}
                style={[styles.segBtn, sheetMode === 'add' && styles.segBtnActive]}
              >
                <Text style={[styles.segText, sheetMode === 'add' && styles.segTextActive]}>
                  Manual Setup
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setSheetMode('scan');
                  setSaveAccountOnly(false);
                }}
                style={[styles.segBtn, sheetMode === 'scan' && styles.segBtnActive]}
              >
                <Text style={[styles.segText, sheetMode === 'scan' && styles.segTextActive]}>
                  Paste SMS / Text
                </Text>
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.sheetScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* SCAN MODE */}
              {sheetMode === 'scan' ? (
                <View style={{ gap: 10 }}>
                  <View style={styles.scanHintBox}>
                    <Ionicons name="document-text-outline" size={16} color="#0F766E" />
                    <Text style={styles.scanHintText}>
                      Paste a utility SMS or message below to auto-fill provider, consumer ID, amount, and due date.
                    </Text>
                  </View>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6 }}
                  >
                    {SAMPLE_SMS_OPTIONS.map((s) => (
                      <Pressable
                        key={s.label}
                        onPress={() => {
                          setRawScanText(s.text);
                          handleRunScan(s.text);
                        }}
                        style={styles.samplePill}
                      >
                        <Text style={styles.samplePillText}>Sample: {s.label}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>

                  <TextInput
                    value={rawScanText}
                    onChangeText={setRawScanText}
                    placeholder="Paste forwarded WhatsApp bill SMS or photo text..."
                    placeholderTextColor="#94A3B8"
                    multiline
                    style={[styles.input, { minHeight: 84, textAlignVertical: 'top' }]}
                  />

                  <Pressable onPress={() => handleRunScan()} style={styles.primaryFullBtn}>
                    <Text style={styles.primaryFullBtnText}>Extract Bill Details</Text>
                  </Pressable>

                  {scanDraft ? (
                    <View style={styles.draftCard}>
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <Text style={styles.draftTitle}>Review Extracted Details</Text>
                        <View
                          style={[
                            styles.catBadge,
                            {
                              backgroundColor:
                                scanDraft.confidence === 'high'
                                  ? '#ECFDF5'
                                  : scanDraft.confidence === 'medium'
                                  ? '#FFFBEB'
                                  : '#F1F5F9',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.catBadgeText,
                              {
                                color:
                                  scanDraft.confidence === 'high'
                                    ? '#047857'
                                    : scanDraft.confidence === 'medium'
                                    ? '#92400E'
                                    : '#475569',
                              },
                            ]}
                          >
                            {scanDraft.confidence.toUpperCase()} MATCH
                          </Text>
                        </View>
                      </View>

                      {matchedSavedAccount ? (
                        <View style={styles.matchedBanner}>
                          <Ionicons name="link-outline" size={14} color="#047857" />
                          <Text style={styles.matchedBannerText}>
                            Linked to saved account: {matchedSavedAccount.providerName}
                            {matchedSavedAccount.consumerNumber
                              ? ` · ${matchedSavedAccount.consumerNumber}`
                              : ''}{' '}
                            (no duplicate created)
                          </Text>
                        </View>
                      ) : null}

                      <TextInput
                        value={title}
                        onChangeText={setTitle}
                        placeholder="Bill title (e.g. BESCOM Electricity)"
                        placeholderTextColor="#94A3B8"
                        style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                      />
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TextInput
                          value={amountInput}
                          onChangeText={(t) => setAmountInput(t.replace(/[^0-9]/g, ''))}
                          placeholder="Amount ₹"
                          placeholderTextColor="#94A3B8"
                          keyboardType="number-pad"
                          style={[styles.input, { flex: 1, backgroundColor: '#FFFFFF' }]}
                        />
                        <TextInput
                          value={dueDate}
                          onChangeText={setDueDate}
                          placeholder="Due date"
                          placeholderTextColor="#94A3B8"
                          style={[styles.input, { flex: 1.2, backgroundColor: '#FFFFFF' }]}
                        />
                      </View>
                      <TextInput
                        value={consumerNumber}
                        onChangeText={setConsumerNumber}
                        placeholder={scanDraft.idLabel}
                        placeholderTextColor="#94A3B8"
                        style={[styles.input, { backgroundColor: '#FFFFFF' }]}
                      />
                      <Pressable
                        style={styles.primaryFullBtn}
                        onPress={() => handleSave('whatsapp_sms')}
                      >
                        <Text style={styles.primaryFullBtnText}>Save Bill Reminder</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* MANUAL SETUP MODE */}
              {sheetMode === 'add' ? (
                <View style={{ gap: 11 }}>
                  <Text style={styles.fieldLbl}>Category</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6 }}
                  >
                    {ALL_CATEGORIES.map((cat) => {
                      const active = category === cat;
                      return (
                        <Pressable
                          key={cat}
                          onPress={() => {
                            setCategory(cat);
                            setSelectedProviderKey(null);
                            setProviderName('');
                            setBookingPhone('');
                          }}
                          style={[styles.catChip, active && styles.catChipActive]}
                        >
                          <Ionicons
                            name={categoryIcon(cat)}
                            size={13}
                            color={active ? '#FFFFFF' : '#475569'}
                          />
                          <Text style={[styles.catChipText, active && { color: '#FFFFFF' }]}>
                            {BILL_CATEGORY_META[cat].label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <Text style={styles.fieldLbl}>For Member</Text>
                  <View style={styles.chipWrap}>
                    {familyMembers.map((m) => {
                      const active = selectedMember?.id === m.id;
                      return (
                        <Pressable
                          key={m.id}
                          onPress={() => setSelectedMemberId(m.id)}
                          style={[styles.catChip, active && styles.catChipActive]}
                        >
                          <Text style={[styles.catChipText, active && { color: '#FFFFFF' }]}>
                            {m.callName}
                            {m.pinCode ? ` (${m.pinCode})` : ''}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {suggestedProviders.length > 0 ? (
                    <View style={{ gap: 6 }}>
                      <Text style={styles.fieldLbl}>
                        {activePin
                          ? `Suggested Providers for PIN ${activePin}`
                          : 'Suggested Providers'}
                      </Text>
                      <View style={styles.chipWrap}>
                        {suggestedProviders.map(({ provider, localMatch }) => {
                          const active = selectedProviderKey === provider.key;
                          return (
                            <Pressable
                              key={provider.key}
                              onPress={() => handlePickProvider(provider)}
                              style={[
                                styles.providerChip,
                                localMatch && styles.providerChipLocal,
                                active && styles.providerChipActive,
                              ]}
                            >
                              {localMatch && !active ? (
                                <View style={styles.localDot} />
                              ) : null}
                              <Text
                                style={[
                                  styles.providerChipText,
                                  active && { color: '#FFFFFF' },
                                ]}
                              >
                                {provider.shortName}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}

                  <TextInput
                    value={title}
                    onChangeText={setTitle}
                    placeholder={`Title (e.g. ${
                      selectedProviderDef?.name || BILL_CATEGORY_META[category].shortTitle
                    })`}
                    placeholderTextColor="#94A3B8"
                    style={styles.input}
                  />

                  <View style={{ gap: 4 }}>
                    <TextInput
                      value={consumerNumber}
                      onChangeText={setConsumerNumber}
                      placeholder={
                        selectedProviderDef?.idLabel || BILL_CATEGORY_META[category].consumerLabel
                      }
                      placeholderTextColor="#94A3B8"
                      style={[
                        styles.input,
                        !consumerIdValidation.valid && { borderColor: '#F59E0B' },
                      ]}
                    />
                    {!consumerIdValidation.valid && consumerIdValidation.hint ? (
                      <Text style={styles.validationHint}>{consumerIdValidation.hint}</Text>
                    ) : selectedProviderDef?.idHint ? (
                      <Text style={styles.helperText}>{selectedProviderDef.idHint}</Text>
                    ) : null}
                  </View>

                  {!saveAccountOnly ? (
                    <>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TextInput
                          value={amountInput}
                          onChangeText={(t) => setAmountInput(t.replace(/[^0-9]/g, ''))}
                          placeholder="Amount ₹ (optional)"
                          placeholderTextColor="#94A3B8"
                          keyboardType="number-pad"
                          style={[styles.input, { flex: 1 }]}
                        />
                        <TextInput
                          value={dueDate}
                          onChangeText={setDueDate}
                          placeholder="Due date (optional)"
                          placeholderTextColor="#94A3B8"
                          style={[styles.input, { flex: 1 }]}
                        />
                      </View>

                      <View style={styles.toggleRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.toggleTitle}>Remember account for next month</Text>
                          <Text style={styles.toggleSub}>
                            Reuse this ID with 1 tap every billing cycle.
                          </Text>
                        </View>
                        <Switch
                          value={rememberAccount}
                          onValueChange={setRememberAccount}
                          trackColor={{ false: '#CBD5E1', true: '#99F6E4' }}
                          thumbColor={rememberAccount ? '#0F766E' : '#FFFFFF'}
                        />
                      </View>
                    </>
                  ) : null}

                  <Text style={styles.helperText}>
                    {selectedProviderDef?.paymentNote || BILL_CATEGORY_META[category].paymentHint}
                  </Text>

                  <Pressable
                    style={styles.primaryFullBtn}
                    onPress={() => handleSave('manual')}
                  >
                    <Text style={styles.primaryFullBtnText}>
                      {saveAccountOnly ? 'Save Utility Account' : 'Save to Bills'}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 112,
    gap: 14,
  },
  heroSummaryCard: {
    borderRadius: 22,
    padding: 18,
    gap: 16,
    ...SHADOWS.card,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroKicker: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.78)',
    letterSpacing: 0.7,
  },
  heroAmount: {
    fontSize: 30,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.8,
    marginTop: 2,
  },
  heroScanPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  heroScanText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F766E',
  },
  heroStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.16)',
    paddingTop: 12,
  },
  heroStatItem: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  heroStatNum: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  heroStatLbl: {
    fontSize: 11.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.76)',
  },
  heroStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  trustFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  trustFooterText: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    textAlign: 'center',
    flexShrink: 1,
  },
  headerAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#0F766E',
  },
  headerAddText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  safeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  safeBannerText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#0F766E',
    lineHeight: 16,
  },
  actionBar: {
    flexDirection: 'row',
    gap: 8,
  },
  scanPrimaryBtn: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: '#0F766E',
    ...SHADOWS.soft,
  },
  scanPrimaryText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  saveOnceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  saveOnceText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F766E',
  },
  segRow: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    gap: 4,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  segBtnActive: {
    backgroundColor: '#FFFFFF',
    ...SHADOWS.soft,
  },
  segText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  segTextActive: {
    color: '#0F766E',
  },
  emptyCard: {
    alignItems: 'center',
    padding: 22,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 9,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  emptySub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F766E',
  },
  card: {
    padding: 15,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderWidth: 1,
    borderTopColor: '#FFFFFF',
    borderColor: COLORS.cardBorder,
    gap: 10,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 2,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  catIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  billTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  billMeta: {
    fontSize: 12,
    color: '#64748B',
  },
  idLine: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
  },
  lastPaidText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#047857',
  },
  billAmount: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F766E',
  },
  catBadge: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  catBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
  },
  chipActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#99F6E4',
    backgroundColor: '#FFFFFF',
  },
  outlineBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0F766E',
  },
  neutralBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  neutralBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
  },
  paidBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: '#0F766E',
    borderWidth: 1,
    borderTopColor: '#2DD4BF',
    borderColor: '#0D655E',
  },
  paidBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  payBox: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    gap: 8,
  },
  payHint: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  claimStrip: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  claimBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#0F766E',
    borderWidth: 1,
    borderTopColor: '#2DD4BF',
    borderColor: '#0D655E',
  },
  claimBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  claimRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  waMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 999,
    backgroundColor: '#16A34A',
  },
  waMiniText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  switchBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    backgroundColor: '#FFFFFF',
  },
  switchBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0369A1',
  },
  mutedLink: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  paidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 13,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    flex: 0.88,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 20,
    gap: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  sheetTitle: {
    fontSize: 18.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  sheetSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  sheetScroll: {
    paddingBottom: 28,
    gap: 10,
  },
  scanHintBox: {
    flexDirection: 'row',
    gap: 8,
    padding: 11,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  scanHintText: {
    flex: 1,
    fontSize: 11.5,
    color: '#0F766E',
    lineHeight: 16,
  },
  samplePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  samplePillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
  },
  draftCard: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 9,
  },
  draftTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  matchedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  matchedBannerText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#047857',
  },
  fieldLbl: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  catChipActive: {
    backgroundColor: '#0F766E',
    borderColor: '#0F766E',
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  providerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  providerChipLocal: {
    borderColor: '#5EEAD4',
    backgroundColor: '#F0FDFA',
  },
  providerChipActive: {
    backgroundColor: '#0F766E',
    borderColor: '#0F766E',
  },
  providerChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  localDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  validationHint: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  helperText: {
    fontSize: 11.5,
    color: '#64748B',
    lineHeight: 16,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  toggleTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F766E',
  },
  toggleSub: {
    fontSize: 11,
    color: '#0F766E',
  },
  primaryFullBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 13,
    backgroundColor: '#0F766E',
  },
  primaryFullBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
