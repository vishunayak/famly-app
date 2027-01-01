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
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FamilyMember, OnboardingStackParamList, RelationshipType } from '../../types';
import { useApp } from '../../context/AppContext';
import { CITY_ADDRESS_PRESETS, PRESET_FAMILY_MEMBERS } from '../../data/mockData';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { OtpInputModal } from '../../components/OtpInputModal';
import { GoogleMapPreview } from '../../components/GoogleMapPreview';
import { COLORS, RADIUS, SPACING } from '../../theme/colors';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'AddFamily'>;

const RELATIONSHIPS: RelationshipType[] = ['Mom', 'Dad', 'Spouse', 'Sibling'];

const maskPhone = (phone: string) => {
  const digits = phone.replace(/\s+/g, '');
  if (digits.length >= 10) return `+91 ${digits.slice(0, 5)} XXXXX`;
  return `+91 ${phone}`;
};

export const AddFamilyScreen: React.FC<Props> = ({ navigation }) => {
  const {
    familyMembers,
    addFamilyMember,
    verifyFamilyMember,
    removeFamilyMember,
    seedDefaultFamilyIfEmpty,
    parentAddress,
    saveParentAddress,
    showToast,
  } = useApp();

  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState<RelationshipType>('Mom');
  const [phone, setPhone] = useState('');
  const [showForm, setShowForm] = useState(true);
  const [pendingMember, setPendingMember] = useState<FamilyMember | null>(null);
  const [otpModalOpen, setOtpModalOpen] = useState(false);

  // Parent Address & Map Pin local state
  const [addrCity, setAddrCity] = useState<'Pune' | 'Bengaluru' | 'Mumbai'>(
    parentAddress.city === 'Bengaluru' || parentAddress.city === 'Mumbai'
      ? parentAddress.city
      : 'Pune'
  );
  const [addrArea, setAddrArea] = useState(parentAddress.area);
  const [addrFlat, setAddrFlat] = useState(parentAddress.flat);
  const [addrLandmark, setAddrLandmark] = useState(parentAddress.landmark);
  const [pinIndex, setPinIndex] = useState(parentAddress.pinIndex);

  // Real Google Maps coordinates & interactive search
  const CITY_COORDS: Record<'Pune' | 'Bengaluru' | 'Mumbai', Array<{ lat: number; lng: number; label: string; area: string }>> = {
    Pune: [
      { lat: 18.5074, lng: 73.8077, label: 'Kothrud Main', area: 'Kothrud' },
      { lat: 18.559, lng: 73.7868, label: 'Baner Rd', area: 'Baner' },
      { lat: 18.5204, lng: 73.8567, label: 'Shivajinagar', area: 'Shivajinagar' },
    ],
    Bengaluru: [
      { lat: 12.9719, lng: 77.6412, label: 'Indiranagar', area: 'Indiranagar' },
      { lat: 12.9352, lng: 77.6245, label: 'Koramangala', area: 'Koramangala' },
      { lat: 12.9279, lng: 77.6271, label: 'Jayanagar', area: 'Jayanagar' },
    ],
    Mumbai: [
      { lat: 19.0178, lng: 72.8478, label: 'Dadar West', area: 'Dadar West' },
      { lat: 19.0596, lng: 72.8295, label: 'Bandra West', area: 'Bandra West' },
      { lat: 19.1136, lng: 72.8697, label: 'Andheri East', area: 'Andheri East' },
    ],
  };

  const [mapSearch, setMapSearch] = useState('');
  const [activeMapQuery, setActiveMapQuery] = useState(
    `${parentAddress.landmark}, ${parentAddress.area}, ${parentAddress.city}`
  );

  const cityPins = CITY_COORDS[addrCity];
  const activePin = cityPins[pinIndex] ?? cityPins[0];

  const handleSelectCityPreset = (preset: (typeof CITY_ADDRESS_PRESETS)[number]) => {
    setAddrCity(preset.city);
    setAddrArea(preset.area);
    setAddrFlat(preset.flat);
    setAddrLandmark(preset.landmark);
    setPinIndex(0);
    setMapSearch('');
    setActiveMapQuery(`${preset.landmark}, ${preset.area}, ${preset.city}`);
  };

  const handleSelectPinSpot = (idx: number) => {
    const spot = cityPins[idx] ?? cityPins[0];
    setPinIndex(idx);
    setAddrArea(spot.area);
    setMapSearch('');
    setActiveMapQuery(`${spot.area}, ${addrCity}, India`);
  };

  const handleSearchMap = () => {
    const q = mapSearch.trim();
    if (!q) return;
    setActiveMapQuery(`${q}, ${addrCity}, India`);
    setAddrArea(q);
    showToast(`Google Map centered on ${q}`, 'info');
  };

  const handleConfirmAddress = () => {
    saveParentAddress({
      city: addrCity,
      area: addrArea,
      flat: addrFlat.trim() || 'Flat 402',
      landmark: addrLandmark.trim() || 'Main Rd',
      pinIndex,
    });
  };

  const verifiedCount = familyMembers.filter((m) => m.verified).length;

  const handleApplyPreset = (preset: (typeof PRESET_FAMILY_MEMBERS)[number]) => {
    setName(preset.name);
    setRelationship(preset.relationship);
    setPhone(preset.phone);
    setShowForm(true);
  };

  const handleSendInvite = () => {
    const cleanName = name.trim();
    if (!cleanName) {
      showToast('Enter a name first', 'warning');
      return;
    }
    const created = addFamilyMember({
      name: cleanName,
      relationship,
      phone: phone.trim() || '98201 44120',
      city: 'Pune',
      verified: false,
    });
    setPendingMember(created);
    setOtpModalOpen(true);
    setShowForm(false);
  };

  const handleVerifyOtp = () => {
    if (pendingMember) verifyFamilyMember(pendingMember.id);
    setOtpModalOpen(false);
    setPendingMember(null);
    setName('Appa');
    setRelationship('Dad');
    setPhone('98201 44121');
  };

  const handleSkip = () => {
    seedDefaultFamilyIfEmpty();
    navigation.navigate('ModulePicker');
  };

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
          <View style={styles.progressRow}>
            <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
              <Ionicons name="chevron-back" size={18} color={COLORS.textPrimary} />
            </Pressable>
            <View style={styles.dotsRow}>
              <View style={[styles.dot, styles.dotDone]} />
              <View style={[styles.dot, styles.dotActive]} />
              <View style={styles.dot} />
            </View>
            <Text style={styles.stepText}>2 / 3</Text>
          </View>

          <Text style={styles.title}>Add Your Parents & Family</Text>
          <Text style={styles.subtitle}>
            Parents never install an app. Each member confirms their phone via plain SMS/WhatsApp OTP so consent always comes first.
          </Text>

          {familyMembers
            .filter((m) => !m.verified)
            .map((member) => (
              <Card key={`wait-${member.id}`} variant="amber" padding="sm" style={styles.waitBanner}>
                <View style={styles.waitRow}>
                  <Ionicons name="hourglass-outline" size={18} color={COLORS.amber} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.waitTitle}>Waiting for {member.name}’s OTP</Text>
                    <Text style={styles.waitSub}>{maskPhone(member.phone)}</Text>
                  </View>
                  <Button
                    label="Enter OTP"
                    size="sm"
                    variant="outline"
                    onPress={() => {
                      setPendingMember(member);
                      setOtpModalOpen(true);
                    }}
                  />
                </View>
              </Card>
            ))}

          {familyMembers.length > 0 ? (
            <View style={styles.listWrap}>
              {familyMembers.map((member) => (
                <Card key={member.id} padding="sm" style={styles.memberCard}>
                  <View style={styles.memberRow}>
                    <View
                      style={[
                        styles.avatar,
                        { backgroundColor: member.verified ? COLORS.emeraldLight : COLORS.amberLight },
                      ]}
                    >
                      <Text
                        style={[
                          styles.avatarText,
                          { color: member.verified ? COLORS.emerald : COLORS.amber },
                        ]}
                      >
                        {member.name.slice(0, 1).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.memberName}>
                        {member.verified ? `✓ ${member.name} — Verified` : member.name}
                      </Text>
                      <Text style={styles.memberMeta}>
                        {member.relationship} • +91 {member.phone}
                      </Text>
                    </View>
                    {member.verified ? (
                      <Badge compact tone="success" icon="checkmark-circle" label="Verified" />
                    ) : (
                      <Pressable
                        onPress={() => {
                          setPendingMember(member);
                          setOtpModalOpen(true);
                        }}
                        style={styles.verifyBtn}
                      >
                        <Text style={styles.verifyBtnText}>Verify</Text>
                      </Pressable>
                    )}
                    <Pressable
                      onPress={() => removeFamilyMember(member.id)}
                      hitSlop={8}
                      style={{ marginLeft: 8 }}
                    >
                      <Ionicons name="trash-outline" size={16} color={COLORS.textMuted} />
                    </Pressable>
                  </View>
                </Card>
              ))}
            </View>
          ) : null}

          {showForm ? (
            <Card padding="lg" style={styles.formCard}>
              <View style={styles.formHead}>
                <Text style={styles.formTitle}>Quick Invite</Text>
                <View style={styles.presetRow}>
                  {PRESET_FAMILY_MEMBERS.map((p) => (
                    <Pressable
                      key={p.name}
                      onPress={() => handleApplyPreset(p)}
                      style={styles.presetChip}
                    >
                      <Text style={styles.presetText}>+ {p.name}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <Text style={styles.label}>NAME</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Amma or Appa"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
              />

              <Text style={styles.label}>RELATIONSHIP</Text>
              <View style={styles.relRow}>
                {RELATIONSHIPS.map((rel) => {
                  const selected = rel === relationship;
                  return (
                    <Pressable
                      key={rel}
                      onPress={() => setRelationship(rel)}
                      style={[styles.relChip, selected && styles.relChipActive]}
                    >
                      <Text style={[styles.relText, selected && styles.relTextActive]}>
                        {rel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>PHONE NUMBER</Text>
              <View style={styles.phoneWrap}>
                <View style={styles.codeBox}>
                  <Text style={styles.codeText}>🇮🇳 +91</Text>
                </View>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="98201 44120"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="phone-pad"
                  style={styles.phoneInput}
                  maxLength={12}
                />
              </View>

              <Button
                label="Send Invite & OTP"
                icon="paper-plane-outline"
                onPress={handleSendInvite}
                fullWidth
              />
            </Card>
          ) : (
            <Button
              label="+ Add Another Member"
              variant="secondary"
              icon="person-add-outline"
              onPress={() => setShowForm(true)}
              fullWidth
              style={{ marginBottom: 14 }}
            />
          )}

          {/* Parent's Home Address & Interactive Map Pin (appears after verifying a parent) */}
          {verifiedCount > 0 ? (
            <Card padding="lg" style={styles.addrCard}>
              <View style={styles.addrHeadRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.formTitle}>Parent’s Home Address</Text>
                  <Text style={styles.addrSub}>
                    Used for local groceries & fastest pharmacy delivery.
                  </Text>
                </View>
                {parentAddress.confirmed ? (
                  <Badge compact tone="success" icon="checkmark-circle" label="Confirmed" />
                ) : null}
              </View>

              {/* City Presets */}
              <View style={styles.cityRow}>
                {CITY_ADDRESS_PRESETS.map((preset) => {
                  const selected = addrCity === preset.city;
                  return (
                    <Pressable
                      key={preset.city}
                      onPress={() => handleSelectCityPreset(preset)}
                      style={[styles.cityChip, selected && styles.cityChipActive]}
                    >
                      <Text style={[styles.cityChipText, selected && styles.cityChipTextActive]}>
                        {preset.city}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Real Google Maps Search Bar */}
              <View style={styles.mapSearchWrap}>
                <Ionicons name="search" size={15} color={COLORS.textMuted} />
                <TextInput
                  value={mapSearch}
                  onChangeText={setMapSearch}
                  onSubmitEditing={handleSearchMap}
                  placeholder={`Search street or society in ${addrCity}...`}
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.mapSearchInput}
                  returnKeyType="search"
                />
                <Pressable onPress={handleSearchMap} style={styles.mapGoBtn}>
                  <Text style={styles.mapGoText}>Go</Text>
                </Pressable>
              </View>

              {/* Actual Embedded Google Maps View */}
              <View style={styles.mapFrame}>
                <GoogleMapPreview
                  query={activeMapQuery}
                  lat={activePin.lat}
                  lng={activePin.lng}
                  areaLabel={addrArea}
                  city={addrCity}
                  height={196}
                />

                {/* Quick Neighborhood Pin Selector */}
                <View style={styles.pinSpotsBar}>
                  {cityPins.map((spot, idx) => (
                    <Pressable
                      key={spot.label}
                      onPress={() => handleSelectPinSpot(idx)}
                      style={[
                        styles.pinBtn,
                        pinIndex === idx && styles.pinBtnActive,
                      ]}
                    >
                      <Ionicons
                        name="location"
                        size={11}
                        color={pinIndex === idx ? '#FFFFFF' : COLORS.primaryDark}
                      />
                      <Text
                        style={[
                          styles.pinBtnText,
                          pinIndex === idx && { color: '#FFFFFF' },
                        ]}
                        numberOfLines={1}
                      >
                        {spot.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <Text style={styles.label}>FLAT / HOUSE NUMBER</Text>
              <TextInput
                value={addrFlat}
                onChangeText={setAddrFlat}
                placeholder="Flat 402, Shivam Heights"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
              />

              <Text style={styles.label}>LANDMARK</Text>
              <TextInput
                value={addrLandmark}
                onChangeText={setAddrLandmark}
                placeholder="Near Karve Statue"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
              />

              <Button
                label={
                  parentAddress.confirmed && parentAddress.city === addrCity && parentAddress.flat === addrFlat
                    ? `✓ Confirmed: ${addrArea}, ${addrCity}`
                    : 'Confirm Location'
                }
                variant={
                  parentAddress.confirmed && parentAddress.city === addrCity && parentAddress.flat === addrFlat
                    ? 'secondary'
                    : 'primary'
                }
                icon="location-outline"
                onPress={handleConfirmAddress}
                fullWidth
              />
            </Card>
          ) : null}

          <Button
            label={verifiedCount > 0 ? 'Continue to Modules' : 'Verify 1 Member to Continue'}
            iconRight="arrow-forward"
            disabled={verifiedCount === 0}
            onPress={() => navigation.navigate('ModulePicker')}
            fullWidth
            size="lg"
          />
          <Pressable onPress={handleSkip} style={styles.skipBtn}>
            <Text style={styles.skipText}>Skip for now / verify later</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <OtpInputModal
        visible={otpModalOpen}
        memberName={pendingMember?.name ?? 'Parent'}
        phone={pendingMember?.phone ?? '98201 44120'}
        onVerify={handleVerifyOtp}
        onClose={() => setOtpModalOpen(false)}
      />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    padding: 16,
    paddingBottom: 28,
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
    lineHeight: 19,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: 16,
  },
  waitBanner: {
    marginBottom: 10,
  },
  waitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  waitTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  waitSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  listWrap: {
    gap: 8,
    marginBottom: 12,
  },
  memberCard: {
    marginBottom: 0,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '800',
  },
  memberName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  memberMeta: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  verifyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.amberLight,
  },
  verifyBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.amber,
  },
  formCard: {
    marginBottom: 16,
  },
  formHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  formTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
  },
  presetChip: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  presetText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  input: {
    height: 46,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 13,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: 12,
  },
  relRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  relChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
  },
  relChipActive: {
    backgroundColor: COLORS.obsidian,
  },
  relText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  relTextActive: {
    color: '#FFFFFF',
  },
  phoneWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
    marginBottom: 16,
  },
  codeBox: {
    height: 46,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: COLORS.borderStrong,
  },
  codeText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  phoneInput: {
    flex: 1,
    height: 46,
    paddingHorizontal: 12,
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  skipBtn: {
    alignSelf: 'center',
    marginTop: 12,
    paddingVertical: 6,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  addrCard: {
    marginBottom: 16,
  },
  addrHeadRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  addrSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  cityRow: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 10,
  },
  cityChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
  },
  cityChipActive: {
    backgroundColor: COLORS.obsidian,
  },
  cityChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  cityChipTextActive: {
    color: '#FFFFFF',
  },
  mapFrame: {
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    marginBottom: 12,
    backgroundColor: COLORS.surface,
  },
  mapSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.sm,
    paddingLeft: 10,
    paddingRight: 5,
    height: 40,
    marginBottom: 8,
  },
  mapSearchInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  mapGoBtn: {
    backgroundColor: COLORS.obsidian,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  mapGoText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#6EE7B7',
  },
  pinSpotsBar: {
    flexDirection: 'row',
    gap: 6,
    padding: 7,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  pinBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primaryLight,
  },
  pinBtnActive: {
    backgroundColor: COLORS.primary,
  },
  pinBtnText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
});
