import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../theme/colors';

export type BadgeTone = 'primary' | 'success' | 'amber' | 'coral' | 'info' | 'neutral';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}

const TONE_MAP: Record<BadgeTone, { bg: string; text: string; border: string }> = {
  primary: { bg: COLORS.primaryLight, text: COLORS.primaryDark, border: COLORS.primaryMuted },
  success: { bg: COLORS.emeraldLight, text: COLORS.emerald, border: '#BDE3CE' },
  amber: { bg: COLORS.amberLight, text: COLORS.amber, border: COLORS.amberBorder },
  coral: { bg: COLORS.coralLight, text: COLORS.coral, border: COLORS.coralBorder },
  info: { bg: COLORS.infoLight, text: COLORS.info, border: COLORS.infoBorder },
  neutral: { bg: COLORS.surfaceMuted, text: COLORS.textSecondary, border: COLORS.border },
};

export const Badge: React.FC<BadgeProps> = ({
  label,
  tone = 'neutral',
  icon,
  style,
  compact = false,
}) => {
  const palette = TONE_MAP[tone];
  return (
    <View
      style={[
        styles.container,
        compact && styles.compact,
        { backgroundColor: palette.bg, borderColor: palette.border },
        style,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={compact ? 11 : 13}
          color={palette.text}
          style={styles.icon}
        />
      ) : null}
      <Text
        style={[
          styles.label,
          compact && styles.labelCompact,
          { color: palette.text },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 4,
  },
  compact: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
  },
  icon: {
    marginRight: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  labelCompact: {
    fontSize: 11,
  },
});
