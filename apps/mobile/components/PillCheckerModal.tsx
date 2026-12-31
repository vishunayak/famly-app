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
import { COLORS, RADIUS } from '../theme/colors';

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
        fg: '#9F1239',
        icon: 'warning' as const,
        badge: result.verdict === 'same_salt_duplicate_risk' ? 'DUPLICATE SALT RISK' : 'STRENGTH DIFFERS',
      };
    }
    if (result.verdict === 'exact_match') {
      return {
        bg: '#ECFDF5',
        border: '#A7F3D0',
        fg: '#047857',
        icon: 'checkmark-circle' as const,
        badge: 'MATCHES ACTIVE LIST',
      };
    }
    return {
      bg: '#F8FAFC',
      border: '#CBD5E1',
      fg: '#334155',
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
        <Pressable style={{ flex: 0.14 }} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>PARENT-SAFE CHECKER</Text>
              <Text style={styles.title}>Check a Medicine or Bill</Text>
              <Text style={styles.sub}>
                Checking against {memberCallName}&apos;s {activeMeds.length} active medicine{activeMeds.length === 1 ? '' : 's'}.
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <View style={styles.infoBox}>
              <Ionicons name="shield-checkmark-outline" size={15} color="#0F766E" />
              <Text style={styles.infoText}>
                Spots same-salt different-brand medicines &amp; unusual pharmacy prices. Forward a photo to the {APP_CONFIG.appName} WhatsApp Bot or paste label text below to test.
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
                  <Text style={styles.samplePillText}>Sample: {s.label}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <TextInput
              value={stripText}
              onChangeText={setStripText}
              placeholder="Enter strip label or pharmacy bill line (e.g. Telsar 40mg, Rs. 240)..."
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
              style={styles.primaryBtn}
            >
              <Ionicons name="search-outline" size={16} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Check Against {memberCallName}&apos;s Meds</Text>
            </Pressable>

            {result && verdictStyle ? (
              <View style={[styles.resultCard, { backgroundColor: verdictStyle.bg, borderColor: verdictStyle.border }]}>
                <View style={styles.resultTop}>
                  <Ionicons name={verdictStyle.icon} size={18} color={verdictStyle.fg} />
                  <Text style={[styles.resultBadge, { color: verdictStyle.fg }]}>{verdictStyle.badge}</Text>
                </View>
                <Text style={[styles.resultHeadline, { color: verdictStyle.fg }]}>{result.headline}</Text>
                <Text style={styles.resultBody}>{result.explanation}</Text>

                {result.priceCheck.notice ? (
                  <View style={styles.priceBox}>
                    <Ionicons name="pricetag-outline" size={13} color="#0F766E" />
                    <Text style={styles.priceText}>{result.priceCheck.notice}</Text>
                  </View>
                ) : null}

                <Text style={styles.safetyNote}>{result.safetyNote}</Text>

                <Pressable onPress={() => void handleShareReply()} style={styles.waBtn}>
                  <Ionicons name="logo-whatsapp" size={15} color="#FFFFFF" />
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
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.42)', justifyContent: 'flex-end' },
  sheet: {
    flex: 0.85,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 20,
    gap: 10,
  },
  handle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1' },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  kicker: { fontSize: 10.5, fontWeight: '800', color: '#0F766E', letterSpacing: 0.5 },
  title: { fontSize: 18.5, fontWeight: '800', color: COLORS.textPrimary },
  sub: { fontSize: 12, color: '#64748B', marginTop: 1 },
  scroll: { gap: 10, paddingBottom: 24 },
  infoBox: {
    flexDirection: 'row',
    gap: 8,
    padding: 11,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  infoText: { flex: 1, fontSize: 11.5, color: '#0F766E', lineHeight: 16 },
  samplePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  samplePillText: { fontSize: 11.5, fontWeight: '700', color: '#334155' },
  input: {
    minHeight: 74,
    textAlignVertical: 'top',
    backgroundColor: '#F8FAFC',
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
    gap: 6,
    paddingVertical: 12,
    borderRadius: 13,
    backgroundColor: '#0F766E',
  },
  primaryBtnText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  resultCard: { padding: 13, borderRadius: 14, borderWidth: 1.5, gap: 7 },
  resultTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  resultBadge: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 },
  resultHeadline: { fontSize: 15, fontWeight: '800' },
  resultBody: { fontSize: 12.5, color: '#334155', lineHeight: 18 },
  priceBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    padding: 9,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  priceText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#0F766E', lineHeight: 16 },
  safetyNote: { fontSize: 11, color: '#64748B', fontStyle: 'italic', lineHeight: 15 },
  waBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 11,
    backgroundColor: '#16A34A',
    marginTop: 2,
  },
  waBtnText: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
});
