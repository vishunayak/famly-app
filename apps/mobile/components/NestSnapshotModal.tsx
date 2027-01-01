import React, { useMemo, useState } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { useHousehold } from '../context/HouseholdContext';
import { APP_CONFIG, apiClient } from '../services/apiClient';
import {
  buildNestSnapshotPayload,
  buildNestSnapshotWhatsAppText,
  buildPublicShareUrl,
  generateShareToken,
} from '../services/publicShares';
import { COLORS, RADIUS } from '../theme/colors';

interface NestSnapshotModalProps {
  visible: boolean;
  onClose: () => void;
}

export const NestSnapshotModal: React.FC<NestSnapshotModalProps> = ({
  visible,
  onClose,
}) => {
  const { showToast } = useApp();
  const { medicines, voiceNotes, bills, orderHistory, familyMembers } = useHousehold();
  const [token, setToken] = useState<string>(() => generateShareToken());
  const [copied, setCopied] = useState(false);

  const memberNameById = (id: string) =>
    familyMembers.find((m) => m.id === id)?.callName || 'Family';

  const snapshot = useMemo(
    () =>
      buildNestSnapshotPayload({
        medicines,
        pendingNotes: voiceNotes.filter((n) => !n.parsed),
        bills,
        orders: orderHistory,
        memberNameById,
      }),
    [medicines, voiceNotes, bills, orderHistory, familyMembers]
  );

  const shareUrl = buildPublicShareUrl('nest_snapshot', token);

  const publishSnapshot = (nextToken: string) => {
    void apiClient
      .createPublicShare({
        token: nextToken,
        kind: 'nest_snapshot',
        title: `${APP_CONFIG.appName} Family Board`,
        redactedPayload: snapshot as unknown as Record<string, unknown>,
      })
      .catch(() => undefined);
  };

  const handleCopy = async () => {
    publishSnapshot(token);
    await Clipboard.setStringAsync(shareUrl).catch(() => undefined);
    setCopied(true);
    showToast('Family Board link copied — pin it in your WhatsApp group', 'success');
    setTimeout(() => setCopied(false), 2200);
  };

  const handleShareWhatsApp = async () => {
    publishSnapshot(token);
    const msg = buildNestSnapshotWhatsAppText({
      appName: APP_CONFIG.appName,
      shareUrl,
      snapshot,
    });
    await Clipboard.setStringAsync(msg).catch(() => undefined);
    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(msg)}`).catch(() => {
      showToast('Copied Family Board — paste in WhatsApp', 'info');
    });
  };

  const handleRotateToken = () => {
    void apiClient.revokePublicShare(token).catch(() => undefined);
    const next = generateShareToken();
    setToken(next);
    publishSnapshot(next);
    showToast('Old link revoked — fresh link generated', 'info');
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={{ flex: 0.14 }} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>SIBLING &amp; FAMILY SYNC</Text>
              <Text style={styles.title}>Family Care Board</Text>
              <Text style={styles.sub}>
                Shows what&apos;s running low, open requests, bills &amp; who&apos;s handling — keeps siblings in sync without duplicate orders or repeated calls. No app needed to view.
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <View style={styles.privacyBox}>
              <Ionicons name="lock-closed-outline" size={14} color="#0F766E" />
              <Text style={styles.privacyText}>
                Privacy-scoped: shows only running-low items, open requests, upcoming bills &amp; who&apos;s handling them. Never shares medical PDFs, allergies, or store logins.
              </Text>
            </View>

            <View style={styles.linkCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.linkLabel}>READ-ONLY FAMILY LINK</Text>
                <Text style={styles.linkUrl} numberOfLines={1}>{shareUrl}</Text>
              </View>
              <Pressable onPress={handleRotateToken} hitSlop={8}>
                <Text style={styles.rotateText}>Reset Link</Text>
              </Pressable>
            </View>

            <View style={styles.section}>
              <Text style={styles.secTitle}>RUNNING LOW ({snapshot.runningLow.length})</Text>
              {snapshot.runningLow.length === 0 ? (
                <Text style={styles.emptyText}>Nothing urgent in the next 7 days.</Text>
              ) : (
                snapshot.runningLow.map((r, i) => (
                  <Text key={`low-${i}`} style={styles.rowText}>
                    • <Text style={{ fontWeight: '800' }}>{r.name}</Text> ({r.member}) — refill in {r.dueInDays}d
                  </Text>
                ))
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.secTitle}>OPEN REQUESTS ({snapshot.activeRequests.length})</Text>
              {snapshot.activeRequests.length === 0 ? (
                <Text style={styles.emptyText}>No open WhatsApp requests right now.</Text>
              ) : (
                snapshot.activeRequests.map((r, i) => (
                  <Text key={`req-${i}`} style={styles.rowText}>
                    • <Text style={{ fontWeight: '800' }}>{r.sender}</Text>: “{r.summary}”{' '}
                    <Text style={{ color: r.handledBy ? '#0369A1' : '#0F766E', fontWeight: '700' }}>
                      [{r.handledBy ? `${r.handledBy} handling` : 'Open'}]
                    </Text>
                  </Text>
                ))
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.secTitle}>UPCOMING BILLS ({snapshot.upcomingBills.length})</Text>
              {snapshot.upcomingBills.length === 0 ? (
                <Text style={styles.emptyText}>No upcoming bills logged.</Text>
              ) : (
                snapshot.upcomingBills.map((b, i) => (
                  <Text key={`bill-${i}`} style={styles.rowText}>
                    • <Text style={{ fontWeight: '800' }}>{b.title}</Text>
                    {b.amountInr ? ` · ₹${b.amountInr}` : ''}
                    {b.handledBy ? ` [${b.handledBy}]` : ''}
                  </Text>
                ))
              )}
            </View>

            <View style={styles.btnRow}>
              <Pressable onPress={() => void handleCopy()} style={styles.copyBtn}>
                <Ionicons name={copied ? 'checkmark-circle' : 'copy-outline'} size={15} color={copied ? '#047857' : COLORS.textPrimary} />
                <Text style={[styles.copyBtnText, copied && { color: '#047857' }]}>
                  {copied ? 'Copied!' : 'Copy Link'}
                </Text>
              </Pressable>
              <Pressable onPress={() => void handleShareWhatsApp()} style={styles.waBtn}>
                <Ionicons name="logo-whatsapp" size={15} color="#FFFFFF" />
                <Text style={styles.waBtnText}>Pin in WhatsApp Group</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.42)', justifyContent: 'flex-end' },
  sheet: {
    flex: 0.84,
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
  privacyBox: {
    flexDirection: 'row',
    gap: 7,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  privacyText: { flex: 1, fontSize: 11.5, color: '#0F766E', lineHeight: 16 },
  linkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  linkLabel: { fontSize: 10, fontWeight: '800', color: '#64748B', letterSpacing: 0.4 },
  linkUrl: { fontSize: 12.5, fontWeight: '700', color: '#0F766E', marginTop: 2 },
  rotateText: { fontSize: 11.5, fontWeight: '700', color: '#DC2626' },
  section: {
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 5,
  },
  secTitle: { fontSize: 10.5, fontWeight: '800', color: '#475569', letterSpacing: 0.4 },
  rowText: { fontSize: 12.5, color: COLORS.textPrimary, lineHeight: 18 },
  emptyText: { fontSize: 12, color: '#64748B' },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  copyBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  copyBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.textPrimary },
  waBtn: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#16A34A',
  },
  waBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
