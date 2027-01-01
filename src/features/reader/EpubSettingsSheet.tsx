import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Minus, Plus, Smartphone, Sun } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { BottomSheet } from '@/components/BottomSheet';
import { EpubFontFamily, ThemePreference } from '@/types';

interface EpubSettingsSheetProps {
  visible: boolean;
  onClose: () => void;
  brightness: number | null;
  onChangeBrightness: (value: number | null) => void;
}

const FONT_OPTIONS: { value: EpubFontFamily; label: string }[] = [
  { value: 'serif', label: 'Serif' },
  { value: 'sans', label: 'Sans' },
  { value: 'publisher', label: 'Publisher' },
];

export function EpubSettingsSheet({
  visible,
  onClose,
  brightness,
  onChangeBrightness,
}: EpubSettingsSheetProps) {
  const { colors, typography, radius, iconSize, iconStroke } = useTheme();
  const fontFamily = usePreferencesStore((s) => s.epubFontFamily);
  const fontSize = usePreferencesStore((s) => s.epubFontSize);
  const lineHeight = usePreferencesStore((s) => s.epubLineHeight);
  const theme = usePreferencesStore((s) => s.theme);
  const keepScreenAwake = usePreferencesStore((s) => s.keepScreenAwake);

  const setFontFamily = usePreferencesStore((s) => s.setEpubFontFamily);
  const setFontSize = usePreferencesStore((s) => s.setEpubFontSize);
  const setLineHeight = usePreferencesStore((s) => s.setEpubLineHeight);
  const setTheme = usePreferencesStore((s) => s.setTheme);
  const setKeepScreenAwake = usePreferencesStore((s) => s.setKeepScreenAwake);

  const stepBrightness = (delta: number) => {
    const base = brightness ?? 0.65;
    const next = Math.round(Math.min(1, Math.max(0.1, base + delta)) * 10) / 10;
    onChangeBrightness(next);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Reading settings">
      {/* Typeface */}
      <Text style={[typography.label, { color: colors.textMuted, marginBottom: 8 }]}>
        Typeface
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
        {FONT_OPTIONS.map((item) => {
          const active = fontFamily === item.value;
          return (
            <Pressable
              key={item.value}
              onPress={() => setFontFamily(item.value)}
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

      {/* Text size */}
      <View style={[styles.controlRow, { borderBottomColor: colors.border }]}>
        <View>
          <Text style={[typography.body, { color: colors.text }]}>Text size</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {fontSize} pt
          </Text>
        </View>
        <View style={styles.stepper}>
          <Pressable
            onPress={() => setFontSize(fontSize - 1)}
            disabled={fontSize <= 14}
            style={[
              styles.stepBtn,
              { borderColor: colors.border, opacity: fontSize <= 14 ? 0.4 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Decrease text size"
          >
            <Minus size={14} color={colors.text} strokeWidth={iconStroke} />
          </Pressable>
          <Pressable
            onPress={() => setFontSize(fontSize + 1)}
            disabled={fontSize >= 26}
            style={[
              styles.stepBtn,
              { borderColor: colors.border, opacity: fontSize >= 26 ? 0.4 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Increase text size"
          >
            <Plus size={14} color={colors.text} strokeWidth={iconStroke} />
          </Pressable>
        </View>
      </View>

      {/* Line spacing */}
      <View style={[styles.controlRow, { borderBottomColor: colors.border }]}>
        <View>
          <Text style={[typography.body, { color: colors.text }]}>Line spacing</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {lineHeight.toFixed(2)}×
          </Text>
        </View>
        <View style={styles.stepper}>
          <Pressable
            onPress={() => setLineHeight(lineHeight - 0.1)}
            disabled={lineHeight <= 1.4}
            style={[
              styles.stepBtn,
              { borderColor: colors.border, opacity: lineHeight <= 1.4 ? 0.4 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Decrease line spacing"
          >
            <Minus size={14} color={colors.text} strokeWidth={iconStroke} />
          </Pressable>
          <Pressable
            onPress={() => setLineHeight(lineHeight + 0.1)}
            disabled={lineHeight >= 2.0}
            style={[
              styles.stepBtn,
              { borderColor: colors.border, opacity: lineHeight >= 2.0 ? 0.4 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Increase line spacing"
          >
            <Plus size={14} color={colors.text} strokeWidth={iconStroke} />
          </Pressable>
        </View>
      </View>

      {/* Appearance */}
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
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    marginTop: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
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
