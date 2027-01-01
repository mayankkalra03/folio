import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Minus, Plus, Smartphone, Sun } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { BottomSheet } from '@/components/BottomSheet';
import { ReadingMode, ThemePreference } from '@/types';

interface ReaderSettingsSheetProps {
  visible: boolean;
  onClose: () => void;
  brightness: number | null;
  onChangeBrightness: (value: number | null) => void;
}

export function ReaderSettingsSheet({
  visible,
  onClose,
  brightness,
  onChangeBrightness,
}: ReaderSettingsSheetProps) {
  const { colors, typography, radius, iconSize, iconStroke } = useTheme();
  const readingMode = usePreferencesStore((s) => s.readingMode);
  const fitPolicy = usePreferencesStore((s) => s.fitPolicy);
  const theme = usePreferencesStore((s) => s.theme);
  const keepScreenAwake = usePreferencesStore((s) => s.keepScreenAwake);
  const setReadingMode = usePreferencesStore((s) => s.setReadingMode);
  const setFitPolicy = usePreferencesStore((s) => s.setFitPolicy);
  const setTheme = usePreferencesStore((s) => s.setTheme);
  const setKeepScreenAwake = usePreferencesStore((s) => s.setKeepScreenAwake);

  const stepBrightness = (delta: number) => {
    const base = brightness ?? 0.65;
    const next = Math.round(Math.min(1, Math.max(0.1, base + delta)) * 10) / 10;
    onChangeBrightness(next);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Reading settings">
      {/* Scroll direction */}
      <Text style={[typography.label, { color: colors.textMuted, marginBottom: 8 }]}>
        Reading flow
      </Text>
      <View
        style={[
          styles.segmented,
          {
            backgroundColor: colors.surfaceSecondary,
            borderColor: colors.border,
            borderRadius: radius.button,
          },
        ]}
      >
        {(
          [
            { value: 'vertical', label: 'Scroll' },
            { value: 'horizontal', label: 'Pages' },
          ] as { value: ReadingMode; label: string }[]
        ).map((item) => {
          const active = readingMode === item.value;
          return (
            <Pressable
              key={item.value}
              onPress={() => setReadingMode(item.value)}
              style={[
                styles.segment,
                active && {
                  backgroundColor: colors.surface,
                  borderRadius: radius.button - 2,
                },
              ]}
            >
              <Text
                style={[
                  typography.metadataMedium,
                  { color: active ? colors.text : colors.textSecondary },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Page fit */}
      <Text style={[typography.label, { color: colors.textMuted, marginTop: 18, marginBottom: 8 }]}>
        Page view
      </Text>
      <View
        style={[
          styles.segmented,
          {
            backgroundColor: colors.surfaceSecondary,
            borderColor: colors.border,
            borderRadius: radius.button,
          },
        ]}
      >
        {[
          { value: 0 as const, label: 'Fit width' },
          { value: 2 as const, label: 'Full page' },
        ].map((item) => {
          const active = fitPolicy === item.value;
          return (
            <Pressable
              key={item.value}
              onPress={() => setFitPolicy(item.value)}
              style={[
                styles.segment,
                active && {
                  backgroundColor: colors.surface,
                  borderRadius: radius.button - 2,
                },
              ]}
            >
              <Text
                style={[
                  typography.metadataMedium,
                  { color: active ? colors.text : colors.textSecondary },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Interface theme */}
      <Text style={[typography.label, { color: colors.textMuted, marginTop: 18, marginBottom: 8 }]}>
        Appearance
      </Text>
      <View
        style={[
          styles.segmented,
          {
            backgroundColor: colors.surfaceSecondary,
            borderColor: colors.border,
            borderRadius: radius.button,
          },
        ]}
      >
        {(
          [
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' },
          ] as { value: ThemePreference; label: string }[]
        ).map((item) => {
          const active = theme === item.value;
          return (
            <Pressable
              key={item.value}
              onPress={() => setTheme(item.value)}
              style={[
                styles.segment,
                active && {
                  backgroundColor: colors.surface,
                  borderRadius: radius.button - 2,
                },
              ]}
            >
              <Text
                style={[
                  typography.metadataMedium,
                  { color: active ? colors.text : colors.textSecondary },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Brightness */}
      <View style={[styles.brightnessRow, { borderTopColor: colors.border }]}>
        <View style={styles.brightnessLeft}>
          <Sun size={iconSize.md} color={colors.textSecondary} strokeWidth={iconStroke} />
          <View>
            <Text style={[typography.body, { color: colors.text }]}>Brightness</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {brightness === null ? 'System' : `${Math.round(brightness * 100)}%`}
            </Text>
          </View>
        </View>

        <View style={styles.stepper}>
          <Pressable
            onPress={() => stepBrightness(-0.1)}
            style={[styles.stepBtn, { borderColor: colors.border }]}
            accessibilityRole="button"
            accessibilityLabel="Decrease screen brightness"
          >
            <Minus size={14} color={colors.text} strokeWidth={iconStroke} />
          </Pressable>
          <Pressable
            onPress={() => stepBrightness(0.1)}
            style={[styles.stepBtn, { borderColor: colors.border }]}
            accessibilityRole="button"
            accessibilityLabel="Increase screen brightness"
          >
            <Plus size={14} color={colors.text} strokeWidth={iconStroke} />
          </Pressable>
          {brightness !== null ? (
            <Pressable onPress={() => onChangeBrightness(null)} hitSlop={8} style={{ marginLeft: 4 }}>
              <Text style={[typography.caption, { color: colors.accent }]}>Auto</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Keep screen awake */}
      <View style={[styles.toggleRow, { borderTopColor: colors.border }]}>
        <View style={[styles.brightnessLeft, { flex: 1, marginRight: 12 }]}>
          <Smartphone size={iconSize.md} color={colors.textSecondary} strokeWidth={iconStroke} />
          <View style={{ flex: 1 }}>
            <Text style={[typography.body, { color: colors.text }]}>Keep screen awake</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Prevent sleep while reading
            </Text>
          </View>
        </View>
        <Switch
          value={keepScreenAwake}
          onValueChange={setKeepScreenAwake}
          trackColor={{ false: colors.border, true: colors.accent }}
          thumbColor={keepScreenAwake ? '#FCFBF8' : colors.surface}
          accessibilityLabel="Keep screen awake while reading"
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
  },
  brightnessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  brightnessLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
