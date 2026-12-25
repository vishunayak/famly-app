import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { useFamlyV1 } from '../../context/FamlyV1Context';
import { ScreenContainer } from '../../components/ScreenContainer';
import { FamlyLogo } from '../../components/FamlyLogo';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { COLORS, GRADIENTS, RADIUS, SPACING } from '../../theme/colors';

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export const OnboardingV1Screen: React.FC = () => {
  const { showToast } = useApp();
  const {
    childName,
    childPhone,
    setChildInfo,
    parentPhone,
    setParentPhone,
    parentPinCode,
    setParentPinCode,
    emergencyProfile,
    updateEmergencyProfile,
    rules,
    toggleRule,
    preferredStores,
    togglePreferredStore,
    completeOnboarding,
  } = useFamlyV1();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [parentLinked, setParentLinked] = useState(false);

  const handleSendChildOtp = () => {
    setOtpSent(true);
    setOtpCode('1234');
    showToast('Mock OTP auto-filled (1234)', 'info');
  };

  const handleVerifyChildOtp = () => {
    if (otpCode.length < 4) return;
    showToast(`Welcome, ${childName.trim() || 'Arjun'}!`, 'success');
    setStep(2);
  };

  const handleLinkParentWhatsApp = () => {
    setParentLinked(true);
    showToast(
      `${emergencyProfile.parentName || 'Parent'} verified via WhatsApp`,
      'success'
    );
  };

  const handleFinish = () => {
    completeOnboarding();
    showToast('Famly is ready for your family!', 'success');
  };

  return (
    <ScreenContainer>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        {/* Calm Header with Progress Dots & Skip */}
        <View style={styles.topRow}>
          {step > 1 ? (
            <Pressable
              onPress={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3)}
              hitSlop={10}
              style={styles.backBtn}
            >
              <Ionicons name="chevron-back" size={19} color={COLORS.textPrimary} />
            </Pressable>
          ) : (
            <View style={{ width: 34 }} />
          )}

          <View style={styles.dotsRow}>
            {[1, 2, 3].map((d) => (
              <View
                key={d}
                style={[
                  styles.dot,
                  d === step && styles.dotActive,
                  d < step && styles.dotDone,
                ]}
              />
            ))}
          </View>

          <Pressable
            onPress={() => {
              completeOnboarding();
              showToast('Jumped straight into demo', 'info');
            }}
            hitSlop={10}
          >
            <Text style={styles.skipText}>Skip</Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* STEP 1: Welcome & Your Phone (+91 OTP) */}
          {step === 1 ? (
            <>
              <LinearGradient
                colors={GRADIENTS.heroDark}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.heroBanner}
              >
                <View style={styles.logoWrap}>
                  <FamlyLogo size={46} />
                </View>
                <Text style={styles.heroWordmark}>
                  famly<Text style={{ color: '#6EE7B7' }}>.</Text>
                </Text>
                <Text style={styles.heroTagline}>
                  One calm app for you. Your family never installs anything — they
                  just send WhatsApp voice notes.
                </Text>
                <View style={styles.pillarRow}>
                  {['Voice → Cart', 'Health Sync', 'Emergency ID'].map((p) => (
                    <View key={p} style={styles.pillarPill}>
                      <Text style={styles.pillarText}>{p}</Text>
                    </View>
                  ))}
                </View>
              </LinearGradient>

              <Card style={styles.card}>
                <Text style={styles.stepKicker}>STEP 1 OF 3 • YOUR PHONE</Text>
                <Text style={styles.cardTitle}>Sign in as the family coordinator</Text>
                <Text style={styles.cardSub}>
                  Mock mode — no real SMS sent, instant verification.
                </Text>

                <View style={styles.field}>
                  <Text style={styles.label}>Your First Name</Text>
                  <TextInput
                    value={childName}
                    onChangeText={(txt) => setChildInfo(txt, childPhone)}
                    placeholder="Arjun"
                    placeholderTextColor={COLORS.textMuted}
                    style={styles.input}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>Mobile Number</Text>
                  <View style={styles.phoneRow}>
                    <View style={styles.ccBox}>
                      <Text style={styles.ccText}>IN +91</Text>
                    </View>
                    <TextInput
                      value={childPhone}
                      onChangeText={(txt) => setChildInfo(childName, txt)}
                      keyboardType="phone-pad"
                      placeholder="98200 11223"
                      placeholderTextColor={COLORS.textMuted}
                      style={[styles.input, { flex: 1 }]}
                    />
                  </View>
                </View>

                {otpSent ? (
                  <>
                    <View style={styles.field}>
                      <Text style={styles.label}>Enter 4-Digit OTP</Text>
                      <TextInput
                        value={otpCode}
                        onChangeText={(t) =>
                          setOtpCode(t.replace(/[^0-9]/g, '').slice(0, 4))
                        }
                        keyboardType="number-pad"
                        maxLength={4}
                        placeholder="1234"
                        placeholderTextColor={COLORS.textMuted}
                        style={[styles.input, styles.otpInput]}
                      />
                    </View>
                    <Button
                      label="Verify & Continue →"
                      icon="checkmark-circle-outline"
                      fullWidth
                      disabled={otpCode.length < 4}
                      onPress={handleVerifyChildOtp}
                    />
                  </>
                ) : (
                  <Button
                    label="Send OTP →"
                    icon="arrow-forward"
                    fullWidth
                    onPress={handleSendChildOtp}
                  />
                )}
              </Card>
            </>
          ) : null}

          {/* STEP 2: Add Parent & WhatsApp Link */}
          {step === 2 ? (
            <>
              <LinearGradient
                colors={GRADIENTS.heroDark}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.stepBanner}
              >
                <Text style={styles.stepBannerKicker}>STEP 2 OF 3</Text>
                <Text style={styles.stepBannerTitle}>
                  Add your first family member
                </Text>
                <Text style={styles.stepBannerSub}>
                  Add Amma, Papa, spouse or anyone later from your Profile. Everything
                  syncs to Home, Cart &amp; Emergency ID.
                </Text>
              </LinearGradient>

              <Card style={styles.card}>
                <View style={styles.field}>
                  <Text style={styles.label}>Family Member Name</Text>
                  <TextInput
                    value={emergencyProfile.parentName}
                    onChangeText={(txt) =>
                      updateEmergencyProfile({ parentName: txt })
                    }
                    placeholder="Ramesh Deshmukh (Papa)"
                    placeholderTextColor={COLORS.textMuted}
                    style={styles.input}
                  />
                </View>

                <View style={styles.twoCol}>
                  <View style={[styles.field, { flex: 1.2 }]}>
                    <Text style={styles.label}>WhatsApp Number</Text>
                    <TextInput
                      value={parentPhone}
                      onChangeText={setParentPhone}
                      keyboardType="phone-pad"
                      placeholder="98201 44120"
                      placeholderTextColor={COLORS.textMuted}
                      style={styles.input}
                    />
                  </View>
                  <View style={[styles.field, { flex: 0.8 }]}>
                    <Text style={styles.label}>Delivery PIN</Text>
                    <TextInput
                      value={parentPinCode}
                      onChangeText={(t) =>
                        setParentPinCode(t.replace(/[^0-9]/g, '').slice(0, 6))
                      }
                      keyboardType="number-pad"
                      placeholder="560001"
                      placeholderTextColor={COLORS.textMuted}
                      style={styles.input}
                    />
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>Blood Group (for Emergency ID)</Text>
                  <View style={styles.chipWrap}>
                    {BLOOD_GROUPS.map((bg) => {
                      const active = emergencyProfile.bloodGroup === bg;
                      return (
                        <Pressable
                          key={bg}
                          onPress={() => updateEmergencyProfile({ bloodGroup: bg })}
                          style={[styles.bgChip, active && styles.bgChipActive]}
                        >
                          <Text
                            style={[
                              styles.bgChipText,
                              active && { color: '#FFFFFF' },
                            ]}
                          >
                            {bg}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {parentLinked ? (
                  <View style={styles.linkedBox}>
                    <Ionicons name="checkmark-circle" size={18} color="#047857" />
                    <Text style={styles.linkedText}>
                      {emergencyProfile.parentName || 'Parent'} verified on
                      WhatsApp (+91 {parentPhone}) — zero app needed!
                    </Text>
                  </View>
                ) : (
                  <Button
                    label="Send WhatsApp Consent Link"
                    variant="secondary"
                    icon="logo-whatsapp"
                    fullWidth
                    onPress={handleLinkParentWhatsApp}
                  />
                )}

                <Button
                  label="Next: Rules & Preferred Apps →"
                  fullWidth
                  onPress={() => setStep(3)}
                />
              </Card>
            </>
          ) : null}

          {/* STEP 3: Family Rules & Preferred Apps */}
          {step === 3 ? (
            <>
              <LinearGradient
                colors={GRADIENTS.heroDark}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.stepBanner}
              >
                <Text style={styles.stepBannerKicker}>STEP 3 OF 3</Text>
                <Text style={styles.stepBannerTitle}>
                  Set rules &amp; your preferred apps
                </Text>
                <Text style={styles.stepBannerSub}>
                  Famly applies these automatically whenever a WhatsApp voice note
                  arrives. You can change them anytime.
                </Text>
              </LinearGradient>

              <Card style={styles.card}>
                <Text style={styles.label}>ACTIVE FAMILY RULES</Text>
                <View style={styles.rulesGrid}>
                  {rules.map((rule) => (
                    <Pressable
                      key={rule.key}
                      onPress={() => toggleRule(rule.key)}
                      style={[styles.ruleTile, rule.enabled && styles.ruleTileOn]}
                    >
                      <Ionicons
                        name={rule.enabled ? 'checkmark-circle' : 'ellipse-outline'}
                        size={17}
                        color={rule.enabled ? '#047857' : COLORS.textMuted}
                      />
                      <Text
                        style={[
                          styles.ruleTileTitle,
                          rule.enabled && { color: '#065F46' },
                        ]}
                      >
                        {rule.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={[styles.label, { marginTop: 8 }]}>
                  YOUR EXISTING SHOPPING APPS
                </Text>
                <View style={styles.storesStack}>
                  {(
                    [
                      {
                        key: 'tata_1mg',
                        name: 'Tata 1mg',
                        sub: 'Telma 40, Ecosprin 75 & Rx refills',
                        icon: 'medkit' as const,
                        color: '#0F766E',
                      },
                      {
                        key: 'amazon_pharmacy',
                        name: 'Amazon Pharmacy',
                        sub: 'Shelcal 500mg, Accu-Chek strips & staples',
                        icon: 'bag-handle' as const,
                        color: '#B45309',
                      },
                      {
                        key: 'firstclub',
                        name: 'FirstClub',
                        sub: 'Fresh veggies, greens & daily essentials',
                        icon: 'leaf' as const,
                        color: '#059669',
                      },
                    ] as const
                  ).map((store) => {
                    const active = preferredStores[store.key];
                    return (
                      <Pressable
                        key={store.key}
                        onPress={() => togglePreferredStore(store.key)}
                        style={[
                          styles.storeTile,
                          active && styles.storeTileOn,
                        ]}
                      >
                        <Ionicons
                          name={store.icon}
                          size={19}
                          color={store.color}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.storeName}>{store.name}</Text>
                          <Text style={styles.storeSub}>{store.sub}</Text>
                        </View>
                        <Ionicons
                          name={active ? 'checkbox' : 'square-outline'}
                          size={20}
                          color={active ? '#059669' : COLORS.textMuted}
                        />
                      </Pressable>
                    );
                  })}
                </View>

                <Button
                  label="Finish & Open Famly →"
                  icon="checkmark-circle"
                  fullWidth
                  size="lg"
                  onPress={handleFinish}
                  style={{ marginTop: 6 }}
                />
              </Card>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: 8,
    paddingBottom: 10,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.borderStrong,
  },
  dotActive: {
    width: 24,
    backgroundColor: COLORS.primary,
  },
  dotDone: {
    backgroundColor: '#10B981',
  },
  skipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 40,
    gap: 12,
  },
  heroBanner: {
    borderRadius: 26,
    padding: 22,
    alignItems: 'center',
    gap: 8,
  },
  logoWrap: {
    marginBottom: 2,
  },
  heroWordmark: {
    fontSize: 32,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -1,
  },
  heroTagline: {
    fontSize: 13.2,
    color: 'rgba(255,255,255,0.82)',
    textAlign: 'center',
    lineHeight: 19,
  },
  pillarRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
  },
  pillarPill: {
    backgroundColor: 'rgba(16,185,129,0.2)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillarText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#A7F3D0',
  },
  stepBanner: {
    borderRadius: 22,
    padding: 18,
    gap: 5,
  },
  stepBannerKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: '#6EE7B7',
    letterSpacing: 0.9,
  },
  stepBannerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  stepBannerSub: {
    fontSize: 12.2,
    color: 'rgba(255,255,255,0.78)',
    lineHeight: 17,
  },
  card: {
    gap: 11,
  },
  stepKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.7,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: -4,
  },
  cardSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: -6,
  },
  field: {
    gap: 4,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  otpInput: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 8,
    textAlign: 'center',
  },
  phoneRow: {
    flexDirection: 'row',
    gap: 8,
  },
  ccBox: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  ccText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 8,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  bgChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  bgChipActive: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
  },
  bgChipText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  linkedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 10,
  },
  linkedText: {
    flex: 1,
    fontSize: 11.8,
    fontWeight: '700',
    color: '#065F46',
    lineHeight: 16,
  },
  rulesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ruleTile: {
    width: '48.2%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 11,
  },
  ruleTileOn: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  ruleTileTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textSecondary,
    flexShrink: 1,
  },
  storesStack: {
    gap: 8,
  },
  storeTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 11,
  },
  storeTileOn: {
    backgroundColor: '#F0FDF9',
    borderColor: '#6EE7B7',
  },
  storeName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  storeSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
});
