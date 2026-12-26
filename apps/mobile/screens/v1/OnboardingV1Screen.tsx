import React, { useEffect, useState } from 'react';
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
import { authAdapter } from '../../services/authAdapter';
import { apiClient } from '../../services/apiClient';
import { ScreenContainer } from '../../components/ScreenContainer';
import { FamlyLogo } from '../../components/FamlyLogo';
import { Button } from '../../components/Button';
import { PlatformLogo } from '../../components/PlatformLogo';
import { Card } from '../../components/Card';
import { COLORS, GRADIENTS, RADIUS, SPACING } from '../../theme/colors';

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
const RELATIONSHIPS = ['Mom', 'Dad', 'Spouse', 'Sibling', 'Grandparent', 'Child'];
const FALLBACK_PREFS = [
  { key: 'bp_low_sodium', label: 'BP / Low Sodium' },
  { key: 'diabetic_friendly', label: 'Diabetic Friendly' },
  { key: 'gluten_free', label: 'Gluten-Free' },
  { key: 'no_curd', label: 'No Curd' },
  { key: 'pure_veg', label: 'Pure Veg' },
  { key: 'jain_no_onion_garlic', label: 'Jain (No Onion/Garlic)' },
  { key: 'lactose_free', label: 'Lactose-Free' },
  { key: 'zero_added_sugar', label: 'No Added Sugar' },
  { key: 'fresh_firstclub', label: 'Fresh → FirstClub' },
];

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
    addFamilyMember,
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
  const [selectedRelation, setSelectedRelation] = useState('');
  const [selectedPrefs, setSelectedPrefs] = useState<string[]>([]);
  const [connectedApps, setConnectedApps] = useState<string[]>([]);
  const [availablePrefs, setAvailablePrefs] = useState<Array<{ key: string; label: string }>>(FALLBACK_PREFS);
  const [availablePlatforms, setAvailablePlatforms] = useState([
    { key: 'tata_1mg', name: 'Tata 1mg', sub: 'Medicines & Rx refills', icon: 'medkit' as const, color: '#0F766E' },
    { key: 'amazon_pharmacy', name: 'Amazon', sub: 'Pharmacy, Fresh & Daily', icon: 'bag-handle' as const, color: '#B45309' },
    { key: 'firstclub', name: 'FirstClub', sub: 'Fresh veggies & daily essentials', icon: 'leaf' as const, color: '#059669' },
    { key: 'blinkit', name: 'Blinkit', sub: 'Quick groceries & staples', icon: 'flash' as const, color: '#D97706' },
    { key: 'zepto', name: 'Zepto', sub: '10-min groceries & essentials', icon: 'timer' as const, color: '#7C3AED' },
  ]);

  useEffect(() => {
    let mounted = true;
    apiClient
      .getDefaultPreferences()
      .then((res) => {
        if (mounted && res.preferences?.length) {
          setAvailablePrefs(res.preferences.map((p) => ({ key: p.key, label: p.label })));
        }
      })
      .catch(() => undefined);
    apiClient
      .listPlatforms()
      .then((res) => {
        if (mounted && res.platforms?.length) {
          setAvailablePlatforms((prev) =>
            res.platforms.map((p) => {
              const existing = prev.find((x) => x.key === p.key);
              return (
                existing || {
                  key: p.key,
                  name: p.displayName,
                  sub: p.categories.join(', '),
                  icon: 'bag-handle' as const,
                  color: '#0F766E',
                }
              );
            })
          );
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);
  const [addedMembers, setAddedMembers] = useState<
    Array<{
      name: string;
      relation: string;
      phone: string;
      pinCode: string;
      bloodGroup: string;
      prefs: string[];
      whatsappSent: boolean;
    }>
  >([]);

  const handleSendChildOtp = async () => {
    if (childName.trim().length < 2) {
      showToast('Enter your first name (at least 2 characters)', 'warning');
      return;
    }
    const digits = childPhone.replace(/\D/g, '');
    if (digits.length < 10) {
      showToast('Enter a valid 10-digit mobile number', 'warning');
      return;
    }
    const res = await authAdapter.sendOtp(digits);
    setOtpSent(true);
    setOtpCode(res.devHint || '1234');
    showToast(`OTP sent to +91 ${digits} (dev: ${res.devHint || '1234'})`, 'info');
  };

  const handleVerifyChildOtp = () => {
    if (otpCode.length < 4) return;
    const phone = childPhone.trim();
    showToast(`Welcome, ${childName.trim() || 'Coordinator'}!`, 'success');
    setStep(2);
    authAdapter.verifyOtp(phone, otpCode).catch(() => undefined);
  };

  const handleLinkParentWhatsApp = () => {
    setParentLinked(true);
    showToast(
      `${emergencyProfile.parentName || 'Parent'} verified via WhatsApp`,
      'success'
    );
  };

  const handleFinish = () => {
    apiClient.updateOnboardingModules(connectedApps).catch(() => undefined);
    completeOnboarding();
    showToast('Setup complete! Welcome to Famly.', 'success');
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
                  Family care, health, and essentials — all in one calm place.
                </Text>
                <View style={styles.pillarRow}>
                  {['Smart Savings', 'Peace of Mind', 'Emergency Help'].map((p) => (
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
                  We&apos;ll send a one-time SMS code to verify your number.
                </Text>

                <View style={styles.field}>
                  <Text style={styles.label}>Your First Name</Text>
                  <TextInput
                    value={childName}
                    onChangeText={(txt) => setChildInfo(txt, childPhone)}
                    placeholder="Enter your first name"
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
                      placeholder="Enter mobile number"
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
                    disabled={childName.trim().length < 2 || childPhone.replace(/\D/g, '').length < 10}
                    onPress={handleSendChildOtp}
                  />
                )}

                {authAdapter.mode === 'mock' ? (
                  <Pressable
                    onPress={() => {
                      setChildInfo('Arjun', '98200 11223');
                      completeOnboarding();
                      showToast('Loaded Mock Demo — welcome home!', 'info');
                    }}
                    style={{ alignItems: 'center', paddingVertical: 8 }}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#64748B' }}>
                      Try Mock Demo (Skip Setup) →
                    </Text>
                  </Pressable>
                ) : null}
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
                  Add your family member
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
                    placeholder="Enter full name"
                    placeholderTextColor={COLORS.textMuted}
                    style={styles.input}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>Relationship</Text>
                  <View style={styles.chipWrap}>
                    {RELATIONSHIPS.map((rel) => {
                      const active = selectedRelation === rel;
                      return (
                        <Pressable
                          key={rel}
                          onPress={() => setSelectedRelation(rel)}
                          style={[styles.bgChip, active && styles.bgChipActive]}
                        >
                          <Text style={[styles.bgChipText, active && { color: '#FFFFFF' }]}>
                            {rel}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.twoCol}>
                  <View style={[styles.field, { flex: 1.2 }]}>
                    <Text style={styles.label}>WhatsApp Number</Text>
                    <TextInput
                      value={parentPhone}
                      onChangeText={setParentPhone}
                      keyboardType="phone-pad"
                      placeholder="Enter WhatsApp number"
                      placeholderTextColor={COLORS.textMuted}
                      style={styles.input}
                    />
                  </View>
                  <View style={[styles.field, { flex: 0.8 }]}>
                    <Text style={styles.label}>Delivery Pincode</Text>
                    <TextInput
                      value={parentPinCode}
                      onChangeText={(t) =>
                        setParentPinCode(t.replace(/[^0-9]/g, '').slice(0, 6))
                      }
                      keyboardType="number-pad"
                      placeholder="6-digit PIN"
                      placeholderTextColor={COLORS.textMuted}
                      style={styles.input}
                    />
                    {addedMembers.length > 0 && addedMembers[addedMembers.length - 1].pinCode && !parentPinCode ? (
                      <Pressable
                        onPress={() => setParentPinCode(addedMembers[addedMembers.length - 1].pinCode)}
                        style={{
                          marginTop: 6,
                          alignSelf: 'flex-start',
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          backgroundColor: '#ECFDF5',
                          borderWidth: 1,
                          borderColor: '#6EE7B7',
                        }}
                      >
                        <Ionicons name="location-outline" size={12} color="#047857" />
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#047857' }}>
                          Use {addedMembers[addedMembers.length - 1].pinCode}
                        </Text>
                      </Pressable>
                    ) : null}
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

                <View style={styles.field}>
                  <Text style={styles.label}>Care Preferences (for this member)</Text>
                  <View style={styles.chipWrap}>
                    {availablePrefs.map((rule) => {
                      const active = selectedPrefs.includes(rule.key);
                      return (
                        <Pressable
                          key={rule.key}
                          onPress={() =>
                            setSelectedPrefs((prev) =>
                              prev.includes(rule.key)
                                ? prev.filter((k) => k !== rule.key)
                                : [...prev, rule.key]
                            )
                          }
                          style={[styles.bgChip, active && styles.bgChipActive]}
                        >
                          <Text style={[styles.bgChipText, active && { color: '#FFFFFF' }]}>
                            {rule.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
                  <Text style={{ fontSize: 12.5, color: '#475569', flex: 1, paddingRight: 10 }}>
                    {parentLinked ? 'WhatsApp consent link sent ✓' : 'Send WhatsApp consent link to this number'}
                  </Text>
                  <Pressable
                    onPress={handleLinkParentWhatsApp}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: parentLinked ? '#DCFCE7' : '#F1F5F9',
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: parentLinked ? '#047857' : COLORS.obsidian }}>
                      {parentLinked ? 'Sent ✓' : 'Send Link'}
                    </Text>
                  </Pressable>
                </View>

                <Button
                  label="Save Member"
                  fullWidth
                  disabled={
                    emergencyProfile.parentName.trim().length < 2 ||
                    parentPhone.replace(/\D/g, '').length < 10 ||
                    parentPinCode.replace(/\D/g, '').length !== 6
                  }
                  onPress={() => {
                    const name = emergencyProfile.parentName.trim();
                    const phoneDigits = parentPhone.replace(/\D/g, '');
                    const pinDigits = parentPinCode.replace(/\D/g, '');
                    if (name.length < 2) {
                      showToast('Enter a valid name (at least 2 characters)', 'warning');
                      return;
                    }
                    if (phoneDigits && phoneDigits.length < 10) {
                      showToast('WhatsApp number must be 10 digits', 'warning');
                      return;
                    }
                    if (pinDigits && pinDigits.length !== 6) {
                      showToast('Delivery Pincode must be 6 digits', 'warning');
                      return;
                    }
                    setAddedMembers((prev) => [
                      ...prev,
                      {
                        name,
                        relation: selectedRelation,
                        phone: parentPhone.trim(),
                        pinCode: parentPinCode.trim(),
                        bloodGroup: emergencyProfile.bloodGroup,
                        prefs: selectedPrefs,
                        whatsappSent: parentLinked,
                      },
                    ]);
                    addFamilyMember({
                      callName: name.split(' ')[0],
                      fullName: name,
                      relationTag: (selectedRelation || 'Other') as any,
                      phone: `+91 ${parentPhone.trim()}`,
                      age: '',
                      bloodGroup: emergencyProfile.bloodGroup || 'Unknown',
                      pinCode: parentPinCode.trim(),
                      conditions: selectedPrefs.join(', '),
                      allergies: '',
                      whatsappLinked: parentLinked,
                    });
                    // Persist to family-service in the background
                    apiClient
                      .createMember({
                        callName: name.split(' ')[0],
                        fullName: name,
                        relationTag: (selectedRelation || 'Other') as any,
                        phone: parentPhone.trim(),
                        pinCode: parentPinCode.trim(),
                        bloodGroup: emergencyProfile.bloodGroup,
                        whatsappLinked: parentLinked,
                        conditions: selectedPrefs.join(', '),
                      })
                      .catch(() => undefined);
                    // Reset form completely fresh for the next member
                    updateEmergencyProfile({ parentName: '', bloodGroup: '' });
                    setParentPhone('');
                    setParentPinCode('');
                    setSelectedRelation('');
                    setSelectedPrefs([]);
                    setParentLinked(false);
                    showToast(`Saved ${name}! Add another or tap Continue.`, 'success');
                  }}
                />

                {addedMembers.length > 0 ? (
                  <View style={styles.field}>
                    <Text style={styles.label}>Saved Family Members ({addedMembers.length})</Text>
                    <View style={{ gap: 6 }}>
                      {addedMembers.map((m, idx) => (
                        <View
                          key={`${m.name}_${idx}`}
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            paddingHorizontal: 12,
                            paddingVertical: 9,
                            borderRadius: 12,
                            backgroundColor: '#F0FDF4',
                            borderWidth: 1,
                            borderColor: '#BBF7D0',
                          }}
                        >
                          <Text style={{ fontSize: 13, fontWeight: '700', color: '#065F46' }}>
                            {m.name}
                            {m.relation ? ` · ${m.relation}` : ''}
                            {m.prefs.length > 0 ? ` · ${m.prefs.length} prefs` : ''}
                          </Text>
                          <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#047857' }}>
                            {m.whatsappSent ? 'WA Sent ✓' : 'WA Pending'}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                <Pressable onPress={() => setStep(3)} style={{ alignItems: 'center', paddingVertical: 6 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '700', color: COLORS.primaryDark }}>
                    {addedMembers.length > 0 ? 'Continue to Preferred Apps →' : 'Skip for now →'}
                  </Text>
                </Pressable>
              </Card>
            </>
          ) : null}

          {/* STEP 3: Connect Preferred Apps */}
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
                  Connect your preferred apps
                </Text>
                <Text style={styles.stepBannerSub}>
                  Choose which stores participate in price compare &amp; smart carts.
                  You can connect or change these anytime from Account.
                </Text>
              </LinearGradient>

              <Card style={styles.card}>
                <Text style={styles.label}>AVAILABLE PLATFORMS</Text>
                <View style={styles.storesStack}>
                  {availablePlatforms.map((store) => {
                    const isConnected = connectedApps.includes(store.key);
                    return (
                      <View
                        key={store.key}
                        style={[
                          styles.storeTile,
                          isConnected && styles.storeTileOn,
                        ]}
                      >
                        <PlatformLogo platformKey={store.key} size={36} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.storeName}>{store.name}</Text>
                          <Text style={styles.storeSub}>{store.sub}</Text>
                        </View>
                        <Pressable
                          onPress={() =>
                            setConnectedApps((prev) =>
                              prev.includes(store.key)
                                ? prev.filter((k) => k !== store.key)
                                : [...prev, store.key]
                            )
                          }
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 6,
                            borderRadius: 999,
                            backgroundColor: isConnected ? '#DCFCE7' : COLORS.obsidian,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '700',
                              color: isConnected ? '#047857' : '#FFFFFF',
                            }}
                          >
                            {isConnected ? 'Connected ✓' : 'Connect'}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>

                <Text
                  style={{
                    fontSize: 12,
                    color: connectedApps.length > 0 ? '#047857' : '#64748B',
                    textAlign: 'center',
                    marginTop: 4,
                    fontWeight: connectedApps.length > 0 ? '700' : '500',
                  }}
                >
                  {connectedApps.length > 0
                    ? `${connectedApps.length} app${connectedApps.length > 1 ? 's' : ''} connected ✓`
                    : 'Connect at least 1 app to continue.'}
                </Text>

                <Button
                  label="Finish & Open App →"
                  icon="checkmark-circle"
                  fullWidth
                  size="lg"
                  disabled={connectedApps.length === 0}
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
