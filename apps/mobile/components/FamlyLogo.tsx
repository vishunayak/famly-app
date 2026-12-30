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
 * Pure frameless FamlyNest "Home Inside the Embrace (True Concept B)" mark.
 * Two embracing figures (white + pastel mint) enclosing a crisp white pitched
 * house roof, a warm golden hearth dot, and a cradling mint arm like a nest.
 */
export const FamlyEmblem: React.FC<{ size?: number }> = ({ size = 44 }) => (
  <Svg width={size} height={size} viewBox="16 15 68 70" fill="none">
    {/* Left head (pure white) */}
    <Circle cx={36.8} cy={26.8} r={6.7} fill="#FFFFFF" />
    {/* Right head (pastel mint) */}
    <Circle cx={63.2} cy={26.8} r={6.7} fill="#B5F5D4" />
    {/* Warm golden hearth center dot */}
    <Circle cx={50} cy={50} r={3.9} fill="#FCD34D" />
    {/* Crisp white pitched house roof nestled inside the embrace */}
    <Path
      d="M33.2 51.4 C32.2 48.2, 32.8 45.2, 35.4 43.2 L47.4 34.4 C49.0 33.2, 51.0 33.2, 52.6 34.4 L62.6 42.0 C64.4 43.4, 64.6 46.2, 62.6 48.4 L61.7 49.3 L51.6 41.3 C50.6 40.5, 49.4 40.5, 48.4 41.3 L33.2 51.4 Z"
      fill="#FFFFFF"
    />
    {/* Left white embracing body sweeping down into protective heart-nest base */}
    <Path
      d="M43.2 34.4 C38.5 32.8, 32.0 33.8, 27.2 37.8 C22.5 41.8, 21.6 48.8, 23.8 55.8 C27.2 65.8, 37.5 74.6, 47.2 79.4 C49.0 80.3, 51.0 80.3, 52.8 79.4 L58.6 75.7 C51.2 72.5, 42.8 66.8, 36.8 60.0 C31.6 54.0, 29.5 48.4, 30.2 44.5 C30.8 41.2, 34.6 38.8, 43.2 34.4 Z"
      fill="#FFFFFF"
    />
    {/* Right pastel mint embracing body + cradling protective arm under golden dot */}
    <Path
      d="M56.8 34.4 C61.5 32.8, 68.0 33.8, 72.8 37.8 C77.5 41.8, 78.4 48.8, 76.2 55.8 C73.4 64.4, 67.6 70.2, 61.3 73.7 L53.2 70.6 C59.8 66.8, 65.4 61.6, 67.8 56.6 C62.0 61.4, 54.8 65.1, 48.6 65.4 C45.8 65.5, 44.7 62.9, 46.1 60.7 C47.1 59.1, 48.9 58.6, 51.4 58.1 C58.0 56.6, 64.2 52.2, 66.6 46.8 C67.5 44.6, 66.6 42.0, 64.2 40.0 L56.8 34.4 Z"
      fill="#B5F5D4"
    />
  </Svg>
);

/**
 * FamlyNest "Home Inside the Embrace (True Concept B)" emblem inside a teal-to-emerald squircle tile.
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
                Nest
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
