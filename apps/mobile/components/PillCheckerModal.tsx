import React, { useMemo, useState } from 'react';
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
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { APP_CONFIG } from '../services/apiClient';
import {
  buildPillCheckReplyText,
  checkPillStripAgainstMeds,
  type ActiveMedRef,
} from '../services/pillChecker';
import { COLORS, RADIUS, SHADOWS } from '../theme/colors';

interface PillCheckerModalProps {
  visible: boolean;
  onClose: () => void;
  memberCallName: string;
  preferredLanguage?: string;
  activeMeds: ActiveMedRef[];
}

const SAMPLE_STRIPS = [
  {
    label: 'Same salt (different brand)',
    text: 'Telsar 40mg Tablet — Telmisartan IP 40mg (Strip of 15) Rs. 195',
  },
  {
    label: 'Strength mismatch',
    text: 'Telma 80mg Tablet — Telmisartan 80mg Rs. 340',
  },
  {
    label: 'Exact match + bill check',
    text: 'Telma 40mg Tablet Strip of 15 Rs. 310',
  },
];

export const PillCheckerModal: React.FC<PillCheckerModalProps> = ({
  visible,
  onClose,
  memberCallName,
  preferredLanguage = 'English',
  activeMeds,
}) => {
  const { showToast } = useApp();
  const [stripText, setStripText] = useState('');
  const [checkedText, setCheckedText] = useState('');

  const result = useMemo(() => {
    if (!checkedText.trim()) return null;
    return checkPillStripAgainstMeds(checkedText, activeMeds, {
      'telma 40': 238,
      'telma 40mg': 238,
      'ecosprin 75': 10,
      'dolo 650': 35,
    });
  }, [checkedText, activeMeds]);

  const verdictStyle = useMemo(() => {
    if (!result) return null;
    if (result.verdict === 'same_salt_duplicate_risk' || result.verdict === 'strength_mismatch') {
      return {
        bg: '#FFF1F2',
        border: '#FECDD3',
        pillBg: '#FFE4E6',
        pillText: '#BE123C',
        icon: 'warning' as const,
        badge: result.verdict === 'same_salt_duplicate_risk' ? 'DUPLICATE SALT RISK' : 'STRENGTH DIFFERS',
      };
    }
    if (result.verdict === 'exact_match') {
      return {
        bg: '#ECFDF5',
        border: '#A7F3D0',
        pillBg: '#D1FAE5',
        pillText: '#047857',
        icon: 'checkmark-circle' as const,
        badge: 'SALT & STRENGTH MATCH VERIFIED',
      };
    }
    return {
      bg: '#F0F9FF',
      border: '#BAE6FD',
      pillBg: '#E0F2FE',
      pillText: '#0369A1',
      icon: 'help-circle' as const,
      badge: 'CONFIRM WITH PHARMACIST',
    };
  }, [result]);

  const handleShareReply = async () => {
    if (!result) return;
    const msg = buildPillCheckReplyText({
      result,
      memberCallName,
      language: preferredLanguage,
      appName: APP_CONFIG.appName,
    });
    await Clipboard.setStringAsync(msg).catch(() => undefined);
    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(msg)}`).catch(() => {
      showToast('Copied reassurance reply — paste in WhatsApp', 'info');
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={{ flex: 0.12 }} onPress={onClose} />
        <View style={styles.sheet}>
          {/* Crisp Airy Editorial Top Header */}
          <View style={styles.heroHeader}>
            <View style={styles.handle} />
            <View style={styles.headRow}>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.headerBadge}>
                  <Ionicons name="scan-outline" size={11} color="#0F766E" />
                  <Text style={styles.kicker}>PILL STRIP &amp; PHARMACY BILL CHECKER</Text>
                </View>
                <Text style={styles.title}>Check a Medicine or Bill</Text>
                <Text style={styles.sub}>
                  Checking against {memberCallName}&apos;s {activeMeds.length} active medicine{activeMeds.length === 1 ? '' : 's'} · Plain language
                </Text>
              </View>
              <Pressable onPress={onClose} hitSlop={10}>
                <Ionicons name="close-circle" size={26} color="#94A3B8" />
              </Pressable>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <View style={styles.infoBox}>
              <Ionicons name="shield-checkmark-outline" size={15} color="#0F766E" />
              <Text style={styles.infoText}>
                Changed brand strip or sudden price jump? Forward a photo to the {APP_CONFIG.appName} WhatsApp Bot or paste strip/bill text below.
              </Text>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {SAMPLE_STRIPS.map((s) => (
                <Pressable
                  key={s.label}
                  onPress={() => {
                    setStripText(s.text);
                    setCheckedText(s.text);
                  }}
                  style={styles.samplePill}
                >
                  <Text style={styles.samplePillText}>Try: {s.label}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <TextInput
              value={stripText}
              onChangeText={setStripText}
              placeholder="Paste strip label or pharmacy bill line (e.g. Telsar 40mg, Rs. 240)..."
              placeholderTextColor="#94A3B8"
              multiline
              style={styles.input}
            />

            <Pressable
              onPress={() => {
                if (!stripText.trim()) {
                  showToast('Enter a medicine strip label or tap a sample first', 'warning');
                  return;
                }
                setCheckedText(stripText.trim());
              }}
              style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
            >
              <Ionicons name="scan" size={16} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Check Against {memberCallName}&apos;s Meds</Text>
            </Pressable>

            {/* Clean Editorial 2-Card Verdict Panel (Salt Match + Price Check) */}
            {result && verdictStyle ? (
              <View style={styles.verdictShell}>
                {/* Card 1: Salt & Strength Verification */}
                <View
                  style={[
                    styles.verdictCard,
                    { backgroundColor: verdictStyle.bg, borderColor: verdictStyle.border },
                  ]}
                >
                  <View style={[styles.verdictPill, { backgroundColor: verdictStyle.pillBg }]}>
                    <Ionicons name={verdictStyle.icon} size={13} color={verdictStyle.pillText} />
                    <Text style={[styles.verdictPillText, { color: verdictStyle.pillText }]}>
                      {verdictStyle.badge}
                    </Text>
                  </View>
                  <Text style={styles.verdictHeadline}>{result.headline}</Text>
                  <Text style={styles.verdictBody}>{result.explanation}</Text>
                </View>

                {/* Card 2: Pharmacy Price Check (Warm Amber-Ivory Card when price detected) */}
                {result.priceCheck.notice ? (
                  <View style={styles.priceJumpCard}>
                    <View style={styles.priceJumpTop}>
                      <Ionicons name="pricetag" size={14} color="#B45309" />
                      <Text style={styles.priceJumpKicker}>PHARMACY PRICE CHECK</Text>
                    </View>
                    <Text style={styles.priceJumpText}>{result.priceCheck.notice}</Text>
                  </View>
                ) : null}

                <Text style={styles.safetyNote}>{result.safetyNote}</Text>

                <Pressable onPress={() => void handleShareReply()} style={styles.waBtn}>
                  <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                  <Text style={styles.waBtnText}>
                    Send Calm Reply ({preferredLanguage}) on WhatsApp
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.48)', justifyContent: 'flex-end' },
  sheet: {
    flex: 0.88,
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  heroHeader: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 15,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.cardBorder,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
  },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  headerBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  kicker: { fontSize: 10, fontWeight: '800', color: '#047857', letterSpacing: 0.5 },
  title: { fontSize: 19, fontWeight: '800', color: '#0F172A', marginTop: 2 },
  sub: { fontSize: 12, color: '#64748B', fontWeight: '500' },
  scroll: { padding: 18, gap: 10, paddingBottom: 28 },
  infoBox: {
    flexDirection: 'row',
    gap: 8,
    padding: 11,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
  },
  infoText: { flex: 1, fontSize: 11.5, color: '#475569', lineHeight: 16, fontWeight: '500' },
  samplePill: {
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.pillBorder,
  },
  samplePillText: { fontSize: 11.5, fontWeight: '700', color: '#334155' },
  input: {
    minHeight: 74,
    textAlignVertical: 'top',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0F766E',
    borderWidth: 1,
    borderTopColor: '#2DD4BF',
    borderColor: '#0D655E',
    borderRadius: 14,
    paddingVertical: 13,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 3,
  },
  primaryBtnText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  verdictShell: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    marginTop: 4,
    ...SHADOWS.card,
  },
  verdictCard: {
    borderRadius: 15,
    borderWidth: 1,
    padding: 13,
    gap: 6,
  },
  verdictPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  verdictPillText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  verdictHeadline: { fontSize: 15.5, fontWeight: '800', color: '#0F172A' },
  verdictBody: { fontSize: 12.5, color: '#334155', lineHeight: 18 },
  priceJumpCard: {
    backgroundColor: COLORS.ivoryGoldBg,
    borderWidth: 1,
    borderColor: COLORS.ivoryGoldBorder,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  priceJumpTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  priceJumpKicker: { fontSize: 10, fontWeight: '800', color: '#B45309', letterSpacing: 0.6 },
  priceJumpText: { fontSize: 12.5, fontWeight: '700', color: '#78350F', lineHeight: 18 },
  safetyNote: { fontSize: 11, color: '#64748B', lineHeight: 16 },
  waBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0F766E',
    borderWidth: 1,
    borderTopColor: '#2DD4BF',
    borderColor: '#0D655E',
    borderRadius: 13,
    paddingVertical: 13,
    marginTop: 2,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 3,
  },
  waBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
