import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { useTheme } from '@/theme';

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  maxHeightRatio?: number;
}

export function BottomSheet({
  visible,
  onClose,
  title,
  children,
  maxHeightRatio = 0.78,
}: BottomSheetProps) {
  const { colors, radius, spacing, typography, iconSize, iconStroke } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.modalRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close sheet"
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderTopLeftRadius: radius.sheet,
              borderTopRightRadius: radius.sheet,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 20),
              maxHeight: `${Math.round(maxHeightRatio * 100)}%`,
            },
          ]}
        >
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
          </View>

          {title ? (
            <View
              style={[
                styles.header,
                {
                  paddingHorizontal: spacing.screenHorizontal,
                  borderBottomColor: colors.border,
                },
              ]}
            >
              <Text style={[typography.bookTitle, { color: colors.text }]}>{title}</Text>
              <Pressable
                onPress={onClose}
                hitSlop={12}
                style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1, padding: 4 })}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <X size={iconSize.md} color={colors.textSecondary} strokeWidth={iconStroke} />
              </Pressable>
            </View>
          ) : null}

          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: spacing.screenHorizontal,
              paddingTop: 14,
              paddingBottom: 8,
            }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheet: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  handle: {
    width: 34,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
