import React, { useState } from 'react';
import { APP_CONFIG } from '../../services/apiClient';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { FamilyMember, LocalLanguage, ProfileStackParamList } from '../../types';
import { MODULE_OPTIONS } from '../../data/mockData';
import { useApp } from '../../context/AppContext';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { Card } from '../../components/Card';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { OtpInputModal } from '../../components/OtpInputModal';
import { COLORS, RADIUS, SPACING } from '../../theme/colors';

export const ProfileScreen: React.FC = () => {
  const navigation =
    useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const {
    userName,
    userPhone,
    userCity,
    familyMembers,
    verifyFamilyMember,
    enabledModules,
    toggleModule,
    monthlyPrice,
    localLanguage,
    setLocalLanguage,
    replayOnboarding,
    openWhatsAppPreview,
  } = useApp();

  const [pendingMember, setPendingMember] = useState<FamilyMember | null>(null);

  return (
    <ScreenContainer>
      <Header
        title="Profile & Modules"
        subtitle="Family circle, persona & plan"
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Account Card */}
        <Card style={styles.accountCard}>
          <View style={styles.accountRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(userName.trim() || 'A').slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>{userName.trim() || 'Arjun'}</Text>
              <Text style={styles.userMeta}>
                +91 {userPhone} • {userCity}
              </Text>
            </View>
            <Badge compact tone="success" icon="checkmark-circle" label="Primary" />
          </View>

          <View style={styles.switcherWrap}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switcherLabel}>Parent Channel: WhatsApp & SMS</Text>
              <Text style={{ fontSize: 11.5, color: COLORS.textMuted, marginTop: 1 }}>
                Parents never need to install or open any app.
              </Text>
            </View>
            <Button
              label="Preview WA"
              size="sm"
              variant="secondary"
              icon="logo-whatsapp"
              onPress={() => openWhatsAppPreview('care')}
            />
          </View>
        </Card>

        {/* Family Circle */}
        <Text style={styles.sectionTitle}>Family Circle ({familyMembers.length})</Text>
        <Card style={styles.card}>
          {familyMembers.length === 0 ? (
            <Text style={styles.emptyText}>No family members added yet.</Text>
          ) : (
            familyMembers.map((member, idx) => (
              <View
                key={member.id}
                style={[
                  styles.memberRow,
                  idx < familyMembers.length - 1 && styles.divider,
                ]}
              >
                <View style={styles.memAvatar}>
                  <Text style={styles.memAvatarText}>
                    {member.name.slice(0, 1).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.memName}>{member.name}</Text>
                  <Text style={styles.memMeta}>
                    {member.relationship} • +91 {member.phone}
                  </Text>
                </View>
                {member.verified ? (
                  <Badge compact tone="success" icon="checkmark-circle" label="Verified" />
                ) : (
                  <Button
                    label="Verify OTP"
                    size="sm"
                    variant="outline"
                    onPress={() => setPendingMember(member)}
                  />
                )}
              </View>
            ))
          )}
        </Card>

        {/* Active Modules & Live Pricing */}
        <View style={styles.secHeaderRow}>
          <Text style={styles.sectionTitle}>Active Modules</Text>
          <Text style={styles.planPrice}>₹{monthlyPrice}/mo</Text>
        </View>
        <Card style={styles.card}>
          {MODULE_OPTIONS.map((mod, idx) => {
            const active = enabledModules.includes(mod.key);
            return (
              <View
                key={mod.key}
                style={[
                  styles.modRow,
                  idx < MODULE_OPTIONS.length - 1 && styles.divider,
                ]}
              >
                <View style={[styles.modIcon, { backgroundColor: mod.accentBg }]}>
                  <Ionicons
                    name={mod.icon as keyof typeof Ionicons.glyphMap}
                    size={18}
                    color={mod.accentColor}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modTitle}>{mod.title}</Text>
                  <Text style={styles.modSub}>{mod.tagline}</Text>
                </View>
                <Switch
                  value={active}
                  onValueChange={() => toggleModule(mod.key)}
                  trackColor={{ false: COLORS.borderStrong, true: COLORS.primaryMuted }}
                  thumbColor={active ? COLORS.primary : COLORS.surface}
                />
              </View>
            );
          })}
          <Text style={styles.priceFoot}>
            Turning modules off immediately hides their tab & dashboard card (mock ₹249–₹399/mo plan).
          </Text>
        </Card>

        {/* Preferred Local Language */}
        <Text style={styles.sectionTitle}>Preferred ER & Scam Language</Text>
        <Card style={styles.card}>
          <View style={styles.langRow}>
            {(
              [
                { code: 'en', label: 'English' },
                { code: 'hi', label: 'हिंदी (Hindi)' },
                { code: 'mr', label: 'मराठी (Marathi)' },
              ] as Array<{ code: LocalLanguage; label: string }>
            ).map((opt) => {
              const active = localLanguage === opt.code;
              return (
                <Pressable
                  key={opt.code}
                  onPress={() => setLocalLanguage(opt.code)}
                  style={[styles.langChip, active && styles.langChipActive]}
                >
                  <Text style={[styles.langText, active && styles.langTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* Isolated PoC Lab Entry */}
        <Text style={styles.sectionTitle}>PoC Lab (Isolated)</Text>
        <Card style={styles.card}>
          <View style={styles.modRow}>
            <View style={[styles.modIcon, { backgroundColor: COLORS.primaryLight }]}>
              <Ionicons name="flask-outline" size={18} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modTitle}>Split-Cart Co-Pilot PoC</Text>
              <Text style={styles.modSub}>
                Live WebView spike for Tata 1mg &amp; Amazon Pharmacy only
              </Text>
            </View>
          </View>
          <Button
            label="Open Split-Cart Co-Pilot PoC"
            variant="secondary"
            icon="open-outline"
            fullWidth
            onPress={() => navigation.navigate('SplitCartCoPilotPoC')}
            style={{ marginTop: SPACING.sm }}
          />
        </Card>

        {/* Reviewer Utility */}
        <Button
          label="Replay Onboarding Flow"
          variant="outline"
          icon="refresh-outline"
          onPress={replayOnboarding}
          fullWidth
          style={{ marginTop: SPACING.sm }}
        />
        <Text style={styles.mockFoot}>
          {APP_CONFIG.appName} Mock Prototype v1.0 • All data stored locally in session state.
        </Text>
      </ScrollView>

      <OtpInputModal
        visible={Boolean(pendingMember)}
        memberName={pendingMember?.name ?? 'Parent'}
        phone={pendingMember?.phone ?? '98201 44120'}
        onVerify={() => {
          if (pendingMember) verifyFamilyMember(pendingMember.id);
          setPendingMember(null);
        }}
        onClose={() => setPendingMember(null)}
      />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: 102,
  },
  accountCard: {
    marginBottom: SPACING.lg,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textInverse,
  },
  userName: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  userMeta: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  switcherWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
    gap: 8,
    flexWrap: 'wrap',
  },
  switcherLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  secHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: SPACING.sm,
  },
  planPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primaryDark,
    marginBottom: SPACING.sm,
  },
  card: {
    marginBottom: SPACING.lg,
  },
  emptyText: {
    fontSize: 13.5,
    color: COLORS.textMuted,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  memAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memAvatarText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  memName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  memMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  modRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  modIcon: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  modSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  priceFoot: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: SPACING.sm,
    lineHeight: 17,
  },
  langRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  langChip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  langChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  langText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  langTextActive: {
    color: '#FFFFFF',
  },
  mockFoot: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: SPACING.md,
  },
});
