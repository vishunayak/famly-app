import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, GRADIENTS, RADIUS, SPACING, scaleFont } from '../theme/colors';
import { useApp } from '../context/AppContext';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'dark';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: keyof typeof Ionicons.glyphMap;
  iconRight?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  size?: 'sm' | 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
}

export const Button: React.FC<ButtonProps> = ({
  label,
  onPress,
  variant = 'primary',
  icon,
  iconRight,
  disabled = false,
  loading = false,
  fullWidth = false,
  size = 'md',
  style,
}) => {
  const { personaMode } = useApp();
  const isParent = personaMode === 'parent';

  const baseHeight = size === 'sm' ? 38 : size === 'lg' ? 52 : 46;
  const minHeight = isParent ? Math.max(baseHeight, 52) : baseHeight;
  const fontSize = scaleFont(size === 'sm' ? 13 : size === 'lg' ? 15.5 : 14.5, isParent);

  const isGradient = variant === 'primary' || variant === 'danger';
  const textColor =
    variant === 'primary' || variant === 'danger' || variant === 'dark'
      ? COLORS.textInverse
      : variant === 'secondary'
      ? COLORS.primaryDark
      : variant === 'outline'
      ? COLORS.textPrimary
      : COLORS.primary;

  const content = loading ? (
    <ActivityIndicator size="small" color={textColor} />
  ) : (
    <>
      {icon ? (
        <Ionicons name={icon} size={fontSize + 2} color={textColor} style={styles.iconLeft} />
      ) : null}
      <Text style={[styles.label, { color: textColor, fontSize }]} numberOfLines={1}>
        {label}
      </Text>
      {iconRight ? (
        <Ionicons
          name={iconRight}
          size={fontSize + 1}
          color={textColor}
          style={styles.iconRight}
        />
      ) : null}
    </>
  );

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        fullWidth && styles.fullWidth,
        {
          opacity: disabled ? 0.42 : pressed ? 0.88 : 1,
          transform: [{ scale: pressed && !disabled ? 0.975 : 1 }],
        },
        style,
      ]}
    >
      {isGradient ? (
        <LinearGradient
          colors={variant === 'danger' ? GRADIENTS.heroCoral : GRADIENTS.primaryBtn}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.button, styles.gradientShadow, { minHeight }]}
        >
          {content}
        </LinearGradient>
      ) : (
        <View
          style={[
            styles.button,
            {
              minHeight,
              backgroundColor:
                variant === 'secondary'
                  ? COLORS.primaryLight
                  : variant === 'dark'
                  ? COLORS.obsidian
                  : variant === 'outline'
                  ? COLORS.surface
                  : 'transparent',
              borderColor:
                variant === 'outline'
                  ? COLORS.borderStrong
                  : variant === 'secondary'
                  ? 'rgba(15, 118, 110, 0.16)'
                  : 'transparent',
              borderWidth: variant === 'outline' || variant === 'secondary' ? 1 : 0,
            },
          ]}
        >
          {content}
        </View>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
  },
  gradientShadow: {
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 4,
  },
  fullWidth: {
    width: '100%',
  },
  label: {
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  iconLeft: {
    marginRight: 7,
  },
  iconRight: {
    marginLeft: 6,
  },
});
