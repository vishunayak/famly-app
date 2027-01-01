import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { apiClient } from '../../services/apiClient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useApp } from '../../context/AppContext';
import { isCartItemOwnedBy, useHousehold } from '../../context/HouseholdContext';
import { MainTabParamList } from '../../types';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { ScreenHero } from '../../components/ui/ScreenHero';
import { AttributionChip, resolveAttributionTone } from '../../components/AttributionChip';
import { NestSnapshotModal } from '../../components/NestSnapshotModal';
import { COLORS, GRADIENTS, RADIUS, SHADOWS } from '../../theme/colors';

export const HomeV1Screen: React.FC = () => {
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const { showToast } = useApp();
  const {
    childName,
    familyMembers,
    coordinators,
    activeCoordinator,
    voiceNotes,
    syncVoiceNotesFromBackend,
    addMedToCart,
    cartBasket,
    orderHistory,
    medicines,
    bills,
  } = useHousehold();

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
    () =>
      [...medicines]
        .filter((m) => m.refillInDays <= 7)
        .sort((a, b) => a.refillInDays - b.refillInDays),
    [medicines]
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [nestBoardOpen, setNestBoardOpen] = useState(false);
  const upcomingBills = useMemo(() => {
    const parseDueScore = (raw?: string): number => {
      if (!raw) return Number.MAX_SAFE_INTEGER;
      const m = raw.trim().match(/^(\d{1,2})\s+([A-Za-z]{3})/);
      if (!m) return Number.MAX_SAFE_INTEGER;
      const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
      const monIdx = months.indexOf(m[2].toLowerCase());
      if (monIdx < 0) return Number.MAX_SAFE_INTEGER;
      return monIdx * 32 + Number(m[1]);
    };
    return [...bills]
      .filter((b) => b.status === 'upcoming')
      .sort((a, b) => parseDueScore(a.dueDate) - parseDueScore(b.dueDate));
  }, [bills]);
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

  const waveBars = [6, 10, 15, 9, 18, 13, 21, 16, 11, 20, 14, 17, 9, 12, 19, 13, 8, 14, 10, 7, 11, 6];
  const activeWaveCount = Math.round((progressPct / 100) * waveBars.length);

  type UpNextItem =
    | { kind: 'refill'; key: string; med: (typeof dueRefills)[number] }
    | { kind: 'bill'; key: string; bill: (typeof upcomingBills)[number] }
    | { kind: 'team'; key: string; note: (typeof teamActivityNotes)[number] };

  const upNextItems: UpNextItem[] = [
    ...dueRefills.slice(0, 2).map((med) => ({ kind: 'refill' as const, key: `refill-${med.id}`, med })),
    ...upcomingBills.slice(0, 2).map((bill) => ({ kind: 'bill' as const, key: `bill-${bill.id}`, bill })),
    ...teamActivityNotes.slice(0, 2).map((note) => ({ kind: 'team' as const, key: `team-${note.id}`, note })),
  ];

  const handleUpNextSeeAll = () => {
    if (dueRefills.length > 0) {
      navigation.navigate('HealthTab', { openRxId: dueRefills[0]?.sourceRxId });
    } else if (upcomingBills.length > 0) {
      navigation.navigate('BillsTab', { initialTab: 'upcoming' });
    } else {
      navigation.navigate('CartTab', { initialTab: 'requests' });
    }
  };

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
            <Ionicons name="notifications-outline" size={19} color="#0F172A" />
            {unreadCount > 0 ? <View style={styles.bellDot} /> : null}
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* 1. Borderless Airy Editorial Summary */}
        <ScreenHero
          kicker="TODAY AT A GLANCE"
          title={
            pendingNotes.length + dueRefills.length + upcomingBills.length === 0
              ? 'All clear'
              : `${pendingNotes.length + dueRefills.length + upcomingBills.length} to check`
          }
          stats={[
            {
              label: pendingNotes.length === 1 ? 'Request' : 'Requests',
              value: pendingNotes.length,
              tone: pendingNotes.length > 0 ? 'teal' : 'default',
              onPress: () => navigation.navigate('CartTab', { initialTab: 'requests' }),
            },
            {
              label: dueRefills.length === 1 ? 'Refill' : 'Refills',
              value: dueRefills.length,
              tone: dueRefills.length > 0 ? 'amber' : 'default',
              onPress: () => navigation.navigate('HealthTab'),
            },
            {
              label: upcomingBills.length === 1 ? 'Bill due' : 'Bills due',
              value: upcomingBills.length,
              onPress: () =>
                navigation.navigate(
                  'BillsTab',
                  upcomingBills.length > 0 ? { initialTab: 'upcoming' } : undefined
                ),
            },
          ]}
        />

        {/* 2. Glossy Frosted-Mint WhatsApp Voice Note Card */}
        {activeVoiceNote ? (
          <LinearGradient
            colors={
              activeNoteClaimedByOther
                ? ['#F0F9FF', '#FFFFFF']
                : ['#EFFBF6', '#FFFFFF']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.focusCard,
              activeNoteClaimedByOther && {
                borderColor: '#BAE6FD',
              },
            ]}
          >
            <View style={styles.focusHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <View style={styles.waBadgeCircle}>
                  <Ionicons name="logo-whatsapp" size={13} color="#16A34A" />
                </View>
                <Text style={styles.focusKicker} numberOfLines={2}>
                  {activeVoiceNote.sender.toUpperCase()}&apos;S{' '}
                  {activeVoiceNote.messageType === 'text' ? 'MESSAGE' : 'VOICE NOTE'}
                  {activeVoiceNote.messageType !== 'text' && activeVoiceNote.duration
                    ? ` · ${activeVoiceNote.duration}`
                    : ''}
                </Text>
              </View>
              {pendingNotes.length > 1 ? (
                <Pressable
                  onPress={() => navigation.navigate('CartTab', { initialTab: 'requests' })}
                  hitSlop={8}
                >
                  <Text style={styles.focusSeeAllLink}>See all ({pendingNotes.length})</Text>
                </Pressable>
              ) : (
                <View style={styles.noAppPill}>
                  <Text style={styles.noAppPillText}>NO APP NEEDED</Text>
                </View>
              )}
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

            {activeVoiceNote.messageType !== 'text' ? (
              <View style={styles.cleanAudioRow}>
                <Pressable
                  onPress={() => setIsPlaying((p) => !p)}
                  style={({ pressed }) => [styles.cleanPlayBtn, pressed && { opacity: 0.85 }]}
                  hitSlop={8}
                >
                  <Ionicons
                    name={isPlaying ? 'pause' : 'play'}
                    size={15}
                    color="#FFFFFF"
                    style={isPlaying ? undefined : { marginLeft: 2 }}
                  />
                </Pressable>
                <View style={styles.waveRow}>
                  {waveBars.map((h, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.waveBar,
                        {
                          height: h,
                          backgroundColor:
                            idx < activeWaveCount || (isPlaying && idx === activeWaveCount)
                              ? '#0F766E'
                              : '#CBD5E1',
                        },
                      ]}
                    />
                  ))}
                </View>
                <Text style={styles.cleanTime}>
                  {isPlaying || elapsedSec > 0 ? formatSec(elapsedSec) : activeVoiceNote.duration}
                </Text>
              </View>
            ) : null}

            <Text style={styles.focusQuote}>“{activeVoiceNote.transcript}”</Text>

            {/* Colored extracted-category preview tags (derived live from note items) */}
            {(() => {
              const tags: Array<{ label: string; bg: string; color: string }> = [];
              const hasFresh = activeVoiceNote.items.some((it) =>
                /vegetable|fruit|fresh|palak|spinach|tomato|milk|curd/i.test(
                  `${it.category} ${it.baseName} ${it.spokenPhrase}`
                )
              );
              const hasGrocery = activeVoiceNote.items.some(
                (it) => it.category !== 'Medicine' && !it.linkedHealthMedId
              );
              const hasRefill = activeVoiceNote.items.some(
                (it) => it.category === 'Medicine' || Boolean(it.linkedHealthMedId)
              );
              if (hasFresh) tags.push({ label: 'FRESH', bg: '#E6F9F2', color: '#047857' });
              if (hasGrocery) tags.push({ label: 'GROCERY', bg: '#EBF6FE', color: '#0369A1' });
              if (hasRefill) tags.push({ label: 'REFILL', bg: '#FEF6E4', color: '#B45309' });
              if (tags.length === 0) return null;
              return (
                <View style={styles.tagPillRow}>
                  {tags.map((tg) => (
                    <View key={tg.label} style={[styles.itemTagPill, { backgroundColor: tg.bg }]}>
                      <Text style={[styles.itemTagText, { color: tg.color }]}>{tg.label}</Text>
                    </View>
                  ))}
                </View>
              );
            })()}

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
                  backgroundColor: '#E0F2FE',
                  borderColor: '#BAE6FD',
                },
                pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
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
          </LinearGradient>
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
                  void syncVoiceNotesFromBackend().then((count) => {
                    showToast(
                      count > 0
                        ? `Synced ${count} family note${count === 1 ? '' : 's'} from backend`
                        : 'No new family notes on backend',
                      'info'
                    );
                  });
                }}
                style={styles.simPill}
              >
                <Text style={styles.simPillText}>Sync Notes</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* 3. Slim Live Sibling Sync + Care Board Strip */}
        {(() => {
          const otherCoord = coordinators.find((c) => c.id !== activeCoordinator.id);
          return (
            <View style={styles.siblingBar}>
              <View style={styles.siblingLeft}>
                <View style={[styles.siblingDot, { backgroundColor: otherCoord ? '#0284C7' : '#10B981' }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.siblingTitle} numberOfLines={2}>
                    {otherCoord
                      ? `${otherCoord.name} · Synced`
                      : 'Family Care Board'}
                  </Text>
                  <Text style={styles.siblingSub} numberOfLines={2}>
                    {otherCoord
                      ? 'Live updates · Zero duplicate orders'
                      : 'Share what’s low, due & arriving — no app needed'}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => setNestBoardOpen(true)}
                style={({ pressed }) => [styles.careBoardPill, pressed && { opacity: 0.78 }]}
                hitSlop={6}
              >
                <Ionicons name="share-social-outline" size={13} color="#0F766E" />
                <Text style={styles.careBoardPillText}>Care Board</Text>
              </Pressable>
            </View>
          );
        })()}

        {/* 4. Unified "UP NEXT" Card (Refills with countdown bar + Bills + Team Updates) */}
        <View style={styles.groupedListCard}>
          <View style={styles.upNextHeader}>
            <Text style={styles.sectionHeading}>UP NEXT</Text>
            <Pressable onPress={handleUpNextSeeAll} hitSlop={8}>
              <Text style={styles.viewAllLink}>See all</Text>
            </Pressable>
          </View>

          {upNextItems.length === 0 ? (
            <View style={[styles.upNextRow, { borderBottomWidth: 0 }]}>
              <View style={[styles.rowIconCircle, { backgroundColor: '#ECFDF5' }]}>
                <Ionicons name="checkmark-circle-outline" size={18} color="#059669" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.refillName}>All caught up</Text>
                <Text style={styles.refillMeta}>No refills or bills due right now</Text>
              </View>
              <Pressable
                onPress={() => navigation.navigate('BillsTab', { openScan: true })}
                style={({ pressed }) => [styles.softAddBtn, pressed && { opacity: 0.78 }]}
              >
                <Text style={styles.softAddBtnText}>+ Bill</Text>
              </Pressable>
            </View>
          ) : (
            upNextItems.map((item, idx) => {
              const isLast = idx === upNextItems.length - 1;

              if (item.kind === 'refill') {
                const { med } = item;
                const medLower = med.name.trim().toLowerCase();
                const alreadyInCart = activeCartItems.some(
                  (i) => i.linkedHealthMedId === med.id || i.name.trim().toLowerCase() === medLower
                );
                const urgent = med.refillInDays <= 4;
                const progressRatio = Math.max(12, Math.min(100, Math.round(((30 - Math.min(30, med.refillInDays)) / 30) * 100)));
                return (
                  <View key={item.key} style={[styles.upNextRow, isLast && { borderBottomWidth: 0 }]}>
                    <View style={[styles.rowIconCircle, { backgroundColor: urgent ? '#FEF3C7' : '#E6F7F4' }]}>
                      <Ionicons name="medkit-outline" size={17} color={urgent ? '#D97706' : '#0F766E'} />
                    </View>
                    <View style={{ flex: 1, paddingRight: 6, gap: 4 }}>
                      <Text style={styles.refillName} numberOfLines={2}>
                        {med.shortLabel}
                        <Text style={styles.refillDotMeta}>
                          {' · '}
                          {med.refillInDays} {med.refillInDays === 1 ? 'day' : 'days'} left
                        </Text>
                      </Text>
                      <View style={styles.refillProgressTrack}>
                        <View
                          style={[
                            styles.refillProgressFill,
                            {
                              width: `${progressRatio}%`,
                              backgroundColor: urgent ? '#F59E0B' : '#0D9488',
                            },
                          ]}
                        />
                      </View>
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
              }

              if (item.kind === 'bill') {
                const { bill } = item;
                const statusLabel = bill.claimedByName
                  ? `${bill.claimedByName} handling`
                  : 'Open';
                const billIcon: keyof typeof Ionicons.glyphMap =
                  bill.category === 'gas'
                    ? 'flame-outline'
                    : bill.category === 'broadband'
                    ? 'wifi-outline'
                    : bill.category === 'mobile'
                    ? 'call-outline'
                    : bill.category === 'electricity'
                    ? 'flash-outline'
                    : 'receipt-outline';
                const billIconBg =
                  bill.category === 'gas'
                    ? '#FFE4E6'
                    : bill.category === 'broadband'
                    ? '#E0F2FE'
                    : '#FEF3C7';
                const billIconColor =
                  bill.category === 'gas'
                    ? '#E11D48'
                    : bill.category === 'broadband'
                    ? '#0284C7'
                    : '#D97706';
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => navigation.navigate('BillsTab', { initialTab: 'upcoming' })}
                    style={({ pressed }) => [
                      styles.upNextRow,
                      isLast && { borderBottomWidth: 0 },
                      pressed && { backgroundColor: '#F3F8F6' },
                    ]}
                  >
                    <View style={[styles.rowIconCircle, { backgroundColor: billIconBg }]}>
                      <Ionicons name={billIcon} size={17} color={billIconColor} />
                    </View>
                    <View style={{ flex: 1, paddingRight: 6 }}>
                      <Text style={styles.refillName} numberOfLines={2}>
                        {bill.title}
                        {bill.currentAmountInr ? ` · ₹${bill.currentAmountInr.toLocaleString('en-IN')}` : ''}
                      </Text>
                      <Text style={styles.refillMeta} numberOfLines={2}>
                        {bill.dueDate ? `Due ${bill.dueDate}` : memberNameById(bill.memberId || '')} · {statusLabel}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
                  </Pressable>
                );
              }

              const { note } = item;
              const handler = note.handledBy?.trim() || '';
              const titleText = handler
                ? `${handler} ${note.parsed ? 'handled' : 'handling'} ${note.sender}’s note`
                : `${note.sender}’s request completed`;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => navigation.navigate('CartTab', { initialTab: 'requests' })}
                  style={({ pressed }) => [
                    styles.upNextRow,
                    isLast && { borderBottomWidth: 0 },
                    pressed && { backgroundColor: '#F3F8F6' },
                  ]}
                >
                  <View style={[styles.rowIconCircle, { backgroundColor: '#E0F2FE' }]}>
                    <Ionicons name="notifications-outline" size={16} color="#0284C7" />
                  </View>
                  <View style={{ flex: 1, paddingRight: 6 }}>
                    <Text style={styles.refillName} numberOfLines={2}>
                      {titleText}
                    </Text>
                    <Text style={styles.refillMeta} numberOfLines={2}>
                      {note.receivedAt}
                    </Text>
                  </View>
                  <Ionicons
                    name={note.parsed ? 'checkmark' : 'chevron-forward'}
                    size={16}
                    color={note.parsed ? '#059669' : '#94A3B8'}
                  />
                </Pressable>
              );
            })
          )}
        </View>

        {/* 5. Quiet Savings Strip (Only shown once real orders exist) */}
        {orderHistory.length > 0 ? (
          <Pressable
            onPress={() => navigation.navigate('CartTab', { initialTab: 'history' })}
            style={({ pressed }) => [styles.savingsStrip, pressed && { opacity: 0.85 }]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <View style={[styles.rowIconCircle, { backgroundColor: '#ECFDF5', width: 32, height: 32 }]}>
                <Ionicons name="trending-down-outline" size={16} color="#047857" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.refillName}>
                  ₹{savingsMetrics.tillDate.toLocaleString('en-IN')} saved
                </Text>
                <Text style={styles.refillMeta}>
                  Across {handledTotal} past {handledTotal === 1 ? 'order' : 'orders'}
                </Text>
              </View>
            </View>
            <View style={styles.trendBadge}>
              <Text style={styles.trendBadgeText}>
                {`${savingsMetrics.momPct >= 0 ? '↑' : '↓'} ${Math.abs(savingsMetrics.momPct)}% MoM`}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={15} color="#94A3B8" />
          </Pressable>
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
      <NestSnapshotModal visible={nestBoardOpen} onClose={() => setNestBoardOpen(false)} />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 112, gap: 14 },
  statusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5ECE9',
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 10,
  },
  statusSegment: { paddingVertical: 2, paddingHorizontal: 2 },
  statusText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  statusCountTeal: { fontWeight: '800', color: '#0F766E' },
  statusCountAmber: { fontWeight: '800', color: '#D97706' },
  statusCountSlate: { fontWeight: '800', color: '#0F172A' },
  statusDot: { fontSize: 13, fontWeight: '800', color: '#94A3B8' },
  waveRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 26,
    paddingHorizontal: 2,
  },
  waveBar: {
    width: 3,
    borderRadius: 2,
  },
  upNextHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  upNextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF3F1',
    gap: 12,
  },
  rowIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boardCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 20,
    borderWidth: 1,
    borderTopColor: '#FFFFFF',
    borderColor: COLORS.cardBorder,
    paddingVertical: 14,
    paddingHorizontal: 15,
    gap: 12,
    ...SHADOWS.soft,
  },
  boardIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#EAF8F4',
    borderWidth: 1,
    borderColor: '#C5EAE0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  savingsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 18,
    borderWidth: 1,
    borderTopColor: '#FFFFFF',
    borderColor: COLORS.cardBorder,
    paddingVertical: 12,
    paddingHorizontal: 15,
    gap: 8,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 2,
  },
  summaryRow: { flexDirection: 'row', gap: 10 },
  summaryTile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    gap: 2,
  },
  summaryNum: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: '#0B1F1E' },
  summaryLbl: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  focusCard: {
    borderRadius: 24,
    padding: 18,
    gap: 12,
    borderWidth: 1.2,
    borderTopColor: 'rgba(255,255,255,0.98)',
    borderColor: 'rgba(15, 118, 110, 0.16)',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 5,
  },
  waBadgeCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  focusKicker: { flex: 1, fontSize: 10.5, fontWeight: '800', color: '#0F766E', letterSpacing: 0.7 },
  focusSeeAllLink: { fontSize: 12, fontWeight: '700', color: '#0F766E' },
  noAppPill: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderWidth: 1,
    borderColor: '#A7DFD7',
  },
  noAppPillText: { fontSize: 9.5, fontWeight: '800', color: '#0F766E', letterSpacing: 0.4 },
  focusQuote: { fontSize: 15.5, fontWeight: '600', fontStyle: 'italic', color: '#0F2524', lineHeight: 22 },
  tagPillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  itemTagPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.10)',
  },
  itemTagText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  cleanAudioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.12)',
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 9,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 1,
  },
  cleanPlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0F766E',
    borderWidth: 1,
    borderColor: '#0D655E',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 3,
  },
  cleanTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  cleanTrackFill: { height: '100%', borderRadius: 2, backgroundColor: '#0F766E' },
  cleanTime: { fontSize: 12, fontWeight: '700', color: '#0F766E', minWidth: 34, textAlign: 'right' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0F766E',
    borderWidth: 1,
    borderTopColor: '#2DD4BF',
    borderColor: '#0D655E',
    borderRadius: 15,
    paddingVertical: 14,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.26,
    shadowRadius: 14,
    elevation: 4,
  },
  primaryBtnText: { fontSize: 14.5, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.1 },
  siblingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: 18,
    borderWidth: 1,
    borderTopColor: '#FFFFFF',
    borderColor: COLORS.cardBorder,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 2,
  },
  siblingLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  siblingDot: { width: 10, height: 10, borderRadius: 5 },
  siblingTitle: { fontSize: 13, fontWeight: '800', color: '#0B1F1E' },
  siblingSub: { fontSize: 11.5, fontWeight: '500', color: '#5E7572', marginTop: 1 },
  careBoardPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#EDF9F6',
    borderWidth: 1,
    borderColor: '#B5E4DA',
  },
  careBoardPillText: { fontSize: 11.5, fontWeight: '800', color: '#0F766E' },
  refillDotMeta: { fontSize: 12, fontWeight: '600', color: '#64748B', flexShrink: 1 },
  refillProgressTrack: {
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#E5EFEA',
    overflow: 'hidden',
    width: '92%',
  },
  refillProgressFill: { height: '100%', borderRadius: 3 },
  calmCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderTopColor: '#FFFFFF',
    borderColor: COLORS.cardBorder,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 16,
    elevation: 2,
  },
  doneCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#E6F7F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBlock: { gap: 9 },
  sectionHeadRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 },
  sectionHeading: { fontSize: 11, fontWeight: '800', color: '#5E7572', letterSpacing: 0.7 },
  groupedListCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 20,
    borderWidth: 1,
    borderTopColor: '#FFFFFF',
    borderColor: COLORS.cardBorder,
    overflow: 'hidden',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 3,
  },
  softAddBtn: {
    paddingHorizontal: 13,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: '#EAF8F4',
    borderWidth: 1,
    borderColor: '#A7DFD7',
  },
  softAddBtnText: { fontSize: 12.5, fontWeight: '800', color: '#0F766E' },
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
  card: { borderRadius: RADIUS.lg, padding: 16, gap: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0F766E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardKicker: { fontSize: 10.5, fontWeight: '700', color: '#0F766E', letterSpacing: 0.4 },
  cardTitle: { fontSize: 14.5, fontWeight: '800', color: '#0B1F1E' },
  cardTitleLarge: { fontSize: 20, fontWeight: '800', color: '#0B1F1E', marginTop: 2 },
  viewAllLink: { fontSize: 12, fontWeight: '800', color: '#0F766E' },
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
    backgroundColor: '#EDF4F2',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.14)',
  },
  simPillText: { fontSize: 11.5, fontWeight: '700', color: '#0B1F1E' },
  trendBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#E6F9F2', borderWidth: 1, borderColor: '#A7F3D0' },
  trendBadgeText: { fontSize: 11.5, fontWeight: '800', color: '#047857' },
  barTrack: { flex: 1, height: 10, borderRadius: 999, backgroundColor: '#EDF3F1', overflow: 'hidden' },
  refillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF3F1',
    gap: 10,
  },
  refillName: { fontSize: 13.5, fontWeight: '700', color: '#0B1F1E' },
  refillMeta: { fontSize: 12, color: '#5E7572', marginTop: 1 },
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
    backgroundColor: '#E6F9F2',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  inCartPillText: { fontSize: 11.5, fontWeight: '700', color: '#047857' },
  bellBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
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
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(7,22,21,0.44)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: '#FFFFFF', borderTopWidth: 1, borderColor: 'rgba(15,118,110,0.12)', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, maxHeight: '72%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#0B1F1E' },
  notifRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 12, borderBottomWidth: 1, borderBottomColor: '#EEF3F1' },
  notifRowUnread: { backgroundColor: '#F3FAF8' },
  notifIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  notifTitle: { fontSize: 13.5, fontWeight: '700', color: '#0B1F1E' },
  notifBody: { fontSize: 12, color: '#5E7572', marginTop: 1 },
});
