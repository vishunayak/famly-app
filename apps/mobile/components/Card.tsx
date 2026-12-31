import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../theme/colors';

interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: 'default' | 'soft' | 'tinted' | 'amber' | 'coral' | 'emerald' | 'dark';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const Card: React.FC<CardProps> = ({
  children,
  style,
  variant = 'default',
  padding = 'md',
}) => {
  const variantStyle =
    variant === 'soft'
      ? styles.soft
      : variant === 'tinted'
      ? styles.tinted
      : variant === 'amber'
      ? styles.amber
      : variant === 'coral'
      ? styles.coral
      : variant === 'emerald'
      ? styles.emerald
      : variant === 'dark'
      ? styles.dark
      : styles.default;

  const padStyle =
    padding === 'none'
      ? styles.padNone
      : padding === 'sm'
      ? styles.padSm
      : padding === 'lg'
      ? styles.padLg
      : styles.padMd;

  return <View style={[styles.base, variantStyle, padStyle, style]}>{children}</View>;
};

const styles = StyleSheet.create({
  base: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  default: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderColor: 'rgba(15, 118, 110, 0.10)',
    borderTopColor: 'rgba(255, 255, 255, 0.98)',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 3,
  },
  soft: {
    backgroundColor: 'rgba(237, 243, 241, 0.85)',
    borderColor: 'rgba(15, 118, 110, 0.08)',
  },
  tinted: {
    backgroundColor: '#EDF9F6',
    borderColor: 'rgba(15, 118, 110, 0.16)',
  },
  amber: {
    backgroundColor: COLORS.amberLight,
    borderColor: COLORS.amberBorder,
  },
  coral: {
    backgroundColor: COLORS.coralLight,
    borderColor: COLORS.coralBorder,
  },
  emerald: {
    backgroundColor: COLORS.emeraldLight,
    borderColor: 'rgba(5, 150, 105, 0.18)',
  },
  dark: {
    backgroundColor: COLORS.obsidian,
    borderColor: 'rgba(255,255,255,0.08)',
    ...SHADOWS.floating,
  },
  padNone: { padding: 0 },
  padSm: { padding: SPACING.md },
  padMd: { padding: SPACING.lg },
  padLg: { padding: SPACING.xl },
});
