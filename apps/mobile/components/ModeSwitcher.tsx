import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { COLORS, RADIUS, SPACING } from '../theme/colors';

interface ModeSwitcherProps {
  compact?: boolean;
}

export const ModeSwitcher: React.FC<ModeSwitcherProps> = ({ compact = false }) => {
  const { personaMode, setPersonaMode } = useApp();

  return (
    <View style={[styles.container, compact && styles.compactContainer]}>
      <Pressable
        onPress={() => personaMode !== 'child' && setPersonaMode('child')}
        accessibilityRole="button"
        accessibilityLabel="Adult Child Mode"
        style={[
          styles.option,
          compact && styles.compactOption,
          personaMode === 'child' && styles.optionActive,
        ]}
      >
        <Ionicons
          name="person"
          size={compact ? 11 : 13}
          color={personaMode === 'child' ? '#FFFFFF' : COLORS.textMuted}
        />
        <Text
          style={[
            styles.label,
            compact && styles.compactLabel,
            personaMode === 'child' && styles.labelActive,
          ]}
        >
          {compact ? 'Child' : 'Child Mode'}
        </Text>
      </Pressable>

      <Pressable
        onPress={() => personaMode !== 'parent' && setPersonaMode('parent')}
        accessibilityRole="button"
        accessibilityLabel="Parent Mode"
        style={[
          styles.option,
          compact && styles.compactOption,
          personaMode === 'parent' && styles.optionActiveParent,
        ]}
      >
        <Ionicons
          name="heart"
          size={compact ? 11 : 13}
          color={personaMode === 'parent' ? '#FFFFFF' : COLORS.textMuted}
        />
        <Text
          style={[
            styles.label,
            compact && styles.compactLabel,
            personaMode === 'parent' && styles.labelActive,
          ]}
        >
          {compact ? 'Parent' : 'Parent Mode'}
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: '#E8EEEB',
    borderRadius: RADIUS.pill,
    padding: 3,
  },
  compactContainer: {
    padding: 2.5,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  compactOption: {
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  optionActive: {
    backgroundColor: COLORS.obsidian,
  },
  optionActiveParent: {
    backgroundColor: COLORS.emerald,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  compactLabel: {
    fontSize: 11,
  },
  labelActive: {
    color: '#FFFFFF',
  },
});
