import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { apiClient } from '../../services/apiClient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useApp } from '../../context/AppContext';
import { isCartItemOwnedBy, useFamlyV1 } from '../../context/FamlyV1Context';
import { MainTabParamList } from '../../types';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { AttributionChip, resolveAttributionTone } from '../../components/AttributionChip';
import { COLORS, RADIUS, SHADOWS } from '../../theme/colors';

export const HomeV1Screen: React.FC = () => {
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const { showToast } = useApp();
  const {
    childName,
    familyMembers,
    coordinators,
    activeCoordinator,
    voiceNotes,
    simulateIncomingVoiceNote,
    addMedToCart,
    cartBasket,
    orderHistory,
    medicines,
    bills,
  } = useFamlyV1();

  const activeCartItems = useMemo(
    () => cartBasket.filter((i) => i.status !== 'skipped' && isCartItemOwnedBy(i, activeCoordinator)),
    [cartBasket, activeCoordinator]
  );

  const pendingNotes = useMemo(
    () => voiceNotes.filter((n) => !n.parsed),
    [voiceNotes]
  );
  const handledNotesCount = useMemo(
    () => voiceNotes.filter((n) => n.parsed).length,
    [voiceNotes]
  );
  const isNoteClaimedByOther = (note: (typeof voiceNotes)[number] | null) => {
    if (!note?.handledBy?.trim()) return false;
    if (note.claimedByCoordinatorId && activeCoordinator?.id) {
      return note.claimedByCoordinatorId !== activeCoordinator.id;
    }
    return note.handledBy.trim().toLowerCase() !== (activeCoordinator?.name || childName || '').trim().toLowerCase();
  };
  const activeVoiceNote =
    pendingNotes.find((n) => !isNoteClaimedByOther(n)) || pendingNotes[0] || null;
  const activeNoteClaimedByOther = isNoteClaimedByOther(activeVoiceNote);
  const teamActivityNotes = useMemo(
    () =>
      voiceNotes
        .filter((n) => (n.parsed || Boolean(n.handledBy?.trim())) && n.id !== activeVoiceNote?.id)
        .slice(0, 3),
    [voiceNotes, activeVoiceNote?.id]
  );
  const dueRefills = useMemo(
    () => medicines.filter((m) => m.refillInDays <= 7),
    [medicines]
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const upcomingBills = useMemo(() => bills.filter((b) => b.status === 'upcoming'), [bills]);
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
  const progressPct = Math.min(100, Math.round((elapsedSec / Math.max(1, totalSec)) * 100));
  const memberNameById = (id: string) =>
    familyMembers.find((m) => m.id === id)?.callName || 'Family';

  return (
    <ScreenContainer>
      <Header
        showBrand
        title={`Hi${childName ? `, ${childName}` : ''}`}
        subtitle={new Date().toLocaleDateString('en-IN', {
          weekday: 'short',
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
            <Ionicons name="notifications-outline" size={19} color={COLORS.obsidian} />
            {unreadCount > 0 ? <View style={styles.bellDot} /> : null}
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* 1. Quiet 3-Column Summary Row */}
        <View style={styles.summaryRow}>
          <Pressable
            onPress={() => navigation.navigate('CartTab', { initialTab: 'requests' })}
            style={({ pressed }) => [styles.summaryTile, pressed && { opacity: 0.78 }]}
          >
            <Text style={[styles.summaryNum, { color: '#0F766E' }]}>{pendingNotes.length}</Text>
            <Text style={styles.summaryLbl}>Requests</Text>
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate('HealthTab')}
            style={({ pressed }) => [styles.summaryTile, pressed && { opacity: 0.78 }]}
          >
            <Text style={[styles.summaryNum, { color: '#D97706' }]}>{dueRefills.length}</Text>
            <Text style={styles.summaryLbl}>Refills due</Text>
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate('CartTab', { initialTab: 'history' })}
            style={({ pressed }) => [styles.summaryTile, pressed && { opacity: 0.78 }]}
          >
            <Text style={[styles.summaryNum, { color: '#475569' }]}>{handledTotal}</Text>
            <Text style={styles.summaryLbl}>Orders placed</Text>
          </Pressable>
        </View>

        {/* 2. Primary WhatsApp Focus Card */}
        {activeVoiceNote ? (
          <View
            style={[
              styles.focusCard,
              activeNoteClaimedByOther && {
                borderColor: '#93C5FD',
                backgroundColor: '#F8FBFF',
              },
            ]}
          >
            <View style={styles.focusHeaderRow}>
              <Text style={styles.focusKicker} numberOfLines={1}>
                NEW FROM {activeVoiceNote.sender.toUpperCase()} ·{' '}
                {activeVoiceNote.messageType === 'text' ? 'WHATSAPP TEXT' : 'WHATSAPP VOICE'}
              </Text>
              {pendingNotes.length > 1 ? (
                <Pressable
                  onPress={() => navigation.navigate('CartTab', { initialTab: 'requests' })}
                  hitSlop={8}
                >
                  <Text style={styles.viewAllLink}>See all ({pendingNotes.length})</Text>
                </Pressable>
              ) : null}
            </View>

            {activeVoiceNote.handledBy ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <AttributionChip
                  compact
                  name={activeVoiceNote.handledBy}
                  suffix={activeNoteClaimedByOther ? 'is already handling' : 'is handling'}
                  tone={resolveAttributionTone(
                    coordinators,
                    activeVoiceNote.handledBy,
                    activeVoiceNote.claimedByCoordinatorId
                  )}
                />
                {activeNoteClaimedByOther ? (
                  <Text style={{ fontSize: 11, fontWeight: '600', color: '#0369A1' }}>
                    No need to pick this up
                  </Text>
                ) : null}
              </View>
            ) : null}

            <Text style={styles.focusQuote}>“{activeVoiceNote.transcript}”</Text>

            {activeVoiceNote.messageType !== 'text' ? (
              <View style={styles.cleanAudioRow}>
                <Pressable
                  onPress={() => setIsPlaying((p) => !p)}
                  style={({ pressed }) => [styles.cleanPlayBtn, pressed && { opacity: 0.85 }]}
                  hitSlop={8}
                >
                  <Ionicons
                    name={isPlaying ? 'pause' : 'play'}
                    size={14}
                    color="#FFFFFF"
                    style={isPlaying ? undefined : { marginLeft: 2 }}
                  />
                </Pressable>
                <View style={styles.cleanTrack}>
                  <View style={[styles.cleanTrackFill, { width: `${progressPct}%` }]} />
                </View>
                <Text style={styles.cleanTime}>
                  {isPlaying || elapsedSec > 0 ? formatSec(elapsedSec) : activeVoiceNote.duration}
                </Text>
              </View>
            ) : null}

            <Pressable
              onPress={() => {
                navigation.navigate('CartTab', {
                  initialTab: 'active',
                  pendingTranscript: activeVoiceNote.transcript,
                  pendingNoteId: activeVoiceNote.id,
                  targetMember: activeVoiceNote.sender,
                  autoOpenCreateCart: true,
                });
              }}
              style={({ pressed }) => [
                styles.primaryBtn,
                activeNoteClaimedByOther && {
                  backgroundColor: '#FFFFFF',
                  borderWidth: 1,
                  borderColor: '#93C5FD',
                },
                pressed && { opacity: 0.9 },
              ]}
            >
              <Text
                style={[
                  styles.primaryBtnText,
                  activeNoteClaimedByOther && { color: '#0369A1' },
                ]}
              >
                {activeNoteClaimedByOther
                  ? `Open (${activeVoiceNote.handledBy} is handling)`
                  : 'Build Smart List'}
              </Text>
              <Ionicons
                name="arrow-forward"
                size={16}
                color={activeNoteClaimedByOther ? '#0369A1' : '#FFFFFF'}
              />
            </Pressable>
          </View>
        ) : (
          <View style={styles.calmCard}>
            <View style={styles.cardTop}>
              <View style={styles.doneCircle}>
                <Ionicons name="checkmark" size={17} color="#0F766E" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardKicker}>WHATSAPP REQUESTS</Text>
                <Text style={styles.cardTitle}>
                  {handledNotesCount > 0 ? 'All caught up today' : 'No pending requests'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  const created = simulateIncomingVoiceNote();
                  showToast(`New voice note received from ${created.sender}`, 'info');
                }}
                style={styles.simPill}
              >
                <Text style={styles.simPillText}>+ Test Note</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* 2b. Recently Handled / Being Handled by Family Coordinators */}
        {teamActivityNotes.length > 0 ? (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeadRow}>
              <Text style={styles.sectionHeading}>RECENT REQUESTS</Text>
              <Pressable
                onPress={() => navigation.navigate('CartTab', { initialTab: 'requests' })}
                hitSlop={8}
              >
                <Text style={styles.viewAllLink}>View all</Text>
              </Pressable>
            </View>
            <View style={styles.groupedListCard}>
              {teamActivityNotes.map((note, idx) => {
                const isLast = idx === teamActivityNotes.length - 1;
                const handler = note.handledBy?.trim() || '';
                const tone = handler
                  ? resolveAttributionTone(coordinators, handler, note.claimedByCoordinatorId)
                  : 'neutral';
                return (
                  <Pressable
                    key={note.id}
                    onPress={() => navigation.navigate('CartTab', { initialTab: 'requests' })}
                    style={({ pressed }) => [
                      styles.refillRow,
                      isLast && { borderBottomWidth: 0 },
                      pressed && { backgroundColor: '#F8FAFC' },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 4, paddingRight: 8 }}>
                      <Text style={styles.refillName} numberOfLines={1}>
                        {note.sender} · {note.receivedAt}
                      </Text>
                      <Text style={styles.refillMeta} numberOfLines={1}>
                        “{note.transcript}”
                      </Text>
                    </View>
                    {handler ? (
                      <AttributionChip
                        compact
                        prefix={note.parsed ? 'Handled by' : undefined}
                        suffix={note.parsed ? undefined : 'handling'}
                        name={handler}
                        tone={tone}
                      />
                    ) : (
                      <View style={styles.inCartPill}>
                        <Text style={styles.inCartPillText}>Done ✓</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* 3. Refills Due Soon (Grouped Clean White List Card) */}
        {dueRefills.length > 0 ? (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeadRow}>
              <Text style={styles.sectionHeading}>REFILLS DUE SOON</Text>
              <Pressable
                onPress={() =>
                  navigation.navigate('HealthTab', {
                    openRxId: dueRefills[0]?.sourceRxId,
                  })
                }
                hitSlop={8}
              >
                <Text style={styles.viewAllLink}>View Rx</Text>
              </Pressable>
            </View>

            <View style={styles.groupedListCard}>
              {dueRefills.map((med, idx) => {
                const alreadyInCart = activeCartItems.some((i) => i.linkedHealthMedId === med.id);
                const isLast = idx === dueRefills.length - 1;
                return (
                  <View
                    key={med.id}
                    style={[styles.refillRow, isLast && { borderBottomWidth: 0 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.refillName}>{med.shortLabel}</Text>
                      <Text style={styles.refillMeta}>
                        {memberNameById(med.memberId)} · {med.refillInDays} days left
                      </Text>
                    </View>
                    {alreadyInCart ? (
                      <Pressable
                        onPress={() => navigation.navigate('CartTab', { initialTab: 'active' })}
                        style={styles.inCartPill}
                      >
                        <Text style={styles.inCartPillText}>In Cart</Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        onPress={() => {
                          addMedToCart(med.id);
                          showToast(`Added ${med.shortLabel} to Active Cart`, 'success');
                        }}
                        style={({ pressed }) => [styles.softAddBtn, pressed && { opacity: 0.78 }]}
                      >
                        <Text style={styles.softAddBtnText}>+ Add</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* 3b. Bills & Bookings (Electricity, LPG Gas, Broadband — Zero In-App Payments) */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeadRow}>
            <Text style={styles.sectionHeading}>BILLS &amp; BOOKINGS</Text>
            <Pressable
              onPress={() =>
                navigation.navigate(
                  'BillsTab',
                  upcomingBills.length > 0 ? { initialTab: 'upcoming' } : { openScan: true }
                )
              }
              hitSlop={8}
            >
              <Text style={styles.viewAllLink}>
                {upcomingBills.length > 0 ? `Manage (${upcomingBills.length})` : 'Open Bills'}
              </Text>
            </Pressable>
          </View>
          <View style={styles.groupedListCard}>
            {upcomingBills.length === 0 ? (
              <View style={{ padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.refillName}>Electricity, LPG Gas &amp; WiFi</Text>
                  <Text style={styles.refillMeta}>
                    Save utility IDs once or scan an SMS/photo — pay via your own UPI app.
                  </Text>
                </View>
                <Pressable
                  onPress={() => navigation.navigate('BillsTab', { openScan: true })}
                  style={styles.softAddBtn}
                >
                  <Text style={styles.softAddBtnText}>+ Bill</Text>
                </Pressable>
              </View>
            ) : (
              upcomingBills.slice(0, 3).map((bill, idx) => {
                const isLast = idx === Math.min(upcomingBills.length, 3) - 1;
                return (
                  <Pressable
                    key={bill.id}
                    onPress={() => navigation.navigate('BillsTab', { initialTab: 'upcoming' })}
                    style={[styles.refillRow, isLast && { borderBottomWidth: 0 }]}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={styles.refillName} numberOfLines={1}>
                        {bill.title}
                        {bill.currentAmountInr ? ` · ₹${bill.currentAmountInr}` : ''}
                      </Text>
                      <Text style={styles.refillMeta} numberOfLines={1}>
                        {memberNameById(bill.memberId || '')}
                        {bill.dueDate ? ` · Due ${bill.dueDate}` : ''}
                      </Text>
                    </View>
                    {bill.claimedByName ? (
                      <AttributionChip
                        compact
                        name={bill.claimedByName}
                        suffix="handling"
                        tone={resolveAttributionTone(
                          coordinators,
                          bill.claimedByName,
                          bill.claimedByCoordinatorId
                        )}
                      />
                    ) : (
                      <View style={styles.inCartPill}>
                        <Text style={styles.inCartPillText}>Open</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })
            )}
          </View>
        </View>

        {/* 4. Quiet Savings Section (Real Orders Only) */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionHeading}>SAVINGS</Text>
          <View style={styles.groupedListCard}>
            <View style={{ padding: 16, gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.cardTitleLarge}>
                  ₹{savingsMetrics.tillDate.toLocaleString('en-IN')}
                  <Text style={{ fontSize: 13.5, fontWeight: '600', color: '#64748B' }}> saved</Text>
                </Text>
                <View style={styles.trendBadge}>
                  <Text style={styles.trendBadgeText}>
                    {orderHistory.length === 0
                      ? 'Starts on order 1'
                      : `${savingsMetrics.momPct >= 0 ? '↑' : '↓'} ${Math.abs(savingsMetrics.momPct)}% MoM`}
                  </Text>
                </View>
              </View>
              {orderHistory.length > 0 ? (
                <View style={{ gap: 9 }}>
                  {savingsMetrics.rows.map((row) => (
                    <View key={row.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text style={{ width: 32, fontSize: 12, fontWeight: '700', color: '#64748B' }}>{row.label}</Text>
                      <View style={styles.barTrack}>
                        <View style={{ width: `${row.pct}%`, height: '100%', borderRadius: 999, backgroundColor: row.color }} />
                      </View>
                      <Text style={{ width: 54, textAlign: 'right', fontSize: 12.5, fontWeight: '700', color: COLORS.obsidian }}>
                        ₹{row.value.toLocaleString('en-IN')}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={{ fontSize: 12.5, color: '#64748B', lineHeight: 18 }}>
                  Savings are calculated automatically once you complete your first live-verified order.
                </Text>
              )}
            </View>
          </View>
        </View>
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
  scroll: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 112, gap: 18 },
  summaryRow: { flexDirection: 'row', gap: 10 },
  summaryTile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5ECE9',
    gap: 2,
  },
  summaryNum: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  summaryLbl: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  focusCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    gap: 14,
    borderWidth: 1,
    borderColor: '#E5ECE9',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
    elevation: 2,
  },
  focusHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  focusKicker: { flex: 1, fontSize: 10.5, fontWeight: '700', color: '#64748B', letterSpacing: 0.6 },
  focusQuote: { fontSize: 15, fontWeight: '500', color: '#1E293B', lineHeight: 22 },
  cleanAudioRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cleanPlayBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0F766E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cleanTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  cleanTrackFill: { height: '100%', borderRadius: 2, backgroundColor: '#0F766E' },
  cleanTime: { fontSize: 12.5, fontWeight: '600', color: '#64748B', minWidth: 34, textAlign: 'right' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0F766E',
    borderRadius: 13,
    paddingVertical: 14,
  },
  primaryBtnText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },
  calmCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5ECE9',
  },
  doneCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBlock: { gap: 9 },
  sectionHeadRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 },
  sectionHeading: { fontSize: 11, fontWeight: '700', color: '#64748B', letterSpacing: 0.7 },
  groupedListCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5ECE9',
    overflow: 'hidden',
  },
  softAddBtn: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  softAddBtnText: { fontSize: 12.5, fontWeight: '700', color: '#0F766E' },
  bellDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#E11D48',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  detectedChipText: { fontSize: 11.5, fontWeight: '700', color: '#334155' },
  ctaBtn: {
    flexDirection: 'row',
    gap: 7,
    backgroundColor: '#0F766E',
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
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
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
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
