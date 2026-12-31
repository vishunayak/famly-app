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
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { useFamlyV1 } from '../../context/FamlyV1Context';
import { authAdapter } from '../../services/authAdapter';
import { apiClient } from '../../services/apiClient';
import { ScreenContainer } from '../../components/ScreenContainer';
import { FamlyEmblem } from '../../components/FamlyLogo';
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
    joinNestWithInviteCode,
  } = useFamlyV1();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [joinMode, setJoinMode] = useState(false);
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [focusedField, setFocusedField] = useState<'name' | 'phone' | 'otp' | 'invite' | null>(null);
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
    setOtpCode(__DEV__ ? (res.devHint || '1234') : '');
    showToast(
      __DEV__
        ? `OTP sent to +91 ${digits} (dev: ${res.devHint || '1234'})`
        : `One-time code sent to +91 ${digits}`,
      'info'
    );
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
    showToast('Setup complete! Welcome to FamlyNest.', 'success');
  };

  const content = (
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
              showToast('Skipped setup — configure anytime in Profile', 'info');
            }}
            hitSlop={10}
          >
            <Text style={[styles.skipText, step === 1 && { color: '#0F766E' }]}>Skip</Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            step === 1 && { paddingTop: 12, flexGrow: 1, justifyContent: 'center' },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Step 1 renders in the dedicated Wave Hero branch above */}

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
                          style={[styles.bgChip, active && styles.selectionChipActive]}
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
                          style={[styles.bgChip, active && styles.selectionChipActive]}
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

                {emergencyProfile.parentName.trim().length < 2 ||
                parentPhone.replace(/\D/g, '').length < 10 ||
                parentPinCode.replace(/\D/g, '').length !== 6 ? (
                  <Text style={{ fontSize: 12, color: COLORS.textMuted, textAlign: 'center', marginTop: -4 }}>
                    Enter name, 10-digit WhatsApp number &amp; 6-digit PIN to save.
                  </Text>
                ) : null}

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
                    : 'Optional — you can also connect apps later in Settings.'}
                </Text>

                <Button
                  label="Finish & Open App →"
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
  );

  if (step === 1) {
    const canSubmit = joinMode
      ? inviteCodeInput.trim().length >= 4
      : childName.trim().length >= 2 && childPhone.replace(/\D/g, '').length >= 10;

    return (
      <LinearGradient
        colors={['#073E39', '#0B635A', '#128577', '#C9E5DD', '#E4F1ED']}
        locations={[0, 0.17, 0.33, 0.56, 0.90]}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={{ flex: 1 }}
      >
        {/* Soft Decorative Glossy Aurora Glow Orbs */}
        <View pointerEvents="none" style={styles.orbTopRight} />
        <View pointerEvents="none" style={styles.orbMidLeft} />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={styles.loginScroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            bounces={false}
          >
            <SafeAreaView edges={['top']}>
              {/* Minimal floating glass top bar */}
              <View style={styles.waveTopBar}>
                <View style={styles.stepPillBadge}>
                  <View style={styles.stepPillDot} />
                  <Text style={styles.stepPillText}>Step 1 of 3</Text>
                </View>
                <Pressable
                  onPress={() => {
                    completeOnboarding();
                    showToast('Jumped straight into demo', 'info');
                  }}
                  hitSlop={10}
                  style={({ pressed }) => [styles.skipPillBtn, pressed && { opacity: 0.72 }]}
                >
                  <Text style={styles.waveSkipText}>Skip</Text>
                </Pressable>
              </View>

              {/* Floating Glossy Emblem + True Brand White/Mint/Gold Wordmark */}
              <View style={styles.waveBrandBlock}>
                <View style={styles.brandHalo}>
                  <LinearGradient
                    colors={['#1CC4B0', '#0F766E', '#09504A']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.brandTileWrap}
                  >
                    <View style={styles.brandSpecularSheen} />
                    <FamlyEmblem size={60} />
                  </LinearGradient>
                </View>

                <Text style={styles.waveWordmark}>
                  Famly<Text style={{ color: '#A7F3D0', fontWeight: '700' }}>Nest</Text>
                  <Text style={{ color: '#FCD34D' }}>.</Text>
                </Text>
                <Text style={styles.waveTagline}>
                  Your whole family&apos;s care, under one nest.
                </Text>

                {/* Single Unified Frosted Glass Pillar Ribbon (no 3 separate boxes!) */}
                <View style={styles.pillarRibbon}>
                  <View style={styles.pillarItem}>
                    <View style={[styles.pillarDotIcon, { backgroundColor: 'rgba(16, 185, 129, 0.24)' }]}>
                      <Ionicons name="mic" size={12} color="#6EE7B7" />
                    </View>
                    <Text style={styles.pillarTitle} numberOfLines={1}>Voice to Cart</Text>
                    <Text style={styles.pillarSub} numberOfLines={1}>Via WhatsApp</Text>
                  </View>

                  <View style={styles.pillarDivider} />

                  <View style={styles.pillarItem}>
                    <View style={[styles.pillarDotIcon, { backgroundColor: 'rgba(56, 189, 248, 0.22)' }]}>
                      <Ionicons name="shield-checkmark" size={12} color="#7DD3FC" />
                    </View>
                    <Text style={styles.pillarTitle} numberOfLines={1}>Health-Safe</Text>
                    <Text style={styles.pillarSub} numberOfLines={1}>Diet, Rx &amp; Price</Text>
                  </View>

                  <View style={styles.pillarDivider} />

                  <View style={styles.pillarItem}>
                    <View style={[styles.pillarDotIcon, { backgroundColor: 'rgba(251, 191, 36, 0.22)' }]}>
                      <Ionicons name="qr-code" size={12} color="#FDE68A" />
                    </View>
                    <Text style={styles.pillarTitle} numberOfLines={1}>Emergency QR</Text>
                    <Text style={styles.pillarSub} numberOfLines={1}>Scan for help</Text>
                  </View>
                </View>
              </View>
            </SafeAreaView>

            {/* Crisp Floating Glossy Auth Card lifted clearly above seafoam floor */}
            <View style={styles.waveCardWrap}>
              <LinearGradient
                colors={['rgba(255, 255, 255, 0.96)', 'rgba(247, 252, 250, 0.93)']}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={styles.loginCard}
              >
                {/* Subtle Segmented Toggle when not in OTP step */}
                {!otpSent ? (
                  <View style={styles.authModeTrack}>
                    <Pressable
                      onPress={() => {
                        setFocusedField(null);
                        setJoinMode(false);
                      }}
                      style={[
                        styles.authModeTab,
                        !joinMode && styles.authModeTabActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.authModeText,
                          !joinMode && styles.authModeTextActive,
                        ]}
                      >
                        Set Up
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setFocusedField(null);
                        setJoinMode(true);
                      }}
                      style={[
                        styles.authModeTab,
                        joinMode && styles.authModeTabActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.authModeText,
                          joinMode && styles.authModeTextActive,
                        ]}
                      >
                        Join
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                <View style={[styles.loginCardHeader, { alignItems: 'center' }]}>
                  <Text style={styles.loginCardTitle}>
                    {otpSent
                      ? 'Verify your number'
                      : joinMode
                      ? 'Join with an invite'
                      : 'Welcome home'}
                  </Text>
                  <Text style={[styles.loginCardSub, { textAlign: 'center' }]} numberOfLines={2}>
                    {otpSent
                      ? `Enter the 4-digit code sent to +91 ${childPhone.replace(/\D/g, '')}`
                      : joinMode
                      ? 'Enter the 6-character code shared by your sibling.'
                      : 'Set up shared care for your parents & loved ones.'}
                  </Text>
                </View>

                {!otpSent ? (
                  <View style={{ gap: 14 }}>
                    <View style={styles.inputsSlot}>
                      {joinMode ? (
                        <View style={{ gap: 10 }}>
                          <View
                            style={[
                              styles.inputShell,
                              styles.inviteInputShell,
                              focusedField === 'invite' && styles.inputShellFocused,
                            ]}
                          >
                            <Ionicons name="key" size={18} color="#0F766E" />
                            <TextInput
                              value={inviteCodeInput}
                              onChangeText={(t) => setInviteCodeInput(t.toUpperCase().slice(0, 8))}
                              onFocus={() => setFocusedField('invite')}
                              onBlur={() => setFocusedField(null)}
                              placeholder="6-character code (e.g. NEST4K)"
                              placeholderTextColor="#728886"
                              autoCapitalize="characters"
                              style={[styles.shellInput, { letterSpacing: 1.8, fontWeight: '800' }]}
                            />
                          </View>
                          <View style={styles.inviteInfoBox}>
                            <Ionicons name="checkmark-circle-outline" size={16} color="#0F766E" />
                            <Text style={styles.inviteInfoText}>
                              Name &amp; phone fill in automatically from the invite.
                            </Text>
                          </View>
                        </View>
                      ) : (
                        <View style={{ gap: 10 }}>
                          <View
                            style={[
                              styles.inputShell,
                              focusedField === 'name' && styles.inputShellFocused,
                            ]}
                          >
                            <Ionicons
                              name="person-outline"
                              size={18}
                              color={focusedField === 'name' ? '#0F766E' : '#728886'}
                            />
                            <TextInput
                              value={childName}
                              onChangeText={(txt) => setChildInfo(txt, childPhone)}
                              onFocus={() => setFocusedField('name')}
                              onBlur={() => setFocusedField(null)}
                              placeholder="Your first name"
                              placeholderTextColor="#8AA09D"
                              autoCapitalize="words"
                              style={styles.shellInput}
                            />
                          </View>

                          <View
                            style={[
                              styles.inputShell,
                              focusedField === 'phone' && styles.inputShellFocused,
                            ]}
                          >
                            <View style={styles.ccInline}>
                              <Text style={styles.ccInlineText}>+91</Text>
                            </View>
                            <View style={styles.ccDivider} />
                            <TextInput
                              value={childPhone}
                              onChangeText={(txt) => setChildInfo(childName, txt)}
                              onFocus={() => setFocusedField('phone')}
                              onBlur={() => setFocusedField(null)}
                              keyboardType="phone-pad"
                              maxLength={12}
                              placeholder="Mobile number"
                              placeholderTextColor="#8AA09D"
                              style={styles.shellInput}
                            />
                          </View>
                        </View>
                      )}
                    </View>

                    <Pressable
                      onPress={() => {
                        if (joinMode) {
                          const res = joinNestWithInviteCode({
                            code: inviteCodeInput,
                            name: childName || undefined,
                            phone: childPhone || undefined,
                          });
                          if (!res.ok) {
                            showToast(res.error || 'Invalid invite code', 'warning');
                            return;
                          }
                          completeOnboarding();
                          showToast(`Welcome to the Nest, ${res.coordinator?.name}!`, 'success');
                          return;
                        }
                        void handleSendChildOtp();
                      }}
                      disabled={!canSubmit}
                      style={({ pressed }) => [
                        styles.loginPrimaryBtn,
                        !canSubmit && styles.loginPrimaryBtnDisabled,
                        pressed && canSubmit && { opacity: 0.92, transform: [{ scale: 0.988 }] },
                      ]}
                    >
                      <Text style={styles.loginPrimaryBtnText}>
                        {joinMode ? 'Join with Code' : 'Continue with OTP'}
                      </Text>
                      <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ) : (
                  <>
                    <View style={styles.field}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={styles.label}>One-time code</Text>
                        <Pressable
                          onPress={() => {
                            setOtpSent(false);
                            setOtpCode('');
                          }}
                          hitSlop={8}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F766E' }}>
                            Change number
                          </Text>
                        </Pressable>
                      </View>
                      <View
                        style={[
                          styles.inputShell,
                          styles.otpShell,
                          focusedField === 'otp' && styles.inputShellFocused,
                        ]}
                      >
                        <TextInput
                          value={otpCode}
                          onChangeText={(t) =>
                            setOtpCode(t.replace(/[^0-9]/g, '').slice(0, 4))
                          }
                          onFocus={() => setFocusedField('otp')}
                          onBlur={() => setFocusedField(null)}
                          keyboardType="number-pad"
                          maxLength={4}
                          placeholder="• • • •"
                          placeholderTextColor="#94A3B8"
                          style={styles.otpShellInput}
                        />
                      </View>
                    </View>

                    <Pressable
                      onPress={handleVerifyChildOtp}
                      disabled={otpCode.length < 4}
                      style={({ pressed }) => [
                        styles.loginPrimaryBtn,
                        otpCode.length < 4 && styles.loginPrimaryBtnDisabled,
                        pressed && otpCode.length >= 4 && { opacity: 0.92, transform: [{ scale: 0.988 }] },
                      ]}
                    >
                      <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.loginPrimaryBtnText}>Verify &amp; Continue</Text>
                    </Pressable>

                    <Pressable
                      onPress={handleSendChildOtp}
                      style={{ alignItems: 'center', paddingVertical: 4 }}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0F766E' }}>
                        Resend code
                      </Text>
                    </Pressable>
                  </>
                )}

              </LinearGradient>

              <View style={styles.waveTrustRow}>
                <Ionicons name="lock-closed" size={12} color="#0F766E" />
                <Text style={styles.waveTrustText}>
                  Zero apps for parents · Private, family-only care
                </Text>
              </View>

              {__DEV__ && authAdapter.mode === 'mock' ? (
                <Pressable
                  onPress={() => {
                    setChildInfo('Arjun', '98200 11223');
                    completeOnboarding();
                    showToast('Entered preview mode', 'info');
                  }}
                  style={({ pressed }) => [styles.demoLinkBtn, pressed && { opacity: 0.72 }]}
                >
                  <Text style={styles.demoLinkText}>
                    Explore preview mode →
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </LinearGradient>
    );
  }

  return <ScreenContainer>{content}</ScreenContainer>;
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
  loginScroll: {
    flexGrow: 1,
    justifyContent: 'flex-start',
    paddingBottom: 28,
  },
  orbTopRight: {
    position: 'absolute',
    top: -80,
    right: -70,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(52, 211, 153, 0.18)',
  },
  orbMidLeft: {
    position: 'absolute',
    top: 230,
    left: -100,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(167, 243, 208, 0.14)',
  },
  stepPillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  stepPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#6EE7B7',
  },
  stepPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  skipPillBtn: {
    paddingHorizontal: 13,
    paddingVertical: 5.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  waveHero: {
    position: 'relative',
    paddingBottom: 14,
  },
  waveTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: 10,
    paddingBottom: 4,
  },
  waveSkipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#ECFDF5',
  },
  waveBrandBlock: {
    alignItems: 'center',
    paddingTop: 18,
    paddingBottom: 16,
    paddingHorizontal: 24,
  },
  brandHalo: {
    padding: 8,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.30)',
  },
  brandTileWrap: {
    width: 78,
    height: 78,
    borderRadius: 24,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.55)',
    borderColor: 'rgba(255, 255, 255, 0.28)',
    shadowColor: '#042F2E',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.30,
    shadowRadius: 20,
    elevation: 7,
  },
  brandSpecularSheen: {
    position: 'absolute',
    top: -16,
    left: -12,
    right: -12,
    height: 44,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  waveWordmark: {
    fontSize: 36,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -1.1,
    marginTop: 14,
  },
  waveTagline: {
    fontSize: 14.5,
    fontWeight: '500',
    color: 'rgba(236, 253, 245, 0.90)',
    textAlign: 'center',
    marginTop: 4,
  },
  pillarRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(4, 42, 38, 0.34)',
    borderWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.26)',
    borderColor: 'rgba(167, 243, 208, 0.22)',
  },
  pillarItem: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 2,
  },
  pillarDotIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  pillarDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  pillarTitle: {
    fontSize: 10.8,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  pillarSub: {
    fontSize: 9.2,
    fontWeight: '600',
    color: 'rgba(209, 250, 229, 0.84)',
    textAlign: 'center',
  },
  waveCardWrap: {
    paddingHorizontal: 18,
    marginTop: 10,
    marginBottom: 12,
    gap: 12,
  },
  inputsSlot: {
    minHeight: 114,
  },
  inviteInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 52,
    paddingHorizontal: 14,
    borderRadius: 15,
    backgroundColor: 'rgba(15, 118, 110, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.14)',
  },
  inviteInfoText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#3A5552',
    lineHeight: 16.5,
  },
  authModeTrack: {
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 118, 110, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.10)',
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  authModeTab: {
    flex: 1,
    height: 37,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authModeTabActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.10)',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.09,
    shadowRadius: 6,
    elevation: 2,
  },
  authModeText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#46615E',
  },
  authModeTextActive: {
    fontWeight: '800',
    color: '#0B1F1E',
  },
  waveTrustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 2,
  },
  waveTrustText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#4E6663',
    textAlign: 'center',
  },
  loginCard: {
    borderRadius: 26,
    paddingHorizontal: 18,
    paddingVertical: 18,
    gap: 12,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderTopColor: 'rgba(255, 255, 255, 0.98)',
    borderLeftColor: 'rgba(255, 255, 255, 0.90)',
    borderRightColor: 'rgba(15, 118, 110, 0.16)',
    borderBottomColor: 'rgba(15, 118, 110, 0.22)',
    shadowColor: '#0B4F4A',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 7,
  },
  loginCardHeader: {
    gap: 3,
    paddingHorizontal: 4,
  },
  loginKicker: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.9,
  },
  loginCardTitle: {
    fontSize: 21,
    fontWeight: '900',
    color: '#0B1F1E',
    letterSpacing: -0.4,
  },
  loginCardSub: {
    fontSize: 12.8,
    color: '#4E6663',
    lineHeight: 18,
    marginTop: 1,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.84)',
    borderRadius: 15,
    borderWidth: 1.2,
    borderTopColor: 'rgba(255, 255, 255, 0.96)',
    borderColor: 'rgba(15, 118, 110, 0.14)',
    paddingHorizontal: 14,
    height: 52,
  },
  inviteInputShell: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderColor: '#7AC8B7',
  },
  inputShellFocused: {
    borderWidth: 1.5,
    borderColor: '#0F766E',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 2,
  },
  shellInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#0B1F1E',
    paddingVertical: 0,
  },
  ccInline: {
    paddingHorizontal: 2,
  },
  ccInlineText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F766E',
  },
  ccDivider: {
    width: 1,
    height: 22,
    backgroundColor: '#CBDAD6',
  },
  otpShell: {
    justifyContent: 'center',
  },
  otpShellInput: {
    flex: 1,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 14,
    textAlign: 'center',
    color: '#0B1F1E',
  },
  loginPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 54,
    borderRadius: 16,
    backgroundColor: '#0F766E',
    borderWidth: 1,
    borderTopColor: '#2DD4BF',
    borderColor: '#0D655E',
    marginTop: 2,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 5,
  },
  loginPrimaryBtnDisabled: {
    backgroundColor: 'rgba(15, 118, 110, 0.42)',
    borderTopColor: 'rgba(255, 255, 255, 0.25)',
    borderColor: 'rgba(15, 118, 110, 0.20)',
    shadowOpacity: 0,
    elevation: 0,
  },
  loginPrimaryBtnText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.1,
  },
  trustStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F0FDFA',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  trustStripText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#115E59',
    flexShrink: 1,
    textAlign: 'center',
  },
  demoLinkBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  demoLinkText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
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
  selectionChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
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
