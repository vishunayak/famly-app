import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { COLORS, RADIUS, SPACING } from '../theme/colors';
import { Badge } from './Badge';
import { Button } from './Button';

export const CitationModal: React.FC = () => {
  const { activeCitation, closeCitation, showToast } = useApp();

  if (!activeCitation) return null;

  return (
    <Modal
      visible={Boolean(activeCitation)}
      transparent
      animationType="slide"
      onRequestClose={closeCitation}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeCitation} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.iconWrap}>
              <Ionicons name="document-text" size={20} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Badge compact tone="primary" label="Verified AI Citation" />
              <Text style={styles.title}>{activeCitation.documentTitle}</Text>
            </View>
            <Pressable onPress={closeCitation} hitSlop={10}>
              <Ionicons name="close" size={22} color={COLORS.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            <View style={styles.metaGrid}>
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>Issued By</Text>
                <Text style={styles.metaVal}>{activeCitation.issuer}</Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>Document Date</Text>
                <Text style={styles.metaVal}>{activeCitation.date}</Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>Reference</Text>
                <Text style={styles.metaVal}>{activeCitation.pageRef}</Text>
              </View>
            </View>

            <View style={styles.excerptBox}>
              <Text style={styles.excerptHeader}>EXTRACTED SOURCE EXCERPT</Text>
              <Text style={styles.excerptText}>“{activeCitation.excerpt}”</Text>
            </View>

            <Text style={styles.highlightsHeader}>Key Takeaways</Text>
            {activeCitation.highlights.map((h, i) => (
              <View key={i} style={styles.highlightRow}>
                <Ionicons name="checkmark-circle" size={16} color={COLORS.emerald} />
                <Text style={styles.highlightText}>{h}</Text>
              </View>
            ))}
          </ScrollView>

          <View style={styles.footer}>
            <Button
              label="Download Mock PDF"
              variant="outline"
              icon="download-outline"
              onPress={() => {
                showToast(`Mock PDF saved: ${activeCitation.documentTitle}`, 'info');
              }}
              style={{ flex: 1 }}
            />
            <Button label="Done" onPress={closeCitation} style={{ flex: 1 }} />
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
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    maxHeight: '80%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
    alignSelf: 'center',
    marginBottom: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 5,
  },
  body: {
    marginBottom: SPACING.md,
  },
  metaGrid: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  metaItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  metaLabel: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  metaVal: {
    fontSize: 12.5,
    color: COLORS.textPrimary,
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
  },
  excerptBox: {
    backgroundColor: COLORS.surfaceWarm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.amber,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  excerptHeader: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.amber,
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  excerptText: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textPrimary,
    fontStyle: 'italic',
  },
  highlightsHeader: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  highlightText: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    gap: SPACING.sm + 2,
    paddingTop: SPACING.sm,
  },
});
