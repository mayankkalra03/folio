import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';
import {
  Download,
  HardDrive,
  Library,
  Minus,
  Plus,
  Sun,
  Trash2,
} from 'lucide-react-native';
import { useTheme } from '@/theme';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useLibraryStore } from '@/store/useLibraryStore';
import { ReadingMode, ThemePreference } from '@/types';
import {
  calculateStorageUsage,
  exportLibraryBackupFile,
} from '@/services/fileStorage';
import { formatFileSize } from '@/utils/format';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const READING_MODES: { value: ReadingMode; label: string }[] = [
  { value: 'vertical', label: 'Scroll' },
  { value: 'horizontal', label: 'Pages' },
];

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, spacing, typography, radius, fontFamilies, iconSize, iconStroke } = useTheme();

  const theme = usePreferencesStore((s) => s.theme);
  const readingMode = usePreferencesStore((s) => s.readingMode);
  const fitPolicy = usePreferencesStore((s) => s.fitPolicy);
  const customBrightness = usePreferencesStore((s) => s.customBrightness);
  const setTheme = usePreferencesStore((s) => s.setTheme);
  const setReadingMode = usePreferencesStore((s) => s.setReadingMode);
  const setFitPolicy = usePreferencesStore((s) => s.setFitPolicy);
  const setCustomBrightness = usePreferencesStore((s) => s.setCustomBrightness);

  const books = useLibraryStore((s) => s.books);
  const bookmarks = useLibraryStore((s) => s.bookmarks);
  const collections = useLibraryStore((s) => s.collections);
  const deleteCollection = useLibraryStore((s) => s.deleteCollection);

  const [storageBytes, setStorageBytes] = useState(0);

  const refreshStorage = useCallback(() => {
    const usage = calculateStorageUsage();
    setStorageBytes(usage.totalBytes);
  }, []);

  useEffect(() => {
    refreshStorage();
  }, [books.length, refreshStorage]);

  useFocusEffect(
    useCallback(() => {
      refreshStorage();
    }, [refreshStorage])
  );

  const handleExportBackup = async () => {
    try {
      const payload = {
        app: 'Folio',
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        books: books.map((b) => ({
          title: b.title,
          author: b.author,
          fileName: b.fileName,
          pageCount: b.pageCount,
          currentPage: b.currentPage,
          progress: b.progress,
          addedAt: b.addedAt,
          lastOpenedAt: b.lastOpenedAt,
        })),
        bookmarks,
        collections,
      };
      const shared = await exportLibraryBackupFile(payload);
      if (!shared) {
        Alert.alert('Export unavailable', 'Sharing is not available on this device.');
      }
    } catch (err) {
      Alert.alert(
        'Export failed',
        err instanceof Error ? err.message : 'Unable to export backup.'
      );
    }
  };

  const adjustBrightness = (delta: number) => {
    const current = customBrightness ?? 0.6;
    const next = Math.round(Math.min(1, Math.max(0.1, current + delta)) * 10) / 10;
    setCustomBrightness(next);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingBottom: 48,
          paddingHorizontal: spacing.screenHorizontal,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[typography.editorialLarge, { color: colors.text }]}>Settings</Text>

        {/* Appearance */}
        <View style={styles.section}>
          <Text style={[typography.label, { color: colors.textMuted, marginBottom: 12 }]}>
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
            {THEME_OPTIONS.map((opt) => {
              const active = theme === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setTheme(opt.value)}
                  style={[
                    styles.segmentItem,
                    active && {
                      backgroundColor: colors.surface,
                      borderRadius: radius.button - 2,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      typography.metadataMedium,
                      { color: active ? colors.text : colors.textSecondary },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Reading Preferences */}
        <View style={[styles.section, { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
          <Text style={[typography.label, { color: colors.textMuted, marginBottom: 12 }]}>
            Reading
          </Text>

          <Text style={[typography.metadata, { color: colors.textSecondary, marginBottom: 8 }]}>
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
            {READING_MODES.map((mode) => {
              const active = readingMode === mode.value;
              return (
                <Pressable
                  key={mode.value}
                  onPress={() => setReadingMode(mode.value)}
                  style={[
                    styles.segmentItem,
                    active && {
                      backgroundColor: colors.surface,
                      borderRadius: radius.button - 2,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      typography.metadataMedium,
                      { color: active ? colors.text : colors.textSecondary },
                    ]}
                  >
                    {mode.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text
            style={[
              typography.metadata,
              { color: colors.textSecondary, marginTop: 18, marginBottom: 8 },
            ]}
          >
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
            ].map((fit) => {
              const active = fitPolicy === fit.value;
              return (
                <Pressable
                  key={fit.value}
                  onPress={() => setFitPolicy(fit.value)}
                  style={[
                    styles.segmentItem,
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
                    {fit.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Brightness Preference */}
          <View style={[styles.row, { marginTop: 18, borderTopColor: colors.border }]}>
            <View style={styles.rowLeft}>
              <Sun size={iconSize.md} color={colors.textSecondary} strokeWidth={iconStroke} />
              <View>
                <Text style={[typography.body, { color: colors.text }]}>Screen brightness</Text>
                <Text style={[typography.caption, { color: colors.textMuted }]}>
                  {customBrightness === null
                    ? 'Matches your device'
                    : `Set to ${Math.round(customBrightness * 100)}% while reading`}
                </Text>
              </View>
            </View>

            <View style={styles.stepper}>
              {customBrightness !== null ? (
                <>
                  <Pressable
                    onPress={() => adjustBrightness(-0.1)}
                    style={[styles.stepBtn, { borderColor: colors.border }]}
                    accessibilityRole="button"
                    accessibilityLabel="Decrease brightness"
                  >
                    <Minus size={14} color={colors.text} strokeWidth={iconStroke} />
                  </Pressable>
                  <Pressable
                    onPress={() => adjustBrightness(0.1)}
                    style={[styles.stepBtn, { borderColor: colors.border }]}
                    accessibilityRole="button"
                    accessibilityLabel="Increase brightness"
                  >
                    <Plus size={14} color={colors.text} strokeWidth={iconStroke} />
                  </Pressable>
                  <Pressable
                    onPress={() => setCustomBrightness(null)}
                    hitSlop={8}
                    style={{ marginLeft: 4 }}
                  >
                    <Text style={[typography.caption, { color: colors.accent }]}>Auto</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable
                  onPress={() => setCustomBrightness(0.7)}
                  style={[styles.pillBtn, { borderColor: colors.border }]}
                >
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    Adjust
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>

        {/* Library */}
        <View style={[styles.section, { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
          <Text style={[typography.label, { color: colors.textMuted, marginBottom: 8 }]}>
            Library
          </Text>

          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <HardDrive size={iconSize.md} color={colors.textSecondary} strokeWidth={iconStroke} />
              <View>
                <Text style={[typography.body, { color: colors.text }]}>On this device</Text>
                <Text style={[typography.caption, { color: colors.textMuted }]}>
                  {books.length} {books.length === 1 ? 'book' : 'books'} · {bookmarks.length}{' '}
                  {bookmarks.length === 1 ? 'bookmark' : 'bookmarks'}
                </Text>
              </View>
            </View>
            <Text style={[typography.metadataMedium, { color: colors.textSecondary }]}>
              {formatFileSize(storageBytes)}
            </Text>
          </View>

          <Pressable
            onPress={() => router.push('/(tabs)/library')}
            style={({ pressed }) => [
              styles.row,
              { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <View style={styles.rowLeft}>
              <Library size={iconSize.md} color={colors.textSecondary} strokeWidth={iconStroke} />
              <Text style={[typography.body, { color: colors.text }]}>Browse your books</Text>
            </View>
          </Pressable>

          <Pressable
            onPress={() => void handleExportBackup()}
            style={({ pressed }) => [
              styles.row,
              { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <View style={styles.rowLeft}>
              <Download size={iconSize.md} color={colors.textSecondary} strokeWidth={iconStroke} />
              <View>
                <Text style={[typography.body, { color: colors.text }]}>
                  Export catalog & bookmarks
                </Text>
                <Text style={[typography.caption, { color: colors.textMuted }]}>
                  Save a backup copy of your reading list
                </Text>
              </View>
            </View>
          </Pressable>

          {collections.length > 0 ? (
            <View
              style={{
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.border,
                paddingTop: 14,
                marginTop: 4,
              }}
            >
              <Text style={[typography.caption, { color: colors.textMuted, marginBottom: 8 }]}>
                Collections
              </Text>
              {collections.map((col) => (
                <View key={col.id} style={styles.collectionRow}>
                  <Text style={[typography.body, { color: colors.text }]}>{col.name}</Text>
                  <Pressable
                    onPress={() =>
                      Alert.alert(
                        'Delete collection',
                        `Remove "${col.name}"? Books inside will stay in your library.`,
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: () => void deleteCollection(col.id),
                          },
                        ]
                      )
                    }
                    hitSlop={10}
                  >
                    <Trash2 size={15} color={colors.textMuted} strokeWidth={iconStroke} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {/* About & Privacy */}
        <View style={[styles.section, { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
          <Text
            style={{
              fontFamily: fontFamilies.serifMedium,
              fontSize: 22,
              color: colors.text,
            }}
          >
            folio.
          </Text>
          <Text
            style={[
              typography.editorialItalic,
              { color: colors.textSecondary, marginTop: 2 },
            ]}
          >
            A little world of books.
          </Text>
          <Text
            style={[
              typography.metadata,
              { color: colors.textMuted, marginTop: 12, lineHeight: 20 },
            ]}
          >
            Made for quiet reading. Everything in your library stays on this device — private,
            offline, and yours.
          </Text>
          <Text style={[typography.caption, { color: colors.textMuted, marginTop: 12 }]}>
            Version 1.0.0
            {Updates.updateId ? ` · Update ${Updates.updateId.slice(0, 7)}` : ''}
          </Text>
        </View>

        {/* Quiet Maker Sign-off */}
        <View
          style={[
            styles.signoff,
            { borderTopColor: colors.border },
          ]}
        >
          <Text
            style={{
              fontFamily: fontFamilies.serifRegular,
              fontSize: 24,
              lineHeight: 30,
              letterSpacing: -0.3,
              color: colors.textMuted,
              opacity: 0.55,
            }}
          >
            sidequest <Text style={{ color: colors.accent }}>•</Text> m
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  section: {
    marginTop: 28,
    paddingTop: 20,
  },
  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: 12,
  },
  rowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  collectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
  },
  signoff: {
    marginTop: 36,
    paddingTop: 22,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
