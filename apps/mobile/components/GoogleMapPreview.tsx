import React from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS } from '../theme/colors';

interface GoogleMapPreviewProps {
  query: string;
  lat: number;
  lng: number;
  areaLabel: string;
  city: string;
  height?: number;
}

/**
 * Renders a real embedded Google Maps view on Web (no API key required)
 * and a clean native launcher card on iOS/Android Expo Go.
 */
export const GoogleMapPreview: React.FC<GoogleMapPreviewProps> = ({
  query,
  lat,
  lng,
  areaLabel,
  city,
  height = 190,
}) => {
  const encodedQuery = encodeURIComponent(query || `${lat},${lng}`);
  const embedUrl = `https://maps.google.com/maps?q=${encodedQuery}&t=m&z=15&output=embed&iwloc=near`;
  const openUrl = `https://www.google.com/maps/search/?api=1&query=${encodedQuery}`;

  if (Platform.OS === 'web') {
    return (
      <View style={[styles.container, { height }]}>
        {React.createElement('iframe', {
          src: embedUrl,
          title: `Google Map — ${areaLabel}, ${city}`,
          style: {
            width: '100%',
            height: '100%',
            border: 0,
            display: 'block',
          },
          loading: 'lazy',
          referrerPolicy: 'no-referrer-when-downgrade',
          allowFullScreen: true,
        })}
        <Pressable
          onPress={() => Linking.openURL(openUrl)}
          style={styles.openBadge}
        >
          <Ionicons name="open-outline" size={11} color="#FFFFFF" />
          <Text style={styles.openBadgeText}>Open in Maps</Text>
        </Pressable>
      </View>
    );
  }

  // Native fallback without requiring a Google Maps SDK billing key
  return (
    <Pressable
      onPress={() => Linking.openURL(openUrl)}
      style={[styles.nativeCard, { height }]}
    >
      <View style={styles.nativeIcon}>
        <Ionicons name="location" size={28} color={COLORS.primary} />
      </View>
      <Text style={styles.nativeTitle}>
        {areaLabel}, {city}
      </Text>
      <Text style={styles.nativeCoords}>
        {lat.toFixed(4)}° N, {lng.toFixed(4)}° E
      </Text>
      <View style={styles.nativeBtn}>
        <Ionicons name="navigate-outline" size={13} color="#FFFFFF" />
        <Text style={styles.nativeBtnText}>Open in Google Maps</Text>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    backgroundColor: '#E5ECE9',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    position: 'relative',
  },
  openBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(11, 31, 30, 0.86)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  openBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  nativeCard: {
    width: '100%',
    borderRadius: RADIUS.md,
    backgroundColor: '#E8F3F0',
    borderWidth: 1,
    borderColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 16,
  },
  nativeIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nativeTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  nativeCoords: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  nativeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginTop: 4,
  },
  nativeBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
