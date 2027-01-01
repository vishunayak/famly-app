import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { apiClient } from '../services/apiClient';
import { navigationRef } from '../navigation/navigationRef';
import {
  FamilyLanguage,
  RelationTag,
  SUPPORTED_FAMILY_LANGUAGES,
  useHousehold,
} from '../context/HouseholdContext';
import { Card } from './Card';
import { Badge } from './Badge';
import { Button } from './Button';
import { COLORS, RADIUS, SPACING } from '../theme/colors';
import { PlatformLogo } from './PlatformLogo';
import { AttributionChip, resolveAttributionTone } from './AttributionChip';

const RELATION_TAGS: RelationTag[] = [
  'Mom',
  'Dad',
  'Spouse',
  'Sibling',
  'Grandparent',
  'Child',
  'Other',
];

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

const STORE_LABELS: {
  key: 'tata_1mg' | 'amazon_pharmacy' | 'firstclub';
  label: string;
  desc: string;
}[] = [
  { key: 'tata_1mg', label: 'Tata 1mg', desc: 'Medicines & refills' },
  { key: 'amazon_pharmacy', label: 'Amazon', desc: 'Pharmacy, Fresh & Daily' },
  { key: 'firstclub', label: 'FirstClub', desc: 'Fresh greens & produce' },
];

export const ProfileSheetModal: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { showToast } = useApp();
  const {
    profileSheetOpen,
    profileStartAdding,
    closeProfileSheet,
    childName,
    childPhone,
    setChildInfo,
    coordinators,
    activeCoordinator,
    switchActiveCoordinator,
    parentPinCode,
    setParentPinCode,
    familyMembers,
    addFamilyMember,
    updateFamilyMember,
    removeFamilyMember,
    preferredStores,
    togglePreferredStore,
    replayOnboarding,
  } = useHousehold();

  const [editingMe, setEditingMe] = useState(false);
  const [addingMember, setAddingMember] = useState(false);

  useEffect(() => {
    if (profileSheetOpen && profileStartAdding) {
      setAddingMember(true);
    } else if (!profileSheetOpen) {
      setAddingMember(false);
    }
  }, [profileSheetOpen, profileStartAdding]);

  // Add Family Member form
  const [relationTag, setRelationTag] = useState<RelationTag>('Grandparent');
  const [callName, setCallName] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [conditions, setConditions] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<FamilyLanguage>('English');
  const [editingLangId, setEditingLangId] = useState<string | null>(null);

  const resetForm = () => {
    setCallName('');
    setFullName('');
    setPhone('');
    setAge('');
    setConditions('');
    setBloodGroup('O+');
    setRelationTag('Grandparent');
    setPreferredLanguage('English');
    setAddingMember(false);
  };

  const handleAddMember = () => {
    const cleanCall = callName.trim();
    if (!cleanCall) {
      showToast('Enter what you call them (e.g. Dadi, Nanu, Amma)', 'danger');
      return;
    }
    const cleanPhone = phone.trim();
    const memberData = {
      callName: cleanCall,
      fullName: fullName.trim() || cleanCall,
      relationTag,
      phone: cleanPhone
        ? cleanPhone.startsWith('+')
          ? cleanPhone
          : `+91 ${cleanPhone}`
        : '+91 98200 00000',
      age: age.trim() ? `${age.trim().replace(/\s*(?:yrs?|y)$/i, '')} yrs` : '—',
      bloodGroup,
      pinCode: parentPinCode,
      conditions: conditions.trim() || 'General wellness',
      allergies: 'None known',
      whatsappLinked: true,
      preferredLanguage,
      addedByCoordinatorId: activeCoordinator.id,
      addedByName: activeCoordinator.name,
    };
    addFamilyMember(memberData);
    void apiClient.createMember(memberData).catch(() => undefined);
    showToast(`${cleanCall} (${relationTag}) added to your circle!`, 'success');
    resetForm();
  };

  return (
    <Modal
      visible={profileSheetOpen}
      transparent
      animationType="slide"
      onRequestClose={closeProfileSheet}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable style={{ flex: 1 }} onPress={closeProfileSheet} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>Profile &amp; Family Circle</Text>
              <Text style={styles.sub}>
                Manage loved ones, WhatsApp links &amp; preferred stores
              </Text>
            </View>
            <Pressable onPress={closeProfileSheet} hitSlop={10}>
              <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
          >
            {/* Coordinator Profile */}
            <Card padding="sm" style={styles.meCard}>
              <View style={styles.meRow}>
                <View style={styles.meAvatar}>
                  <Text style={styles.meAvatarText}>
                    {(childName.trim()[0] || 'A').toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.meName}>{activeCoordinator.name || childName.trim() || 'Coordinator'}</Text>
                    <View
                      style={{
                        paddingHorizontal: 6,
                        paddingVertical: 1,
                        borderRadius: 6,
                        backgroundColor: activeCoordinator.role === 'owner' ? '#ECFDF5' : '#EFF6FF',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 9.5,
                          fontWeight: '800',
                          color: activeCoordinator.role === 'owner' ? '#047857' : '#1D4ED8',
                        }}
                      >
                        {activeCoordinator.role === 'owner' ? 'OWNER' : 'CO-COORD'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.meMeta}>
                    +91 {childPhone.replace(/^\+91\s*/, '')} • PIN {parentPinCode}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setEditingMe((v) => !v)}
                  style={styles.editPill}
                >
                  <Text style={styles.editPillText}>
                    {editingMe ? 'Done' : 'Edit'}
                  </Text>
                </Pressable>
              </View>

              {coordinators.length > 1 ? (
                <View style={{ marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#E2E8F0', gap: 6 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#64748B', letterSpacing: 0.4 }}>
                    SWITCH COORDINATOR VIEW
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {coordinators.map((coord) => {
                      const active = coord.id === activeCoordinator.id;
                      return (
                        <Pressable
                          key={coord.id}
                          onPress={() => {
                            switchActiveCoordinator(coord.id);
                            showToast(`Active coordinator: ${coord.name}`, 'info');
                          }}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: 999,
                            backgroundColor: active ? '#0F766E' : '#FFFFFF',
                            borderWidth: 1,
                            borderColor: active ? '#0F766E' : '#CBD5E1',
                          }}
                        >
                          <Text style={{ fontSize: 11.5, fontWeight: '700', color: active ? '#FFFFFF' : '#334155' }}>
                            {coord.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {editingMe ? (
                <View style={styles.editForm}>
                  <TextInput
                    value={childName}
                    onChangeText={(txt) => setChildInfo(txt, childPhone)}
                    placeholder="Your name"
                    placeholderTextColor={COLORS.textMuted}
                    style={styles.input}
                  />
                  <View style={styles.twoCol}>
                    <TextInput
                      value={childPhone}
                      onChangeText={(txt) => setChildInfo(childName, txt)}
                      placeholder="Phone"
                      keyboardType="phone-pad"
                      placeholderTextColor={COLORS.textMuted}
                      style={[styles.input, { flex: 1.4 }]}
                    />
                    <TextInput
                      value={parentPinCode}
                      onChangeText={setParentPinCode}
                      placeholder="PIN"
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholderTextColor={COLORS.textMuted}
                      style={[styles.input, { flex: 1 }]}
                    />
                  </View>
                </View>
              ) : null}
            </Card>

            {/* Family Circle */}
            <View style={styles.secRow}>
              <Text style={styles.sectionLabel}>
                YOUR FAMILY CIRCLE ({familyMembers.length})
              </Text>
              <Pressable
                onPress={() => setAddingMember((v) => !v)}
                style={styles.addMemberBtn}
              >
                <Ionicons
                  name={addingMember ? 'close' : 'person-add'}
                  size={13}
                  color="#FFFFFF"
                />
                <Text style={styles.addMemberText}>
                  {addingMember ? 'Cancel' : 'Add Member'}
                </Text>
              </Pressable>
            </View>

            {/* Add Member Inline Flow */}
            {addingMember ? (
              <Card padding="sm" style={styles.addFormCard}>
                <Text style={styles.formTitle}>Add someone to your circle</Text>
                <Text style={styles.fieldLbl}>Relationship Tag</Text>
                <View style={styles.chipWrap}>
                  {RELATION_TAGS.map((tag) => {
                    const active = relationTag === tag;
                    return (
                      <Pressable
                        key={tag}
                        onPress={() => setRelationTag(tag)}
                        style={[styles.tagChip, active && styles.tagChipActive]}
                      >
                        <Text
                          style={[
                            styles.tagChipText,
                            active && { color: '#FFFFFF' },
                          ]}
                        >
                          {tag}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  value={callName}
                  onChangeText={setCallName}
                  placeholder="What do you call them? (e.g. Amma, Papa, Dadi, Di)"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Full name (for medical records & ID card)"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />
                <View style={styles.twoCol}>
                  <TextInput
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="WhatsApp +91..."
                    keyboardType="phone-pad"
                    placeholderTextColor={COLORS.textMuted}
                    style={[styles.input, { flex: 1.6 }]}
                  />
                  <TextInput
                    value={age}
                    onChangeText={setAge}
                    placeholder="Age"
                    keyboardType="number-pad"
                    placeholderTextColor={COLORS.textMuted}
                    style={[styles.input, { flex: 0.7 }]}
                  />
                </View>

                <Text style={styles.fieldLbl}>Blood Group</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6 }}
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <Pressable
                      key={bg}
                      onPress={() => setBloodGroup(bg)}
                      style={[
                        styles.bgChip,
                        bloodGroup === bg && styles.bgChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.bgChipText,
                          bloodGroup === bg && { color: '#FFFFFF' },
                        ]}
                      >
                        {bg}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                <TextInput
                  value={conditions}
                  onChangeText={setConditions}
                  placeholder="Health notes (optional, e.g. Thyroid, BP)"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />

                <Text style={styles.fieldLbl}>Preferred WhatsApp Language</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6 }}
                >
                  {SUPPORTED_FAMILY_LANGUAGES.map((lang) => {
                    const active = preferredLanguage === lang;
                    return (
                      <Pressable
                        key={`new-lang-${lang}`}
                        onPress={() => setPreferredLanguage(lang)}
                        style={[styles.bgChip, active && styles.selectionChipActive]}
                      >
                        <Text
                          style={[
                            styles.bgChipText,
                            active && { color: '#FFFFFF' },
                          ]}
                        >
                          {lang}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <Button
                  label="Add to Family Circle"
                  onPress={handleAddMember}
                  fullWidth
                />
              </Card>
            ) : null}

            {/* Existing Family Member List */}
            <View style={{ gap: 8 }}>
              {familyMembers.map((m) => {
                const langOpen = editingLangId === m.id;
                const currentLang = m.preferredLanguage || 'English';
                return (
                <Card key={m.id} padding="sm" style={{ gap: 8 }}>
                  <View style={styles.memberCard}>
                    <View style={styles.memberAvatar}>
                      <Text style={styles.memberAvatarText}>
                        {(m.callName[0] || 'F').toUpperCase()}
                      </Text>
                      {m.whatsappLinked ? <View style={styles.waDot} /> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.memberTopRow}>
                        <Text style={styles.memberCallName}>{m.callName}</Text>
                        <Badge compact tone="primary" label={m.relationTag} />
                        {m.bloodGroup ? <Text style={styles.bloodBadge}>{m.bloodGroup}</Text> : null}
                      </View>
                      <Text style={styles.memberMeta} numberOfLines={2}>
                        {m.fullName} • {m.age}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
                        <Text style={styles.memberMeta} numberOfLines={1}>
                          {m.phone}
                        </Text>
                        <Pressable
                          onPress={() => setEditingLangId(langOpen ? null : m.id)}
                          hitSlop={6}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 3,
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                            borderRadius: 999,
                            backgroundColor: '#ECFDF5',
                            borderWidth: 1,
                            borderColor: '#A7F3D0',
                          }}
                        >
                          <Ionicons name="language-outline" size={11} color="#047857" />
                          <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#047857' }}>
                            {currentLang}
                          </Text>
                          <Ionicons name={langOpen ? 'chevron-up' : 'chevron-down'} size={10} color="#047857" />
                        </Pressable>
                        {m.addedByName ? (
                          <AttributionChip
                            compact
                            prefix="Added by"
                            name={m.addedByName}
                            tone={resolveAttributionTone(coordinators, m.addedByName, m.addedByCoordinatorId)}
                          />
                        ) : null}
                      </View>
                    </View>
                    {familyMembers.length > 1 ? (
                      <Pressable
                        onPress={() => {
                          Alert.alert(
                            `Remove ${m.callName}?`,
                            `This removes ${m.callName} from your family circle.`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Remove',
                                style: 'destructive',
                                onPress: () => {
                                  removeFamilyMember(m.id);
                                  showToast(`Removed ${m.callName}`, 'info');
                                },
                              },
                            ]
                          );
                        }}
                        hitSlop={10}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={17}
                          color={COLORS.textMuted}
                        />
                      </Pressable>
                    ) : null}
                  </View>
                  {langOpen ? (
                    <View style={{ paddingTop: 6, borderTopWidth: 1, borderTopColor: '#F1F5F9', gap: 6 }}>
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#64748B' }}>
                        WhatsApp reply language for {m.callName}
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6 }}
                      >
                        {SUPPORTED_FAMILY_LANGUAGES.map((lang) => {
                          const active = currentLang === lang;
                          return (
                            <Pressable
                              key={`${m.id}-lang-${lang}`}
                              onPress={() => {
                                updateFamilyMember(m.id, { preferredLanguage: lang });
                                setEditingLangId(null);
                                showToast(`${m.callName}'s WhatsApp language set to ${lang}`, 'success');
                              }}
                              style={[styles.bgChip, active && styles.selectionChipActive]}
                            >
                              <Text
                                style={[
                                  styles.bgChipText,
                                  active && { color: '#FFFFFF' },
                                ]}
                              >
                                {lang}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>
                  ) : null}
                </Card>
                );
              })}
            </View>

            {/* Connected Stores */}
            <Text style={[styles.sectionLabel, { marginTop: 6 }]}>
              YOUR EXISTING APPS
            </Text>
            <Card padding="sm" style={{ gap: 10 }}>
              {STORE_LABELS.map((st) => (
                <View key={st.key} style={styles.storeRow}>
                  <PlatformLogo platformKey={st.key} size={34} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.storeName}>{st.label}</Text>
                    <Text style={styles.storeDesc}>{st.desc}</Text>
                  </View>
                  <Switch
                    value={preferredStores[st.key]}
                    onValueChange={() => togglePreferredStore(st.key)}
                    trackColor={{ false: '#CBD5E1', true: '#6EE7B7' }}
                    thumbColor={preferredStores[st.key] ? COLORS.primaryDark : '#FFFFFF'}
                  />
                </View>
              ))}
            </Card>

            {/* Nest Coordinators, Share % & Settings */}
            <Pressable
              onPress={() => {
                closeProfileSheet();
                if (navigationRef.isReady()) {
                  navigationRef.navigate('AccountTab');
                }
              }}
              style={({ pressed }) => [styles.settingsRow, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel="Coordinators, share percentage and settings"
            >
              <View style={styles.settingsIcon}>
                <Ionicons name="people-outline" size={18} color="#0F766E" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.settingsTitle}>Coordinators, Share % &amp; Settings</Text>
                <Text style={styles.settingsSub}>
                  {coordinators.length} coordinator{coordinators.length === 1 ? '' : 's'} · Invite siblings, budget &amp; connected apps
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#0F766E" />
            </Pressable>

            <Pressable
              onPress={() => {
                closeProfileSheet();
                replayOnboarding();
              }}
              style={styles.replayBtn}
            >
              <Ionicons name="refresh-outline" size={15} color={COLORS.textSecondary} />
              <Text style={[styles.replayText, { color: COLORS.textSecondary }]}>Replay Setup</Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: SPACING.lg,
    paddingTop: 10,
    paddingBottom: 24,
    maxHeight: '90%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.4,
  },
  sub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  scrollContent: {
    gap: 10,
    paddingBottom: 14,
  },
  meCard: {
    gap: 10,
  },
  meRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  meAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.obsidian,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meAvatarText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#6EE7B7',
  },
  meName: {
    fontSize: 15.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  meMeta: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  editPill: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  editPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  editForm: {
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 8,
  },
  secRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
  },
  addMemberBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryDark,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  addMemberText: {
    fontSize: 11.2,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  addFormCard: {
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderColor: COLORS.primaryMuted,
    borderWidth: 1.5,
  },
  formTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  fieldLbl: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textMuted,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tagChipActive: {
    backgroundColor: COLORS.primaryDark,
    borderColor: COLORS.primaryDark,
  },
  tagChipText: {
    fontSize: 11.2,
    fontWeight: '700',
    color: COLORS.textSecondary,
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
  selectionChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  bgChipText: {
    fontSize: 11.2,
    fontWeight: '800',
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
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  waDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  memberTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  memberCallName: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  bloodBadge: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#BE123C',
    backgroundColor: '#FFE4E6',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.pill,
  },
  memberMeta: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  storeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  storeName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  storeDesc: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginTop: 4,
    borderRadius: RADIUS.lg,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  settingsIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F766E',
  },
  settingsSub: {
    fontSize: 11,
    color: '#0F766E',
    marginTop: 1,
  },
  replayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  replayText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
});
