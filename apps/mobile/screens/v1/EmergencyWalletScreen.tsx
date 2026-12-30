import React, { useEffect, useState } from 'react';
import type { EmergencySummary } from '@famly/shared';
import { apiClient } from '../../services/apiClient';
import {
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
import { useFamlyV1 } from '../../context/FamlyV1Context';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { FamlyLogo } from '../../components/FamlyLogo';
import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { COLORS, RADIUS, SPACING } from '../../theme/colors';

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
  } = useFamlyV1();

  const [selectedId, setSelectedId] = useState<string>(
    familyMembers[0]?.id || 'fam_papa'
  );
  const [editing, setEditing] = useState(false);
  const [erModeOpen, setErModeOpen] = useState(false);
  const [erLinkCopied, setErLinkCopied] = useState(false);
  const [erCopyError, setErCopyError] = useState<string | null>(null);
  const [apiSummary, setApiSummary] = useState<EmergencySummary | null>(null);
  const [apiLive, setApiLive] = useState(false);

  const member =
    familyMembers.find((m) => m.id === selectedId) || familyMembers[0];
  const memberMeds = medicines.filter((m) => m.memberId === member.id);
  const memberDoctors = Array.from(
    new Set(
      memberMeds
        .map((m) => m.sourceDoctor?.trim())
        .filter((d): d is string => Boolean(d))
    )
  );
  const doctorPhones = emergencyProfile.doctorPhonesByName || {};
  const memberPin = member.pinCode || '560066';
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
        {/* Option 1: Soft Segmented Family Member Switcher */}
        <View style={styles.memberSegTrack}>
          {familyMembers.map((m) => {
            const active = m.id === member.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => setSelectedId(m.id)}
                style={[styles.memberSegBtn, active && styles.memberSegBtnActive]}
              >
                <Text
                  style={[styles.memberSegText, active && styles.memberSegTextActive]}
                  numberOfLines={1}
                >
                  {m.callName}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Option 1: Calm Medical ID Card (Hairline border + crimson top accent) */}
        <View style={styles.medIdCard}>
          <View style={styles.medIdTopAccent} />
          <View style={styles.medIdSection}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.medIdName}>{member.fullName}</Text>
                <Text style={styles.medIdSub}>
                  {member.relationTag} · {member.age} · PIN {memberPin}
                </Text>
              </View>
              <View
                style={[
                  styles.bloodBadgeClean,
                  member.bloodGroup
                    ? { backgroundColor: '#FFF1F2', borderColor: '#FECDD3' }
                    : { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0' },
                ]}
              >
                <Text
                  style={[
                    styles.bloodBadgeLbl,
                    { color: member.bloodGroup ? '#9F1239' : '#64748B' },
                  ]}
                >
                  BLOOD
                </Text>
                <Text
                  style={[
                    styles.bloodBadgeVal,
                    { color: member.bloodGroup ? '#BE123C' : '#475569' },
                  ]}
                >
                  {member.bloodGroup || 'Not set'}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.medIdSection}>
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

          <View style={styles.medIdSection}>
            <Text style={styles.medIdKicker}>CONDITIONS</Text>
            <Text style={styles.medIdVal}>
              {member.conditions?.trim() || 'None logged'}
            </Text>
          </View>

          <View style={styles.medIdSection}>
            <Text style={styles.medIdKicker}>
              ACTIVE MEDICINES ({effectiveMeds.length})
            </Text>
            {effectiveMeds.length > 0 ? (
              <View style={{ gap: 4, marginTop: 4 }}>
                {effectiveMeds.map((m) => (
                  <Text key={m.id} style={styles.medIdMedLine}>
                    <Text style={{ fontWeight: '700', color: '#0F172A' }}>{m.name}</Text>
                    {m.dosage ? ` · ${m.dosage}` : ''}
                    {m.timing ? ` (${m.timing})` : ''}
                  </Text>
                ))}
              </View>
            ) : (
              <Text style={styles.medIdMuted}>No active medicines added yet</Text>
            )}
          </View>

          {/* Real Doctors on File (with 1-tap Call when phone is saved!) */}
          <View style={styles.medIdSection}>
            <Text style={styles.medIdKicker}>
              DOCTORS ON FILE ({memberDoctors.length})
            </Text>
            {memberDoctors.length === 0 ? (
              <Text style={styles.medIdMuted}>
                Add prescriptions in Health to see {member.callName}&apos;s doctors here.
              </Text>
            ) : (
              <View style={{ gap: 8, marginTop: 6 }}>
                {memberDoctors.map((doc) => {
                  const docPhone = doctorPhones[doc]?.trim();
                  return (
                    <View key={doc} style={styles.contactInlineRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.contactInlineName}>{doc}</Text>
                        <Text style={styles.contactInlineSub}>
                          {docPhone || 'Tap Edit above to add number'}
                        </Text>
                      </View>
                      {docPhone ? (
                        <Pressable
                          onPress={() => dialNumber(docPhone)}
                          style={styles.callCircleBtn}
                          hitSlop={8}
                        >
                          <Ionicons name="call" size={14} color="#059669" />
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Hospital & Insurance */}
          <View style={styles.medIdSection}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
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
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#0F766E' }}>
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
          </View>
        </View>

        {/* Live Nearby Hospitals (PIN-based Google Maps) + National Ambulance 108 */}
        <View style={{ flexDirection: 'row', gap: 9 }}>
          <Pressable
            onPress={openNearbyHospitals}
            style={({ pressed }) => [styles.nearbyBtn, pressed && { opacity: 0.85 }]}
          >
            <Ionicons name="location-outline" size={16} color="#0F766E" />
            <View style={{ flex: 1 }}>
              <Text style={styles.nearbyBtnTitle} numberOfLines={1}>
                Hospitals near {memberPin}
              </Text>
              <Text style={styles.nearbyBtnSub}>Live on Google Maps</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => dialNumber('108')}
            style={({ pressed }) => [styles.ambulanceBtn, pressed && { opacity: 0.85 }]}
          >
            <Ionicons name="call" size={15} color="#BE123C" />
            <Text style={styles.ambulanceBtnText}>Call 108</Text>
          </Pressable>
        </View>

        {/* Emergency Contacts Card with 1-tap Call */}
        {emergencyProfile.contacts.length > 0 ? (
          <View style={styles.contactsCard}>
            <Text style={[styles.medIdKicker, { marginBottom: 6 }]}>EMERGENCY CONTACTS</Text>
            {emergencyProfile.contacts.map((c, idx) => (
              <View
                key={c.id}
                style={[
                  styles.contactInlineRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 9, marginTop: 9 },
                ]}
              >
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

        {/* Primary ER Mode CTA */}
        <Pressable
          onPress={() => setErModeOpen(true)}
          style={({ pressed }) => [styles.erPrimaryBtn, pressed && { opacity: 0.9 }]}
        >
          <Ionicons name="alert-circle" size={18} color="#FFFFFF" />
          <Text style={styles.erPrimaryBtnText}>Open ER Handover Mode</Text>
        </Pressable>

        {/* Secondary Share on WhatsApp */}
        <Pressable
          onPress={handleShare}
          style={({ pressed }) => [styles.shareSecondaryBtn, pressed && { opacity: 0.85 }]}
        >
          <Ionicons name="logo-whatsapp" size={16} color="#0F766E" />
          <Text style={styles.shareSecondaryBtnText}>
            Share {member.callName}&apos;s Card on WhatsApp
          </Text>
        </Pressable>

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
              <FamlyLogo size={34} light />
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
                  FamlyNest · ER Handover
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
              {effectiveMeds.map((m) => (
                <Text key={m.id} style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '600' }}>
                  • {m.name} — {m.dosage} ({m.timing})
                </Text>
              ))}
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
              <Text style={{ color: '#C6E7E2', fontSize: 12, marginTop: 4 }}>
                🏥 {apiSummary?.preferredHospital || emergencyProfile.preferredHospital || 'Preferred hospital not set'}
              </Text>
            </View>

            {/* Shareable No-Login ER Link */}
            <View style={{ backgroundColor: '#124E47', borderWidth: 1, borderColor: 'rgba(110,231,183,0.18)', borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#9ED8CE', fontSize: 10, fontWeight: '800' }}>NO-LOGIN SHAREABLE ER LINK</Text>
                <Text style={{ color: '#6EE7B7', fontSize: 12.5, fontWeight: '700', marginTop: 2 }} numberOfLines={1}>
                  {apiSummary?.erShareLink || `https://famlynest.app/er/${member.id}-live`}
                </Text>
              </View>
              <Pressable
                hitSlop={8}
                onPress={async () => {
                  const link = apiSummary?.erShareLink || `https://famlynest.app/er/${member.id}-live`;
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
                  '(Sent via FamlyNest)',
                ].filter(Boolean).join('\n');
                await Clipboard.setStringAsync(draft).catch(() => undefined);
                Linking.openURL(`https://wa.me/?text=${encodeURIComponent(draft)}`).catch(() => undefined);
                showToast('ER alert copied & WhatsApp draft opened!', 'success');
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
