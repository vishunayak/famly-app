import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SPACING, scaleFont } from '../theme/colors';
import { BrandLogo } from './BrandLogo';
import { HeaderCartButton } from './HeaderCartButton';
import { useApp, WhatsAppThreadKey } from '../context/AppContext';
import { useHousehold } from '../context/HouseholdContext';

interface HeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  showModeSwitcher?: boolean;
  whatsAppThread?: WhatsAppThreadKey;
  showBrand?: boolean;
  showProfile?: boolean;
  showCart?: boolean;
  rightElement?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  showBack = false,
  onBack,
  showModeSwitcher = false,
  whatsAppThread,
  showBrand = true,
  showProfile = true,
  showCart = false,
  rightElement,
}) => {
  const { openWhatsAppPreview } = useApp();
  const { childName, familyMembers, openProfileSheet } = useHousehold();
  const isParent = false;
  const initial = (childName.trim()[0] || 'A').toUpperCase();

  return (
    <View style={styles.container}>
      <View style={styles.leftRow}>
        {showBack && onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={10}
            style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />
          </Pressable>
        ) : null}
        {showBrand ? (
          <View style={{ marginRight: showBack && onBack ? 8 : 10 }}>
            <BrandLogo size={showBack && onBack ? 28 : 34} />
          </View>
        ) : null}

        <View style={styles.textWrap}>
          <Text
            style={[
              styles.title,
              { fontSize: scaleFont(showBrand ? 20 : 19, isParent) },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[styles.subtitle, { fontSize: scaleFont(11.5, isParent) }]}
              numberOfLines={2}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.right}>
        {rightElement}
        {showCart ? <HeaderCartButton /> : null}
        {showModeSwitcher || whatsAppThread ? (
          <Pressable
            onPress={() => openWhatsAppPreview(whatsAppThread ?? 'care')}
            style={({ pressed }) => [styles.waIconBtn, pressed && { opacity: 0.78 }]}
            accessibilityLabel="Preview family WhatsApp bridge"
            hitSlop={6}
          >
            <Ionicons name="logo-whatsapp" size={16} color="#0F766E" />
          </Pressable>
        ) : null}
        {showProfile ? (
          <Pressable
            onPress={openProfileSheet}
            style={({ pressed }) => [styles.avatarBtn, pressed && { opacity: 0.8 }]}
            accessibilityLabel="Open Profile and Family Circle"
            hitSlop={6}
          >
            <Text style={styles.avatarText}>{initial}</Text>
            <View style={styles.avatarDot}>
              <Text style={styles.avatarDotText}>{familyMembers.length}</Text>
            </View>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: 6,
    paddingBottom: 10,
    backgroundColor: 'transparent',
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: SPACING.sm,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.5,
    flexShrink: 1,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 1,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  waIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  avatarBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0F766E',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.90)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 3,
  },
  avatarText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#6EE7B7',
  },
  avatarDot: {
    position: 'absolute',
    right: -3,
    bottom: -2,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
    borderWidth: 1.5,
    borderColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  avatarDotText: {
    fontSize: 8.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
});
