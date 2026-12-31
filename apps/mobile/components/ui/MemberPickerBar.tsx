import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS } from '../../theme/colors';

export interface MemberPickerItem {
  id: string;
  label: string;
}

interface MemberPickerBarProps {
  members: MemberPickerItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  showAll?: boolean;
  allLabel?: string;
  onAddMember?: () => void;
}

/**
 * Scrollable, consistent family member pill switcher that gracefully supports 5+ members.
 */
export const MemberPickerBar: React.FC<MemberPickerBarProps> = ({
  members,
  selectedId,
  onSelect,
  showAll = false,
  allLabel = 'All',
  onAddMember,
}) => {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {showAll ? (
        <Pressable
          onPress={() => onSelect('all')}
          style={({ pressed }) => [
            styles.chip,
            selectedId === 'all' && styles.chipActive,
            pressed && { opacity: 0.8 },
          ]}
          hitSlop={4}
        >
          <Text style={[styles.label, selectedId === 'all' && styles.labelActive]}>
            {allLabel}
          </Text>
        </Pressable>
      ) : null}

      {members.map((m) => {
        const active = m.id === selectedId;
        return (
          <Pressable
            key={m.id}
            onPress={() => onSelect(m.id)}
            style={({ pressed }) => [
              styles.chip,
              active && styles.chipActive,
              pressed && { opacity: 0.8 },
            ]}
            hitSlop={4}
          >
            <View style={[styles.dot, active && styles.dotActive]} />
            <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
              {m.label}
            </Text>
          </Pressable>
        );
      })}

      {onAddMember ? (
        <Pressable
          onPress={onAddMember}
          style={({ pressed }) => [styles.addChip, pressed && { opacity: 0.78 }]}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Add family member"
        >
          <Ionicons name="add" size={15} color={COLORS.primary} />
          <Text style={styles.addLabel}>Add</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.14)',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 1,
  },
  chipActive: {
    backgroundColor: '#0F766E',
    borderColor: '#0D655E',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 3,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#99F6E4',
  },
  dotActive: {
    backgroundColor: '#CCFBF1',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#3F5654',
  },
  labelActive: {
    color: '#FFFFFF',
  },
  addChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    backgroundColor: '#E8F7F3',
    borderWidth: 1,
    borderColor: '#A7DFD7',
  },
  addLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F766E',
  },
});
