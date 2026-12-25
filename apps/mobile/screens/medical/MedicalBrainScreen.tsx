import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MedicalStackParamList, RelationshipType } from '../../types';
import { LAB_TRENDS } from '../../data/mockData';
import { useApp } from '../../context/AppContext';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { Card } from '../../components/Card';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { SparklineChart } from '../../components/SparklineChart';
import { COLORS, RADIUS, SPACING } from '../../theme/colors';

type Props = NativeStackScreenProps<MedicalStackParamList, 'MedicalBrainHome'>;

export const MedicalBrainScreen: React.FC<Props> = ({ navigation }) => {
  const {
    timelineRecords,
    medReminders,
    confirmMedReminder,
    doctorQuestions,
    toggleDoctorQuestion,
    alertDismissed,
    dismissMedicalAlert,
    addScannedDocument,
    openCitation,
    familyMembers,
    addFamilyMember,
    selectedHealthMember,
    setSelectedHealthMember,
    showToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'health' | 'timeline' | 'prep'>('health');
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scanStage, setScanStage] = useState<'pick' | 'extracting' | 'done'>('pick');
  const [scanLabel, setScanLabel] = useState('');
  const [taggedMember, setTaggedMember] = useState<string>('');

  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [newMemName, setNewMemName] = useState('');
  const [newMemRel, setNewMemRel] = useState<RelationshipType>('Sibling');

  // Dynamic person list combining Amma, Appa & any newly added member
  const memberNames = useMemo(() => {
    const names = new Set<string>(['Amma', 'Appa']);
    familyMembers.forEach((m) => {
      if (m.name.trim()) names.add(m.name.trim());
    });
    return Array.from(names);
  }, [familyMembers]);

  const matchesMember = (memberField: string) =>
    selectedHealthMember === 'All' ||
    memberField.toLowerCase().includes(selectedHealthMember.toLowerCase());

  const filteredMeds = medReminders.filter((m) => matchesMember(m.member));
  const filteredTimeline = timelineRecords.filter((t) => matchesMember(t.member));
  const filteredTrends = LAB_TRENDS.filter((tr) => matchesMember(tr.member));
  const confirmedMeds = filteredMeds.filter((m) => m.status === 'Confirmed').length;

  const openScanModal = () => {
    setTaggedMember(selectedHealthMember !== 'All' ? selectedHealthMember : '');
    setScanStage('pick');
    setScanModalOpen(true);
  };

  const handlePickSample = (type: 'rx' | 'lab', label: string) => {
    if (!taggedMember) {
      showToast('Please tag a family member first', 'warning');
      return;
    }
    setScanLabel(label);
    setScanStage('extracting');
    setTimeout(() => {
      addScannedDocument(type, taggedMember);
      setScanStage('done');
      setTimeout(() => {
        setScanModalOpen(false);
        setScanStage('pick');
        setActiveTab('timeline');
      }, 240);
    }, 220);
  };

  const handleCreateMember = () => {
    const clean = newMemName.trim();
    if (!clean) return;
    addFamilyMember({
      name: clean,
      relationship: newMemRel,
      phone: '98201 55000',
      city: 'Pune',
      verified: true,
    });
    setSelectedHealthMember(clean);
    setNewMemName('');
    setAddMemberOpen(false);
    showToast(`Added ${clean} to Health Hub`, 'success');
  };

  return (
    <ScreenContainer>
      <Header
        title="Health Hub"
        subtitle={
          selectedHealthMember === 'All'
            ? 'All family members • 100% medical'
            : `Showing records for ${selectedHealthMember}`
        }
        whatsAppThread="medical"
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Horizontal Person Switcher Pill Bar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.personScroll}
          contentContainerStyle={styles.personRow}
        >
          {['All', ...memberNames].map((name) => {
            const active = selectedHealthMember === name;
            return (
              <Pressable
                key={name}
                onPress={() => setSelectedHealthMember(name)}
                style={[styles.personPill, active && styles.personPillActive]}
              >
                <Ionicons
                  name={name === 'All' ? 'people-outline' : 'person-outline'}
                  size={13}
                  color={active ? '#FFFFFF' : COLORS.textSecondary}
                />
                <Text style={[styles.personText, active && styles.personTextActive]}>
                  {name}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setAddMemberOpen(true)}
            style={styles.addPersonPill}
          >
            <Ionicons name="add" size={14} color={COLORS.primaryDark} />
            <Text style={styles.addPersonText}>Add</Text>
          </Pressable>
        </ScrollView>

        {/* Primary 2-Action Bar */}
        <View style={styles.ctaRow}>
          <Button
            label="Scan PDF"
            icon="scan-outline"
            onPress={openScanModal}
            style={{ flex: 1 }}
          />
          <Button
            label="ER Sheet"
            icon="document-text-outline"
            variant="secondary"
            onPress={() => navigation.navigate('ErSummary')}
            style={{ flex: 1 }}
          />
        </View>

        {/* Focused 3-Tab Switcher */}
        <View style={styles.segBar}>
          {[
            { key: 'health', label: 'Health' },
            { key: 'timeline', label: `Timeline (${filteredTimeline.length})` },
            { key: 'prep', label: 'Visit Prep' },
          ].map((t) => {
            const active = activeTab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setActiveTab(t.key as typeof activeTab)}
                style={[styles.segBtn, active && styles.segBtnActive]}
              >
                <Text style={[styles.segText, active && styles.segTextActive]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* TAB 1: HEALTH OVERVIEW */}
        {activeTab === 'health' ? (
          <View style={{ gap: 12 }}>
            {!alertDismissed && (selectedHealthMember === 'All' || selectedHealthMember === 'Appa') ? (
              <Card variant="coral" padding="sm">
                <View style={styles.alertHead}>
                  <Ionicons name="warning" size={18} color={COLORS.coral} />
                  <Text style={styles.alertTitle}>Appa • HbA1c 7.1% • Avoid NSAIDs</Text>
                  <Pressable onPress={dismissMedicalAlert} hitSlop={8}>
                    <Ionicons name="close" size={18} color={COLORS.coral} />
                  </Pressable>
                </View>
                <Text style={styles.alertBody}>
                  Avoid ibuprofen/diclofenac with Telmisartan. Low-GI swap added inside Smart Cart.
                </Text>
                <Pressable onPress={() => openCitation('lab-oct-2026')} style={styles.alertCite}>
                  <Ionicons name="document-text-outline" size={12} color={COLORS.coral} />
                  <Text style={styles.alertCiteText}>Source: Lab Report, Oct 2026</Text>
                </Pressable>
              </Card>
            ) : selectedHealthMember === 'Amma' ? (
              <Card variant="emerald" padding="sm">
                <View style={styles.alertHead}>
                  <Ionicons name="checkmark-circle" size={18} color={COLORS.emerald} />
                  <Text style={[styles.alertTitle, { color: COLORS.emerald }]}>
                    Amma • LDL Improved (94 mg/dL)
                  </Text>
                </View>
                <Text style={styles.alertBody}>
                  All recent vitals are on target. Continue evening Rosuvastatin 10mg & Calcium D3.
                </Text>
              </Card>
            ) : null}

            {/* Today's WhatsApp Medication Adherence */}
            <Card padding="sm" style={{ gap: 8 }}>
              <View style={styles.sectionHeadRow}>
                <Text style={styles.cardKicker}>
                  TODAY’S MEDS ({selectedHealthMember.toUpperCase()})
                </Text>
                <Badge
                  compact
                  tone="success"
                  label={`${confirmedMeds}/${filteredMeds.length} taken`}
                />
              </View>
              {filteredMeds.length === 0 ? (
                <Text style={styles.emptyText}>No medications scheduled for {selectedHealthMember}.</Text>
              ) : (
                filteredMeds.map((rem) => (
                  <View key={rem.id} style={styles.medRow}>
                    <View style={styles.timePill}>
                      <Text style={styles.timeText}>{rem.time}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.medName}>{rem.medicine}</Text>
                      <Text style={styles.medSub}>{rem.member} • {rem.instruction}</Text>
                    </View>
                    {rem.status === 'Confirmed' ? (
                      <Ionicons name="checkmark-circle" size={20} color={COLORS.emerald} />
                    ) : (
                      <Pressable onPress={() => confirmMedReminder(rem.id)} style={styles.simReplyBtn}>
                        <Text style={styles.simReplyText}>Reply “1”</Text>
                      </Pressable>
                    )}
                  </View>
                ))
              )}
            </Card>

            {/* 12-month Lab Trends */}
            <Text style={styles.sectionLabel}>
              Key Lab Trendlines ({filteredTrends.length})
            </Text>
            {filteredTrends.length === 0 ? (
              <Card padding="sm">
                <Text style={styles.emptyText}>No lab trendlines logged yet for {selectedHealthMember}.</Text>
              </Card>
            ) : (
              filteredTrends.map((series) => (
                <SparklineChart
                  key={series.id}
                  series={series}
                  onOpenCitation={openCitation}
                />
              ))
            )}
          </View>
        ) : null}

        {/* TAB 2: TIMELINE */}
        {activeTab === 'timeline' ? (
          <View style={{ gap: 10 }}>
            {filteredTimeline.length === 0 ? (
              <Card padding="sm">
                <Text style={styles.emptyText}>
                  No records tagged to {selectedHealthMember} yet — tap “Scan PDF” above to upload one.
                </Text>
              </Card>
            ) : (
              filteredTimeline.map((rec) => {
                const tone =
                  rec.status === 'alert' ? 'coral' : rec.status === 'attention' ? 'amber' : 'success';
                return (
                  <Card key={rec.id} padding="sm">
                    <View style={styles.recordHead}>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <Badge compact tone={tone} label={rec.type} />
                        <Badge compact tone="neutral" label={rec.member} />
                      </View>
                      <Text style={styles.recordDate}>{rec.date}</Text>
                    </View>
                    <Text style={styles.recordTitle}>{rec.title}</Text>
                    <Text style={styles.recordSummary}>{rec.summary}</Text>
                    {rec.citationId ? (
                      <Pressable onPress={() => openCitation(rec.citationId!)} style={styles.citePill}>
                        <Ionicons name="document-text-outline" size={12} color={COLORS.primaryDark} />
                        <Text style={styles.citeText}>Source Document</Text>
                      </Pressable>
                    ) : null}
                  </Card>
                );
              })
            )}
          </View>
        ) : null}

        {/* TAB 3: VISIT PREP & ALLERGIES */}
        {activeTab === 'prep' ? (
          <View style={{ gap: 12 }}>
            <Text style={styles.sectionLabel}>Next Doctor Visit • Jan 2027</Text>
            <Card padding="sm" style={{ gap: 10 }}>
              {doctorQuestions.map((q) => (
                <Pressable key={q.id} onPress={() => toggleDoctorQuestion(q.id)} style={styles.qRow}>
                  <Ionicons
                    name={q.checked ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={q.checked ? COLORS.emerald : COLORS.textMuted}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.qText,
                        q.checked && { textDecorationLine: 'line-through', color: COLORS.textMuted },
                      ]}
                    >
                      {q.question}
                    </Text>
                    <Text style={styles.qSub}>{q.reason}</Text>
                  </View>
                </Pressable>
              ))}
            </Card>

            <Text style={styles.sectionLabel}>Documented Allergies</Text>
            {selectedHealthMember === 'All' || selectedHealthMember === 'Appa' ? (
              <Card variant="coral" padding="sm">
                <View style={styles.docRow}>
                  <View style={[styles.docIcon, { backgroundColor: '#FFFFFF' }]}>
                    <Ionicons name="alert-circle" size={20} color={COLORS.coral} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.docTitle}>Sulfa Antibiotics (Cotrimoxazole)</Text>
                    <Text style={styles.docSub}>Appa • Moderate skin rash (Nov 2025)</Text>
                  </View>
                  <Badge compact tone="coral" label="Critical" />
                </View>
              </Card>
            ) : null}
            {selectedHealthMember === 'All' || selectedHealthMember === 'Amma' ? (
              <Card variant="emerald" padding="sm">
                <View style={styles.docRow}>
                  <View style={[styles.docIcon, { backgroundColor: '#FFFFFF' }]}>
                    <Ionicons name="shield-checkmark" size={20} color={COLORS.emerald} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.docTitle}>No severe drug allergies</Text>
                    <Text style={styles.docSub}>Amma • Mild seasonal dust sensitivity</Text>
                  </View>
                  <Badge compact tone="success" label="Clear" />
                </View>
              </Card>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      {/* AI PDF Scan Modal with Required Member Tagging */}
      <Modal
        visible={scanModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setScanModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {scanStage === 'pick' ? (
              <>
                <View style={styles.modalHead}>
                  <Text style={styles.modalTitle}>Scan / Upload Record</Text>
                  <Pressable onPress={() => setScanModalOpen(false)} hitSlop={8}>
                    <Ionicons name="close" size={22} color={COLORS.textMuted} />
                  </Pressable>
                </View>

                <Text style={styles.cardKicker}>TAG FAMILY MEMBER (REQUIRED) *</Text>
                <View style={styles.tagMemberRow}>
                  {memberNames.map((m) => {
                    const active = taggedMember === m;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => setTaggedMember(m)}
                        style={[styles.tagChip, active && styles.tagChipActive]}
                      >
                        <Text style={[styles.tagChipText, active && { color: '#FFFFFF' }]}>
                          {active ? '✓ ' : ''}{m}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.modalSub}>
                  {taggedMember
                    ? `Pick a PDF to extract & attach to ${taggedMember}’s timeline.`
                    : 'Select a family member above to enable upload.'}
                </Text>
                {[
                  { type: 'rx' as const, label: 'Eye Checkup Prescription PDF', icon: 'medkit-outline' },
                  { type: 'lab' as const, label: 'Vitamin B12 & Thyroid Lab PDF', icon: 'analytics-outline' },
                ].map((opt) => (
                  <Pressable
                    key={opt.type}
                    onPress={() => handlePickSample(opt.type, opt.label)}
                    style={[
                      styles.sampleOpt,
                      !taggedMember && { opacity: 0.45 },
                    ]}
                  >
                    <Ionicons name={opt.icon as keyof typeof Ionicons.glyphMap} size={19} color={COLORS.primary} />
                    <Text style={styles.sampleTitle}>{opt.label}</Text>
                    <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
                  </Pressable>
                ))}
              </>
            ) : scanStage === 'extracting' ? (
              <View style={styles.extractBox}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={styles.modalTitle}>Tagging to {taggedMember}...</Text>
              </View>
            ) : (
              <View style={styles.extractBox}>
                <Ionicons name="checkmark-circle" size={46} color={COLORS.emerald} />
                <Text style={styles.modalTitle}>Added to {taggedMember}’s Hub!</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Quick Add Family Member Modal */}
      <Modal
        visible={addMemberOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAddMemberOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Add Family Member</Text>
              <Pressable onPress={() => setAddMemberOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COLORS.textMuted} />
              </Pressable>
            </View>
            <TextInput
              value={newMemName}
              onChangeText={setNewMemName}
              placeholder="e.g., Dadi, Nani, Meera"
              placeholderTextColor={COLORS.textMuted}
              style={styles.modalInput}
            />
            <View style={styles.tagMemberRow}>
              {(['Mom', 'Dad', 'Spouse', 'Sibling'] as RelationshipType[]).map((rel) => (
                <Pressable
                  key={rel}
                  onPress={() => setNewMemRel(rel)}
                  style={[styles.tagChip, newMemRel === rel && styles.tagChipActive]}
                >
                  <Text style={[styles.tagChipText, newMemRel === rel && { color: '#FFFFFF' }]}>
                    {rel}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Button
              label="Add to Health Hub"
              disabled={!newMemName.trim()}
              onPress={handleCreateMember}
              fullWidth
            />
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 2,
    paddingBottom: 102,
    gap: 11,
  },
  personScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  personRow: {
    gap: 7,
    alignItems: 'center',
    paddingVertical: 2,
  },
  personPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
  },
  personPillActive: {
    backgroundColor: COLORS.primary,
  },
  personText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  personTextActive: {
    color: '#FFFFFF',
  },
  addPersonPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primaryMuted,
  },
  addPersonText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  segBar: {
    flexDirection: 'row',
    backgroundColor: '#E8EEEB',
    borderRadius: RADIUS.pill,
    padding: 3,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
  },
  segBtnActive: {
    backgroundColor: COLORS.obsidian,
  },
  segText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  segTextActive: {
    color: '#FFFFFF',
  },
  alertHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 4,
  },
  alertTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.coral,
  },
  alertBody: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textPrimary,
    marginBottom: 6,
  },
  alertCite: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  alertCiteText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.coral,
  },
  sectionHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  cardKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginTop: 2,
  },
  emptyText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  medRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  timePill: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: 9,
    paddingHorizontal: 7,
    paddingVertical: 5,
    minWidth: 64,
    alignItems: 'center',
  },
  timeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  medName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  medSub: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  simReplyBtn: {
    backgroundColor: COLORS.emeraldLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  simReplyText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  recordHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  recordDate: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  recordTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  recordSummary: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    marginTop: 3,
    lineHeight: 18,
  },
  citePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 8,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  citeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  qRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  qText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    lineHeight: 18,
  },
  qSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  docIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  docSub: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    padding: 20,
    gap: 10,
  },
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  modalSub: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  tagMemberRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  tagChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  tagChipActive: {
    backgroundColor: COLORS.primary,
  },
  tagChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  sampleOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 14,
    padding: 13,
  },
  sampleTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  modalInput: {
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  extractBox: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 10,
  },
});
