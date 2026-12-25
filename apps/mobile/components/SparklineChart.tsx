import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LabTrendSeries } from '../types';
import { COLORS, RADIUS, SPACING } from '../theme/colors';
import { Badge } from './Badge';

interface SparklineChartProps {
  series: LabTrendSeries;
  onOpenCitation: (citationId: string) => void;
}

export const SparklineChart: React.FC<SparklineChartProps> = ({
  series,
  onOpenCitation,
}) => {
  const values = series.points.map((p) => p.value);
  const minVal = Math.min(...values) * 0.88;
  const maxVal = Math.max(...values, series.maxThreshold) * 1.06;
  const range = Math.max(0.01, maxVal - minVal);
  const latest = series.points[series.points.length - 1];
  const prev = series.points[0];
  const delta = latest.value - prev.value;

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.titleCol}>
          <Text style={styles.name}>{series.name}</Text>
          <Text style={styles.meta}>
            {series.member} • {series.normalRange}
          </Text>
        </View>
        <View style={styles.valueCol}>
          <Text
            style={[
              styles.latestValue,
              latest.flagged ? { color: COLORS.amber } : { color: COLORS.emerald },
            ]}
          >
            {latest.value}
            <Text style={styles.unit}> {series.unit}</Text>
          </Text>
          <Badge
            compact
            tone={latest.flagged ? 'amber' : 'success'}
            label={`${delta >= 0 ? '+' : ''}${delta.toFixed(2).replace(/\.00$/, '')} (12m)`}
          />
        </View>
      </View>

      <View style={styles.chartArea}>
        {series.points.map((pt, idx) => {
          const pct = Math.max(18, Math.min(100, ((pt.value - minVal) / range) * 100));
          const isLatest = idx === series.points.length - 1;
          const barColor = pt.flagged
            ? isLatest
              ? COLORS.coral
              : COLORS.amber
            : COLORS.primary;

          return (
            <View key={pt.month} style={styles.barSlot}>
              <Text
                style={[
                  styles.barValue,
                  isLatest && styles.barValueLatest,
                ]}
              >
                {pt.value}
              </Text>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${pct}%`,
                      backgroundColor: barColor,
                      opacity: isLatest ? 1 : pt.flagged ? 0.78 : 0.65,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.barMonth, isLatest && styles.barMonthLatest]}>
                {pt.month}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={styles.footer}>
        <Text style={styles.note}>{series.latestNote}</Text>
        <Pressable
          onPress={() => onOpenCitation(series.citationId)}
          style={({ pressed }) => [styles.citePill, pressed && { opacity: 0.75 }]}
        >
          <Ionicons name="document-text-outline" size={12} color={COLORS.primaryDark} />
          <Text style={styles.citeText}>Source: Lab Report, Oct 2026</Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.md,
  },
  titleCol: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  meta: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  valueCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  latestValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  unit: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  chartArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 118,
    paddingTop: SPACING.sm,
    paddingHorizontal: 2,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  barSlot: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
  },
  barValue: {
    fontSize: 10.5,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginBottom: 4,
  },
  barValueLatest: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  barTrack: {
    width: 24,
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 6,
  },
  barMonth: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 6,
    marginBottom: 6,
    fontWeight: '500',
  },
  barMonthLatest: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  footer: {
    gap: 8,
  },
  note: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  citePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  citeText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.primaryDark,
  },
});
