import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export type AttributionTone = 'owner' | 'coordinator' | 'neutral';

export interface CoordinatorRoleLookup {
  id: string;
  name: string;
  role: 'owner' | 'coordinator';
}

export function resolveAttributionTone(
  coordinators: CoordinatorRoleLookup[],
  name?: string | null,
  coordinatorId?: string | null
): AttributionTone {
  if (coordinatorId) {
    const byId = coordinators.find((c) => c.id === coordinatorId);
    if (byId) return byId.role === 'owner' ? 'owner' : 'coordinator';
  }
  const clean = (name || '').trim().toLowerCase();
  if (!clean) return 'neutral';
  const byName = coordinators.find((c) => c.name.trim().toLowerCase() === clean);
  if (byName) return byName.role === 'owner' ? 'owner' : 'coordinator';
  return 'neutral';
}

interface AttributionChipProps {
  name: string;
  prefix?: string;
  suffix?: string;
  tone?: AttributionTone;
  compact?: boolean;
}

const TONE_STYLES: Record<
  AttributionTone,
  { bg: string; border: string; avatarBg: string; text: string; mutedText: string }
> = {
  owner: {
    bg: '#F0FDFA',
    border: '#99F6E4',
    avatarBg: '#0F766E',
    text: '#0F766E',
    mutedText: '#115E59',
  },
  coordinator: {
    bg: '#EFF6FF',
    border: '#BFDBFE',
    avatarBg: '#0284C7',
    text: '#0369A1',
    mutedText: '#075985',
  },
  neutral: {
    bg: '#F8FAFC',
    border: '#E2E8F0',
    avatarBg: '#64748B',
    text: '#334155',
    mutedText: '#475569',
  },
};

export const AttributionChip: React.FC<AttributionChipProps> = ({
  name,
  prefix,
  suffix,
  tone = 'neutral',
  compact = false,
}) => {
  const cleanName = name.trim();
  if (!cleanName) return null;
  const palette = TONE_STYLES[tone];
  const initial = cleanName.slice(0, 1).toUpperCase();

  return (
    <View
      style={[
        styles.pill,
        compact && styles.pillCompact,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <View
        style={[
          styles.avatar,
          compact && styles.avatarCompact,
          { backgroundColor: palette.avatarBg },
        ]}
      >
        <Text style={[styles.avatarText, compact && styles.avatarTextCompact]}>
          {initial}
        </Text>
      </View>
      <Text
        style={[
          styles.label,
          compact && styles.labelCompact,
          { color: palette.mutedText },
        ]}
        numberOfLines={1}
      >
        {prefix ? `${prefix} ` : ''}
        <Text style={[styles.nameStrong, { color: palette.text }]}>
          {cleanName}
        </Text>
        {suffix ? ` ${suffix}` : ''}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingLeft: 3,
    paddingRight: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '100%',
  },
  pillCompact: {
    gap: 4,
    paddingLeft: 2.5,
    paddingRight: 7.5,
    paddingVertical: 2,
  },
  avatar: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCompact: {
    width: 15,
    height: 15,
    borderRadius: 8,
  },
  avatarText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  avatarTextCompact: {
    fontSize: 8.5,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  labelCompact: {
    fontSize: 10,
  },
  nameStrong: {
    fontWeight: '800',
  },
});
