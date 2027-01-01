import React from 'react';
import { APP_CONFIG } from '../../services/apiClient';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LocalLanguage, MedicalStackParamList } from '../../types';
import { ER_SUMMARY_TRANSLATIONS, MEMBER_ER_PROFILES } from '../../data/mockData';
import { useApp } from '../../context/AppContext';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { COLORS, RADIUS, SPACING } from '../../theme/colors';

type Props = NativeStackScreenProps<MedicalStackParamList, 'ErSummary'>;

export const ErSummaryScreen: React.FC<Props> = ({ navigation }) => {
  const {
    localLanguage,
    setLocalLanguage,
    selectedHealthMember,
    setSelectedHealthMember,
    openCitation,
    showToast,
    userName,
    userPhone,
    parentAddress,
  } = useApp();

  const t = ER_SUMMARY_TRANSLATIONS[localLanguage];
  const activePersonKey =
    selectedHealthMember === 'Amma' ? 'Amma' : 'Appa';
  const profile = MEMBER_ER_PROFILES[activePersonKey];

  return (
    <ScreenContainer>
      <Header
        title="1-Page ER Summary"
        subtitle={`${profile.displayName} • ${profile.bloodGroup} • Printable brief`}
        showBack
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Person Switcher */}
        <View style={styles.personBar}>
          {(['Appa', 'Amma'] as const).map((person) => {
            const active = activePersonKey === person;
            return (
              <Pressable
                key={person}
                onPress={() => setSelectedHealthMember(person)}
                style={[styles.personPill, active && styles.personPillActive]}
              >
                <Text style={[styles.personText, active && styles.personTextActive]}>
                  {person} ({MEMBER_ER_PROFILES[person].bloodGroup})
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Language Toggle */}
        <View style={styles.langRow}>
          {(['en', 'hi', 'mr'] as LocalLanguage[]).map((code) => {
            const active = localLanguage === code;
            return (
              <Pressable
                key={code}
                onPress={() => setLocalLanguage(code)}
                style={[styles.langPill, active && styles.langPillActive]}
              >
                <Text style={[styles.langText, active && styles.langTextActive]}>
                  {ER_SUMMARY_TRANSLATIONS[code].languageLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Printable Crisp Paper Card */}
        <View style={styles.paper}>
          <View style={styles.paperHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.paperBrand}>{APP_CONFIG.appName} · Health Hub Brief</Text>
              <Text style={styles.paperTitle}>{t.sheetTitle}</Text>
              <Text style={styles.paperSub}>{t.sheetSubtitle}</Text>
            </View>
            <View style={styles.bloodBadge}>
              <Text style={styles.bloodLabel}>BLOOD</Text>
              <Text style={styles.bloodVal}>{profile.bloodGroup}</Text>
            </View>
          </View>

          <View style={styles.patientBar}>
            <View>
              <Text style={styles.pLabel}>PATIENT</Text>
              <Text style={styles.pVal}>
                {profile.displayName} ({profile.ageGender}) • {parentAddress.city}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.pLabel}>UPDATED</Text>
              <Text style={styles.pVal}>20 Dec 2026</Text>
            </View>
          </View>

          {/* Allergies highlighted right at the top */}
          <View style={styles.allergyTopBox}>
            <Text style={[styles.secHead, { color: COLORS.coral }]}>{t.allergyHeader}</Text>
            <Text style={styles.allergyTopText}>{profile.allergies}</Text>
          </View>

          <View style={styles.cautionStrip}>
            <Ionicons name="alert-circle" size={17} color={COLORS.coral} />
            <Text style={styles.cautionText}>{profile.alertBanner}</Text>
          </View>

          {/* Medications */}
          <View style={styles.section}>
            <Text style={styles.secHead}>{t.medsHeader}</Text>
            {profile.meds.map((m) => (
              <View key={m.name} style={styles.medRow}>
                <Text style={styles.medName}>• {m.name}</Text>
                <Text style={styles.medDose}>{m.dose}</Text>
              </View>
            ))}
            <Pressable
              onPress={() => openCitation('rx-cardio-2026')}
              style={styles.citePill}
            >
              <Ionicons name="document-text-outline" size={12} color={COLORS.primaryDark} />
              <Text style={styles.citeText}>Source: Verified Rx</Text>
            </Pressable>
          </View>

          {/* Contacts */}
          <View style={[styles.section, { borderBottomWidth: 0, paddingBottom: 0 }]}>
            <Text style={styles.secHead}>{t.contactsHeader}</Text>
            <Text style={styles.secBody}>
              Primary: {userName || 'Arjun'} (Child) • +91 {userPhone || '98200 11223'}
            </Text>
            <Text style={[styles.secBody, { marginTop: 3 }]}>
              Doctor: {profile.doctor}
            </Text>
          </View>

          <Text style={styles.instructions}>{t.instructions}</Text>
        </View>

        {/* Actions */}
        <Button
          label="Share 24h Doctor Link (WhatsApp)"
          icon="logo-whatsapp"
          onPress={() =>
            showToast(
              `24h encrypted ER link for ${profile.displayName} shared on WhatsApp (mock)`,
              'success'
            )
          }
          fullWidth
          size="lg"
          style={{ marginBottom: 10 }}
        />

        <View style={styles.actionsRow}>
          <Button
            label="Save / Print PDF"
            variant="outline"
            icon="print-outline"
            onPress={() =>
              showToast(`Printable PDF for ${profile.displayName} generated (mock)`, 'info')
            }
            fullWidth
          />
        </View>
        <Badge
          tone="neutral"
          icon="information-circle-outline"
          label="Link expires automatically in 24 hours"
          style={{ alignSelf: 'center', marginTop: SPACING.md }}
        />
      </ScrollView>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 6,
    paddingBottom: 102,
  },
  personBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 9,
  },
  personPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
  },
  personPillActive: {
    backgroundColor: COLORS.obsidian,
  },
  personText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  personTextActive: {
    color: '#FFFFFF',
  },
  langRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: SPACING.md,
  },
  langPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
  },
  langPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  langText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  langTextActive: {
    color: COLORS.textInverse,
  },
  paper: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  paperHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.md,
    marginBottom: SPACING.sm + 2,
  },
  paperBrand: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 1,
  },
  paperTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 3,
  },
  paperSub: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  bloodBadge: {
    width: 54,
    height: 54,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.coralLight,
    borderWidth: 1,
    borderColor: COLORS.coralBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bloodLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.coral,
  },
  bloodVal: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.coral,
  },
  patientBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    padding: SPACING.sm + 2,
    marginBottom: SPACING.sm + 2,
  },
  pLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.6,
  },
  pVal: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  allergyTopBox: {
    backgroundColor: COLORS.coralLight,
    borderRadius: RADIUS.sm,
    padding: SPACING.sm + 2,
    marginBottom: SPACING.sm,
  },
  allergyTopText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    lineHeight: 18,
  },
  cautionStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.amberLight,
    borderRadius: RADIUS.sm,
    padding: SPACING.sm + 2,
    marginBottom: SPACING.sm,
  },
  cautionText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amber,
  },
  section: {
    paddingVertical: SPACING.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.borderStrong,
  },
  secHead: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
    letterSpacing: 0.8,
    marginBottom: 5,
  },
  secBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  medRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
    gap: 8,
  },
  medName: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
    flex: 1,
  },
  medDose: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  citePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 7,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primaryMuted,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  citeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  instructions: {
    marginTop: SPACING.sm + 2,
    fontSize: 11,
    color: COLORS.textMuted,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
