import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { CareRule } from '@famly/shared';
import { APP_CONFIG, apiClient } from '../../services/apiClient';
import { useFamlyV1 } from '../../context/FamlyV1Context';
import { PlatformLogo } from '../../components/PlatformLogo';
import { FamlyLogo } from '../../components/FamlyLogo';
import { HeaderCartButton } from '../../components/HeaderCartButton';
import { COLORS, RADIUS, SHADOWS } from '../../theme/colors';

const DEFAULT_REFINEMENTS = [
  { id: 'rule_low_sodium', label: 'Low Sodium', description: 'Prefer low-sodium staples for BP care', active: true },
  { id: 'rule_diabetic_friendly', label: 'Diabetic Friendly', description: 'Swap refined sugar for low-GI picks', active: true },
  { id: 'rule_pure_veg', label: 'Pure Veg', description: 'Filter out non-veg recommendations', active: false },
  { id: 'rule_regional', label: 'Regional Staples', description: 'Prioritize local home-style brands', active: true },
];

const DEFAULT_PLATFORMS = [
  { key: 'tata_1mg', name: 'Tata 1mg', category: 'Medicines', mode: 'hybrid', connected: true },
  { key: 'amazon_pharmacy', name: 'Amazon', category: 'Pharmacy, Fresh & Daily', mode: 'direct', connected: true },
  { key: 'firstclub', name: 'FirstClub', category: 'Daily Groceries', mode: 'cached', connected: true },
  { key: 'blinkit', name: 'Blinkit', category: 'Quick Groceries', mode: 'direct', connected: false },
  { key: 'zepto', name: 'Zepto', category: 'Quick Groceries', mode: 'direct', connected: false },
];

export const AccountV1Screen: React.FC = () => {
  const {
    familyMembers,
    openAddMemberSheet,
    removeFamilyMember,
  } = useFamlyV1();
  const [rules, setRules] = useState<Array<{ id: string; label: string; description: string; active: boolean }>>(
    DEFAULT_REFINEMENTS
  );
  const [platforms, setPlatforms] = useState(DEFAULT_PLATFORMS);
  const [showAddPlatform, setShowAddPlatform] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [, ruleRes, platRes] = await Promise.all([
          apiClient.listFamily(),
          apiClient.listRules(),
          apiClient.listPlatforms(),
        ]);
        if (!mounted) return;
        if (ruleRes.rules.length > 0) {
          setRules(
            ruleRes.rules.map((r: CareRule) => ({
              id: r.id,
              label: r.label,
              description: r.description,
              active: r.active,
            }))
          );
        }
        if (platRes.platforms.length > 0) {
          setPlatforms((prev) =>
            platRes.platforms.map((p) => {
              const existing = prev.find((x) => x.key === p.key);
              return {
                key: p.key,
                name: p.displayName,
                category: p.categories.join(', '),
                mode: p.searchMode,
                connected: existing ? existing.connected : true,
              };
            })
          );
        }
        setApiConnected(true);
      } catch {
        if (!mounted) return;
        setApiConnected(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const toggleRule = (id: string) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <FamlyLogo size={34} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>
                Account & Family
              </Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {APP_CONFIG.appName} Coordinator Settings
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[styles.badge, apiConnected ? styles.badgeLive : styles.badgeOffline]}>
              <Text style={styles.badgeText}>{apiConnected ? 'API Live' : 'Local Mode'}</Text>
            </View>
            <HeaderCartButton />
          </View>
        </View>

        {statusMsg ? (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>{statusMsg}</Text>
          </View>
        ) : null}

        {/* Family Circle */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Family Circle ({familyMembers.length})</Text>
            <Pressable style={styles.addBtn} onPress={openAddMemberSheet}>
              <Ionicons name="add" size={16} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Add Member</Text>
            </Pressable>
          </View>

          {familyMembers.length === 0 ? (
            <Text style={styles.emptyText}>
              No members added yet. Tap Add Member above to get started.
            </Text>
          ) : (
            familyMembers.map((m) => (
              <View key={m.id} style={styles.memberRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{m.callName.slice(0, 1).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={styles.memberName}>
                      {m.fullName} ({m.relationTag})
                    </Text>
                    {m.bloodGroup ? (
                      <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: '#FFF1F2', borderWidth: 1, borderColor: '#FECDD3' }}>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: '#BE123C' }}>{m.bloodGroup}</Text>
                      </View>
                    ) : null}
                    {m.preferredLanguage && m.preferredLanguage !== 'English' ? (
                      <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' }}>
                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#047857' }}>{m.preferredLanguage}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.memberMeta}>
                    {m.age && m.age !== '—' ? `${m.age} · ` : ''}
                    {m.conditions || 'No conditions recorded'}
                  </Text>
                </View>
                {familyMembers.length > 1 ? (
                  <Pressable
                    onPress={() => {
                      removeFamilyMember(m.id);
                      setStatusMsg(`Removed ${m.callName} from your family circle.`);
                    }}
                    hitSlop={8}
                  >
                    <Ionicons name="trash-outline" size={16} color="#94A3B8" />
                  </Pressable>
                ) : null}
              </View>
            ))
          )}
        </View>

        {/* Refinement Preferences */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Refinement Preferences</Text>
          <Text style={styles.cardSub}>
            Applied automatically by the Recommendation Engine when parsing voice notes & building carts.
          </Text>
          {rules.map((rule) => (
            <View key={rule.id} style={styles.ruleRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.ruleLabel}>{rule.label}</Text>
                <Text style={styles.ruleDesc}>{rule.description}</Text>
              </View>
              <Switch value={rule.active} onValueChange={() => toggleRule(rule.id)} />
            </View>
          ))}
        </View>

        {/* Platform Onboarding & Capabilities */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Connected Platforms ({platforms.filter((p) => p.connected).length})</Text>
            <Pressable style={styles.addBtn} onPress={() => setShowAddPlatform((v) => !v)}>
              <Ionicons name={showAddPlatform ? 'close' : 'add'} size={16} color="#FFFFFF" />
              <Text style={styles.addBtnText}>{showAddPlatform ? 'Done' : 'Add Platform'}</Text>
            </Pressable>
          </View>
          <Text style={styles.cardSub}>
            Select from system-onboarded platforms for price compare, smart swaps & split-cart checkout.
          </Text>

          {platforms
            .filter((p) => p.connected)
            .map((p) => (
              <View key={p.key} style={styles.ruleRow}>
                <PlatformLogo platformKey={p.key} size={34} />
                <View style={{ flex: 1, paddingHorizontal: 10 }}>
                  <Text style={styles.ruleLabel}>{p.name}</Text>
                  <Text style={styles.ruleDesc}>
                    {p.category} · Search mode: {p.mode}
                  </Text>
                </View>
                <Switch
                  value={p.connected}
                  onValueChange={() =>
                    setPlatforms((prev) =>
                      prev.map((item) => (item.key === p.key ? { ...item, connected: false } : item))
                    )
                  }
                />
              </View>
            ))}

          {showAddPlatform ? (
            <View style={{ marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#E2E8F0', gap: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#475569' }}>
                Available {APP_CONFIG.appName}-Onboarded Platforms
              </Text>
              {platforms.filter((p) => !p.connected).length === 0 ? (
                <Text style={styles.emptyText}>All onboarded platforms are already connected.</Text>
              ) : (
                platforms
                  .filter((p) => !p.connected)
                  .map((p) => (
                    <Pressable
                      key={p.key}
                      onPress={() =>
                        setPlatforms((prev) =>
                          prev.map((item) => (item.key === p.key ? { ...item, connected: true } : item))
                        )
                      }
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        backgroundColor: '#F8FAFC',
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: '#E2E8F0',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <PlatformLogo platformKey={p.key} size={32} />
                        <View>
                          <Text style={styles.ruleLabel}>{p.name}</Text>
                          <Text style={styles.ruleDesc}>
                            {p.category} · {p.mode}
                          </Text>
                        </View>
                      </View>
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F766E' }}>+ Connect</Text>
                    </Pressable>
                  ))
              )}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  scroll: { padding: 16, paddingBottom: 110, gap: 14 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  title: { fontSize: 21, fontWeight: '800', color: COLORS.obsidian, letterSpacing: -0.5 },
  subtitle: { fontSize: 12, color: '#64748B', marginTop: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeLive: { backgroundColor: '#DCFCE7' },
  badgeOffline: { backgroundColor: '#FEF3C7' },
  badgeText: { fontSize: 11, fontWeight: '700', color: COLORS.obsidian },
  notice: { backgroundColor: '#EFF6FF', padding: 10, borderRadius: RADIUS.md },
  noticeText: { color: '#1D4ED8', fontSize: 12.5, fontWeight: '600' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: 16,
    gap: 12,
    ...SHADOWS.card,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.obsidian },
  cardSub: { fontSize: 12.5, color: '#64748B', marginTop: -6 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.obsidian,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  form: { gap: 10, paddingTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.obsidian,
    backgroundColor: '#F8FAFC',
  },
  twoCol: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  pillActive: { backgroundColor: COLORS.obsidian, borderColor: COLORS.obsidian },
  pillText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  pillTextActive: { color: '#FFFFFF' },
  saveBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  emptyText: { fontSize: 13, color: '#64748B' },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 15, fontWeight: '800', color: COLORS.obsidian },
  memberName: { fontSize: 14, fontWeight: '700', color: COLORS.obsidian },
  memberMeta: { fontSize: 12, color: '#64748B', marginTop: 1 },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  ruleLabel: { fontSize: 14, fontWeight: '700', color: COLORS.obsidian },
  ruleDesc: { fontSize: 12, color: '#64748B', marginTop: 2 },
});
