import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { COLORS } from '../theme/colors';

interface FamlyLogoProps {
  size?: number;
  showWordmark?: boolean;
  wordmarkColor?: string;
  showBadgeText?: boolean;
  light?: boolean;
}

/**
 * Gender-agnostic geometric Famly emblem:
 * Two stylized, minimal hands gently clasping/cradling each other —
 * representing family supporting an elder with dignity, warmth, and calm care.
 */
export const FamlyLogo: React.FC<FamlyLogoProps> = ({
  size = 44,
  showWordmark = false,
  wordmarkColor = COLORS.textPrimary,
  showBadgeText = false,
  light = false,
}) => {
  const radius = Math.round(size * 0.31);
  const svgSize = Math.round(size * 0.84);

  return (
    <View style={styles.wrap}>
      <LinearGradient
        colors={light ? ['#0D9488', '#0F766E', '#065F46'] : ['#072624', '#0F766E', '#14B8A6']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.tile,
          {
            width: size,
            height: size,
            borderRadius: radius,
          },
        ]}
      >
        <Svg width={svgSize} height={svgSize} viewBox="0 0 64 64" fill="none">
          {/* Subtle protective halo arc */}
          <Path
            d="M14 25 A22 22 0 0 1 46 13"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth={2.4}
            strokeLinecap="round"
          />

          {/* Soft golden warmth dot representing dignity & family bond */}
          <Circle cx="32" cy="14.5" r="3.6" fill="#FDE68A" />

          {/* Gender-agnostic elder/resting figure head & gentle leaning shoulder (left-center) */}
          <Circle cx="22.5" cy="24" r="4.6" fill="#A7F3D0" />
          {/* Family member head (right-center, slightly taller, neutral) */}
          <Circle cx="41.5" cy="22.5" r="5" fill="#FFFFFF" />

          {/* Elder's calm curved arm reaching to clasp */}
          <Path
            d="M14 48 C14 37, 17 31, 22.5 31 C26 31, 28.5 33.5, 31.8 36.2"
            stroke="#A7F3D0"
            strokeWidth={5.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Family member's supportive curved arm reaching in to hold & steady */}
          <Path
            d="M50 48 C50 36, 46.8 30, 41.5 30 C38 30, 35.4 32.8, 32 36.2"
            stroke="#FFFFFF"
            strokeWidth={5.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Warm clasped hands cradling arc right at the center */}
          <Path
            d="M20 43 C24.5 49.5, 39.5 49.5, 44 43"
            stroke="#6EE7B7"
            strokeWidth={3.6}
            strokeLinecap="round"
          />

          {/* Central luminous clasp point where hands join */}
          <Circle cx="32" cy="36.2" r="3.8" fill="#FDE68A" />
          <Circle cx="32" cy="36.2" r="1.8" fill="#064E3B" />

          {/* Grounded unity base curve */}
          <Path
            d="M18 53 C24 56.5, 40 56.5, 46 53"
            stroke="rgba(255,255,255,0.34)"
            strokeWidth={2.2}
            strokeLinecap="round"
          />
        </Svg>
      </LinearGradient>

      {showWordmark ? (
        <View style={styles.wordmarkCol}>
          <View style={styles.wordRow}>
            <Text
              style={[
                styles.wordmark,
                {
                  fontSize: Math.round(size * 0.56),
                  color: wordmarkColor,
                },
              ]}
            >
              famly
            </Text>
            <View
              style={[
                styles.periodDot,
                {
                  width: Math.max(5, Math.round(size * 0.13)),
                  height: Math.max(5, Math.round(size * 0.13)),
                  borderRadius: 99,
                },
              ]}
            />
          </View>
          {showBadgeText ? (
            <Text
              style={[
                styles.subTag,
                {
                  color: light ? 'rgba(255,255,255,0.68)' : COLORS.textMuted,
                },
              ]}
            >
              VOICE • CART • HEALTH • EMERGENCY
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 5,
  },
  wordmarkCol: {
    justifyContent: 'center',
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  wordmark: {
    fontWeight: '800',
    letterSpacing: -0.9,
  },
  periodDot: {
    backgroundColor: '#10B981',
    marginLeft: 2,
    marginBottom: 4,
  },
  subTag: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginTop: 1,
  },
});
