import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AiSwapOffer } from '../types';
import { COLORS, RADIUS, SPACING } from '../theme/colors';
import { Badge } from './Badge';
import { Button } from './Button';

interface ProductCompareModalProps {
  swap: AiSwapOffer | null;
  onClose: () => void;
  onToggleSwap: (swapId: string) => void;
}

export const ProductCompareModal: React.FC<ProductCompareModalProps> = ({
  swap,
  onClose,
  onToggleSwap,
}) => {
  if (!swap || !swap.comparison) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headRow}>
            <View style={{ flex: 1 }}>
              <Badge
                compact
                tone="primary"
                icon="shield-checkmark"
                label="Verified Source Comparison"
              />
              <Text style={styles.title}>Compare Before Switching</Text>
              <Text style={styles.sourceText}>
                Source: {swap.comparison.sourceLabel}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={COLORS.textMuted} />
            </Pressable>
          </View>

          {/* Column Header Cards */}
          <View style={styles.colHeaders}>
            <View style={styles.colHeadBox}>
              <Text style={styles.colKicker}>CURRENT</Text>
              <Text style={styles.colTitle} numberOfLines={2}>
                {swap.fromName}
              </Text>
              <Text style={styles.colPrice}>₹{swap.fromPrice}</Text>
            </View>
            <View style={[styles.colHeadBox, styles.colHeadAi]}>
              <Text style={[styles.colKicker, { color: COLORS.emerald }]}>
                AI PICK • SAVE ₹{swap.savingsAmount}
              </Text>
              <Text style={[styles.colTitle, { color: COLORS.textPrimary }]} numberOfLines={2}>
                {swap.toName}
              </Text>
              <Text style={[styles.colPrice, { color: COLORS.emerald }]}>
                ₹{swap.toPrice}
              </Text>
            </View>
          </View>

          <ScrollView style={styles.tableArea} showsVerticalScrollIndicator={false}>
            {swap.comparison.rows.map((row) => (
              <View key={row.metric} style={styles.tr}>
                <Text style={styles.tdMetric}>{row.metric}</Text>
                <View style={styles.tdPair}>
                  <Text style={styles.tdCur}>{row.currentVal}</Text>
                  <View
                    style={[
                      styles.tdAiBox,
                      row.highlight === 'better' && styles.tdAiBetter,
                    ]}
                  >
                    <Text
                      style={[
                        styles.tdAi,
                        row.highlight === 'better' && { color: COLORS.emerald },
                      ]}
                    >
                      {row.aiVal}
                    </Text>
                    {row.highlight === 'match' ? (
                      <Ionicons name="checkmark-circle" size={12} color={COLORS.primary} />
                    ) : null}
                  </View>
                </View>
              </View>
            ))}

            <View style={styles.verifiedBar}>
              <Ionicons name="document-text-outline" size={14} color={COLORS.primaryDark} />
              <Text style={styles.verifiedText}>
                {swap.comparison.verifiedBy} — {swap.comparison.note}
              </Text>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Button
              label={swap.applied ? 'Keep AI Pick' : 'Keep Current'}
              variant="outline"
              onPress={onClose}
              style={{ flex: 1 }}
            />
            <Button
              label={
                swap.applied
                  ? 'Undo Swap'
                  : `Switch & Save ₹${swap.savingsAmount}`
              }
              variant={swap.applied ? 'secondary' : 'primary'}
              onPress={() => {
                onToggleSwap(swap.id);
                onClose();
              }}
              style={{ flex: 1.25 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  sheet: {
    width: '100%',
    maxWidth: 404,
    maxHeight: '86%',
    backgroundColor: COLORS.surface,
    borderRadius: 26,
    padding: 16,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
    alignSelf: 'center',
    marginBottom: 10,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 5,
  },
  sourceText: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 1,
  },
  colHeaders: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  colHeadBox: {
    flex: 1,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 14,
    padding: 10,
    gap: 3,
  },
  colHeadAi: {
    backgroundColor: COLORS.emeraldLight,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  colKicker: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.6,
  },
  colTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  colPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textMuted,
    marginTop: 2,
  },
  tableArea: {
    maxHeight: 280,
    marginBottom: 12,
  },
  tr: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
    gap: 4,
  },
  tdMetric: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tdPair: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  tdCur: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tdAiBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
    backgroundColor: COLORS.background,
  },
  tdAiBetter: {
    backgroundColor: COLORS.emeraldLight,
  },
  tdAi: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
    flexShrink: 1,
  },
  verifiedBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: COLORS.primaryLight,
    borderRadius: 12,
    padding: 10,
    marginTop: 10,
  },
  verifiedText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.primaryDark,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    gap: 8,
  },
});
