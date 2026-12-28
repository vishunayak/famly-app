import React, { useEffect, useState } from 'react';
import type { EmergencySummary } from '@famly/shared';
import { apiClient } from '../../services/apiClient';
import {
  Linking,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { useFamlyV1 } from '../../context/FamlyV1Context';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { COLORS, RADIUS, SPACING } from '../../theme/colors';

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export const EmergencyWalletScreen: React.FC = () => {
  const { showToast } = useApp();
  const {
    familyMembers,
    updateFamilyMember,
    openProfileSheet,
    emergencyProfile,
    updateEmergencyProfile,
    medicines,
    shareEmergencyCardOnWhatsApp,
  } = useFamlyV1();

  const [selectedId, setSelectedId] = useState<string>(
    familyMembers[0]?.id || 'fam_papa'
  );
  const [editing, setEditing] = useState(false);
  const [erModeOpen, setErModeOpen] = useState(false);
  const [apiSummary, setApiSummary] = useState<EmergencySummary | null>(null);
  const [apiLive, setApiLive] = useState(false);

  const member =
    familyMembers.find((m) => m.id === selectedId) || familyMembers[0];
  const memberMeds = medicines.filter((m) => m.memberId === member.id);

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
        subtitle="High-contrast medical ID"
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Backend Source Indicator */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: 11.5, color: '#64748B', fontWeight: '600' }}>
            {apiLive
              ? 'Synced & audited via medical-service'
              : 'Showing local data (start API Gateway on :8080 to sync)'}
          </Text>
          <View
            style={{
              paddingHorizontal: 9,
              paddingVertical: 3,
              borderRadius: 999,
              backgroundColor: apiLive ? '#DCFCE7' : '#FEF3C7',
            }}
          >
            <Text style={{ fontSize: 10.5, fontWeight: '800', color: apiLive ? '#047857' : '#B45309' }}>
              {apiLive ? 'API Live' : 'Local Mode'}
            </Text>
          </View>
        </View>

        {/* Family Member Switcher */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.memberRow}
        >
          {familyMembers.map((m) => {
            const active = m.id === member.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => setSelectedId(m.id)}
                style={[styles.memberPill, active && styles.memberPillActive]}
              >
                <Text
                  style={[styles.memberPillText, active && { color: '#FFFFFF' }]}
                >
                  {m.callName} ({m.relationTag})
                </Text>
              </Pressable>
            );
          })}
          <Pressable onPress={openProfileSheet} style={styles.addPill}>
            <Ionicons name="add" size={14} color={COLORS.primaryDark} />
            <Text style={styles.addPillText}>Add</Text>
          </Pressable>
        </ScrollView>

        {/* Live High-Contrast Emergency ID Card */}
        <LinearGradient
          colors={['#111827', '#1F2937', '#7F1D1D']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.idCard}
        >
          <View style={styles.idTopRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.sosPill}>
                <Ionicons name="medkit" size={11} color="#FFFFFF" />
                <Text style={styles.sosPillText}>
                  EMERGENCY ID • {member.relationTag.toUpperCase()}
                </Text>
              </View>
              <Text style={styles.idName}>
                {member.fullName} ({member.callName})
              </Text>
              <Text style={styles.idAge}>
                {member.age} • {member.phone}
              </Text>
            </View>
            <View style={styles.bloodBox}>
              <Text style={styles.bloodLbl}>BLOOD</Text>
              <Text style={styles.bloodVal}>{member.bloodGroup}</Text>
            </View>
          </View>

          <View style={styles.idBlock}>
            <Text style={styles.idBlockLbl}>ALLERGIES &amp; CONDITIONS</Text>
            <Text style={styles.idBlockVal}>
              {member.conditions}
              {member.allergies && member.allergies !== 'None known'
                ? ` • Allergy: ${member.allergies}`
                : ''}
            </Text>
          </View>

          <View style={styles.idBlock}>
            <Text style={styles.idBlockLbl}>
              ACTIVE MEDICINES ({effectiveMeds.length} • {apiLive ? 'SYNCED FROM MEDICAL-SERVICE' : 'SYNCED FROM HEALTH'})
            </Text>
            {effectiveMeds.length > 0 ? (
              effectiveMeds.map((m) => (
                <Text key={m.id} style={styles.idMedLine}>
                  • {m.name} — {m.dosage} ({m.timing})
                </Text>
              ))
            ) : (
              <Text style={styles.idMedLine}>No active medicines added yet</Text>
            )}
          </View>

          {apiLive && apiSummary && apiSummary.recentVisits.length > 0 ? (
            <View style={styles.idBlock}>
              <Text style={styles.idBlockLbl}>RECENT VISITS &amp; RECORDS</Text>
              {apiSummary.recentVisits.map((v, idx) => (
                <Text key={`visit-${idx}`} style={styles.idMedLine}>
                  • {v.title} — {v.doctor} ({v.date})
                </Text>
              ))}
            </View>
          ) : null}

          <View style={styles.idTwoCol}>
            <View style={{ flex: 1 }}>
              <Text style={styles.idBlockLbl}>PREFERRED HOSPITAL</Text>
              <Text style={styles.idSmallVal}>
                {emergencyProfile.preferredHospital}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.idBlockLbl}>INSURANCE</Text>
              <Text style={styles.idSmallVal}>
                {emergencyProfile.insurancePolicy}
              </Text>
            </View>
          </View>

          <View style={styles.idBlock}>
            <Text style={styles.idBlockLbl}>EMERGENCY CONTACTS</Text>
            {emergencyProfile.contacts.map((c) => (
              <Text key={c.id} style={styles.idContactLine}>
                {c.name} ({c.relation}):{' '}
                <Text style={{ fontWeight: '800' }}>{c.phone}</Text>
              </Text>
            ))}
          </View>
        </LinearGradient>

        {/* Feature 4: Prominent High-Contrast "Activate ER Mode" CTA */}
        <Pressable
          onPress={() => setErModeOpen(true)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: '#B91C1C',
            borderRadius: 16,
            paddingVertical: 15,
            borderWidth: 2,
            borderColor: '#FEE2E2',
          }}
        >
          <Ionicons name="alert-circle" size={20} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '900', letterSpacing: 0.4 }}>
            Activate ER Mode
          </Text>
        </Pressable>

        <Button
          label={`Share ${member.callName}'s Card on WhatsApp`}
          icon="logo-whatsapp"
          variant="secondary"
          fullWidth
          onPress={handleShare}
        />

        {/* Calm Collapsible Editor */}
        <Pressable
          onPress={() => setEditing((v) => !v)}
          style={styles.editToggle}
        >
          <Ionicons
            name={editing ? 'chevron-up' : 'create-outline'}
            size={15}
            color={COLORS.textSecondary}
          />
          <Text style={styles.editToggleText}>
            {editing ? 'Hide Editor' : `Edit ${member.callName}'s Card Details`}
          </Text>
        </Pressable>

        {editing ? (
          <Card padding="sm" style={{ gap: 9 }}>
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
              value={emergencyProfile.insurancePolicy}
              onChangeText={(txt) =>
                updateEmergencyProfile({ insurancePolicy: txt })
              }
              placeholder="Insurance policy"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
          </Card>
        ) : null}
      </ScrollView>

      {/* Feature 4: Distraction-Free Full-Screen ER Handover Mode */}
      <Modal
        visible={erModeOpen}
        animationType="slide"
        onRequestClose={() => setErModeOpen(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: '#0F172A' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)' }}>
            <View>
              <Text style={{ color: '#FCA5A5', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 }}>
                FAMLY • ER HANDOVER MODE
              </Text>
              <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '900', marginTop: 2 }}>
                {apiSummary?.memberName || `${member.fullName} (${member.callName})`}
              </Text>
            </View>
            <Pressable
              onPress={() => setErModeOpen(false)}
              style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)' }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>Close</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 18, gap: 12 }}>
            {/* Top Critical Row: Blood Group + Allergies */}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ width: 92, backgroundColor: '#991B1B', borderRadius: 16, padding: 14, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FECACA', fontSize: 10, fontWeight: '800' }}>BLOOD</Text>
                <Text style={{ color: '#FFFFFF', fontSize: 30, fontWeight: '900' }}>
                  {apiSummary?.bloodGroup || member.bloodGroup || 'O+'}
                </Text>
              </View>
              <View style={{ flex: 1, backgroundColor: '#1E293B', borderRadius: 16, padding: 14, justifyContent: 'center' }}>
                <Text style={{ color: '#FCA5A5', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 }}>
                  ALLERGIES &amp; CONDITIONS
                </Text>
                <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700', marginTop: 4 }}>
                  {apiSummary?.allergies || member.allergies || 'Penicillin allergy · Avoid NSAIDs'}
                </Text>
                <Text style={{ color: '#CBD5E1', fontSize: 12, marginTop: 3 }}>
                  {apiSummary?.conditions || member.conditions}
                </Text>
              </View>
            </View>

            {/* Active Meds (Synced with Health / medical-service) */}
            <View style={{ backgroundColor: '#1E293B', borderRadius: 16, padding: 14, gap: 6 }}>
              <Text style={{ color: '#6EE7B7', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 }}>
                ACTIVE MEDICATIONS ({effectiveMeds.length})
              </Text>
              {effectiveMeds.map((m) => (
                <Text key={m.id} style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '600' }}>
                  • {m.name} — {m.dosage} ({m.timing})
                </Text>
              ))}
            </View>

            {/* Last 30 Days BP / Sugar Snapshot */}
            <View style={{ backgroundColor: '#1E293B', borderRadius: 16, padding: 14, gap: 8 }}>
              <Text style={{ color: '#93C5FD', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 }}>
                LAST 30 DAYS BP / SUGAR SNAPSHOT
              </Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1, backgroundColor: '#0F172A', borderRadius: 12, padding: 10 }}>
                  <Text style={{ color: '#94A3B8', fontSize: 10, fontWeight: '700' }}>AVG BP</Text>
                  <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900', marginTop: 2 }}>
                    {apiSummary?.vitalsSnapshot30d?.avgBp || '128/82 mmHg'}
                  </Text>
                  <Text style={{ color: '#64748B', fontSize: 10.5 }}>
                    Range: {apiSummary?.vitalsSnapshot30d?.bpRange || '118/76 – 142/88'}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: '#0F172A', borderRadius: 12, padding: 10 }}>
                  <Text style={{ color: '#94A3B8', fontSize: 10, fontWeight: '700' }}>FASTING SUGAR</Text>
                  <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900', marginTop: 2 }}>
                    {apiSummary?.vitalsSnapshot30d?.avgFastingSugar || '134 mg/dL'}
                  </Text>
                  <Text style={{ color: '#64748B', fontSize: 10.5 }}>
                    HbA1c: {apiSummary?.vitalsSnapshot30d?.hba1c || '7.1%'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Insurance & TPA + Preferred Hospital */}
            <View style={{ backgroundColor: '#1E293B', borderRadius: 16, padding: 14, gap: 6 }}>
              <Text style={{ color: '#FDE68A', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 }}>
                INSURANCE / TPA &amp; HOSPITAL
              </Text>
              <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' }}>
                {apiSummary?.insurancePolicy || emergencyProfile.insurancePolicy}
              </Text>
              <Text style={{ color: '#CBD5E1', fontSize: 12 }}>
                {apiSummary?.insuranceTpa || 'Medi Assist TPA • Toll-free 1800-425-9449'}
              </Text>
              <Text style={{ color: '#CBD5E1', fontSize: 12, marginTop: 4 }}>
                🏥 {apiSummary?.preferredHospital || 'Manipal Hospital, Old Airport Road, Bengaluru'}
              </Text>
            </View>

            {/* Shareable No-Login ER Link */}
            <View style={{ backgroundColor: '#1E293B', borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#94A3B8', fontSize: 10, fontWeight: '800' }}>NO-LOGIN SHAREABLE ER LINK</Text>
                <Text style={{ color: '#6EE7B7', fontSize: 12.5, fontWeight: '700', marginTop: 2 }} numberOfLines={1}>
                  {apiSummary?.erShareLink || `https://famly.app/er/${member.id}-live`}
                </Text>
              </View>
              <Pressable
                onPress={async () => {
                  const link = apiSummary?.erShareLink || `https://famly.app/er/${member.id}-live`;
                  await Clipboard.setStringAsync(link).catch(() => undefined);
                  showToast('No-login ER link copied!', 'success');
                }}
                style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: '#334155' }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' }}>Copy</Text>
              </Pressable>
            </View>

            {/* Notify Family on WhatsApp CTA */}
            <Pressable
              onPress={async () => {
                const hospital = apiSummary?.preferredHospital || 'Manipal Hospital, Old Airport Road, Bengaluru';
                const link = apiSummary?.erShareLink || `https://famly.app/er/${member.id}-live`;
                const draft = `Taking ${member.callName} to ${hospital} — live ER card & insurance details here (via Famly): ${link}`;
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
        </SafeAreaView>
      </Modal>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 2,
    paddingBottom: 112,
    gap: 12,
  },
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
