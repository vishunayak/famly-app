import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useApp } from '../../context/AppContext';
import { useFamlyV1 } from '../../context/FamlyV1Context';
import { MainTabParamList } from '../../types';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { Card } from '../../components/Card';
import { COLORS, RADIUS, SHADOWS } from '../../theme/colors';

export const HomeV1Screen: React.FC = () => {
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const { showToast } = useApp();
  const {
    childName,
    familyMembers,
    voiceNotes,
    simulateIncomingVoiceNote,
    parseVoiceNoteToCart,
    addMedToCart,
    cartBasket,
    orderHistory,
    medicines,
    rules,
  } = useFamlyV1();

  const activeCartItems = useMemo(
    () => cartBasket.filter((i) => i.status !== 'skipped'),
    [cartBasket]
  );

  const pendingNotes = useMemo(
    () => voiceNotes.filter((n) => !n.parsed),
    [voiceNotes]
  );
  const handledNotesCount = useMemo(
    () => voiceNotes.filter((n) => n.parsed).length,
    [voiceNotes]
  );
  const activeVoiceNote = pendingNotes[0] || null;
  const dueRefills = useMemo(
    () => medicines.filter((m) => m.refillInDays <= 7),
    [medicines]
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [apiNotifs, setApiNotifs] = useState<
    Array<{
      id: string;
      type: string;
      priority: 'high' | 'normal';
      title: string;
      body: string;
      targetTab: 'CartTab' | 'HealthTab' | 'HomeTab';
      read: boolean;
    }>
  >([]);
  const [apiNotifLive, setApiNotifLive] = useState(false);

  const loadNotifications = () => {
    apiClient
      .listNotifications()
      .then((res) => {
        setApiNotifs(res.notifications);
        setApiNotifLive(true);
      })
      .catch(() => setApiNotifLive(false));
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const notifications = useMemo(() => {
    if (apiNotifLive) return apiNotifs;
    // Live derived fallback from pending messages + nearing-due refills
    const derived: typeof apiNotifs = [];
    dueRefills.forEach((m) => {
      derived.push({
        id: `local-refill-${m.id}`,
        type: 'refill.due_soon',
        priority: 'high',
        title: `Refill due in ${m.refillInDays} days: ${m.shortLabel}`,
        body: `${m.condition} — add to Cart soon.`,
        targetTab: 'HealthTab',
        read: false,
      });
    });
    pendingNotes.forEach((n) => {
      derived.push({
        id: `local-msg-${n.id}`,
        type: n.messageType === 'text' ? 'whatsapp.text_received' : 'whatsapp.voice_received',
        priority: 'normal',
        title:
          n.messageType === 'text'
            ? `New WhatsApp text from ${n.sender}`
            : `New voice note from ${n.sender} (${n.duration})`,
        body: `“${n.transcript}”`,
        targetTab: 'CartTab',
        read: false,
      });
    });
    return derived;
  }, [apiNotifLive, apiNotifs, dueRefills, pendingNotes]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const totalSec = useMemo(() => {
    if (!activeVoiceNote?.duration) return 14;
    const parts = activeVoiceNote.duration.split(':').map(Number);
    if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
      return Math.max(1, parts[0] * 60 + parts[1]);
    }
    return 14;
  }, [activeVoiceNote?.duration]);

  useEffect(() => {
    setIsPlaying(false);
    setElapsedSec(0);
  }, [activeVoiceNote?.id]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setElapsedSec((prev) => {
        if (prev + 1 >= totalSec) {
          setIsPlaying(false);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isPlaying, totalSec]);

  const formatSec = (s: number) => `0:${s < 10 ? `0${s}` : s}`;

  const activeRulesCount = useMemo(
    () => rules.filter((r) => r.enabled).length,
    [rules]
  );

  // 100% real savings computed strictly from persisted Firestore orders (zero hardcoded baselines!)
  const savingsMetrics = useMemo(() => {
    const now = new Date();
    const months: string[] = [];
    for (let i = 0; i < 3; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(d.toLocaleString('en-US', { month: 'short' }));
    }
    const totalsByMonth = months.map((m) =>
      orderHistory.filter((o) => o.monthKey === m).reduce((sum, o) => sum + o.saved, 0)
    );
    const tillDate = orderHistory.reduce((sum, o) => sum + o.saved, 0);
    const trailing3 = totalsByMonth.reduce((sum, v) => sum + v, 0);
    const momPct =
      totalsByMonth[1] > 0
        ? Math.round(((totalsByMonth[0] - totalsByMonth[1]) / totalsByMonth[1]) * 100)
        : 0;
    const maxMonth = Math.max(...totalsByMonth, 1);
    const shades = ['#0F766E', '#14B8A6', '#5EEAD4'];

    return {
      tillDate,
      trailing3,
      momPct,
      rows: months.map((label, idx) => ({
        label,
        value: totalsByMonth[idx],
        pct: totalsByMonth[idx] > 0 ? Math.max(8, Math.round((totalsByMonth[idx] / maxMonth) * 100)) : 0,
        color: shades[idx],
      })),
    };
  }, [orderHistory]);

  const handledTotal = orderHistory.length;

  return (
    <ScreenContainer>
      <Header
        title={`Hi${childName ? `, ${childName}` : ''}`}
        subtitle={new Date().toLocaleDateString('en-IN', {
          weekday: 'long',
          day: 'numeric',
          month: 'short',
        })}
        rightElement={
          <Pressable
            onPress={() => {
              loadNotifications();
              setNotifOpen(true);
            }}
            style={styles.bellBtn}
            hitSlop={8}
          >
            <Ionicons name="notifications-outline" size={20} color={COLORS.obsidian} />
            {unreadCount > 0 ? (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>{unreadCount}</Text>
              </View>
            ) : null}
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Coordinator Progress Hero */}
        <LinearGradient
          colors={['#0F172A', '#0F766E']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <Text style={styles.heroKicker}>TODAY&apos;S OVERVIEW</Text>
          <Text style={styles.heroTitle}>
            {pendingNotes.length > 0
              ? `${pendingNotes.length} pending request${pendingNotes.length === 1 ? '' : 's'}`
              : 'All caught up today'}
          </Text>
          <Text style={styles.heroSub}>
            {familyMembers.length} member{familyMembers.length === 1 ? '' : 's'}
            {activeRulesCount > 0 ? ` · ${activeRulesCount} preference${activeRulesCount === 1 ? '' : 's'} on` : ''}
          </Text>

          <View style={styles.heroStats}>
            <Pressable
              style={styles.statBox}
              onPress={() => navigation.navigate('CartTab', { initialTab: 'requests' })}
            >
              <Text style={styles.statVal}>{pendingNotes.length}</Text>
              <Text style={styles.statLabel}>Pending</Text>
            </Pressable>
            <Pressable
              style={styles.statBox}
              onPress={() => navigation.navigate('CartTab', { initialTab: 'history' })}
            >
              <Text style={styles.statVal}>{handledTotal}</Text>
              <Text style={styles.statLabel}>Orders Handled</Text>
            </Pressable>
            <Pressable
              style={styles.statBox}
              onPress={() => navigation.navigate('HealthTab')}
            >
              <Text style={styles.statVal}>{dueRefills.length}</Text>
              <Text style={styles.statLabel}>Refills Due</Text>
            </Pressable>
          </View>
        </LinearGradient>

        {/* Active Voice Note (Pending Only — Honest State!) */}
        {activeVoiceNote ? (
          <Card style={styles.card}>
            <View style={styles.cardTop}>
              <View style={styles.iconCircle}>
                <Ionicons
                  name={activeVoiceNote.messageType === 'text' ? 'chatbubble-ellipses' : 'mic'}
                  size={16}
                  color="#FFFFFF"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardKicker}>
                  {activeVoiceNote.messageType === 'text' ? 'ACTIVE WHATSAPP TEXT' : 'ACTIVE VOICE NOTE'}
                </Text>
                <Text style={styles.cardTitle}>
                  {activeVoiceNote.sender} ·{' '}
                  {activeVoiceNote.messageType === 'text' ? 'Text message' : activeVoiceNote.duration} ·{' '}
                  {activeVoiceNote.receivedAt}
                </Text>
              </View>
              <Pressable
                onPress={() => navigation.navigate('CartTab', { initialTab: 'requests' })}
                hitSlop={8}
              >
                <Text style={styles.viewAllLink}>View all ({pendingNotes.length})</Text>
              </Pressable>
            </View>
            <Text style={styles.quote}>“{activeVoiceNote.transcript}”</Text>

            {/* Interactive Voice Note Player (only shown for audio notes) */}
            {activeVoiceNote.messageType !== 'text' ? (
              <View style={styles.audioBar}>
                <Pressable
                  onPress={() => setIsPlaying((p) => !p)}
                  style={styles.playBtn}
                  hitSlop={6}
                >
                  <Ionicons name={isPlaying ? 'pause' : 'play'} size={14} color="#FFFFFF" />
                </Pressable>
                <View style={styles.audioTrack}>
                  <View
                    style={[
                      styles.audioFill,
                      { width: `${Math.min(100, Math.round((elapsedSec / totalSec) * 100))}%` },
                    ]}
                  />
                </View>
                <Text style={styles.audioTime}>
                  {isPlaying || elapsedSec > 0 ? formatSec(elapsedSec) : activeVoiceNote.duration}
                </Text>
              </View>
            ) : null}

            <View style={styles.chipRow}>
              {activeVoiceNote.items.map((item) => (
                <View key={item.id} style={styles.detectedChip}>
                  <Text style={styles.detectedChipText}>{item.spokenPhrase}</Text>
                </View>
              ))}
            </View>
            <Pressable
              onPress={() => {
                // Route straight into real catalog search + Famly Live Agent (zero fake prices!)
                navigation.navigate('CartTab', {
                  initialTab: 'active',
                  pendingTranscript: activeVoiceNote.transcript,
                  pendingNoteId: activeVoiceNote.id,
                  targetMember: activeVoiceNote.sender,
                  autoOpenCreateCart: true,
                });
              }}
              style={styles.ctaBtn}
            >
              <Text style={styles.ctaBtnText}>Build Smart List →</Text>
            </Pressable>
          </Card>
        ) : (
          <Card style={styles.card}>
            <View style={styles.cardTop}>
              <View style={[styles.iconCircle, { backgroundColor: '#10B981' }]}>
                <Ionicons name="checkmark" size={18} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardKicker}>VOICE NOTES</Text>
                <Text style={styles.cardTitle}>All voice notes handled</Text>
              </View>
              <Pressable
                onPress={() => {
                  const created = simulateIncomingVoiceNote();
                  showToast(`New voice note received from ${created.sender}`, 'info');
                }}
                style={styles.simPill}
              >
                <Text style={styles.simPillText}>+ Simulate Note</Text>
              </Pressable>
            </View>
          </Card>
        )}

        {/* Historical Savings Card (Single Source of Truth from orderHistory) */}
        <Card style={styles.card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <View>
              <Text style={styles.cardKicker}>TOTAL SAVINGS TILL DATE</Text>
              <Text style={styles.cardTitleLarge}>₹{savingsMetrics.tillDate.toLocaleString('en-IN')} saved</Text>
              <Text style={{ fontSize: 11.5, color: '#64748B', marginTop: 1 }}>
                Trailing 3 months: ₹{savingsMetrics.trailing3.toLocaleString('en-IN')}
              </Text>
            </View>
            <View style={styles.trendBadge}>
              <Text style={styles.trendBadgeText}>
                {orderHistory.length === 0
                  ? 'No orders yet'
                  : `${savingsMetrics.momPct >= 0 ? '↑' : '↓'} ${Math.abs(savingsMetrics.momPct)}% MoM`}
              </Text>
            </View>
          </View>
          <View style={{ gap: 10, marginTop: 6 }}>
            {savingsMetrics.rows.map((row) => (
              <View key={row.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ width: 32, fontSize: 12.5, fontWeight: '700', color: '#475569' }}>{row.label}</Text>
                <View style={styles.barTrack}>
                  <View style={{ width: `${row.pct}%`, height: '100%', borderRadius: 999, backgroundColor: row.color }} />
                </View>
                <Text style={{ width: 56, textAlign: 'right', fontSize: 12.5, fontWeight: '800', color: COLORS.obsidian }}>
                  ₹{row.value.toLocaleString('en-IN')}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        {/* Refills Due Soon (Actionable — replaces redundant bottom-tab Quick Actions) */}
        {dueRefills.length > 0 ? (
          <Card style={styles.card}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardKicker}>REFILLS DUE SOON</Text>
                <Text style={styles.cardTitle}>Upcoming medication refills</Text>
              </View>
              <Pressable
                onPress={() =>
                  navigation.navigate('HealthTab', {
                    openRxId: dueRefills[0]?.sourceRxId,
                  })
                }
                hitSlop={8}
              >
                <Text style={styles.viewAllLink}>View Rx →</Text>
              </Pressable>
            </View>
            {dueRefills.map((med) => {
              const alreadyInCart = activeCartItems.some((i) => i.linkedHealthMedId === med.id);
              return (
                <View key={med.id} style={styles.refillRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.refillName}>{med.shortLabel}</Text>
                    <Text style={styles.refillMeta}>
                      Due in {med.refillInDays} days · {med.condition}
                    </Text>
                  </View>
                  {alreadyInCart ? (
                    <Pressable
                      onPress={() => navigation.navigate('CartTab', { initialTab: 'active' })}
                      style={styles.inCartPill}
                    >
                      <Text style={styles.inCartPillText}>In Cart ✓</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() => {
                        addMedToCart(med.id);
                        showToast(`Added ${med.shortLabel} to Active Cart`, 'success');
                      }}
                      style={styles.refillAddBtn}
                    >
                      <Text style={styles.refillAddBtnText}>+ Add</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </Card>
        ) : null}
      </ScrollView>

      {/* Coordinator Notifications Sheet */}
      <Modal
        visible={notifOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setNotifOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Alerts ({unreadCount})</Text>
                <Text style={{ fontSize: 11.5, color: '#64748B' }}>
                  {apiNotifLive ? 'Live from notification-service' : 'Synced from local activity'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {unreadCount > 0 && apiNotifLive ? (
                  <Pressable
                    onPress={() => {
                      apiClient
                        .markAllNotificationsRead()
                        .then(() => loadNotifications())
                        .catch(() => undefined);
                    }}
                  >
                    <Text style={styles.viewAllLink}>Mark all read</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => setNotifOpen(false)}>
                  <Ionicons name="close-circle" size={26} color="#94A3B8" />
                </Pressable>
              </View>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {notifications.length === 0 ? (
                <Text style={{ fontSize: 13, color: '#64748B', paddingVertical: 16 }}>
                  No alerts right now. You&apos;re all caught up!
                </Text>
              ) : (
                notifications.map((n) => (
                  <Pressable
                    key={n.id}
                    onPress={() => {
                      if (apiNotifLive && !n.read) {
                        apiClient
                          .markNotificationRead(n.id)
                          .then(() => loadNotifications())
                          .catch(() => undefined);
                      }
                      setNotifOpen(false);
                      if (n.targetTab === 'CartTab') {
                        navigation.navigate('CartTab', { initialTab: 'requests' });
                      } else if (n.targetTab === 'HealthTab') {
                        navigation.navigate('HealthTab', {
                          openRxId: dueRefills[0]?.sourceRxId,
                        });
                      }
                    }}
                    style={[styles.notifRow, !n.read && styles.notifRowUnread]}
                  >
                    <View
                      style={[
                        styles.notifIcon,
                        {
                          backgroundColor: n.type.startsWith('refill.')
                            ? '#FFE4E6'
                            : n.type === 'whatsapp.text_received'
                            ? '#DBEAFE'
                            : '#CCFBF1',
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          n.type.startsWith('refill.')
                            ? 'medkit'
                            : n.type === 'whatsapp.text_received'
                            ? 'chatbubble-ellipses'
                            : 'mic'
                        }
                        size={15}
                        color={
                          n.type.startsWith('refill.')
                            ? '#E11D48'
                            : n.type === 'whatsapp.text_received'
                            ? '#1D4ED8'
                            : '#0F766E'
                        }
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.notifTitle}>{n.title}</Text>
                      <Text style={styles.notifBody} numberOfLines={2}>
                        {n.body}
                      </Text>
                    </View>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 110, gap: 14 },
  hero: { borderRadius: 20, padding: 18 },
  heroKicker: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  heroTitle: { color: '#FFFFFF', fontSize: 24, fontWeight: '800', marginTop: 4 },
  heroSub: { color: '#CCFBF1', fontSize: 12.5, marginTop: 2 },
  heroStats: { flexDirection: 'row', gap: 10, marginTop: 14 },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  statVal: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  statLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 11, marginTop: 2 },
  card: { borderRadius: RADIUS.lg, padding: 16, gap: 10, ...SHADOWS.card },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0F766E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardKicker: { fontSize: 10.5, fontWeight: '700', color: '#64748B', letterSpacing: 0.4 },
  cardTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.obsidian },
  cardTitleLarge: { fontSize: 20, fontWeight: '800', color: COLORS.obsidian, marginTop: 2 },
  viewAllLink: { fontSize: 12, fontWeight: '700', color: '#0F766E' },
  quote: { fontSize: 13.5, color: '#334155', lineHeight: 20 },
  audioBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F0FDFA',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  playBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#0F766E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioTrack: {
    flex: 1,
    height: 5,
    borderRadius: 999,
    backgroundColor: '#CCFBF1',
    overflow: 'hidden',
  },
  audioFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#0F766E',
  },
  audioTime: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0F766E',
    minWidth: 32,
    textAlign: 'right',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  detectedChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  detectedChipText: { fontSize: 11.5, fontWeight: '600', color: '#334155' },
  ctaBtn: {
    backgroundColor: '#0F766E',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  ctaBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  simPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  simPillText: { fontSize: 11.5, fontWeight: '700', color: COLORS.obsidian },
  trendBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#ECFDF5' },
  trendBadgeText: { fontSize: 11.5, fontWeight: '800', color: '#047857' },
  barTrack: { flex: 1, height: 10, borderRadius: 999, backgroundColor: '#F1F5F9', overflow: 'hidden' },
  refillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 10,
  },
  refillName: { fontSize: 13.5, fontWeight: '700', color: COLORS.obsidian },
  refillMeta: { fontSize: 12, color: '#64748B', marginTop: 1 },
  refillAddBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#0F766E',
  },
  refillAddBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  inCartPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#ECFDF5',
  },
  inCartPillText: { fontSize: 11.5, fontWeight: '700', color: '#047857' },
  bellBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#E11D48',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  bellBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '72%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.obsidian },
  notifRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  notifRowUnread: { backgroundColor: '#F8FAFC' },
  notifIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  notifTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.obsidian },
  notifBody: { fontSize: 12, color: '#64748B', marginTop: 1 },
});
