import React, { ComponentRef, useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../../services/apiClient';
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
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { OnboardingStackParamList } from '../../types';
import { useApp } from '../../context/AppContext';
import { ScreenContainer } from '../../components/ScreenContainer';
import { BrandLogo } from '../../components/BrandLogo';
import { Button } from '../../components/Button';
import { COLORS, GRADIENTS, RADIUS, SHADOWS, SPACING } from '../../theme/colors';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'WelcomePhone'>;

export const WelcomePhoneScreen: React.FC<Props> = ({ navigation }) => {
  const { userName, setUserName, userPhone, setUserPhone, setUserVerified, showToast } =
    useApp();

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [otp, setOtp] = useState('');
  const [sending, setSending] = useState(false);
  const otpInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (step === 'otp') {
      const t = setTimeout(() => {
        setOtp((prev) => (prev.length === 0 ? '1234' : prev));
        otpInputRef.current?.focus();
      }, 220);
      return () => clearTimeout(t);
    }
  }, [step]);

  const handleSendOtp = () => {
    setSending(true);
    setOtp('');
    setTimeout(() => {
      setSending(false);
      setStep('otp');
    }, 150);
  };

  const handleVerify = () => {
    setUserVerified(true);
    showToast('Verified — let’s add your parents', 'success');
    navigation.navigate('AddFamily');
  };

  const cleanPhone = userPhone.replace(/[^0-9]/g, '');
  const canSend = cleanPhone.length >= 10;

  return (
    <ScreenContainer edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Sleek Dark Gradient Brand Hero */}
          <LinearGradient
            colors={GRADIENTS.heroDark}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroCard}
          >
            <View style={styles.orbGlow} />
            <View style={styles.stepTopRow}>
              <View style={styles.dotsRow}>
                <View style={[styles.dot, styles.dotActive]} />
                <View style={styles.dot} />
                <View style={styles.dot} />
              </View>
              <Text style={styles.stepBadge}>1 / 3</Text>
            </View>

            <View style={styles.brandCenter}>
              <BrandLogo size={58} light />
              <Text style={styles.wordmark}>{APP_CONFIG.wordmarkLeading}{APP_CONFIG.wordmarkAccent ? <Text style={{ color: '#A7F3D0', fontWeight: '700' }}>{APP_CONFIG.wordmarkAccent}</Text> : null}<Text style={{ color: '#F59E0B' }}>.</Text></Text>
              <Text style={styles.tagline}>
                One place to manage your parents' daily life, health, wealth, and safety.
              </Text>
            </View>

            <View style={styles.pillarsRow}>
              {[
                { icon: 'basket', label: 'Care' },
                { icon: 'medkit', label: 'Health' },
                { icon: 'wallet', label: 'Wealth' },
                { icon: 'shield-checkmark', label: 'Shield' },
              ].map((p) => (
                <View key={p.label} style={styles.pillarPill}>
                  <Ionicons
                    name={p.icon as keyof typeof Ionicons.glyphMap}
                    size={12}
                    color="#6EE7B7"
                  />
                  <Text style={styles.pillarText}>{p.label}</Text>
                </View>
              ))}
            </View>
          </LinearGradient>

          {/* Interactive Sheet Card */}
          <View style={styles.formSheet}>
            {step === 'phone' ? (
              <>
                <Text style={styles.cardTitle}>Sign in with your phone</Text>
                <Text style={styles.cardSub}>
                  Mock mode — no real SMS sent, instant verification.
                </Text>

                <Text style={styles.inputLabel}>YOUR FIRST NAME</Text>
                <TextInput
                  value={userName}
                  onChangeText={setUserName}
                  placeholder="Arjun"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.textInput}
                  autoCapitalize="words"
                />

                <Text style={styles.inputLabel}>MOBILE NUMBER</Text>
                <View style={styles.phoneWrap}>
                  <View style={styles.countryCode}>
                    <Text style={styles.countryText}>🇮🇳 +91</Text>
                  </View>
                  <TextInput
                    value={userPhone}
                    onChangeText={setUserPhone}
                    placeholder="98200 11223"
                    placeholderTextColor={COLORS.textMuted}
                    keyboardType="phone-pad"
                    style={styles.phoneInput}
                    maxLength={12}
                  />
                </View>

                <Button
                  label="Send OTP"
                  iconRight="arrow-forward"
                  loading={sending}
                  disabled={!canSend}
                  onPress={handleSendOtp}
                  fullWidth
                  size="lg"
                />
              </>
            ) : (
              <>
                <View style={styles.otpHeader}>
                  <Text style={styles.cardTitle}>Enter 4-digit OTP</Text>
                  <Pressable onPress={() => setStep('phone')} hitSlop={8}>
                    <Text style={styles.changeLink}>Change</Text>
                  </Pressable>
                </View>
                <Text style={styles.cardSub}>
                  Sent to <Text style={{ fontWeight: '700', color: COLORS.textPrimary }}>+91 {userPhone}</Text> • auto-filled for fast demo
                </Text>

                <View style={styles.otpRow}>
                  {[0, 1, 2, 3].map((i) => {
                    const char = otp[i] ?? '';
                    const isActive = otp.length === i;
                    return (
                      <View
                        key={i}
                        style={[
                          styles.otpBox,
                          char ? styles.otpBoxFilled : null,
                          isActive ? styles.otpBoxActive : null,
                        ]}
                      >
                        <Text style={styles.otpChar}>{char || '•'}</Text>
                      </View>
                    );
                  })}
                  <TextInput
                    ref={otpInputRef}
                    value={otp}
                    onChangeText={(txt) => setOtp(txt.replace(/[^0-9]/g, '').slice(0, 4))}
                    keyboardType="number-pad"
                    maxLength={4}
                    caretHidden
                    style={styles.hiddenInput}
                  />
                </View>

                <View style={styles.hintPill}>
                  <Ionicons name="checkmark-circle" size={15} color={COLORS.emerald} />
                  <Text style={styles.hintText}>
                    Mock OTP auto-filled (1234) — tap to continue
                  </Text>
                </View>

                <Button
                  label="Verify & Continue"
                  iconRight="arrow-forward"
                  disabled={otp.length < 4}
                  onPress={handleVerify}
                  fullWidth
                  size="lg"
                />
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    padding: 16,
    paddingBottom: 28,
    gap: 16,
    flexGrow: 1,
    justifyContent: 'center',
  },
  heroCard: {
    borderRadius: 28,
    padding: 22,
    overflow: 'hidden',
    position: 'relative',
    ...SHADOWS.floating,
  },
  orbGlow: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: '#10B981',
    opacity: 0.2,
    top: -60,
    right: -50,
  },
  stepTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 5,
  },
  dot: {
    width: 14,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  dotActive: {
    width: 28,
    backgroundColor: '#34D399',
  },
  stepBadge: {
    fontSize: 11.5,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.68)',
  },
  brandCenter: {
    alignItems: 'center',
    marginBottom: 20,
  },
  wordmark: {
    fontSize: 38,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -1.4,
    marginTop: 10,
  },
  tagline: {
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.78)',
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 270,
  },
  pillarsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  pillarPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pillarText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  formSheet: {
    backgroundColor: COLORS.surface,
    borderRadius: 26,
    padding: 22,
    ...SHADOWS.card,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.4,
  },
  cardSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: 18,
    lineHeight: 18,
  },
  inputLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  textInput: {
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 14,
    fontSize: 15.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: 14,
  },
  phoneWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
    marginBottom: 18,
  },
  countryCode: {
    paddingHorizontal: 13,
    height: 48,
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: COLORS.borderStrong,
  },
  countryText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  phoneInput: {
    flex: 1,
    height: 48,
    paddingHorizontal: 13,
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: 0.4,
  },
  otpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  changeLink: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  otpRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
    position: 'relative',
  },
  otpBox: {
    flex: 1,
    height: 58,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpBoxActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  otpBoxFilled: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },
  otpChar: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  hiddenInput: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.01,
    color: 'transparent',
    backgroundColor: 'transparent',
  },
  hintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.emeraldLight,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 16,
  },
  hintText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.emerald,
    flex: 1,
  },
});
