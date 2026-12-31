import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SHADOWS } from '../../theme/colors';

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
  /** Optional single crisp icon on the left */
  icon?: keyof typeof Ionicons.glyphMap;
  /** Visual accent rail color (defaults to brand teal; crimson strictly for Emergency) */
  accent?: 'teal' | 'rose';
  /** Optional compact action pill on the right (max 1 per hero!) */
  action?: {
    label: string;
    icon?: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
    tone?: 'soft' | 'primary' | 'rose';
  };
  /** Optional single-line calm footer stats row separated by hairlines */
  stats?: ScreenHeroStat[];
  /** Optional 1-line subtitle when stats aren't used */
  subtitle?: string;
}

const TONE_VALUE_COLOR: Record<NonNullable<ScreenHeroStat['tone']>, string> = {
  default: COLORS.textPrimary,
  teal: '#0F766E',
  amber: '#B45309',
  rose: '#BE123C',
};

/**
 * Unified "Calm Care OS" hero component used identically across every tab
 * (Home, Cart, Bills, Health, Emergency, Account) — same geometry, typography,
 * hairline border, and single-action hierarchy.
 */
export const ScreenHero: React.FC<ScreenHeroProps> = ({
  kicker,
  title,
  titleSuffix,
  badge,
  icon,
  accent = 'teal',
  action,
  stats,
  subtitle,
}) => {
  const accentColor = accent === 'rose' ? '#BE123C' : COLORS.primary;
  const iconBg = accent === 'rose' ? '#FFF1F2' : COLORS.primaryLight;
  const iconBorder = accent === 'rose' ? '#FECDD3' : '#CCFBF1';

  return (
    <View style={styles.card}>
      {/* Subtle 3px signature accent bar across top edge */}
      <View style={[styles.topAccent, { backgroundColor: accentColor }]} />

      <View style={styles.body}>
        <View style={styles.mainRow}>
          {icon ? (
            <View style={[styles.iconBox, { backgroundColor: iconBg, borderColor: iconBorder }]}>
              <Ionicons name={icon} size={19} color={accentColor} />
            </View>
          ) : null}

          <View style={styles.textCol}>
            <Text style={styles.kicker} numberOfLines={1}>
              {kicker}
            </Text>
            <View style={styles.titleRow}>
              <Text style={styles.title} numberOfLines={1}>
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
                      badge.tone === 'rose' && { color: '#BE123C' },
                      badge.tone === 'amber' && { color: '#B45309' },
                      badge.tone === 'neutral' && { color: '#475569' },
                    ]}
                  >
                    {badge.label}
                  </Text>
                </View>
              ) : null}
            </View>
            {subtitle ? (
              <Text style={styles.subtitle} numberOfLines={1}>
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
                pressed && { opacity: 0.8 },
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
                      : COLORS.primary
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
              const content = (
                <View style={styles.statCell}>
                  <Text
                    style={[
                      styles.statVal,
                      { color: TONE_VALUE_COLOR[st.tone || 'default'] },
                    ]}
                    numberOfLines={1}
                  >
                    {st.value}
                  </Text>
                  <Text style={styles.statLbl} numberOfLines={1}>
                    {st.label}
                  </Text>
                </View>
              );
              return (
                <React.Fragment key={`${st.label}-${idx}`}>
                  {idx > 0 ? <View style={styles.statDivider} /> : null}
                  {st.onPress ? (
                    <Pressable
                      onPress={st.onPress}
                      style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.7 }]}
                      hitSlop={4}
                    >
                      {content}
                    </Pressable>
                  ) : (
                    <View style={{ flex: 1 }}>{content}</View>
                  )}
                </React.Fragment>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2EAE6',
    overflow: 'hidden',
    ...SHADOWS.soft,
  },
  topAccent: {
    height: 3,
    width: '100%',
  },
  body: {
    paddingHorizontal: 15,
    paddingVertical: 14,
    gap: 12,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 1,
  },
  kicker: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.65,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.5,
    flexShrink: 1,
  },
  titleSuffix: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#64748B',
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 1,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  badgeRose: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
  },
  badgeAmber: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  badgeNeutral: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  badgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0F766E',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: RADIUS.pill,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  actionBtnPrimary: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  actionBtnRose: {
    backgroundColor: '#BE123C',
    borderColor: '#BE123C',
  },
  actionText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#EEF2F0',
    paddingTop: 10,
  },
  statCell: {
    alignItems: 'center',
    gap: 1,
  },
  statVal: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  statLbl: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  statDivider: {
    width: 1,
    height: 22,
    backgroundColor: '#E5ECE9',
  },
});
