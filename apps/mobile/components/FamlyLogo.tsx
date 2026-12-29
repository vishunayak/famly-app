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
 * Pure frameless FamlyFriend Concept B mark (no tile box, no border).
 * Two graceful filled silhouettes (white + soft mint) sweeping into a
 * protective heart embrace around a warm golden-amber dot.
 */
export const FamlyEmblem: React.FC<{ size?: number }> = ({ size = 44 }) => (
  <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    {/* Left head (pure white) */}
    <Circle cx="21.5" cy="14.5" r="5.5" fill="#FFFFFF" />
    {/* Right head (soft mint) */}
    <Circle cx="42.5" cy="14.5" r="5.5" fill="#A7F3D0" />

    {/* Warm golden-amber center dot (home warmth & care) */}
    <Circle cx="32" cy="21" r="4.3" fill="#FCD34D" />

    {/* Left figure sweeping into tapered heart embrace & protective arm */}
    <Path
      d="M21 22.5 C12 22.5, 7 29.5, 9 38.5 C11.2 48.2, 21.5 55.2, 31.8 57.5 C24.5 52.2, 19.5 45.8, 19.2 38.8 C19 34.4, 22.5 32.8, 28.2 33.4 C32.5 33.8, 36.4 31.8, 39.2 28.8 C34.5 30.2, 30.5 29.2, 27 26.2 C25.2 24.4, 23.2 22.5, 21 22.5 Z"
      fill="#FFFFFF"
    />

    {/* Right figure sweeping into mirroring mint heart curve */}
    <Path
      d="M43 22.5 C40.8 22.5, 38.8 24.4, 37 26.2 C33.8 29, 30 30.2, 26.2 29.5 C29.8 33.2, 35.2 34.4, 41 33.4 C44.2 32.9, 45.4 35.2, 44.8 38.8 C43.8 45.5, 39 51.8, 32.2 57.5 C42.5 55.2, 52.8 48.2, 55 38.5 C57 29.5, 52 22.5, 43 22.5 Z"
      fill="#A7F3D0"
    />
  </Svg>
);

/**
 * FamlyFriend Concept B geometric emblem inside a teal-to-emerald squircle tile.
 */
export const FamlyLogo: React.FC<FamlyLogoProps> = ({
  size = 44,
  showWordmark = false,
  wordmarkColor = COLORS.textPrimary,
  showBadgeText = false,
  light = false,
}) => {
  const radius = Math.round(size * 0.27);
  const svgSize = Math.round(size * 0.8);
  const compact = size <= 40;

  return (
    <View style={styles.wrap}>
      <LinearGradient
        colors={light ? ['#0D9488', '#0F766E', '#14B8A6'] : ['#0B6E66', '#0D9488', '#14B8A6']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.tile,
          {
            width: size,
            height: size,
            borderRadius: radius,
            shadowOpacity: compact ? 0.14 : 0.22,
            shadowRadius: compact ? 6 : 14,
            shadowOffset: { width: 0, height: compact ? 3 : 6 },
            elevation: compact ? 2 : 5,
          },
        ]}
      >
        <FamlyEmblem size={svgSize} />
      </LinearGradient>

      {showWordmark ? (
        <View style={styles.wordmarkCol}>
          <View style={styles.wordRow}>
            <Text
              style={[
                styles.wordmark,
                {
                  fontSize: Math.round(size * 0.52),
                  color: wordmarkColor,
                },
              ]}
            >
              Famly
              <Text style={{ color: light ? '#6EE7B7' : '#0F766E', fontWeight: '700' }}>
                Friend
              </Text>
            </Text>
            <View
              style={[
                styles.periodDot,
                {
                  width: Math.max(5, Math.round(size * 0.12)),
                  height: Math.max(5, Math.round(size * 0.12)),
                  borderRadius: 99,
                  backgroundColor: '#F59E0B',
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
