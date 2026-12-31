import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SHADOWS } from '../../theme/colors';

export interface ScreenHeroStat {
  label: string;
  value: string | number;
  tone?: 'default' | 'teal' | 'amber' | 'rose';
  onPress?: () => void;
}

export interface ScreenHeroProps {
  /** Short uppercase eyebrow (e.g. "ACTIVE CART", "UPCOMING BILLS", "HOUSEHOLD") */
  kicker: string;
  /** Primary scannable value or title (e.g. "₹1,240", "Ramesh Nayak", "All clear") */
  title: string;
  /** Optional compact muted value suffix (e.g. "/mo", "due") */
  titleSuffix?: string;
  /** Optional soft pill badge next to title (e.g. Blood group "B+") */
  badge?: {
    label: string;
    tone?: 'teal' | 'rose' | 'amber' | 'neutral';
  };
  /** Optional single crisp icon */
  icon?: keyof typeof Ionicons.glyphMap;
  /** Visual accent color (defaults to brand teal; crimson strictly for Emergency) */
  accent?: 'teal' | 'rose';
  /** Optional compact action pill on the right (max 1 per hero!) */
  action?: {
    label: string;
    icon?: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
    tone?: 'soft' | 'primary' | 'rose';
  };
  /** Optional single-line glossy glass stat pills directly on ambient canvas */
  stats?: ScreenHeroStat[];
  /** Optional subtitle directly under title */
  subtitle?: string;
}

const TONE_VALUE_COLOR: Record<NonNullable<ScreenHeroStat['tone']>, string> = {
  default: '#0B1F1E',
  teal: '#0F766E',
  amber: '#B45309',
  rose: '#BE123C',
};

const TONE_DOT_COLOR: Record<NonNullable<ScreenHeroStat['tone']>, string | null> = {
  default: null,
  teal: '#0D9488',
  amber: '#F59E0B',
  rose: '#E11D48',
};

const TONE_PILL_GRAD: Record<NonNullable<ScreenHeroStat['tone']>, readonly [string, string]> = {
  default: ['rgba(255,255,255,0.96)', 'rgba(246,251,249,0.92)'],
  teal: ['rgba(255,255,255,0.98)', '#EBF9F5'],
  amber: ['rgba(255,255,255,0.98)', '#FFF8E7'],
  rose: ['rgba(255,255,255,0.98)', '#FFF1F3'],
};

/**
 * Glossy, sleek borderless hero used consistently across every tab
 * (Home, Cart, Bills, Health, Emergency, Account). Zero clunky dark boxes —
 * crisp dark typography sitting directly on the luminous mint-porcelain wash,
 * paired with glossy gradient stat pills and full 2-line wrapping.
 */
export const ScreenHero: React.FC<ScreenHeroProps> = ({
  kicker,
  title,
  titleSuffix,
  badge,
  accent = 'teal',
  action,
  stats,
  subtitle,
}) => {
  const isRose = accent === 'rose';

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <View style={styles.textCol}>
          <View style={styles.kickerRow}>
            <View style={[styles.kickerDot, { backgroundColor: isRose ? '#E11D48' : '#0D9488' }]} />
            <Text
              style={[styles.kicker, isRose && { color: '#BE123C' }]}
              numberOfLines={2}
            >
              {kicker}
            </Text>
          </View>

          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={2}>
              {title}
              {titleSuffix ? (
                <Text style={styles.titleSuffix}> {titleSuffix}</Text>
              ) : null}
            </Text>

            {badge ? (
              <View
                style={[
                  styles.badge,
                  badge.tone === 'rose' && styles.badgeRose,
                  badge.tone === 'amber' && styles.badgeAmber,
                  badge.tone === 'neutral' && styles.badgeNeutral,
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    badge.tone === 'rose' && { color: '#FFFFFF' },
                    badge.tone === 'amber' && { color: '#92400E' },
                    badge.tone === 'neutral' && { color: '#475569' },
                  ]}
                >
                  {badge.label}
                </Text>
              </View>
            ) : null}
          </View>

          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        {action ? (
          <Pressable
            onPress={action.onPress}
            style={({ pressed }) => [
              styles.actionBtn,
              action.tone === 'primary' && styles.actionBtnPrimary,
              action.tone === 'rose' && styles.actionBtnRose,
              pressed && { opacity: 0.86, transform: [{ scale: 0.97 }] },
            ]}
            hitSlop={4}
          >
            {action.icon ? (
              <Ionicons
                name={action.icon}
                size={14}
                color={
                  action.tone === 'primary' || action.tone === 'rose'
                    ? '#FFFFFF'
                    : '#0F766E'
                }
              />
            ) : null}
            <Text
              style={[
                styles.actionText,
                (action.tone === 'primary' || action.tone === 'rose') && {
                  color: '#FFFFFF',
                },
              ]}
            >
              {action.label}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {stats && stats.length > 0 ? (
        <View style={styles.statsRow}>
          {stats.map((st, idx) => {
            const tone = st.tone || 'default';
            const dotColor = TONE_DOT_COLOR[tone];
            const pillInner = (
              <LinearGradient
                colors={TONE_PILL_GRAD[tone]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.statPill}
              >
                <View style={styles.statTopLine}>
                  {dotColor ? (
                    <View style={[styles.statDot, { backgroundColor: dotColor }]} />
                  ) : null}
                  <Text
                    style={[
                      styles.statVal,
                      { color: TONE_VALUE_COLOR[tone] },
                    ]}
                    numberOfLines={2}
                  >
                    {st.value}
                  </Text>
                </View>
                <Text style={styles.statLbl} numberOfLines={1}>
                  {st.label}
                </Text>
              </LinearGradient>
            );

            return st.onPress ? (
              <Pressable
                key={`${st.label}-${idx}`}
                onPress={st.onPress}
                style={({ pressed }) => [
                  { flex: 1 },
                  pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
                ]}
                hitSlop={4}
              >
                {pillInner}
              </Pressable>
            ) : (
              <View key={`${st.label}-${idx}`} style={{ flex: 1 }}>
                {pillInner}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 2,
    paddingTop: 2,
    paddingBottom: 4,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  kickerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  kicker: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: '#0F766E',
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '900',
    color: '#0B1F1E',
    letterSpacing: -0.7,
    flexShrink: 1,
  },
  titleSuffix: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0,
  },
  subtitle: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
    color: '#526B68',
    marginTop: 1,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: 999,
    backgroundColor: '#E3F6F1',
    borderWidth: 1,
    borderColor: '#A7DFD7',
  },
  badgeRose: {
    backgroundColor: '#BE123C',
    borderColor: '#BE123C',
  },
  badgeAmber: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  badgeNeutral: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F766E',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.18)',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.10,
    shadowRadius: 12,
    elevation: 3,
  },
  actionBtnPrimary: {
    backgroundColor: '#0F766E',
    borderColor: '#0D655E',
  },
  actionBtnRose: {
    backgroundColor: '#BE123C',
    borderColor: '#9F1239',
  },
  actionText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F766E',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 9,
  },
  statPill: {
    borderRadius: 16,
    borderWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.98)',
    borderColor: 'rgba(15, 118, 110, 0.11)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
    ...SHADOWS.soft,
    shadowColor: '#0F766E',
    shadowOpacity: 0.08,
  },
  statTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statVal: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '900',
    letterSpacing: -0.3,
    flexShrink: 1,
  },
  statLbl: {
    fontSize: 11,
    fontWeight: '600',
    color: '#5C7471',
  },
});
