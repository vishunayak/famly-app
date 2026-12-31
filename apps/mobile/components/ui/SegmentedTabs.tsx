import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS, SHADOWS } from '../../theme/colors';

export interface SegmentedTabOption<T extends string> {
  key: T;
  label: string;
  count?: number;
}

interface SegmentedTabsProps<T extends string> {
  options: Array<SegmentedTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
}

/**
 * Single unified segmented pill switcher for Cart, Bills, Health, and Home.
 */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
}: SegmentedTabsProps<T>) {
  return (
    <View style={styles.track}>
      {options.map((opt) => {
        const active = opt.key === value;
        const text = opt.count !== undefined && opt.count > 0 ? `${opt.label} (${opt.count})` : opt.label;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onChange(opt.key)}
            style={({ pressed }) => [
              styles.tab,
              active && styles.tabActive,
              pressed && !active && { opacity: 0.72 },
            ]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
              {text}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: 'rgba(223, 236, 232, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.10)',
    borderRadius: 15,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    minHeight: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  tabActive: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderTopColor: '#FFFFFF',
    borderColor: 'rgba(15, 118, 110, 0.10)',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.10,
    shadowRadius: 8,
    elevation: 2,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#526B68',
  },
  labelActive: {
    fontWeight: '800',
    color: '#0B1F1E',
  },
});
