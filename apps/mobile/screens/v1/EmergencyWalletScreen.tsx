import React, { useEffect, useRef, useState } from 'react';
import type { EmergencySummary } from '@app/shared';
import { APP_CONFIG, apiClient } from '../../services/apiClient';
import {
  Alert,
  Animated,
  Easing,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { useHousehold } from '../../context/HouseholdContext';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { MemberPickerBar } from '../../components/ui/MemberPickerBar';
import { ScreenHero } from '../../components/ui/ScreenHero';
import { BrandLogo } from '../../components/BrandLogo';
import { QrCodeSvg } from '../../components/QrCodeSvg';
import {
  buildErQrRedactedPayload,
  buildFridgeQrCardHtml,
  buildPublicShareUrl,
  generateShareToken,
} from '../../services/publicShares';
import { buildQrSvgMarkup } from '../../services/qrMatrix';
import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../theme/colors';
import { Switch } from 'react-native';

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export const EmergencyWalletScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { showToast } = useApp();
  const {
    familyMembers,
    updateFamilyMember,
    openProfileSheet,
    emergencyProfile,
    updateEmergencyProfile,
    medicines,
    prescriptions,
    shareEmergencyCardOnWhatsApp,
  } = useHousehold();

  const [selectedId, setSelectedId] = useState<string>(
    familyMembers[0]?.id || ''
  );
  const [editing, setEditing] = useState(false);
  const [erModeOpen, setErModeOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrTokensByMember, setQrTokensByMember] = useState<Record<string, string>>(() => {
    const initialId = familyMembers[0]?.id || '';
    return initialId ? { [initialId]: generateShareToken() } : {};
  });

  useEffect(() => {
    if (familyMembers.length === 0) return;
    if (!selectedId || !familyMembers.some((m) => m.id === selectedId)) {
      setSelectedId(familyMembers[0].id);
    }
  }, [familyMembers, selectedId]);
  const [qrIncludeInsurance, setQrIncludeInsurance] = useState(false);
  const [erLinkCopied, setErLinkCopied] = useState(false);
  const [erCopyError, setErCopyError] = useState<string | null>(null);
  const [apiSummary, setApiSummary] = useState<EmergencySummary | null>(null);
  const [apiLive, setApiLive] = useState(false);
  const qrScanAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!qrModalOpen) {
      qrScanAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(qrScanAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(qrScanAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [qrModalOpen, qrScanAnim]);

  const member =
    familyMembers.find((m) => m.id === selectedId) || familyMembers[0] || {
      id: '',
      callName: 'Family',
      fullName: 'Add a family member',
      relationTag: 'Member' as const,
      phone: '',
      age: '',
      bloodGroup: '',
      pinCode: '',
      conditions: '',
      allergies: '',
      whatsappLinked: false,
    };
  useEffect(() => {
    if (!member.id) return;
    setQrTokensByMember((prev) =>
      prev[member.id] ? prev : { ...prev, [member.id]: generateShareToken() }
    );
  }, [member.id]);
  const qrToken = qrTokensByMember[member.id] || 'pending';
  const memberMeds = medicines.filter((m) => m.memberId === member.id);
  const memberDoctors = Array.from(
    new Set(
      memberMeds
        .map((m) => m.sourceDoctor?.trim())
        .filter((d): d is string => Boolean(d))
    )
  );
  const doctorPhones = emergencyProfile.doctorPhonesByName || {};
  const memberPin = member.pinCode || '';
  const hasRealAllergy = Boolean(
    member.allergies && member.allergies.trim() && !/^none/i.test(member.allergies.trim())
  );
  const dialNumber = (raw: string) => {
    const clean = raw.replace(/[^\d+]/g, '');
    if (!clean) return;
    Linking.openURL(`tel:${clean}`).catch(() => {
      showToast('Could not open phone dialer', 'info');
    });
  };
  const openNearbyHospitals = () => {
    const query = encodeURIComponent(`24 hour emergency hospital near ${memberPin}`);
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`).catch(() => {
      showToast('Could not open Google Maps', 'info');
    });
  };

  useEffect(() => {
    let mounted = true;
    setApiSummary(null);
    if (!member.id) {
      setApiLive(false);
      return () => {
        mounted = false;
      };
    }
    apiClient
      .getEmergencySummary(member.id)
      .then((res) => {
        if (!mounted) return;
        setApiSummary(res);
        setApiLive(true);
      })
      .catch(() => {
        if (!mounted) return;
        setApiLive(false);
      });
    return () => {
      mounted = false;
    };
  }, [member.id]);

  const effectiveMeds =
    apiLive && apiSummary && apiSummary.activeMedications.length > 0
      ? apiSummary.activeMedications.map((m, idx) => ({
          id: `api-med-${idx}`,
          name: m.name,
          dosage: m.dosage,
          timing: m.timing,
        }))
      : memberMeds;

  const localHospitalizations = prescriptions
    .filter(
      (rx) =>
        rx.memberId === member.id &&
        rx.status !== 'archived' &&
        (rx.category === 'Discharge Summary' || rx.category === 'Hospital Visit')
    )
    .slice(0, 6)
    .map((rx) => ({
      id: rx.id,
      title: rx.title,
      doctor: rx.doctor,
      specialty: rx.specialty,
      category: rx.category,
      date: rx.date,
      summary: rx.overrideNote,
    }));

  const pastHospitalizations =
    apiLive && apiSummary?.pastHospitalizations && apiSummary.pastHospitalizations.length > 0
      ? apiSummary.pastHospitalizations.map((h, idx) => ({
          id: h.id || `api-hosp-${idx}`,
          title: h.title,
          doctor: h.doctor,
          specialty: h.specialty,
          category: h.category,
          date: h.date,
          summary: h.summary,
        }))
      : localHospitalizations;

  const erQrShareUrl = buildPublicShareUrl('er_qr', qrToken);

  const erQrRedactedPayload = buildErQrRedactedPayload({
    fullName: member.fullName,
    callName: member.callName,
    age: member.age,
    bloodGroup: apiSummary?.bloodGroup || member.bloodGroup,
    allergies: apiSummary?.allergies || member.allergies,
    conditions: apiSummary?.conditions || member.conditions,
    activeMeds: effectiveMeds.map((m) => ({
      name: m.name,
      dosage: m.dosage,
      timing: m.timing,
    })),
    preferredHospital: apiSummary?.preferredHospital || emergencyProfile.preferredHospital,
    emergencyContacts: emergencyProfile.contacts.map((c) => ({
      name: c.name,
      relation: c.relation,
      phone: c.phone,
    })),
    insurancePolicy: apiSummary?.insurancePolicy || emergencyProfile.insurancePolicy,
    includeInsurance: qrIncludeInsurance,
  });

  const publishErQrShare = (tokenToSave: string) => {
    void apiClient
      .createPublicShare({
        token: tokenToSave,
        memberId: member.id,
        kind: 'er_qr',
        title: `${member.callName} Emergency Card`,
        redactedPayload: erQrRedactedPayload as unknown as Record<string, unknown>,
        includeInsurance: qrIncludeInsurance,
      })
      .catch(() => undefined);
  };

  const handleShare = async () => {
    await shareEmergencyCardOnWhatsApp();
    showToast(
      `${member.callName}'s Emergency ID copied & ready for WhatsApp`,
      'success'
    );
  };

  return (
    <ScreenContainer>
      <Header
        title="Emergency"
        subtitle="Offline-ready medical ID"
        showCart={false}
        rightElement={
          <Pressable
            onPress={() => setEditing((v) => !v)}
            style={styles.headerEditPill}
            hitSlop={8}
          >
            <Text style={styles.headerEditText}>{editing ? 'Done' : 'Edit'}</Text>
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Unified Scrollable Member Switcher (scales to 5+ members cleanly!) */}
        <MemberPickerBar
          members={familyMembers.map((m) => ({ id: m.id, label: m.callName }))}
          selectedId={member.id}
          onSelect={setSelectedId}
          onAddMember={openProfileSheet}
        />

        {/* 1. Single Clean Emergency Header (no duplicate stat pills!) */}
        <ScreenHero
          kicker={`MEDICAL ID · PIN ${memberPin}`}
          title={member.fullName}
          accent="rose"
          badge={{
            label: member.bloodGroup || 'Blood?',
            tone: member.bloodGroup ? 'rose' : 'neutral',
          }}
          subtitle={[member.relationTag, member.age].filter(Boolean).join(' · ') || 'Offline-ready ID'}
          action={{
            label: 'ER Mode',
            icon: 'alert-circle',
            tone: 'rose',
            onPress: () => setErModeOpen(true),
          }}
        />

        {/* 2. One Sleek 3-Button Quick Action Row */}
        <View style={{ flexDirection: 'row', gap: 9 }}>
          <Pressable
            onPress={() => {
              publishErQrShare(qrToken);
              setQrModalOpen(true);
            }}
            style={({ pressed }) => [styles.shareSecondaryBtn, { flex: 1 }, pressed && { opacity: 0.85 }]}
          >
            <Ionicons name="qr-code-outline" size={16} color="#0F766E" />
            <Text style={styles.shareSecondaryBtnText} numberOfLines={1}>
              QR Card
            </Text>
          </Pressable>
          <Pressable
            onPress={handleShare}
            style={({ pressed }) => [styles.shareSecondaryBtn, { flex: 1 }, pressed && { opacity: 0.85 }]}
          >
            <Ionicons name="logo-whatsapp" size={16} color="#0F766E" />
            <Text style={styles.shareSecondaryBtnText} numberOfLines={1}>
              Share
            </Text>
          </Pressable>
          <Pressable
            onPress={() => dialNumber('108')}
            style={({ pressed }) => [styles.ambulanceBtn, { flex: 1, justifyContent: 'center' }, pressed && { opacity: 0.85 }]}
          >
            <Ionicons name="call" size={15} color="#BE123C" />
            <Text style={styles.ambulanceBtnText} numberOfLines={1}>
              Call 108
            </Text>
          </Pressable>
        </View>

        {/* 3. Single Unified Glossy Medical Pass Card */}
        <View
          style={[
            styles.medIdCard,
            {
              overflow: 'hidden',
              borderColor: 'rgba(190, 18, 60, 0.14)',
              borderTopWidth: 3.5,
              borderTopColor: '#BE123C',
              shadowColor: '#0F766E',
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.08,
              shadowRadius: 18,
              elevation: 3,
            },
          ]}
        >
          <View style={[styles.medIdSection, { flexDirection: 'row', gap: 14 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.medIdKicker}>ALLERGIES</Text>
              <Text
                style={[
                  styles.medIdValBold,
                  { color: hasRealAllergy ? '#BE123C' : '#334155' },
                ]}
              >
                {member.allergies?.trim() || 'None logged'}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.medIdKicker}>CONDITIONS</Text>
              <Text style={styles.medIdVal}>
                {member.conditions?.trim() || 'None logged'}
              </Text>
            </View>
          </View>

          <View style={[styles.medIdSection, { borderBottomWidth: 0, gap: 7 }]}>
            <Text style={styles.medIdKicker}>
              ACTIVE MEDICINES ({effectiveMeds.length})
            </Text>
            {effectiveMeds.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {effectiveMeds.map((m) => (
                  <View
                    key={m.id}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 10,
                      backgroundColor: '#F2FAF7',
                      borderWidth: 1,
                      borderColor: '#CBEBE2',
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#0B1F1E' }}>
                      {m.name}
                      {m.dosage ? (
                        <Text style={{ fontWeight: '600', color: '#526B68' }}> · {m.dosage}</Text>
                      ) : null}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.medIdMuted}>No active medicines added yet</Text>
            )}
          </View>
        </View>

        {/* 4. Single Unified Hospitals, Doctors & Contacts Card */}
        <View style={styles.contactsCard}>
          {/* Live Nearby Hospitals row */}
          <Pressable
            onPress={openNearbyHospitals}
            style={({ pressed }) => [
              {
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingBottom: 12,
                borderBottomWidth: 1,
                borderBottomColor: '#EEF3F1',
              },
              pressed && { opacity: 0.78 },
            ]}
          >
            <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: '#EAF8F4', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="location-outline" size={17} color="#0F766E" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.contactInlineName} numberOfLines={1}>
                Hospitals near {memberPin}
              </Text>
              <Text style={styles.contactInlineSub}>Open live map in Google Maps</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
          </Pressable>

          {/* Preferred Hospital & Insurance */}
          <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#EEF3F1' }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.medIdKicker}>PREFERRED HOSPITAL</Text>
              <Text style={styles.medIdVal}>
                {emergencyProfile.preferredHospital?.trim() || 'Not set'}
              </Text>
              {emergencyProfile.preferredHospitalPhone?.trim() ? (
                <Pressable
                  onPress={() => dialNumber(emergencyProfile.preferredHospitalPhone!)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}
                >
                  <Ionicons name="call-outline" size={12} color="#0F766E" />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#0F766E' }}>
                    {emergencyProfile.preferredHospitalPhone}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.medIdKicker}>INSURANCE</Text>
              <Text style={styles.medIdVal}>
                {emergencyProfile.insurancePolicy?.trim() || 'Not set'}
              </Text>
            </View>
          </View>

          {/* Emergency Contacts */}
          {emergencyProfile.contacts.length > 0 ? (
            <View style={{ paddingVertical: 12, borderBottomWidth: memberDoctors.length > 0 ? 1 : 0, borderBottomColor: '#EEF3F1', gap: 8 }}>
              <Text style={styles.medIdKicker}>EMERGENCY CONTACTS</Text>
              {emergencyProfile.contacts.map((c) => (
                <View key={c.id} style={styles.contactInlineRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.contactInlineName}>
                      {c.name} <Text style={{ fontWeight: '500', color: '#64748B' }}>· {c.relation}</Text>
                    </Text>
                    <Text style={styles.contactInlineSub}>{c.phone}</Text>
                  </View>
                  <Pressable
                    onPress={() => dialNumber(c.phone)}
                    style={styles.callCircleBtn}
                    hitSlop={8}
                  >
                    <Ionicons name="call" size={14} color="#059669" />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          {/* Doctors on File */}
          {memberDoctors.length > 0 ? (
            <View style={{ paddingTop: 12, gap: 8 }}>
              <Text style={styles.medIdKicker}>DOCTORS ({memberDoctors.length})</Text>
              {memberDoctors.map((doc) => {
                const docPhone = doctorPhones[doc]?.trim();
                return (
                  <Pressable
                    key={doc}
                    onPress={() => (docPhone ? dialNumber(docPhone) : setEditing(true))}
                    style={styles.contactInlineRow}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.contactInlineName}>{doc}</Text>
                      <Text style={styles.contactInlineSub}>
                        {docPhone || 'Tap to add phone number'}
                      </Text>
                    </View>
                    {docPhone ? (
                      <View style={styles.callCircleBtn}>
                        <Ionicons name="call" size={14} color="#059669" />
                      </View>
                    ) : (
                      <Ionicons name="add-circle-outline" size={20} color="#0F766E" />
                    )}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        {/* Inline Editor (opened by header Edit button) */}
        {editing ? (
          <Card padding="sm" style={{ gap: 9, borderWidth: 1, borderColor: '#E5ECE9' }}>
            <Text style={styles.medIdKicker}>EDIT {member.callName.toUpperCase()}&apos;S DETAILS</Text>
            <TextInput
              value={member.fullName}
              onChangeText={(txt) => updateFamilyMember(member.id, { fullName: txt })}
              placeholder="Full name"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {BLOOD_GROUPS.map((bg) => (
                <Pressable
                  key={bg}
                  onPress={() => updateFamilyMember(member.id, { bloodGroup: bg })}
                  style={[
                    styles.bgChip,
                    member.bloodGroup === bg && styles.bgChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.bgChipText,
                      member.bloodGroup === bg && { color: '#FFFFFF' },
                    ]}
                  >
                    {bg}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <TextInput
              value={member.conditions}
              onChangeText={(txt) => updateFamilyMember(member.id, { conditions: txt })}
              placeholder="Conditions"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={member.allergies}
              onChangeText={(txt) => updateFamilyMember(member.id, { allergies: txt })}
              placeholder="Allergies"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={emergencyProfile.preferredHospital}
              onChangeText={(txt) =>
                updateEmergencyProfile({ preferredHospital: txt })
              }
              placeholder="Preferred hospital"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={emergencyProfile.preferredHospitalPhone || ''}
              onChangeText={(txt) =>
                updateEmergencyProfile({ preferredHospitalPhone: txt })
              }
              placeholder="Hospital phone (optional)"
              keyboardType="phone-pad"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={emergencyProfile.insurancePolicy}
              onChangeText={(txt) =>
                updateEmergencyProfile({ insurancePolicy: txt })
              }
              placeholder="Insurance policy"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            {memberDoctors.length > 0 ? (
              <View style={{ gap: 7, paddingTop: 4 }}>
                <Text style={styles.medIdKicker}>DOCTOR PHONE NUMBERS</Text>
                {memberDoctors.map((doc) => (
                  <TextInput
                    key={`edit-doc-${doc}`}
                    value={doctorPhones[doc] || ''}
                    onChangeText={(txt) =>
                      updateEmergencyProfile({
                        doctorPhonesByName: {
                          ...doctorPhones,
                          [doc]: txt,
                        },
                      })
                    }
                    placeholder={`${doc} phone number`}
                    keyboardType="phone-pad"
                    placeholderTextColor={COLORS.textMuted}
                    style={styles.input}
                  />
                ))}
              </View>
            ) : null}
          </Card>
        ) : null}
      </ScrollView>

      {/* Feature 4: Distraction-Free Full-Screen ER Handover Mode */}
      <Modal
        visible={erModeOpen}
        animationType="slide"
        onRequestClose={() => setErModeOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: '#0B3B36' }}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 10,
              paddingHorizontal: 18,
              paddingTop: Math.max(insets.top, 16) + 6,
              paddingBottom: 14,
              borderBottomWidth: 1,
              borderBottomColor: 'rgba(110,231,183,0.18)',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
              <BrandLogo size={34} light />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={{
                    color: '#FCA5A5',
                    fontSize: 11.5,
                    fontWeight: '700',
                    letterSpacing: 0.2,
                    lineHeight: 15,
                  }}
                >
                  {APP_CONFIG.appName} · ER Handover
                </Text>
                <Text
                  style={{
                    color: '#FFFFFF',
                    fontSize: 18.5,
                    lineHeight: 23,
                    fontWeight: '900',
                    marginTop: 2,
                  }}
                  numberOfLines={2}
                >
                  {apiSummary?.memberName || `${member.fullName} (${member.callName})`}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => setErModeOpen(false)}
              hitSlop={8}
              style={{
                flexShrink: 0,
                paddingHorizontal: 13,
                paddingVertical: 7,
                marginTop: 2,
                borderRadius: 999,
                backgroundColor: 'rgba(110,231,183,0.16)',
                borderWidth: 1,
                borderColor: 'rgba(110,231,183,0.28)',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>Close</Text>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={{
              padding: 18,
              paddingBottom: Math.max(insets.bottom, 16) + 20,
              gap: 12,
            }}
          >
            {/* Top Critical Row: Blood Group + Allergies */}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ width: 92, backgroundColor: '#B91C1C', borderRadius: 16, padding: 14, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FECACA', fontSize: 10, fontWeight: '800' }}>BLOOD</Text>
                <Text style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '900' }}>
                  {apiSummary?.bloodGroup || member.bloodGroup || '—'}
                </Text>
              </View>
              <View style={{ flex: 1, backgroundColor: '#124E47', borderWidth: 1, borderColor: 'rgba(110,231,183,0.18)', borderRadius: 16, padding: 14, justifyContent: 'center' }}>
                <Text style={{ color: '#FCA5A5', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 }}>
                  ALLERGIES &amp; CONDITIONS
                </Text>
                <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700', marginTop: 4 }}>
                  {apiSummary?.allergies || member.allergies || 'None logged'}
                </Text>
                <Text style={{ color: '#C6E7E2', fontSize: 12, marginTop: 3 }}>
                  {apiSummary?.conditions || member.conditions || 'None logged'}
                </Text>
              </View>
            </View>

            {/* Active Meds (Synced with Health / medical-service) */}
            <View style={{ backgroundColor: '#124E47', borderWidth: 1, borderColor: 'rgba(110,231,183,0.18)', borderRadius: 16, padding: 14, gap: 6 }}>
              <Text style={{ color: '#6EE7B7', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 }}>
                ACTIVE MEDICATIONS ({effectiveMeds.length})
              </Text>
              {effectiveMeds.length === 0 ? (
                <Text style={{ color: '#C6E7E2', fontSize: 12.5 }}>
                  No active medicines recorded yet.
                </Text>
              ) : (
                effectiveMeds.map((m) => (
                  <Text key={m.id} style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '600' }}>
                    • {m.name} — {m.dosage} ({m.timing})
                  </Text>
                ))
              )}
            </View>

            {/* Last 30 Days BP / Sugar Snapshot — ONLY when live data exists (zero fake vitals!) */}
            {apiSummary?.vitalsSnapshot30d ? (
              <View style={{ backgroundColor: '#124E47', borderWidth: 1, borderColor: 'rgba(110,231,183,0.18)', borderRadius: 16, padding: 14, gap: 8 }}>
                <Text style={{ color: '#A7F3D0', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 }}>
                  LAST 30 DAYS BP / SUGAR SNAPSHOT
                </Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1, backgroundColor: '#0B3B36', borderWidth: 1, borderColor: 'rgba(110,231,183,0.14)', borderRadius: 12, padding: 10 }}>
                    <Text style={{ color: '#9ED8CE', fontSize: 10, fontWeight: '700' }}>AVG BP</Text>
                    <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900', marginTop: 2 }}>
                      {apiSummary.vitalsSnapshot30d.avgBp}
                    </Text>
                    <Text style={{ color: '#9ED8CE', fontSize: 10.5 }}>
                      Range: {apiSummary.vitalsSnapshot30d.bpRange}
                    </Text>
                  </View>
                  <View style={{ flex: 1, backgroundColor: '#0B3B36', borderWidth: 1, borderColor: 'rgba(110,231,183,0.14)', borderRadius: 12, padding: 10 }}>
                    <Text style={{ color: '#9ED8CE', fontSize: 10, fontWeight: '700' }}>FASTING SUGAR</Text>
                    <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900', marginTop: 2 }}>
                      {apiSummary.vitalsSnapshot30d.avgFastingSugar}
                    </Text>
                    <Text style={{ color: '#9ED8CE', fontSize: 10.5 }}>
                      HbA1c: {apiSummary.vitalsSnapshot30d.hba1c}
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}

            {/* Past Hospitalization & Discharge Summary */}
            <View
              style={{
                backgroundColor: '#124E47',
                borderWidth: 1,
                borderColor: 'rgba(110,231,183,0.18)',
                borderRadius: 16,
                padding: 14,
                gap: 8,
              }}
            >
              <Text style={{ color: '#FED7AA', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 }}>
                PAST HOSPITALIZATIONS ({pastHospitalizations.length})
              </Text>
              {pastHospitalizations.length === 0 ? (
                <Text style={{ color: '#C6E7E2', fontSize: 12.5, lineHeight: 18 }}>
                  No discharge summaries or hospital stays logged yet. Upload them in Health to appear here for ER doctors.
                </Text>
              ) : (
                pastHospitalizations.map((stay, idx) => (
                  <View
                    key={stay.id}
                    style={[
                      { gap: 3 },
                      idx > 0 && {
                        borderTopWidth: 1,
                        borderTopColor: 'rgba(110,231,183,0.16)',
                        paddingTop: 8,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '700', flex: 1 }} numberOfLines={2}>
                        {stay.title}
                      </Text>
                      <View
                        style={{
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 999,
                          backgroundColor:
                            stay.category === 'Discharge Summary'
                              ? 'rgba(251,146,60,0.22)'
                              : 'rgba(110,231,183,0.18)',
                        }}
                      >
                        <Text
                          style={{
                            color: stay.category === 'Discharge Summary' ? '#FED7AA' : '#A7F3D0',
                            fontSize: 9.5,
                            fontWeight: '800',
                          }}
                        >
                          {stay.category === 'Discharge Summary' ? 'DISCHARGE' : 'VISIT'}
                        </Text>
                      </View>
                    </View>
                    <Text style={{ color: '#C6E7E2', fontSize: 12 }}>
                      {[stay.doctor, stay.specialty, stay.date].filter(Boolean).join(' · ')}
                    </Text>
                    {stay.summary ? (
                      <Text style={{ color: '#9ED8CE', fontSize: 11.5, lineHeight: 16 }}>
                        {stay.summary}
                      </Text>
                    ) : null}
                  </View>
                ))
              )}
            </View>

            {/* Insurance & TPA + Preferred Hospital */}
            <View style={{ backgroundColor: '#124E47', borderWidth: 1, borderColor: 'rgba(110,231,183,0.18)', borderRadius: 16, padding: 14, gap: 6 }}>
              <Text style={{ color: '#FDE68A', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 }}>
                INSURANCE &amp; PREFERRED HOSPITAL
              </Text>
              <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' }}>
                {apiSummary?.insurancePolicy || emergencyProfile.insurancePolicy || 'Insurance not added yet'}
              </Text>
              {apiSummary?.insuranceTpa ? (
                <Text style={{ color: '#C6E7E2', fontSize: 12 }}>{apiSummary.insuranceTpa}</Text>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                <Ionicons name="business-outline" size={14} color="#C6E7E2" />
                <Text style={{ color: '#C6E7E2', fontSize: 12.5, flex: 1 }}>
                  {apiSummary?.preferredHospital || emergencyProfile.preferredHospital || 'Preferred hospital not set'}
                </Text>
              </View>
            </View>

            {/* Shareable No-Login ER Link */}
            <View style={{ backgroundColor: '#124E47', borderWidth: 1, borderColor: 'rgba(110,231,183,0.18)', borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#C6E7E2', fontSize: 11, fontWeight: '800' }}>NO-LOGIN SHAREABLE ER LINK</Text>
                <Text style={{ color: '#6EE7B7', fontSize: 12.5, fontWeight: '700', marginTop: 2 }} numberOfLines={1}>
                  {apiSummary?.erShareLink || erQrShareUrl}
                </Text>
              </View>
              <Pressable
                hitSlop={8}
                onPress={async () => {
                  const link = apiSummary?.erShareLink || erQrShareUrl;
                  if (!apiSummary?.erShareLink) publishErQrShare(qrToken);
                  setErCopyError(null);
                  try {
                    await Clipboard.setStringAsync(link);
                    setErLinkCopied(true);
                    setTimeout(() => setErLinkCopied(false), 2000);
                  } catch {
                    setErCopyError('Could not access clipboard');
                  }
                }}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 999,
                  backgroundColor: erLinkCopied ? '#059669' : '#0F766E',
                  borderWidth: 1,
                  borderColor: erLinkCopied ? '#34D399' : 'rgba(110,231,183,0.32)',
                  opacity: pressed ? 0.78 : 1,
                })}
              >
                <Ionicons
                  name={erLinkCopied ? 'checkmark-circle' : 'copy-outline'}
                  size={13}
                  color="#FFFFFF"
                />
                <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' }}>
                  {erLinkCopied ? 'Copied!' : 'Copy'}
                </Text>
              </Pressable>
            </View>
            {erCopyError ? (
              <Text style={{ color: '#FCA5A5', fontSize: 11, fontWeight: '600', marginTop: -6, paddingHorizontal: 4 }}>
                {erCopyError}
              </Text>
            ) : null}

            {/* Notify Family on WhatsApp CTA */}
            <Pressable
              onPress={async () => {
                const hospital = apiSummary?.preferredHospital || emergencyProfile.preferredHospital || 'nearest emergency hospital';
                const link = apiSummary?.erShareLink || '';
                const blood = apiSummary?.bloodGroup || member.bloodGroup || 'Not set';
                const allergies = apiSummary?.allergies || member.allergies || 'None logged';
                const draft = [
                  `EMERGENCY ALERT — ${member.fullName} (${member.callName})`,
                  `Hospital: ${hospital}`,
                  `Blood: ${blood} · Allergies: ${allergies}`,
                  `Active Meds: ${effectiveMeds.map((m) => m.name).join(', ') || 'None logged'}`,
                  pastHospitalizations.length > 0
                    ? `Past Hospitalizations: ${pastHospitalizations
                        .slice(0, 3)
                        .map((h) => `${h.title} (${h.date})`)
                        .join('; ')}`
                    : '',
                  link ? `ER Card: ${link}` : '',
                  `(Sent via ${APP_CONFIG.appName})`,
                ].filter(Boolean).join('\n');
                await Clipboard.setStringAsync(draft).catch(() => undefined);
                Linking.openURL(`https://wa.me/?text=${encodeURIComponent(draft)}`)
                  .then(() => showToast('ER alert copied & WhatsApp opened!', 'success'))
                  .catch(() => showToast('ER alert copied — paste in WhatsApp', 'info'));
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                backgroundColor: '#16A34A',
                borderRadius: 16,
                paddingVertical: 15,
                marginTop: 4,
              }}
            >
              <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '900' }}>
                Notify Family on WhatsApp
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      {/* Free Standalone Printable Fridge Emergency QR Modal */}
      <Modal
        visible={qrModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setQrModalOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 0.14 }} onPress={() => setQrModalOpen(false)} />
          <View
            style={{
              flex: 0.86,
              backgroundColor: '#FFFFFF',
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              paddingHorizontal: 18,
              paddingTop: 10,
              paddingBottom: Math.max(insets.bottom, 16) + 12,
              gap: 10,
            }}
          >
            <View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1' }} />
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#0F766E', letterSpacing: 0.5 }}>
                  FREE EMERGENCY QR CARD
                </Text>
                <Text style={{ fontSize: 18.5, fontWeight: '800', color: COLORS.textPrimary }}>
                  {member.callName}&apos;s Printable Card
                </Text>
                <Text style={{ fontSize: 12, color: '#64748B', marginTop: 1 }}>
                  Keep printed at home or in a wallet — anyone can scan with no login.
                </Text>
              </View>
              <Pressable onPress={() => setQrModalOpen(false)} hitSlop={10}>
                <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
              {/* Crisp White Printable Emergency QR Card with Subtle Live Scan Beam */}
              <View
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: 20,
                  overflow: 'hidden',
                  borderWidth: 1,
                  borderColor: COLORS.cardBorder,
                  borderTopWidth: 4,
                  borderTopColor: '#BE123C',
                  padding: 16,
                  gap: 13,
                  ...SHADOWS.card,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View
                      style={{
                        alignSelf: 'flex-start',
                        backgroundColor: '#FFF1F2',
                        borderWidth: 1,
                        borderColor: '#FECDD3',
                        paddingHorizontal: 9,
                        paddingVertical: 3.5,
                        borderRadius: 999,
                      }}
                    >
                      <Text style={{ color: '#BE123C', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 }}>
                        FREE EMERGENCY QR FOR HELP
                      </Text>
                    </View>
                    <Text style={{ color: '#0F172A', fontSize: 17.5, lineHeight: 22, fontWeight: '900' }} numberOfLines={2}>
                      {member.fullName}
                    </Text>
                    <Text style={{ color: '#64748B', fontSize: 11.5, fontWeight: '600' }}>
                      Scan with any phone camera — zero login
                    </Text>
                  </View>
                  <View
                    style={{
                      backgroundColor: '#BE123C',
                      borderRadius: 14,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ color: '#FFE4E6', fontSize: 9, fontWeight: '800' }}>BLOOD</Text>
                    <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '900' }}>
                      {erQrRedactedPayload.bloodGroup}
                    </Text>
                  </View>
                </View>

                {/* Centered Scannable QR with Subtle Emerald Scan Beam */}
                <View style={{ alignItems: 'center', paddingVertical: 2 }}>
                  <View
                    style={{
                      backgroundColor: '#FFFFFF',
                      padding: 12,
                      borderRadius: 18,
                      borderWidth: 1,
                      borderColor: '#E2E8F0',
                      overflow: 'hidden',
                      position: 'relative',
                    }}
                  >
                    <QrCodeSvg value={erQrShareUrl} size={146} quietZone={3} />
                    <Animated.View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        left: 8,
                        right: 8,
                        top: 10,
                        height: 2.5,
                        borderRadius: 2,
                        backgroundColor: '#10B981',
                        shadowColor: '#10B981',
                        shadowOpacity: 0.7,
                        shadowRadius: 6,
                        elevation: 3,
                        transform: [
                          {
                            translateY: qrScanAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0, 148],
                            }),
                          },
                        ],
                      }}
                    />
                  </View>
                </View>

                {/* Who Can Scan Chips */}
                <View style={{ flexDirection: 'row', gap: 7 }}>
                  <View
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      paddingVertical: 7,
                      borderRadius: 999,
                      backgroundColor: '#ECFDF5',
                      borderWidth: 1,
                      borderColor: '#A7F3D0',
                    }}
                  >
                    <Text style={{ color: '#047857', fontSize: 11.5, fontWeight: '800' }}>Neighbor</Text>
                  </View>
                  <View
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      paddingVertical: 7,
                      borderRadius: 999,
                      backgroundColor: '#FFFBEB',
                      borderWidth: 1,
                      borderColor: '#FDE68A',
                    }}
                  >
                    <Text style={{ color: '#B45309', fontSize: 11.5, fontWeight: '800' }}>Ambulance</Text>
                  </View>
                  <View
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      paddingVertical: 7,
                      borderRadius: 999,
                      backgroundColor: '#FFF1F2',
                      borderWidth: 1,
                      borderColor: '#FECDD3',
                    }}
                  >
                    <Text style={{ color: '#BE123C', fontSize: 11.5, fontWeight: '800' }}>ER Doctor</Text>
                  </View>
                </View>

                {/* What Scanning Reveals */}
                <View
                  style={{
                    backgroundColor: '#F8FAFC',
                    borderRadius: 14,
                    padding: 12,
                    borderWidth: 1,
                    borderColor: '#E2E8F0',
                    gap: 4,
                  }}
                >
                  <Text style={{ color: '#0F766E', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 }}>
                    INSTANTLY REVEALS ON SCAN
                  </Text>
                  <Text style={{ color: '#0F172A', fontSize: 12.5, fontWeight: '700' }}>
                    Allergies: <Text style={{ color: '#BE123C' }}>{erQrRedactedPayload.allergies}</Text>
                  </Text>
                  <Text style={{ color: '#334155', fontSize: 12 }} numberOfLines={2}>
                    Active Meds ({erQrRedactedPayload.activeMeds.length}):{' '}
                    {erQrRedactedPayload.activeMeds.map((m) => m.name).join(', ') || 'None logged'}
                  </Text>
                  <Text style={{ color: '#64748B', fontSize: 11.5, fontWeight: '600' }}>
                    Emergency Contacts · Preferred Hospital · Printable A4 Sheet
                  </Text>
                </View>
              </View>

              {/* Privacy Controls */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: '#F8FAFC',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: COLORS.textPrimary }}>
                    Include insurance policy number
                  </Text>
                  <Text style={{ fontSize: 11.5, color: '#64748B' }}>
                    Off by default for privacy. You can reset this link anytime.
                  </Text>
                </View>
                <Switch
                  value={qrIncludeInsurance}
                  onValueChange={(next) => {
                    setQrIncludeInsurance(next);
                    if (qrToken && qrToken !== 'pending') {
                      void apiClient
                        .createPublicShare({
                          token: qrToken,
                          memberId: member.id,
                          kind: 'er_qr',
                          title: `${member.callName} Emergency Card`,
                          redactedPayload: buildErQrRedactedPayload({
                            fullName: member.fullName,
                            callName: member.callName,
                            age: member.age,
                            bloodGroup: apiSummary?.bloodGroup || member.bloodGroup,
                            allergies: apiSummary?.allergies || member.allergies,
                            conditions: apiSummary?.conditions || member.conditions,
                            activeMeds: effectiveMeds.map((m) => ({
                              name: m.name,
                              dosage: m.dosage,
                              timing: m.timing,
                            })),
                            preferredHospital: apiSummary?.preferredHospital || emergencyProfile.preferredHospital,
                            emergencyContacts: emergencyProfile.contacts.map((c) => ({
                              name: c.name,
                              relation: c.relation,
                              phone: c.phone,
                            })),
                            insurancePolicy: apiSummary?.insurancePolicy || emergencyProfile.insurancePolicy,
                            includeInsurance: next,
                          }) as unknown as Record<string, unknown>,
                          includeInsurance: next,
                        })
                        .catch(() => undefined);
                    }
                  }}
                  trackColor={{ false: '#CBD5E1', true: '#99F6E4' }}
                  thumbColor={qrIncludeInsurance ? '#0F766E' : '#FFFFFF'}
                />
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: '#F0FDFA',
                  borderWidth: 1,
                  borderColor: '#CCFBF1',
                }}
              >
                <Text style={{ flex: 1, fontSize: 11.5, fontWeight: '700', color: '#0F766E' }} numberOfLines={1}>
                  {erQrShareUrl}
                </Text>
                <Pressable
                  onPress={() => {
                    Alert.alert(
                      `Reset ${member.callName}'s QR?`,
                      'Any previously printed card for this member will stop working immediately.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Reset QR',
                          style: 'destructive',
                          onPress: () => {
                            void apiClient.revokePublicShare(qrToken).catch(() => undefined);
                            const next = generateShareToken();
                            setQrTokensByMember((prev) => ({ ...prev, [member.id]: next }));
                            publishErQrShare(next);
                            showToast(`New QR link created for ${member.callName}`, 'info');
                          },
                        },
                      ]
                    );
                  }}
                  hitSlop={8}
                >
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#DC2626' }}>Reset</Text>
                </Pressable>
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable
                  onPress={async () => {
                    publishErQrShare(qrToken);
                    await Clipboard.setStringAsync(erQrShareUrl).catch(() => undefined);
                    showToast('Emergency card link copied!', 'success');
                  }}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5,
                    paddingVertical: 11,
                    borderRadius: 12,
                    backgroundColor: '#F1F5F9',
                    borderWidth: 1,
                    borderColor: '#CBD5E1',
                  }}
                >
                  <Ionicons name="copy-outline" size={15} color={COLORS.textPrimary} />
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: COLORS.textPrimary }}>Copy Link</Text>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    publishErQrShare(qrToken);
                    const html = buildFridgeQrCardHtml({
                      appName: APP_CONFIG.appName,
                      shareUrl: erQrShareUrl,
                      payload: erQrRedactedPayload,
                      qrSvgMarkup: buildQrSvgMarkup(erQrShareUrl, 136, 3),
                    });
                    await Clipboard.setStringAsync(html).catch(() => undefined);
                    showToast('Printable Emergency Card HTML copied — open & print!', 'success');
                  }}
                  style={{
                    flex: 1.2,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5,
                    paddingVertical: 11,
                    borderRadius: 12,
                    backgroundColor: '#0F766E',
                  }}
                >
                  <Ionicons name="print-outline" size={15} color="#FFFFFF" />
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' }}>Copy Print Card</Text>
                </Pressable>
              </View>

              {familyMembers.length > 1 ? (
                <Pressable
                  onPress={async () => {
                    const cardsHtml = familyMembers
                      .map((m) => {
                        const meds = medicines.filter((x) => x.memberId === m.id);
                        return `<section style="border:2px solid #0f766e;border-radius:14px;padding:12px;background:#fff;break-inside:avoid;">
                          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:6px;margin-bottom:6px;">
                            <div><strong style="font-size:16px;">${m.fullName}</strong><br/><span style="font-size:11px;color:#475569;">${m.relationTag || ''} · ${m.age || ''}</span></div>
                            <span style="background:#fff1f2;color:#be123c;border:1px solid #fecdd3;border-radius:8px;padding:4px 9px;font-weight:900;">${m.bloodGroup || '—'}</span>
                          </div>
                          <div style="font-size:12px;margin-bottom:4px;"><strong>Allergies:</strong> ${m.allergies?.trim() || 'None logged'}</div>
                          <div style="font-size:12px;margin-bottom:4px;"><strong>Conditions:</strong> ${m.conditions?.trim() || 'None logged'}</div>
                          <div style="font-size:12px;"><strong>Meds:</strong> ${meds.map((x) => `${x.name}${x.dosage ? ` (${x.dosage})` : ''}`).join(', ') || 'None logged'}</div>
                        </section>`;
                      })
                      .join('');
                    const contactsLine = emergencyProfile.contacts
                      .map((c) => `${c.name} (${c.relation}): ${c.phone}`)
                      .join(' · ');
                    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>${APP_CONFIG.appName} — Family Emergency Sheet</title></head><body style="font-family:-apple-system,Segoe UI,sans-serif;background:#f3f6f4;padding:24px;color:#0f172a;"><h1 style="margin:0 0 4px;font-size:20px;color:#0b3b36;">${APP_CONFIG.appName} · Family Emergency Sheet</h1><p style="margin:0 0 16px;font-size:12px;color:#475569;">Preferred Hospital: ${emergencyProfile.preferredHospital || 'Not set'} · Contacts: ${contactsLine || 'Not set'} · Ambulance: 108</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">${cardsHtml}</div></body></html>`;
                    await Clipboard.setStringAsync(html).catch(() => undefined);
                    showToast(`All ${familyMembers.length} members copied as 1 A4 Family Sheet!`, 'success');
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingVertical: 11,
                    borderRadius: 12,
                    backgroundColor: '#F0FDFA',
                    borderWidth: 1,
                    borderColor: '#99F6E4',
                  }}
                >
                  <Ionicons name="people-outline" size={16} color="#0F766E" />
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F766E' }}>
                    Print All {familyMembers.length} Members on 1 Family Sheet
                  </Text>
                </Pressable>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 6,
    paddingBottom: 112,
    gap: 12,
  },
  headerEditPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5ECE9',
  },
  headerEditText: { fontSize: 12, fontWeight: '700', color: '#0F766E' },
  memberSegTrack: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 14,
    backgroundColor: '#EAF0ED',
  },
  memberSegBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  memberSegBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  memberSegText: { fontSize: 12.5, fontWeight: '700', color: '#64748B' },
  memberSegTextActive: { color: '#0F172A' },
  medIdCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5ECE9',
    overflow: 'hidden',
  },
  medIdTopAccent: { height: 5, backgroundColor: '#BE123C' },
  medIdSection: {
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  medIdName: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  medIdSub: { fontSize: 12, fontWeight: '500', color: '#64748B', marginTop: 2 },
  bloodBadgeClean: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    minWidth: 64,
  },
  bloodBadgeLbl: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  bloodBadgeVal: { fontSize: 13.5, fontWeight: '800', marginTop: 1 },
  medIdKicker: { fontSize: 10, fontWeight: '700', color: '#64748B', letterSpacing: 0.6 },
  medIdValBold: { fontSize: 14, fontWeight: '800', marginTop: 2 },
  medIdVal: { fontSize: 13, fontWeight: '500', color: '#334155', marginTop: 2, lineHeight: 18 },
  medIdMuted: { fontSize: 12, color: '#94A3B8', marginTop: 3 },
  medIdMedLine: { fontSize: 12.5, color: '#334155', lineHeight: 18 },
  contactInlineRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  contactInlineName: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  contactInlineSub: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  callCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nearbyBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  nearbyBtnTitle: { fontSize: 12.5, fontWeight: '800', color: '#0F766E' },
  nearbyBtnSub: { fontSize: 10.5, fontWeight: '600', color: '#115E59' },
  ambulanceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  ambulanceBtnText: { fontSize: 12.5, fontWeight: '800', color: '#BE123C' },
  contactsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5ECE9',
    padding: 14,
  },
  erPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#BE123C',
    borderRadius: 14,
    paddingVertical: 14,
  },
  erPrimaryBtnText: { fontSize: 14.5, fontWeight: '800', color: '#FFFFFF' },
  shareSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5ECE9',
    borderRadius: 14,
    paddingVertical: 13,
  },
  shareSecondaryBtnText: { fontSize: 13.5, fontWeight: '700', color: '#0F766E' },
  memberRow: {
    gap: 7,
    paddingVertical: 2,
  },
  memberPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  memberPillActive: {
    backgroundColor: '#7F1D1D',
    borderColor: '#7F1D1D',
  },
  memberPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  addPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.primaryMuted,
    backgroundColor: COLORS.primaryLight,
  },
  addPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  idCard: {
    borderRadius: 22,
    padding: 16,
    gap: 11,
    borderWidth: 1.5,
    borderColor: '#DC2626',
  },
  idTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  sosPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DC2626',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 6,
  },
  sosPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  idName: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  idAge: {
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 2,
  },
  bloodBox: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FCA5A5',
  },
  bloodLbl: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#FEE2E2',
  },
  bloodVal: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    lineHeight: 24,
  },
  idBlock: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    padding: 10,
    gap: 3,
  },
  idBlockLbl: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FCA5A5',
    letterSpacing: 0.6,
  },
  idBlockVal: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    lineHeight: 17,
  },
  idMedLine: {
    fontSize: 11.2,
    fontWeight: '600',
    color: '#F3F4F6',
    lineHeight: 16,
  },
  idTwoCol: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    padding: 10,
  },
  idSmallVal: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 2,
  },
  idContactLine: {
    fontSize: 11,
    color: '#F3F4F6',
  },
  editToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
  },
  editToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  bgChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bgChipActive: {
    backgroundColor: '#BE123C',
    borderColor: '#BE123C',
  },
  bgChipText: {
    fontSize: 11.2,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
});
