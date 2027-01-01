import React from 'react';
import { APP_CONFIG } from '../services/apiClient';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { WHATSAPP_THREADS } from '../data/mockData';
import { COLORS, RADIUS, SPACING } from '../theme/colors';

const THREAD_META: Record<
  'care' | 'medical' | 'wealth' | 'safety',
  { title: string; subtitle: string; badge: string }
> = {
  care: {
    title: `${APP_CONFIG.appName} Care Bot • WhatsApp`,
    subtitle: 'Zero-app refill check-in with Amma',
    badge: 'Grocery & Meds',
  },
  medical: {
    title: `${APP_CONFIG.appName} Health Bot • WhatsApp`,
    subtitle: 'Daily pill reminders & forwarded PDFs',
    badge: 'Health Bridge',
  },
  wealth: {
    title: `${APP_CONFIG.appName} Consent Bot • WhatsApp`,
    subtitle: 'Private owner visibility & nominee prompts',
    badge: 'Privacy First',
  },
  safety: {
    title: `${APP_CONFIG.appName} Shield Bot • WhatsApp`,
    subtitle: 'Forward suspicious SMS / links instantly',
    badge: 'Scam Shield',
  },
};

export const WhatsAppPreviewModal: React.FC = () => {
  const { activeWhatsAppThread, closeWhatsAppPreview, showToast } = useApp();

  if (!activeWhatsAppThread) return null;

  const meta = THREAD_META[activeWhatsAppThread];
  const messages = WHATSAPP_THREADS[activeWhatsAppThread];

  return (
    <Modal
      visible={Boolean(activeWhatsAppThread)}
      transparent
      animationType="slide"
      onRequestClose={closeWhatsAppPreview}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeWhatsAppPreview} />
        <View style={styles.sheet}>
          {/* Authentic WhatsApp-inspired Header */}
          <View style={styles.waHeader}>
            <View style={styles.waAvatar}>
              <Ionicons name="logo-whatsapp" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.waTitle}>{meta.title}</Text>
              <Text style={styles.waSub}>{meta.subtitle}</Text>
            </View>
            <Pressable onPress={closeWhatsAppPreview} hitSlop={10}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.infoRibbon}>
            <Ionicons name="sparkles" size={13} color="#065F46" />
            <Text style={styles.infoText}>
              Family members never install {APP_CONFIG.appName} — everything runs on WhatsApp & SMS.
            </Text>
          </View>

          {/* Chat Canvas */}
          <ScrollView
            style={styles.chatArea}
            contentContainerStyle={styles.chatContent}
            showsVerticalScrollIndicator={false}
          >
            {messages.map((msg) => {
              if (msg.sender === 'system') {
                return (
                  <View key={msg.id} style={styles.sysBubble}>
                    <Ionicons name="flash" size={12} color={COLORS.primaryDark} />
                    <Text style={styles.sysText}>{msg.text}</Text>
                  </View>
                );
              }
              const isParent = msg.sender === 'parent';
              return (
                <View
                  key={msg.id}
                  style={[
                    styles.bubble,
                    isParent ? styles.parentBubble : styles.botBubble,
                  ]}
                >
                  {msg.tag ? (
                    <Text style={styles.msgTag}>{msg.tag}</Text>
                  ) : null}
                  <Text style={styles.msgText}>{msg.text}</Text>
                  <View style={styles.msgMeta}>
                    <Text style={styles.msgTime}>{msg.time}</Text>
                    {isParent ? (
                      <Ionicons name="checkmark-done" size={13} color="#0284C7" />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={() => {
                showToast(`Mock WhatsApp test ping sent (${meta.badge})`, 'success');
                closeWhatsAppPreview();
              }}
              style={styles.pingBtn}
            >
              <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
              <Text style={styles.pingText}>Send Test Ping on WhatsApp</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#EFEAE2',
    borderRadius: 26,
    maxHeight: '82%',
    overflow: 'hidden',
  },
  waHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#075E54',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  waAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#25D366',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  waSub: {
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.78)',
  },
  infoRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  infoText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#065F46',
    flex: 1,
  },
  chatArea: {
    maxHeight: 360,
  },
  chatContent: {
    padding: 14,
    gap: 10,
  },
  bubble: {
    maxWidth: '86%',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  botBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 4,
  },
  parentBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#DCF8C6',
    borderTopRightRadius: 4,
  },
  msgTag: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#075E54',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 3,
  },
  msgText: {
    fontSize: 13,
    lineHeight: 18.5,
    color: '#111827',
  },
  msgMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 4,
  },
  msgTime: {
    fontSize: 10,
    color: '#6B7280',
  },
  sysBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
    backgroundColor: '#E6F7F4',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#A7DFD7',
    maxWidth: '94%',
  },
  sysText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryDark,
    flexShrink: 1,
  },
  footer: {
    backgroundColor: '#FFFFFF',
    padding: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  pingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#075E54',
    borderRadius: RADIUS.md,
    paddingVertical: 13,
  },
  pingText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
