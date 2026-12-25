import React, { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../theme/colors';
import { Button } from './Button';

interface OtpInputModalProps {
  visible: boolean;
  memberName: string;
  phone: string;
  onVerify: (otp: string) => void;
  onClose: () => void;
  title?: string;
  subtitle?: string;
}

export const OtpInputModal: React.FC<OtpInputModalProps> = ({
  visible,
  memberName,
  phone,
  onVerify,
  onClose,
  title,
  subtitle,
}) => {
  const [digits, setDigits] = useState('');
  const [autoFilling, setAutoFilling] = useState(false);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (visible) {
      setDigits('');
      setAutoFilling(false);
      const t = setTimeout(() => {
        inputRef.current?.focus();
      }, 250);
      return () => clearTimeout(t);
    }
  }, [visible]);

  const handleSimulateAutoFill = () => {
    setAutoFilling(true);
    setTimeout(() => {
      setDigits('1234');
      setAutoFilling(false);
    }, 180);
  };

  const canSubmit = digits.length === 4;

  const maskedPhone =
    phone.replace(/\s+/g, '').length >= 10
      ? `+91 ${phone.replace(/\s+/g, '').slice(0, 5)} XXXXX`
      : `+91 ${phone}`;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View style={styles.iconBadge}>
              <Ionicons name="shield-checkmark-outline" size={22} color={COLORS.primary} />
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close OTP modal">
              <Ionicons name="close" size={22} color={COLORS.textMuted} />
            </Pressable>
          </View>

          <Text style={styles.title}>{title ?? `Waiting for ${memberName}’s OTP`}</Text>
          <Text style={styles.subtitle}>
            {subtitle ??
              `Mock verification sent to ${maskedPhone}. Enter any 4 digits below to simulate ${memberName} confirming their phone.`}
          </Text>

          <View style={styles.boxesRow}>
            {[0, 1, 2, 3].map((idx) => {
              const char = digits[idx] ?? '';
              const active = digits.length === idx;
              return (
                <View
                  key={idx}
                  style={[
                    styles.digitBox,
                    char ? styles.digitBoxFilled : null,
                    active ? styles.digitBoxActive : null,
                  ]}
                >
                  <Text style={styles.digitText}>{char || '•'}</Text>
                </View>
              );
            })}
            <TextInput
              ref={inputRef}
              value={digits}
              onChangeText={(txt) => setDigits(txt.replace(/[^0-9]/g, '').slice(0, 4))}
              keyboardType="number-pad"
              maxLength={4}
              caretHidden
              style={styles.hiddenInput}
              accessibilityLabel="4-digit OTP input"
            />
          </View>

          <View style={styles.hintRow}>
            <Ionicons name="information-circle-outline" size={15} color={COLORS.textMuted} />
            <Text style={styles.hintText}>Hint: Enter any 4 digits (e.g., 1234)</Text>
          </View>

          <Button
            label={autoFilling ? 'Receiving OTP...' : 'Auto-fill Mock OTP (1234)'}
            variant="secondary"
            size="sm"
            icon="flash-outline"
            loading={autoFilling}
            onPress={handleSimulateAutoFill}
            fullWidth
            style={{ marginBottom: SPACING.sm + 2 }}
          />

          <Button
            label={`Verify ${memberName}`}
            icon="checkmark-circle-outline"
            disabled={!canSubmit}
            onPress={() => onVerify(digits)}
            fullWidth
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs + 2,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textSecondary,
    marginBottom: SPACING.lg,
  },
  boxesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm + 2,
    marginBottom: SPACING.sm + 2,
  },
  digitBox: {
    flex: 1,
    height: 60,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digitBoxActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  digitBoxFilled: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surface,
  },
  digitText: {
    fontSize: 26,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  hiddenInput: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.01,
    color: 'transparent',
    backgroundColor: 'transparent',
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginBottom: SPACING.lg,
  },
  hintText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
});
