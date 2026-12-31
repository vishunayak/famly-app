import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, TYPE } from '../../theme/colors';

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  kicker?: string;
  maxHeightPct?: `${number}%`;
  contentStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Shared accessible bottom sheet with drag handle, tap-outside backdrop dismiss,
 * KeyboardAvoidingView, safe-area inset, and 44x44dp close target.
 */
export const BottomSheet: React.FC<BottomSheetProps> = ({
  visible,
  onClose,
  title,
  subtitle,
  kicker,
  maxHeightPct = '90%',
  contentStyle,
  children,
}) => {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable style={styles.dismissArea} onPress={onClose} accessibilityLabel="Close sheet" />
        <View
          style={[
            styles.sheet,
            {
              maxHeight: maxHeightPct,
              paddingBottom: Math.max(insets.bottom, 16) + 10,
            },
            contentStyle,
          ]}
        >
          <View style={styles.handle} />
          {title || kicker ? (
            <View style={styles.headerRow}>
              <View style={styles.headerText}>
                {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
                {title ? <Text style={styles.title}>{title}</Text> : null}
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
              <Pressable
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
              </Pressable>
            </View>
          ) : null}
          {children}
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
  dismissArea: {
    flex: 1,
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.lg + 2,
    borderTopRightRadius: RADIUS.lg + 2,
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 12,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  kicker: {
    ...TYPE.kicker,
    color: COLORS.primary,
    textTransform: 'uppercase',
  },
  title: {
    ...TYPE.title,
    color: COLORS.textPrimary,
  },
  subtitle: {
    ...TYPE.meta,
    color: COLORS.textSecondary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -4,
    marginRight: -6,
  },
});
