import React from 'react';
import { APP_CONFIG } from '../../services/apiClient';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { OnboardingStackParamList } from '../../types';
import { MODULE_OPTIONS } from '../../data/mockData';
import { useApp } from '../../context/AppContext';
import { ScreenContainer } from '../../components/ScreenContainer';
import { COLORS, GRADIENTS, RADIUS, SHADOWS } from '../../theme/colors';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'ModulePicker'>;

export const ModulePickerScreen: React.FC<Props> = ({ navigation }) => {
  const {
    enabledModules,
    toggleModule,
    monthlyPrice,
    completeOnboarding,
    verifiedFamilySummary,
  } = useApp();

  return (
    <ScreenContainer edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.progressRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={18} color={COLORS.textPrimary} />
          </Pressable>
          <View style={styles.dotsRow}>
            <View style={[styles.dot, styles.dotDone]} />
            <View style={[styles.dot, styles.dotDone]} />
            <View style={[styles.dot, styles.dotActive]} />
          </View>
          <Text style={styles.stepText}>3 / 3</Text>
        </View>

        <Text style={styles.title}>Choose Your Modules</Text>
        <Text style={styles.subtitle}>
          Tailored for {verifiedFamilySummary}. Navigation & cards update live.
        </Text>

        {/* Live Dock Preview */}
        <View style={styles.dockPreview}>
          <Text style={styles.dockLabel}>LIVE BOTTOM DOCK PREVIEW</Text>
          <View style={styles.dockChips}>
            <View style={styles.dockChip}>
              <Ionicons name="home" size={11} color="#6EE7B7" />
              <Text style={styles.dockChipText}>Home</Text>
            </View>
            {MODULE_OPTIONS.filter((m) => enabledModules.includes(m.key)).map((m) => (
              <View key={m.key} style={styles.dockChip}>
                <Ionicons
                  name={m.icon as keyof typeof Ionicons.glyphMap}
                  size={11}
                  color="#6EE7B7"
                />
                <Text style={styles.dockChipText}>{m.shortTitle}</Text>
              </View>
            ))}
            <View style={styles.dockChip}>
              <Ionicons name="person" size={11} color="#6EE7B7" />
              <Text style={styles.dockChipText}>Profile</Text>
            </View>
          </View>
        </View>

        <View style={styles.modulesList}>
          {MODULE_OPTIONS.map((mod) => {
            const active = enabledModules.includes(mod.key);
            return (
              <Pressable
                key={mod.key}
                onPress={() => toggleModule(mod.key)}
                style={[styles.modCard, active && styles.modCardActive]}
              >
                <View style={styles.modTop}>
                  <View
                    style={[
                      styles.iconTile,
                      { backgroundColor: active ? mod.accentBg : COLORS.surfaceMuted },
                    ]}
                  >
                    <Ionicons
                      name={mod.icon as keyof typeof Ionicons.glyphMap}
                      size={20}
                      color={active ? mod.accentColor : COLORS.textMuted}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modTitle}>{mod.title}</Text>
                    <Text style={styles.modTagline}>{mod.tagline}</Text>
                  </View>
                  <Switch
                    value={active}
                    onValueChange={() => toggleModule(mod.key)}
                    trackColor={{ false: COLORS.borderStrong, true: '#A7DFD7' }}
                    thumbColor={active ? COLORS.primary : COLORS.surface}
                  />
                </View>
                <Text style={styles.modDesc}>{mod.description}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Dark Floating Launch Bar */}
      <View style={styles.footerOuter}>
        <LinearGradient
          colors={GRADIENTS.heroDark}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.footerBar}
        >
          <View>
            <Text style={styles.priceMeta}>
              {enabledModules.length} of 4 modules {enabledModules.length === 4 ? '• Best Value' : ''}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 2 }}>
              <Text style={styles.priceBig}>₹{monthlyPrice}</Text>
              <Text style={styles.priceUnit}>/mo</Text>
            </View>
          </View>

          <Pressable
            onPress={completeOnboarding}
            style={({ pressed }) => [styles.launchBtn, pressed && { opacity: 0.88 }]}
          >
            <Text style={styles.launchText}>Launch {APP_CONFIG.appName}</Text>
            <Ionicons name="arrow-forward" size={16} color="#06201E" />
          </Pressable>
        </LinearGradient>
      </View>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    padding: 16,
    paddingBottom: 110,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 5,
  },
  dot: {
    width: 14,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
  },
  dotDone: {
    backgroundColor: COLORS.primaryMuted,
  },
  dotActive: {
    width: 28,
    backgroundColor: COLORS.primary,
  },
  stepText: {
    marginLeft: 'auto',
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  title: {
    fontSize: 25,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: 14,
  },
  dockPreview: {
    backgroundColor: COLORS.obsidian,
    borderRadius: 18,
    padding: 12,
    marginBottom: 14,
  },
  dockLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.52)',
    letterSpacing: 1,
    marginBottom: 8,
  },
  dockChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dockChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16,185,129,0.18)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  dockChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modulesList: {
    gap: 10,
  },
  modCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
    ...SHADOWS.soft,
  },
  modCardActive: {
    borderColor: COLORS.primary,
    ...SHADOWS.card,
  },
  modTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  modTagline: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  modDesc: {
    fontSize: 12.5,
    lineHeight: 17.5,
    color: COLORS.textSecondary,
  },
  footerOuter: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 12,
  },
  footerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 14,
    ...SHADOWS.floating,
  },
  priceMeta: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6EE7B7',
  },
  priceBig: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.6,
  },
  priceUnit: {
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.72)',
    fontWeight: '600',
  },
  launchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#6EE7B7',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  launchText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#06201E',
  },
});
