import React, { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { CareRule } from '@famly/shared';
import { MainTabParamList } from '../../types';
import { APP_CONFIG, apiClient } from '../../services/apiClient';
import { useFamlyV1 } from '../../context/FamlyV1Context';
import {
  buildCoordinatorInviteMessage,
  calculateShareAmountInr,
  computeCoordinatorPlanBreakdown,
  validatePlannedShares,
} from '../../services/coordinatorLedger';
import { PlatformLogo } from '../../components/PlatformLogo';
import { Header } from '../../components/Header';
import { ScreenHero } from '../../components/ui/ScreenHero';
import { AttributionChip, resolveAttributionTone } from '../../components/AttributionChip';
import { COLORS, GRADIENTS, RADIUS, SHADOWS } from '../../theme/colors';

const DEFAULT_REFINEMENTS = [
  { id: 'rule_low_sodium', label: 'Low Sodium', description: 'Prefer low-sodium staples for BP care', active: true },
  { id: 'rule_diabetic_friendly', label: 'Diabetic Friendly', description: 'Swap refined sugar for low-GI picks', active: true },
  { id: 'rule_pure_veg', label: 'Pure Veg', description: 'Filter out non-veg recommendations', active: false },
  { id: 'rule_regional', label: 'Regional Staples', description: 'Prioritize local home-style brands', active: true },
];

const DEFAULT_PLATFORMS = [
  { key: 'tata_1mg', name: 'Tata 1mg', category: 'Medicines', mode: 'hybrid', connected: true },
  { key: 'amazon_pharmacy', name: 'Amazon', category: 'Pharmacy, Fresh & Daily', mode: 'direct', connected: true },
  { key: 'firstclub', name: 'FirstClub', category: 'Daily Groceries', mode: 'cached', connected: true },
  { key: 'blinkit', name: 'Blinkit', category: 'Quick Groceries', mode: 'direct', connected: false },
  { key: 'zepto', name: 'Zepto', category: 'Quick Groceries', mode: 'direct', connected: false },
];

export const AccountV1Screen: React.FC = () => {
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const {
    familyMembers,
    openAddMemberSheet,
    removeFamilyMember,
    coordinators,
    pendingInvites,
    activeCoordinator,
    isNestOwner,
    switchActiveCoordinator,
    createCoordinatorInvite,
    revokeCoordinatorInvite,
    removeCoordinator,
    updateCoordinatorPlan,
    monthlyCareBudgetInr,
    setMonthlyCareBudgetInr,
    joinNestWithInviteCode,
  } = useFamlyV1();
  const [inviteFormOpen, setInviteFormOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [joinFormOpen, setJoinFormOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joinPhone, setJoinPhone] = useState('');
  const [editingPlanCoordId, setEditingPlanCoordId] = useState<string | null>(null);
  const [planShareInput, setPlanShareInput] = useState('');
  const [nestBudgetInput, setNestBudgetInput] = useState(
    monthlyCareBudgetInr ? String(monthlyCareBudgetInr) : ''
  );
  const [editingNestBudget, setEditingNestBudget] = useState(false);
  const shareValidation = validatePlannedShares(coordinators);
  const planBreakdown = computeCoordinatorPlanBreakdown(coordinators, monthlyCareBudgetInr);
  const planById = new Map(planBreakdown.map((b) => [b.id, b]));
  const [rules, setRules] = useState<Array<{ id: string; label: string; description: string; active: boolean }>>(
    DEFAULT_REFINEMENTS
  );
  const [platforms, setPlatforms] = useState(DEFAULT_PLATFORMS);
  const [showAddPlatform, setShowAddPlatform] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [, ruleRes, platRes] = await Promise.all([
          apiClient.listFamily(),
          apiClient.listRules(),
          apiClient.listPlatforms(),
        ]);
        if (!mounted) return;
        if (ruleRes.rules.length > 0) {
          setRules(
            ruleRes.rules.map((r: CareRule) => ({
              id: r.id,
              label: r.label,
              description: r.description,
              active: r.active,
            }))
          );
        }
        if (platRes.platforms.length > 0) {
          setPlatforms((prev) =>
            platRes.platforms.map((p) => {
              const existing = prev.find((x) => x.key === p.key);
              return {
                key: p.key,
                name: p.displayName,
                category: p.categories.join(', '),
                mode: p.searchMode,
                connected: existing ? existing.connected : true,
              };
            })
          );
        }
        setApiConnected(true);
      } catch {
        if (!mounted) return;
        setApiConnected(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const toggleRule = (id: string) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header
        title="Account & Family"
        subtitle={`${APP_CONFIG.appName} Coordinator Settings`}
        showBack
        onBack={() => {
          if (navigation.canGoBack()) {
            navigation.goBack();
          } else {
            navigation.navigate('HomeTab');
          }
        }}
        showBrand
        showProfile
        showCart={false}
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {statusMsg ? (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>{statusMsg}</Text>
          </View>
        ) : null}

        {/* Unified Borderless Airy ScreenHero (zero duplicate Invite button!) */}
        <ScreenHero
          kicker={`${APP_CONFIG.appName.toUpperCase()} HOUSEHOLD`}
          title={monthlyCareBudgetInr ? `₹${monthlyCareBudgetInr.toLocaleString('en-IN')}` : 'Shared Nest'}
          titleSuffix={monthlyCareBudgetInr ? '/mo' : undefined}
          stats={[
            { label: 'Coordinators', value: coordinators.length, tone: 'teal' },
            { label: 'Members', value: familyMembers.length },
            { label: 'Stores', value: platforms.filter((p) => p.connected).length },
          ]}
        />

        {/* Coordinators (App Users — 1 Owner + Multiple Co-Coordinators) */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.cardTitle}>Coordinators ({coordinators.length})</Text>
            </View>
            {isNestOwner ? (
              <Pressable
                style={[styles.addBtn, { backgroundColor: '#0F766E' }]}
                onPress={() => {
                  setJoinFormOpen(false);
                  setInviteFormOpen((v) => !v);
                }}
              >
                <Ionicons name={inviteFormOpen ? 'close' : 'person-add-outline'} size={14} color="#FFFFFF" />
                <Text style={styles.addBtnText}>{inviteFormOpen ? 'Close' : 'Invite'}</Text>
              </Pressable>
            ) : null}
          </View>
          <Text style={styles.cardSub}>
            1 Owner manages the Nest. Co-coordinators place orders on their own private Amazon, Tata 1mg &amp; FirstClub accounts.
          </Text>

          {/* Total Monthly Budget (Single Source -> Auto-Calculates Every Coordinator's ₹ Share) */}
          <View style={{ padding: 11, borderRadius: 12, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#CCFBF1', gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#0F766E', letterSpacing: 0.4 }}>
                  TOTAL MONTHLY BUDGET
                </Text>
                <Text style={{ fontSize: 15, fontWeight: '800', color: COLORS.obsidian, marginTop: 1 }}>
                  {monthlyCareBudgetInr ? `₹${monthlyCareBudgetInr}/month` : 'Not set (optional)'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setNestBudgetInput(monthlyCareBudgetInr ? String(monthlyCareBudgetInr) : '');
                  setEditingNestBudget((v) => !v);
                }}
                style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#99F6E4' }}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#0F766E' }}>
                  {editingNestBudget ? 'Cancel' : monthlyCareBudgetInr ? 'Edit' : 'Set Budget'}
                </Text>
              </Pressable>
            </View>
            {editingNestBudget ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={nestBudgetInput}
                  onChangeText={(t) => setNestBudgetInput(t.replace(/[^0-9]/g, '').slice(0, 7))}
                  placeholder="Total monthly ₹ (e.g. 8000)"
                  placeholderTextColor="#94A3B8"
                  keyboardType="number-pad"
                  style={[styles.input, { flex: 1, paddingVertical: 8, backgroundColor: '#FFFFFF' }]}
                />
                <Pressable
                  onPress={() => {
                    const val = nestBudgetInput.trim() === '' ? null : Number(nestBudgetInput);
                    setMonthlyCareBudgetInr(val);
                    setEditingNestBudget(false);
                    setStatusMsg(val ? `Total monthly budget set to ₹${val}.` : 'Total monthly budget cleared.');
                  }}
                  style={{ paddingHorizontal: 14, justifyContent: 'center', borderRadius: RADIUS.md, backgroundColor: '#0F766E' }}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' }}>Save</Text>
                </Pressable>
              </View>
            ) : (
              <Text style={{ fontSize: 11, color: '#0F766E' }}>
                Set any coordinator&apos;s Share % below — everyone else&apos;s % and ₹ update automatically.
              </Text>
            )}
            {planBreakdown.some((b) => b.sharePct !== null) ? (
              <View style={{ gap: 8, marginTop: 4 }}>
                {/* Visual Proportional Split Bar */}
                <View
                  style={{
                    flexDirection: 'row',
                    height: 8,
                    borderRadius: 4,
                    overflow: 'hidden',
                    backgroundColor: '#E2E8F0',
                    gap: 2,
                  }}
                >
                  {planBreakdown
                    .filter((b) => (b.sharePct ?? 0) > 0)
                    .map((b, idx) => {
                      const barColors = ['#0F766E', '#0284C7', '#10B981', '#D97706'];
                      return (
                        <View
                          key={`bar-${b.id}`}
                          style={{
                            flex: Math.max(1, b.sharePct || 0),
                            backgroundColor: barColors[idx % barColors.length],
                            borderRadius: 3,
                          }}
                        />
                      );
                    })}
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {planBreakdown.map((b, idx) => {
                    const dotColors = ['#0F766E', '#0284C7', '#10B981', '#D97706'];
                    return (
                      <View
                        key={b.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          paddingHorizontal: 9,
                          paddingVertical: 4,
                          borderRadius: 999,
                          backgroundColor: '#FFFFFF',
                          borderWidth: 1,
                          borderColor: b.isAuto ? '#CBD5E1' : '#99F6E4',
                        }}
                      >
                        <View
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: 3.5,
                            backgroundColor: dotColors[idx % dotColors.length],
                          }}
                        />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: b.isAuto ? '#334155' : '#0F766E' }}>
                          {b.name}: {b.sharePct}%
                          {b.amountInr !== null ? ` · ₹${b.amountInr}` : ''}
                          {b.isAuto ? ' (auto)' : ''}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </View>

          {coordinators.map((coord) => {
            const isActive = coord.id === activeCoordinator.id;
            const isOwner = coord.role === 'owner';
            const canEditPlan = isNestOwner || isActive;
            const isEditingThisPlan = editingPlanCoordId === coord.id;
            const planItem = planById.get(coord.id);
            const autoAmount = planItem?.amountInr ?? null;
            const displayShare = planItem?.sharePct ?? null;
            const isAutoShare = Boolean(planItem?.isAuto);
            const draftShareNum = planShareInput.trim() === '' ? null : Number(planShareInput);
            const draftAutoAmount = calculateShareAmountInr(monthlyCareBudgetInr, draftShareNum);
            return (
              <View key={coord.id} style={{ borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingVertical: 8, gap: 8 }}>
                <View style={[styles.memberRow, { borderTopWidth: 0, paddingVertical: 0 }]}>
                  <View style={[styles.avatar, isOwner ? { backgroundColor: '#0F766E' } : { backgroundColor: '#E0F2FE' }]}>
                    <Text style={[styles.avatarText, isOwner ? { color: '#FFFFFF' } : { color: '#0369A1' }]}>
                      {coord.name.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={styles.memberName}>{coord.name}</Text>
                      <View
                        style={{
                          paddingHorizontal: 6,
                          paddingVertical: 1,
                          borderRadius: 6,
                          backgroundColor: isOwner ? '#ECFDF5' : '#EFF6FF',
                          borderWidth: 1,
                          borderColor: isOwner ? '#A7F3D0' : '#BFDBFE',
                        }}
                      >
                        <Text style={{ fontSize: 9.5, fontWeight: '800', color: isOwner ? '#047857' : '#1D4ED8' }}>
                          {isOwner ? 'OWNER' : 'CO-COORDINATOR'}
                        </Text>
                      </View>
                      {isActive ? (
                        <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: '#F1F5F9' }}>
                          <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#334155' }}>ACTIVE</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                      <Text style={styles.memberMeta}>
                        {coord.phone || 'Phone not set'}
                      </Text>
                      {displayShare !== null ? (
                        <View
                          style={{
                            paddingHorizontal: 7,
                            paddingVertical: 1.5,
                            borderRadius: 6,
                            backgroundColor: isAutoShare ? '#F8FAFC' : '#F0FDFA',
                            borderWidth: 1,
                            borderColor: isAutoShare ? '#CBD5E1' : '#99F6E4',
                          }}
                        >
                          <Text style={{ fontSize: 10, fontWeight: '700', color: isAutoShare ? '#475569' : '#0F766E' }}>
                            {autoAmount !== null
                              ? `Share ${displayShare}% · ₹${autoAmount}/mo${isAutoShare ? ' (auto)' : ''}`
                              : `Share ${displayShare}%${isAutoShare ? ' (auto)' : ''}`}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {canEditPlan ? (
                      <Pressable
                        onPress={() => {
                          if (isEditingThisPlan) {
                            setEditingPlanCoordId(null);
                            return;
                          }
                          setEditingPlanCoordId(coord.id);
                          setPlanShareInput(
                            typeof coord.plannedSharePct === 'number' ? String(coord.plannedSharePct) : ''
                          );
                        }}
                        style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4' }}
                      >
                        <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#0F766E' }}>
                          {isEditingThisPlan ? 'Close' : 'Share %'}
                        </Text>
                      </Pressable>
                    ) : null}
                    {!isActive ? (
                      <Pressable
                        onPress={() => {
                          switchActiveCoordinator(coord.id);
                          setStatusMsg(`Viewing as ${coord.name}.`);
                        }}
                        style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: '#CBD5E1' }}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#334155' }}>Switch</Text>
                      </Pressable>
                    ) : null}
                    {isNestOwner && !isOwner ? (
                      <Pressable
                        onPress={() => {
                          Alert.alert(
                            `Remove ${coord.name}?`,
                            `${coord.name} will lose coordinator access to this household.`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Remove',
                                style: 'destructive',
                                onPress: () => {
                                  removeCoordinator(coord.id);
                                  setStatusMsg(`Removed ${coord.name} from coordinators.`);
                                },
                              },
                            ]
                          );
                        }}
                        hitSlop={10}
                      >
                        <Ionicons name="trash-outline" size={17} color="#94A3B8" />
                      </Pressable>
                    ) : null}
                  </View>
                </View>

                {isEditingThisPlan ? (
                  <View style={{ padding: 10, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569' }}>
                        {coord.name}&apos;s share of monthly budget
                      </Text>
                      {draftAutoAmount !== null ? (
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0F766E' }}>
                          → ₹{draftAutoAmount}/mo
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TextInput
                        value={planShareInput}
                        onChangeText={(t) => setPlanShareInput(t.replace(/[^0-9]/g, '').slice(0, 3))}
                        placeholder="Share % (e.g. 60)"
                        placeholderTextColor="#94A3B8"
                        keyboardType="number-pad"
                        style={[styles.input, { flex: 1, paddingVertical: 8, backgroundColor: '#FFFFFF' }]}
                      />
                      <Pressable
                        style={{ paddingHorizontal: 14, justifyContent: 'center', borderRadius: RADIUS.md, backgroundColor: '#0F766E' }}
                        onPress={() => {
                          const shareVal = planShareInput.trim() === '' ? null : Number(planShareInput);
                          if (shareVal !== null && (shareVal < 0 || shareVal > 100)) {
                            setStatusMsg('Share % must be between 0 and 100.');
                            return;
                          }
                          updateCoordinatorPlan(coord.id, {
                            plannedSharePct: shareVal,
                            monthlyBudgetInr: null,
                          });
                          setEditingPlanCoordId(null);
                          const calc = calculateShareAmountInr(monthlyCareBudgetInr, shareVal);
                          setStatusMsg(
                            shareVal !== null
                              ? `${coord.name}'s share set to ${shareVal}%${calc !== null ? ` (₹${calc}/month)` : ''}.`
                              : `Cleared ${coord.name}'s share percentage.`
                          );
                        }}
                      >
                        <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' }}>Save</Text>
                      </Pressable>
                      <Pressable
                        style={{ paddingHorizontal: 12, justifyContent: 'center', borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' }}
                        onPress={() => {
                          updateCoordinatorPlan(coord.id, { plannedSharePct: null, monthlyBudgetInr: null });
                          setPlanShareInput('');
                          setEditingPlanCoordId(null);
                          setStatusMsg(`Cleared ${coord.name}'s share percentage.`);
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#475569' }}>Clear</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}

          {shareValidation.hint ? (
            <View
              style={{
                alignSelf: 'flex-start',
                paddingHorizontal: 9,
                paddingVertical: 3.5,
                borderRadius: 999,
                backgroundColor: shareValidation.isBalanced ? '#ECFDF5' : '#FFFBEB',
                borderWidth: 1,
                borderColor: shareValidation.isBalanced ? '#A7F3D0' : '#FDE68A',
              }}
            >
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: '700',
                  color: shareValidation.isBalanced ? '#047857' : '#92400E',
                }}
              >
                {shareValidation.hint}
              </Text>
            </View>
          ) : null}

          {inviteFormOpen && isNestOwner ? (
            <View style={styles.form}>
              <TextInput
                value={inviteName}
                onChangeText={setInviteName}
                placeholder="Sibling or spouse name (e.g. Kavya)"
                placeholderTextColor="#94A3B8"
                style={styles.input}
              />
              <TextInput
                value={invitePhone}
                onChangeText={setInvitePhone}
                placeholder="Mobile number (optional)"
                placeholderTextColor="#94A3B8"
                keyboardType="phone-pad"
                style={styles.input}
              />
              <Pressable
                style={[styles.saveBtn, { backgroundColor: '#0F766E' }]}
                onPress={() => {
                  const inv = createCoordinatorInvite(inviteName, invitePhone);
                  if (inv) {
                    setStatusMsg(`Invite code ${inv.code} created — share it on WhatsApp!`);
                    setInviteName('');
                    setInvitePhone('');
                    setInviteFormOpen(false);
                  }
                }}
              >
                <Text style={styles.saveBtnText}>Generate Invite Code</Text>
              </Pressable>
            </View>
          ) : null}

          {pendingInvites.length > 0 ? (
            <View style={{ gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#F1F5F9' }}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#64748B', letterSpacing: 0.4 }}>
                PENDING INVITES ({pendingInvites.length})
              </Text>
              {pendingInvites.map((inv) => {
                const msg = buildCoordinatorInviteMessage({
                  appName: APP_CONFIG.appName,
                  ownerName: activeCoordinator.name,
                  inviteCode: inv.code,
                  invitedName: inv.invitedName,
                });
                return (
                  <View
                    key={inv.id}
                    style={{
                      padding: 10,
                      borderRadius: 12,
                      backgroundColor: '#F0FDFA',
                      borderWidth: 1,
                      borderColor: '#99F6E4',
                      gap: 8,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13.5, fontWeight: '900', color: '#0F766E', letterSpacing: 1 }}>
                          {inv.code}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: '#475569' }}>
                          {inv.invitedName || 'Anyone with code'}
                          {inv.invitedPhone ? ` · ${inv.invitedPhone}` : ''} · Valid 7 days
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Pressable
                          onPress={() => {
                            void Clipboard.setStringAsync(inv.code).catch(() => undefined);
                            setStatusMsg(`Copied invite code ${inv.code}`);
                          }}
                          style={{ paddingHorizontal: 8, paddingVertical: 5, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#99F6E4' }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#0F766E' }}>Copy</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            void Clipboard.setStringAsync(msg).catch(() => undefined);
                            Linking.openURL(`https://wa.me/?text=${encodeURIComponent(msg)}`).catch(() => {
                              setStatusMsg(`Copied invite for ${inv.code} — paste in WhatsApp.`);
                            });
                          }}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, backgroundColor: '#16A34A' }}
                        >
                          <Ionicons name="logo-whatsapp" size={12} color="#FFFFFF" />
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF' }}>Send</Text>
                        </Pressable>
                        {isNestOwner ? (
                          <Pressable onPress={() => revokeCoordinatorInvite(inv.id)} hitSlop={6}>
                            <Ionicons name="close-circle-outline" size={18} color="#64748B" />
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                    {inv.invitedName ? (
                      <Pressable
                        onPress={() => {
                          const res = joinNestWithInviteCode({
                            code: inv.code,
                            name: inv.invitedName,
                            phone: inv.invitedPhone,
                          });
                          if (!res.ok) {
                            setStatusMsg(res.error || 'Could not accept invite.');
                            return;
                          }
                          setStatusMsg(`${res.coordinator?.name} joined as Co-Coordinator — no re-typing needed.`);
                        }}
                        style={{
                          alignSelf: 'flex-start',
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 999,
                          backgroundColor: '#FFFFFF',
                          borderWidth: 1,
                          borderColor: '#0F766E',
                        }}
                      >
                        <Ionicons name="checkmark-circle-outline" size={13} color="#0F766E" />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#0F766E' }}>
                          Accept as {inv.invitedName}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}

              {/* Quick single-phone test helper: redeem an invite code right here */}
              <Pressable
                onPress={() => {
                  setInviteFormOpen(false);
                  setJoinFormOpen((v) => !v);
                }}
                style={{ alignSelf: 'flex-start', paddingVertical: 2 }}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#0F766E' }}>
                  {joinFormOpen ? 'Cancel preview join' : 'Test joining with an invite code →'}
                </Text>
              </Pressable>
              {joinFormOpen ? (() => {
                const matchedInvite = pendingInvites.find(
                  (i) => i.status === 'pending' && i.code.toUpperCase() === joinCode.trim().toUpperCase()
                );
                const needsDetails = !matchedInvite?.invitedName;
                return (
                  <View style={styles.form}>
                    <TextInput
                      value={joinCode}
                      onChangeText={(t) => setJoinCode(t.toUpperCase())}
                      placeholder="Invite code (e.g. NEST4K)"
                      placeholderTextColor="#94A3B8"
                      autoCapitalize="characters"
                      style={styles.input}
                    />
                    {matchedInvite?.invitedName ? (
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#0F766E' }}>
                        Joining as {matchedInvite.invitedName}
                        {matchedInvite.invitedPhone ? ` (${matchedInvite.invitedPhone})` : ''}
                      </Text>
                    ) : needsDetails ? (
                      <View style={styles.twoCol}>
                        <TextInput
                          value={joinName}
                          onChangeText={setJoinName}
                          placeholder="Your name"
                          placeholderTextColor="#94A3B8"
                          style={[styles.input, styles.half]}
                        />
                        <TextInput
                          value={joinPhone}
                          onChangeText={setJoinPhone}
                          placeholder="Phone (optional)"
                          placeholderTextColor="#94A3B8"
                          keyboardType="phone-pad"
                          style={[styles.input, styles.half]}
                        />
                      </View>
                    ) : null}
                    <Pressable
                      style={[styles.saveBtn, { backgroundColor: '#0F766E' }]}
                      onPress={() => {
                        const res = joinNestWithInviteCode({
                          code: joinCode,
                          name: matchedInvite?.invitedName || joinName,
                          phone: matchedInvite?.invitedPhone || joinPhone,
                        });
                        if (!res.ok) {
                          setStatusMsg(res.error || 'Could not join with that code.');
                          return;
                        }
                        setStatusMsg(`Joined as ${res.coordinator?.name} (Co-Coordinator).`);
                        setJoinCode('');
                        setJoinName('');
                        setJoinPhone('');
                        setJoinFormOpen(false);
                      }}
                    >
                      <Text style={styles.saveBtnText}>
                        {matchedInvite?.invitedName ? `Join as ${matchedInvite.invitedName}` : 'Join This Nest'}
                      </Text>
                    </Pressable>
                  </View>
                );
              })() : null}
            </View>
          ) : null}
        </View>

        {/* Family Members (WhatsApp Care Recipients) */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Family Members ({familyMembers.length})</Text>
            <Pressable style={styles.addBtn} onPress={openAddMemberSheet}>
              <Ionicons name="add" size={16} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Add Member</Text>
            </Pressable>
          </View>
          <Text style={styles.cardSub}>
            Care recipients who simply message on WhatsApp — they never install the app.
          </Text>

          {familyMembers.length === 0 ? (
            <Text style={styles.emptyText}>
              No members added yet. Tap Add Member above to get started.
            </Text>
          ) : (
            familyMembers.map((m) => (
              <View key={m.id} style={styles.memberRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{m.callName.slice(0, 1).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={styles.memberName}>
                      {m.fullName} ({m.relationTag})
                    </Text>
                    {m.bloodGroup ? (
                      <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: '#FFF1F2', borderWidth: 1, borderColor: '#FECDD3' }}>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: '#BE123C' }}>{m.bloodGroup}</Text>
                      </View>
                    ) : null}
                    {m.preferredLanguage && m.preferredLanguage !== 'English' ? (
                      <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' }}>
                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#047857' }}>{m.preferredLanguage}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.memberMeta}>
                    {m.age && m.age !== '—' ? `${m.age} · ` : ''}
                    {m.conditions || 'No conditions recorded'}
                  </Text>
                  {m.addedByName ? (
                    <View style={{ marginTop: 4 }}>
                      <AttributionChip
                        compact
                        prefix="Added by"
                        name={m.addedByName}
                        tone={resolveAttributionTone(coordinators, m.addedByName, m.addedByCoordinatorId)}
                      />
                    </View>
                  ) : null}
                </View>
                {familyMembers.length > 1 ? (
                  <Pressable
                    onPress={() => {
                      Alert.alert(
                        `Remove ${m.callName}?`,
                        `This removes ${m.callName} from your family circle on this device.`,
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Remove',
                            style: 'destructive',
                            onPress: () => {
                              removeFamilyMember(m.id);
                              setStatusMsg(`Removed ${m.callName} from your family circle.`);
                            },
                          },
                        ]
                      );
                    }}
                    hitSlop={10}
                  >
                    <Ionicons name="trash-outline" size={17} color="#94A3B8" />
                  </Pressable>
                ) : null}
              </View>
            ))
          )}
        </View>

        {/* Care Preferences */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Care Preferences</Text>
          <Text style={styles.cardSub}>
            Applied automatically when building smart lists &amp; checking items for your family.
          </Text>
          {rules.map((rule) => (
            <View key={rule.id} style={styles.ruleRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.ruleLabel}>{rule.label}</Text>
                <Text style={styles.ruleDesc}>{rule.description}</Text>
              </View>
              <Switch value={rule.active} onValueChange={() => toggleRule(rule.id)} />
            </View>
          ))}
        </View>

        {/* Platform Onboarding & Capabilities */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Connected Platforms ({platforms.filter((p) => p.connected).length})</Text>
            <Pressable style={styles.addBtn} onPress={() => setShowAddPlatform((v) => !v)}>
              <Ionicons name={showAddPlatform ? 'close' : 'add'} size={16} color="#FFFFFF" />
              <Text style={styles.addBtnText}>{showAddPlatform ? 'Done' : 'Add Platform'}</Text>
            </Pressable>
          </View>
          <Text style={styles.cardSub}>
            Choose which stores you use for price checks, swaps &amp; split-cart orders.
          </Text>

          {platforms.map((p) => (
            <View key={p.key} style={[styles.ruleRow, !p.connected && { opacity: 0.62 }]}>
              <PlatformLogo platformKey={p.key} size={34} />
              <View style={{ flex: 1, paddingHorizontal: 10 }}>
                <Text style={styles.ruleLabel}>{p.name}</Text>
                <Text style={styles.ruleDesc}>
                  {p.category} · {p.connected ? 'Active' : 'Paused'}
                </Text>
              </View>
              <Switch
                value={p.connected}
                onValueChange={(next) =>
                  setPlatforms((prev) =>
                    prev.map((item) => (item.key === p.key ? { ...item, connected: next } : item))
                  )
                }
              />
            </View>
          ))}

          {showAddPlatform ? (
            <View style={{ marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#E2E8F0', gap: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#475569' }}>
                Available {APP_CONFIG.appName}-Onboarded Platforms
              </Text>
              {platforms.filter((p) => !p.connected).length === 0 ? (
                <Text style={styles.emptyText}>All onboarded platforms are already connected.</Text>
              ) : (
                platforms
                  .filter((p) => !p.connected)
                  .map((p) => (
                    <Pressable
                      key={p.key}
                      onPress={() =>
                        setPlatforms((prev) =>
                          prev.map((item) => (item.key === p.key ? { ...item, connected: true } : item))
                        )
                      }
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        backgroundColor: '#F8FAFC',
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: '#E2E8F0',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <PlatformLogo platformKey={p.key} size={32} />
                        <View>
                          <Text style={styles.ruleLabel}>{p.name}</Text>
                          <Text style={styles.ruleDesc}>
                            {p.category} · {p.mode}
                          </Text>
                        </View>
                      </View>
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F766E' }}>+ Connect</Text>
                    </Pressable>
                  ))
              )}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 16, paddingBottom: 110, gap: 14 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  title: { fontSize: 21, fontWeight: '800', color: COLORS.obsidian, letterSpacing: -0.5 },
  subtitle: { fontSize: 12, color: '#64748B', marginTop: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeLive: { backgroundColor: '#DCFCE7' },
  badgeOffline: { backgroundColor: '#FEF3C7' },
  badgeText: { fontSize: 11, fontWeight: '700', color: COLORS.obsidian },
  notice: { backgroundColor: '#EFF6FF', padding: 10, borderRadius: RADIUS.md },
  noticeText: { color: '#1D4ED8', fontSize: 12.5, fontWeight: '600' },
  card: {
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderRadius: 20,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderTopColor: '#FFFFFF',
    borderColor: COLORS.cardBorder,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 3,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.obsidian },
  cardSub: { fontSize: 12.5, color: '#64748B', marginTop: -6 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.obsidian,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  form: { gap: 10, paddingTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.obsidian,
    backgroundColor: '#F8FAFC',
  },
  twoCol: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  pillActive: { backgroundColor: COLORS.obsidian, borderColor: COLORS.obsidian },
  pillText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  pillTextActive: { color: '#FFFFFF' },
  saveBtn: {
    backgroundColor: '#0F766E',
    borderWidth: 1,
    borderTopColor: '#2DD4BF',
    borderColor: '#0D655E',
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.24,
    shadowRadius: 10,
    elevation: 3,
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  emptyText: { fontSize: 13, color: '#64748B' },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 15, fontWeight: '800', color: COLORS.obsidian },
  memberName: { fontSize: 14, fontWeight: '700', color: COLORS.obsidian },
  memberMeta: { fontSize: 12, color: '#64748B', marginTop: 1 },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  ruleLabel: { fontSize: 14, fontWeight: '700', color: COLORS.obsidian },
  ruleDesc: { fontSize: 12, color: '#64748B', marginTop: 2 },
});
