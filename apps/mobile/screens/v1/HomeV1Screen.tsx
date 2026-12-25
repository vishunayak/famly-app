import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { MainTabParamList } from '../../types';
import { useApp } from '../../context/AppContext';
import { useFamlyV1 } from '../../context/FamlyV1Context';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { COLORS, GRADIENTS, RADIUS, SPACING } from '../../theme/colors';

type NavProp = BottomTabNavigationProp<MainTabParamList, 'HomeTab'>;

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

export const HomeV1Screen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { showToast } = useApp();
  const {
    childName,
    familyMembers,
    openProfileSheet,
    rules,
    medicines,
    voiceNotes,
    cartBasket,
    approvals,
    simulateIncomingVoiceNote,
    parseVoiceNoteToCart,
  } = useFamlyV1();

  const latestNote = voiceNotes[0];
  const unparsedNote = voiceNotes.find((n) => !n.parsed);
  const activeRulesCount = rules.filter((r) => r.enabled).length;
  const activeCartItems = cartBasket.filter((i) => i.status !== 'skipped');
  const nextRefill = [...medicines].sort((a, b) => a.refillInDays - b.refillInDays)[0];
  const swappedCount = cartBasket.filter((i) => i.status === 'swapped' && i.swapApplied).length;
  const skippedCount = cartBasket.filter((i) => i.status === 'skipped').length;

  const handlePrepareCart = () => {
    if (unparsedNote) {
      parseVoiceNoteToCart(unparsedNote.id);
      showToast('Famly built your smart cart!', 'success');
    }
    navigation.navigate('CartTab');
  };

  const handleDropNewNote = () => {
    const note = simulateIncomingVoiceNote();
    showToast(`New voice note from ${note.sender} (${note.duration})`, 'info');
    navigation.navigate('CartTab');
  };

  return (
    <ScreenContainer>
      <Header
        title="famly"
        subtitle={`${getGreeting()}, ${childName.trim() || 'Arjun'}`}
        showBrand
        whatsAppThread="care"
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Clean Living Family Circle Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.circleRow}
        >
          {familyMembers.map((m) => (
            <Pressable
              key={m.id}
              onPress={() => navigation.navigate('HealthTab')}
              style={styles.memberPill}
            >
              <View style={styles.memberAvatar}>
                <Text style={styles.memberInitial}>
                  {(m.callName[0] || 'F').toUpperCase()}
                </Text>
                {m.whatsappLinked ? <View style={styles.waDot} /> : null}
              </View>
              <View>
                <Text style={styles.memberCall}>{m.callName}</Text>
                <Text style={styles.memberRole}>{m.relationTag}</Text>
              </View>
            </Pressable>
          ))}
          <Pressable onPress={openProfileSheet} style={styles.addCirclePill}>
            <Ionicons name="add" size={16} color={COLORS.primaryDark} />
            <Text style={styles.addCircleText}>Add</Text>
          </Pressable>
        </ScrollView>

        {/* HERO MOAT CARD: Visual 3-Step Recommendation Engine */}
        <LinearGradient
          colors={GRADIENTS.heroDark}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.moatCard}
        >
          <View style={styles.moatOrb} />
          <View style={styles.moatTop}>
            <View style={styles.moatTag}>
              <Ionicons name="sparkles" size={11} color="#6EE7B7" />
              <Text style={styles.moatTagText}>FAMLY BRAIN</Text>
            </View>
            <Text style={styles.moatSubTag}>No app needed for family</Text>
          </View>

          <Text style={styles.moatTitle}>
            {activeCartItems.length > 0
              ? `${activeCartItems.length} smart picks ready for approval`
              : 'From voice note to ready cart in seconds'}
          </Text>

          {/* 3-Step Visual Pipeline */}
          <View style={styles.pipeline}>
            <View style={styles.pipeRow}>
              <View style={styles.pipeIcon}>
                <Ionicons name="mic" size={13} color="#065F46" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pipeTitle}>
                  1. {latestNote?.sender || 'Papa'} sent a voice note
                </Text>
                <Text style={styles.pipeDesc} numberOfLines={1}>
                  “{latestNote?.transcript || 'BP wali goli, dahi, atta...'}”
                </Text>
              </View>
              <Text style={styles.pipeMeta}>{latestNote?.duration || '0:14'}</Text>
            </View>

            <View style={styles.pipeLine} />

            <View style={styles.pipeRow}>
              <View style={[styles.pipeIcon, { backgroundColor: '#FEF3C7' }]}>
                <Ionicons name="options" size={13} color="#B45309" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pipeTitle}>
                  2. Checked health records &amp; {activeRulesCount} rules
                </Text>
                <Text style={styles.pipeDesc} numberOfLines={1}>
                  {activeCartItems.length > 0
                    ? `${swappedCount} smart swap • ${skippedCount} skipped safely`
                    : 'BP / Low Sodium • Gluten-Free • No Curd'}
                </Text>
              </View>
            </View>

            <View style={styles.pipeLine} />

            <View style={styles.pipeRow}>
              <View style={[styles.pipeIcon, { backgroundColor: '#D1FAE5' }]}>
                <Ionicons name="cart" size={13} color="#047857" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pipeTitle}>3. Best prices across your apps</Text>
                <Text style={styles.pipeDesc} numberOfLines={1}>
                  Tata 1mg • Amazon Pharmacy • FirstClub
                </Text>
              </View>
            </View>
          </View>

          <Pressable
            onPress={handlePrepareCart}
            style={({ pressed }) => [styles.moatCta, pressed && { opacity: 0.9 }]}
          >
            <Ionicons name="sparkles" size={15} color={COLORS.obsidian} />
            <Text style={styles.moatCtaText}>
              {unparsedNote ? 'Prepare Smart Cart →' : 'Review Smart Cart →'}
            </Text>
          </Pressable>

          <Pressable onPress={handleDropNewNote} style={styles.moatSecondary}>
            <Ionicons name="mic-outline" size={13} color="rgba(255,255,255,0.78)" />
            <Text style={styles.moatSecondaryText}>
              Simulate another WhatsApp voice note
            </Text>
          </Pressable>
        </LinearGradient>

        {/* 2 Calm Glanceable Summary Tiles */}
        <View style={styles.twoTiles}>
          <Pressable
            onPress={() => navigation.navigate('HealthTab')}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
          >
            <View style={[styles.tileIcon, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="medkit" size={17} color="#B45309" />
            </View>
            <Text style={styles.tileLabel}>Next Refill</Text>
            <Text style={styles.tileVal} numberOfLines={1}>
              {nextRefill ? nextRefill.shortLabel.replace(' Tablet', '') : 'All set'}
            </Text>
            <Text style={styles.tileHint}>
              {nextRefill ? `Due in ${nextRefill.refillInDays} days` : 'Synced'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => navigation.navigate('EmergencyTab')}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
          >
            <View style={[styles.tileIcon, { backgroundColor: '#FFE4E6' }]}>
              <Ionicons name="shield-checkmark" size={17} color="#BE123C" />
            </View>
            <Text style={styles.tileLabel}>Emergency ID</Text>
            <Text style={styles.tileVal}>
              {familyMembers.length} ready
            </Text>
            <Text style={styles.tileHint}>1-tap WhatsApp share</Text>
          </Pressable>
        </View>

        {/* Quiet Recent Activity List */}
        <View style={styles.secRow}>
          <Text style={styles.sectionLabel}>RECENT</Text>
          <Pressable onPress={openProfileSheet}>
            <Text style={styles.manageLink}>Manage circle</Text>
          </Pressable>
        </View>
        <View style={styles.activityList}>
          {approvals.slice(0, 3).map((ev, idx) => (
            <View
              key={ev.id}
              style={[
                styles.activityRow,
                idx > 0 && styles.activityDivider,
              ]}
            >
              <View
                style={[
                  styles.evDot,
                  {
                    backgroundColor:
                      ev.tone === 'emerald'
                        ? COLORS.emerald
                        : ev.tone === 'amber'
                        ? COLORS.amber
                        : COLORS.info,
                  },
                ]}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.evTitle}>{ev.title}</Text>
                <Text style={styles.evDetail} numberOfLines={1}>
                  {ev.detail}
                </Text>
              </View>
              <Text style={styles.evTime}>{ev.time}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 2,
    paddingBottom: 108,
    gap: 14,
  },
  circleRow: {
    gap: 8,
    paddingVertical: 2,
  },
  memberPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingLeft: 5,
    paddingRight: 13,
    paddingVertical: 5,
  },
  memberAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberInitial: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  waDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#10B981',
    borderWidth: 1.5,
    borderColor: COLORS.surface,
  },
  memberCall: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
    lineHeight: 14,
  },
  memberRole: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textMuted,
    lineHeight: 12,
  },
  addCirclePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.primaryMuted,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  addCircleText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  moatCard: {
    borderRadius: 24,
    padding: 18,
    overflow: 'hidden',
    gap: 12,
  },
  moatOrb: {
    position: 'absolute',
    right: -40,
    top: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(110, 231, 183, 0.14)',
  },
  moatTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  moatTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(110, 231, 183, 0.16)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  moatTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#6EE7B7',
    letterSpacing: 0.7,
  },
  moatSubTag: {
    fontSize: 10.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.68)',
  },
  moatTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.4,
    lineHeight: 24,
  },
  pipeline: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    padding: 12,
    gap: 2,
  },
  pipeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pipeIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pipeLine: {
    width: 1.5,
    height: 10,
    backgroundColor: 'rgba(255,255,255,0.22)',
    marginLeft: 13.5,
  },
  pipeTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  pipeDesc: {
    fontSize: 10.8,
    color: 'rgba(255,255,255,0.72)',
    marginTop: 1,
  },
  pipeMeta: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6EE7B7',
  },
  moatCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#6EE7B7',
    borderRadius: RADIUS.lg,
    paddingVertical: 13,
  },
  moatCtaText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.obsidian,
  },
  moatSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 2,
  },
  moatSecondaryText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.78)',
  },
  twoTiles: {
    flexDirection: 'row',
    gap: 10,
  },
  tile: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 3,
  },
  pressed: {
    opacity: 0.85,
  },
  tileIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  tileLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  tileVal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
  },
  tileHint: {
    fontSize: 10.8,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  secRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
  },
  manageLink: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  activityList: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  activityDivider: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  evDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  evTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  evDetail: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  evTime: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
});
