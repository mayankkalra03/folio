import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Brightness from 'expo-brightness';
import * as Haptics from 'expo-haptics';
import { requireOptionalNativeModule } from 'expo-modules-core';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  List,
  MoreHorizontal,
  SlidersHorizontal,
} from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useLibraryStore } from '@/store/useLibraryStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { TocItem } from '@/types';
import { PdfCanvas, PdfCanvasHandle } from '@/features/reader/PdfCanvas';
import { EpubCanvas, EpubCanvasHandle } from '@/features/reader/EpubCanvas';
import { TocSheet } from '@/features/reader/TocSheet';
import { ReaderSettingsSheet } from '@/features/reader/ReaderSettingsSheet';
import { EpubSettingsSheet } from '@/features/reader/EpubSettingsSheet';
import { EmptyState } from '@/components/EmptyState';
import { formatProgressPercent } from '@/utils/format';

const READER_KEEP_AWAKE_TAG = 'folio-reader';

const keepAwakeModule = requireOptionalNativeModule<{
  activate?: (tag: string) => Promise<void>;
  deactivate?: (tag: string) => Promise<void>;
}>('ExpoKeepAwake');

function activateReaderKeepAwake() {
  void keepAwakeModule?.activate?.(READER_KEEP_AWAKE_TAG)?.catch(() => {});
}

function deactivateReaderKeepAwake() {
  void keepAwakeModule?.deactivate?.(READER_KEEP_AWAKE_TAG)?.catch(() => {});
}

export default function ReaderScreen() {
  const { id, page: pageParam, location: locationParam } = useLocalSearchParams<{
    id: string;
    page?: string;
    location?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark, typography, radius, iconSize, iconStroke } = useTheme();

  const book = useLibraryStore((s) => s.books.find((b) => b.id === id));
  const allBookmarks = useLibraryStore((s) => s.bookmarks);
  const updateReadingProgress = useLibraryStore((s) => s.updateReadingProgress);
  const toggleBookmark = useLibraryStore((s) => s.toggleBookmark);
  const removeBookmark = useLibraryStore((s) => s.removeBookmark);

  const readingMode = usePreferencesStore((s) => s.readingMode);
  const fitPolicy = usePreferencesStore((s) => s.fitPolicy);
  const keepScreenAwake = usePreferencesStore((s) => s.keepScreenAwake);
  const savedBrightness = usePreferencesStore((s) => s.customBrightness);
  const setSavedBrightness = usePreferencesStore((s) => s.setCustomBrightness);
  const epubFontFamily = usePreferencesStore((s) => s.epubFontFamily);
  const epubFontSize = usePreferencesStore((s) => s.epubFontSize);
  const epubLineHeight = usePreferencesStore((s) => s.epubLineHeight);

  const isEpub = book?.format === 'epub';
  const pdfRef = useRef<PdfCanvasHandle>(null);
  const epubRef = useRef<EpubCanvasHandle>(null);

  // Capture initial position ONCE on mount so progress updates during scrolling
  // never feed a reactive prop back into the canvas.
  const initialPageRef = useRef<number | null>(null);
  if (initialPageRef.current === null) {
    const fromParam = pageParam ? parseInt(pageParam, 10) : NaN;
    initialPageRef.current =
      !Number.isNaN(fromParam) && fromParam >= 1 ? fromParam : book?.currentPage ?? 1;
  }
  const initialPage = initialPageRef.current;

  const initialScrollRef = useRef<number | null>(null);
  if (initialScrollRef.current === null) {
    const raw = locationParam ?? (pageParam ? '0' : book?.currentLocation ?? '0');
    const parsed = parseFloat(raw);
    initialScrollRef.current = Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : 0;
  }
  const initialScrollRatio = initialScrollRef.current;

  const [currentPage, setCurrentPage] = useState(initialPage);
  const [currentScrollRatio, setCurrentScrollRatio] = useState(initialScrollRatio);
  const [chapterPage, setChapterPage] = useState(1);
  const [chapterTotalPages, setChapterTotalPages] = useState(1);
  const [totalPages, setTotalPages] = useState(book?.pageCount ?? 0);
  const [toc, setToc] = useState<TocItem[]>([]);
  const [chapterTitles, setChapterTitles] = useState<Record<number, string>>({});
  // Start with menu hidden for EPUB (tap center to reveal, like ReadEra)
  const [controlsVisible, setControlsVisible] = useState(!isEpub);
  const [tocOpen, setTocOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [readerError, setReaderError] = useState<string | null>(null);
  const [needsPassword, setNeedsPassword] = useState(Boolean(book?.isPasswordProtected));
  const [passwordInput, setPasswordInput] = useState('');
  const [activePassword, setActivePassword] = useState<string | undefined>(undefined);
  const [scrubberWidth, setScrubberWidth] = useState(1);

  const chromeOpacity = useSharedValue(isEpub ? 0 : 1);
  const originalBrightnessRef = useRef<number | null>(null);
  const didOverrideBrightnessRef = useRef(false);
  const pendingProgressRef = useRef<{
    page: number;
    total: number;
    location?: string | null;
    progress?: number;
  } | null>(null);
  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushProgress = useCallback(() => {
    if (persistTimerRef.current) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (id && pendingProgressRef.current) {
      const { page, total, location, progress } = pendingProgressRef.current;
      pendingProgressRef.current = null;
      void updateReadingProgress(id, page, total, location, progress);
    }
  }, [id, updateReadingProgress]);

  useEffect(() => {
    return () => {
      flushProgress();
    };
  }, [flushProgress]);

  const bookBookmarks = useMemo(
    () => allBookmarks.filter((bm) => bm.bookId === id).sort((a, b) => a.page - b.page),
    [allBookmarks, id]
  );

  const isCurrentPageBookmarked = useMemo(
    () => bookBookmarks.some((bm) => bm.page === currentPage),
    [bookBookmarks, currentPage]
  );

  useEffect(() => {
    chromeOpacity.value = withTiming(controlsVisible ? 1 : 0, { duration: 180 });
  }, [controlsVisible, chromeOpacity]);

  useFocusEffect(
    useCallback(() => {
      if (!keepScreenAwake) {
        deactivateReaderKeepAwake();
        return;
      }
      activateReaderKeepAwake();
      return () => {
        deactivateReaderKeepAwake();
      };
    }, [keepScreenAwake])
  );

  // Only touch screen brightness when user explicitly chose a custom level;
  // restore true system brightness on Android via restoreSystemBrightnessAsync().
  useEffect(() => {
    let mounted = true;
    async function syncBrightness() {
      try {
        if (savedBrightness !== null) {
          if (Platform.OS === 'ios' && originalBrightnessRef.current === null) {
            originalBrightnessRef.current = await Brightness.getBrightnessAsync();
          }
          if (!mounted) return;
          await Brightness.setBrightnessAsync(savedBrightness);
          didOverrideBrightnessRef.current = true;
        } else if (didOverrideBrightnessRef.current) {
          if (Platform.OS === 'android') {
            await Brightness.restoreSystemBrightnessAsync();
          } else if (originalBrightnessRef.current !== null) {
            await Brightness.setBrightnessAsync(originalBrightnessRef.current);
          }
          didOverrideBrightnessRef.current = false;
        }
      } catch {
        // Brightness control may be unavailable on simulator/web
      }
    }
    void syncBrightness();
    return () => {
      mounted = false;
    };
  }, [savedBrightness]);

  useEffect(() => {
    return () => {
      if (!didOverrideBrightnessRef.current) return;
      didOverrideBrightnessRef.current = false;
      if (Platform.OS === 'android') {
        void Brightness.restoreSystemBrightnessAsync().catch(() => {});
      } else if (originalBrightnessRef.current !== null) {
        void Brightness.setBrightnessAsync(originalBrightnessRef.current).catch(() => {});
      }
    };
  }, []);

  const topChromeStyle = useAnimatedStyle(() => ({
    opacity: chromeOpacity.value,
  }));

  const bottomChromeStyle = useAnimatedStyle(() => ({
    opacity: chromeOpacity.value,
  }));

  const scheduleProgressSave = useCallback(
    (page: number, total: number, location?: string | null, progress?: number) => {
      if (!id) return;
      pendingProgressRef.current = { page, total, location, progress };
      if (persistTimerRef.current) {
        clearTimeout(persistTimerRef.current);
      }
      persistTimerRef.current = setTimeout(() => {
        flushProgress();
      }, 400);
    },
    [id, flushProgress]
  );

  const handlePdfLoadComplete = useCallback(
    (numPages: number, extractedToc: TocItem[]) => {
      setTotalPages(numPages);
      setToc(extractedToc);
      setReaderError(null);
      setNeedsPassword(false);
      if (id) {
        void updateReadingProgress(id, initialPage, numPages);
      }
    },
    [id, initialPage, updateReadingProgress]
  );

  const handlePdfPageChanged = useCallback(
    (page: number, numPages: number) => {
      setCurrentPage(page);
      if (numPages > 0) setTotalPages(numPages);
      scheduleProgressSave(page, numPages);
    },
    [scheduleProgressSave]
  );

  const handleEpubLoadComplete = useCallback(
    (numChapters: number, extractedToc: TocItem[], titles: Record<number, string>) => {
      setTotalPages(numChapters);
      setToc(extractedToc);
      setChapterTitles(titles);
      setReaderError(null);
      if (id) {
        const overall =
          numChapters > 0
            ? Math.min(1, Math.max(0, (initialPage - 1 + initialScrollRatio) / numChapters))
            : 0;
        void updateReadingProgress(
          id,
          initialPage,
          numChapters,
          String(initialScrollRatio),
          overall
        );
      }
    },
    [id, initialPage, initialScrollRatio, updateReadingProgress]
  );

  const handleEpubPositionChanged = useCallback(
    (
      chapter: number,
      numChapters: number,
      scrollRatio: number,
      subPage?: number,
      subTotal?: number
    ) => {
      setCurrentPage(chapter);
      setCurrentScrollRatio(scrollRatio);
      if (subPage) setChapterPage(subPage);
      if (subTotal) setChapterTotalPages(subTotal);
      if (numChapters > 0) setTotalPages(numChapters);
      const overall =
        numChapters > 0
          ? Math.min(1, Math.max(0, (chapter - 1 + scrollRatio) / numChapters))
          : 0;
      scheduleProgressSave(chapter, numChapters, scrollRatio.toFixed(3), overall);
    },
    [scheduleProgressSave]
  );

  const handleJumpToPage = useCallback(
    (page: number, location?: string | null, anchor?: string | null) => {
      const clamped = totalPages > 0 ? Math.min(totalPages, Math.max(1, page)) : Math.max(1, page);
      setCurrentPage(clamped);
      if (isEpub) {
        const ratio = location ? parseFloat(location) : 0;
        const safeRatio = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
        setCurrentScrollRatio(safeRatio);
        epubRef.current?.setChapter(clamped, safeRatio, anchor ?? null);
      } else {
        pdfRef.current?.setPage(clamped);
      }
    },
    [totalPages, isEpub]
  );

  const handleScrub = (event: GestureResponderEvent) => {
    if (totalPages <= 1 || scrubberWidth <= 0) return;
    const x = Math.max(0, Math.min(scrubberWidth, event.nativeEvent.locationX));
    const ratio = x / scrubberWidth;
    const targetPage = Math.max(1, Math.min(totalPages, Math.round(ratio * (totalPages - 1)) + 1));
    handleJumpToPage(targetPage);
  };

  const handleToggleBookmark = async () => {
    if (!book) return;
    const label = isEpub ? chapterTitles[currentPage] ?? `Chapter ${currentPage}` : null;
    const location = isEpub ? currentScrollRatio.toFixed(3) : null;
    const added = await toggleBookmark(book.id, currentPage, label, location);
    void Haptics.impactAsync(
      added ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Soft
    );
  };

  const handleSingleTap = useCallback(() => {
    setControlsVisible((v) => !v);
  }, []);

  const handlePdfError = useCallback((msg: string, isPasswordErr: boolean) => {
    if (isPasswordErr) {
      setNeedsPassword(true);
    } else {
      setReaderError(msg);
    }
  }, []);

  const handleEpubError = useCallback((msg: string) => {
    setReaderError(msg);
  }, []);

  const handlePasswordSubmit = () => {
    if (!passwordInput) return;
    setActivePassword(passwordInput);
    setNeedsPassword(false);
    setReaderError(null);
  };

  if (!book) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + 24 }]}>
        <EmptyState
          title="Book unavailable"
          description="This book could not be found in your library."
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const progress = isEpub
    ? totalPages > 0
      ? Math.min(1, Math.max(0, (currentPage - 1 + currentScrollRatio) / totalPages))
      : 0
    : totalPages > 1
      ? (currentPage - 1) / (totalPages - 1)
      : totalPages === 1
        ? 1
        : 0;

  const positionLabel = isEpub
    ? chapterTotalPages > 1
      ? `${chapterTitles[currentPage] || book.title} · Page ${chapterPage} of ${chapterTotalPages}`
      : chapterTitles[currentPage] || book.title
    : totalPages > 0
      ? `${currentPage} of ${totalPages}`
      : `Page ${currentPage}`;

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: isEpub ? colors.background : colors.readerBackground },
      ]}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} hidden={!controlsVisible} animated />

      {/* Main Reading Area */}
      {needsPassword ? (
        <View style={[styles.centerState, { backgroundColor: colors.background }]}>
          <Text style={[typography.sectionTitle, { color: colors.text, textAlign: 'center' }]}>
            Password protected
          </Text>
          <Text
            style={[
              typography.body,
              {
                color: colors.textSecondary,
                textAlign: 'center',
                marginTop: 8,
                marginBottom: 20,
                maxWidth: 280,
              },
            ]}
          >
            Enter the password to unlock “{book.title}”.
          </Text>
          <TextInput
            value={passwordInput}
            onChangeText={setPasswordInput}
            placeholder="Document password"
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            autoFocus
            onSubmitEditing={handlePasswordSubmit}
            style={[
              typography.body,
              styles.passwordInput,
              {
                color: colors.text,
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radius.input,
              },
            ]}
          />
          <Pressable
            onPress={handlePasswordSubmit}
            style={[
              styles.unlockBtn,
              { backgroundColor: colors.accent, borderRadius: radius.button },
            ]}
          >
            <Text style={[typography.button, { color: '#FCFBF8' }]}>Unlock</Text>
          </Pressable>
        </View>
      ) : readerError ? (
        <View style={[styles.centerState, { backgroundColor: colors.background }]}>
          <EmptyState
            title="Unable to open book"
            description={readerError}
            actionLabel="Back to library"
            onAction={() => router.back()}
          />
        </View>
      ) : isEpub ? (
        <EpubCanvas
          ref={epubRef}
          filePath={book.filePath}
          initialChapter={initialPage}
          initialScrollRatio={initialScrollRatio}
          fontFamily={epubFontFamily}
          fontSize={epubFontSize}
          lineHeight={epubLineHeight}
          onLoadComplete={handleEpubLoadComplete}
          onPositionChanged={handleEpubPositionChanged}
          onSingleTap={handleSingleTap}
          onError={handleEpubError}
        />
      ) : (
        <PdfCanvas
          ref={pdfRef}
          filePath={book.filePath}
          initialPage={initialPage}
          readingMode={readingMode}
          fitPolicy={fitPolicy}
          password={activePassword}
          onLoadComplete={handlePdfLoadComplete}
          onPageChanged={handlePdfPageChanged}
          onSingleTap={handleSingleTap}
          onError={handlePdfError}
        />
      )}

      {/* Top Toolbar */}
      <Animated.View
        pointerEvents={controlsVisible ? 'auto' : 'none'}
        style={[
          styles.topBar,
          topChromeStyle,
          {
            backgroundColor: colors.readerChrome,
            borderBottomColor: colors.border,
            paddingTop: insets.top + 8,
          },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={({ pressed }) => [styles.chromeBtn, { opacity: pressed ? 0.55 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel="Close reader"
        >
          <ArrowLeft size={iconSize.xl} color={colors.text} strokeWidth={iconStroke} />
        </Pressable>

        <Text
          numberOfLines={1}
          style={[
            typography.bookTitleCompact,
            styles.topTitle,
            { color: colors.text },
          ]}
        >
          {book.title}
        </Text>

        <Pressable
          onPress={() => router.push(`/book/${book.id}`)}
          hitSlop={12}
          style={({ pressed }) => [styles.chromeBtn, { opacity: pressed ? 0.55 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel="Book details"
        >
          <MoreHorizontal size={iconSize.xl} color={colors.text} strokeWidth={iconStroke} />
        </Pressable>
      </Animated.View>

      {/* Bottom Toolbar */}
      <Animated.View
        pointerEvents={controlsVisible ? 'auto' : 'none'}
        style={[
          styles.bottomBar,
          bottomChromeStyle,
          {
            backgroundColor: colors.readerChrome,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom, 14),
          },
        ]}
      >
        {/* Interactive Progress Scrubber */}
        <Pressable
          onPress={handleScrub}
          onLayout={(e: LayoutChangeEvent) => setScrubberWidth(e.nativeEvent.layout.width)}
          style={styles.scrubberHitArea}
          accessibilityRole="adjustable"
          accessibilityLabel="Reading progress scrubber"
        >
          <View style={[styles.scrubberTrack, { backgroundColor: colors.border }]}>
            <View
              style={[
                styles.scrubberFill,
                {
                  width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`,
                  backgroundColor: colors.accent,
                },
              ]}
            />
          </View>
        </Pressable>

        {/* Counter & actions */}
        <View style={styles.bottomControls}>
          <Pressable
            onPress={() => setTocOpen(true)}
            hitSlop={8}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, flex: 1, marginRight: 12 })}
          >
            <Text numberOfLines={1} style={[typography.metadataMedium, { color: colors.text }]}>
              {positionLabel}
            </Text>
            {totalPages > 0 ? (
              <Text numberOfLines={1} style={[typography.caption, { color: colors.textMuted }]}>
                {isEpub && chapterTitles[currentPage]
                  ? `${formatProgressPercent(progress)} · ${chapterTitles[currentPage]}`
                  : formatProgressPercent(progress)}
              </Text>
            ) : null}
          </Pressable>

          <View style={styles.bottomActions}>
            <Pressable
              onPress={() => setTocOpen(true)}
              hitSlop={10}
              style={({ pressed }) => [styles.chromeBtn, { opacity: pressed ? 0.55 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel="Table of contents and bookmarks"
            >
              <List size={iconSize.lg} color={colors.text} strokeWidth={iconStroke} />
            </Pressable>

            <Pressable
              onPress={() => void handleToggleBookmark()}
              hitSlop={10}
              style={({ pressed }) => [styles.chromeBtn, { opacity: pressed ? 0.55 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel={
                isCurrentPageBookmarked ? 'Remove bookmark' : 'Bookmark this place'
              }
            >
              <BookmarkIcon
                size={iconSize.lg}
                color={isCurrentPageBookmarked ? colors.accent : colors.text}
                fill={isCurrentPageBookmarked ? colors.accent : 'transparent'}
                strokeWidth={iconStroke}
              />
            </Pressable>

            <Pressable
              onPress={() => setSettingsOpen(true)}
              hitSlop={10}
              style={({ pressed }) => [styles.chromeBtn, { opacity: pressed ? 0.55 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel="Reading settings"
            >
              <SlidersHorizontal size={iconSize.lg} color={colors.text} strokeWidth={iconStroke} />
            </Pressable>
          </View>
        </View>
      </Animated.View>

      {/* Navigation (TOC + Bookmarks + Jump) Sheet */}
      <TocSheet
        visible={tocOpen}
        onClose={() => setTocOpen(false)}
        toc={toc}
        bookmarks={bookBookmarks}
        currentPage={currentPage}
        totalPages={totalPages}
        unitLabel={isEpub ? 'chapter' : 'page'}
        onSelectPage={handleJumpToPage}
        onRemoveBookmark={(bmId) => void removeBookmark(bmId)}
      />

      {/* Reading Settings Sheet */}
      {isEpub ? (
        <EpubSettingsSheet
          visible={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          brightness={savedBrightness}
          onChangeBrightness={setSavedBrightness}
        />
      ) : (
        <ReaderSettingsSheet
          visible={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          brightness={savedBrightness}
          onChangeBrightness={setSavedBrightness}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  scrubberHitArea: {
    paddingVertical: 10,
  },
  scrubberTrack: {
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  scrubberFill: {
    height: '100%',
    borderRadius: 2,
  },
  bottomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  bottomActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  chromeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  passwordInput: {
    width: '100%',
    maxWidth: 280,
    height: 46,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  unlockBtn: {
    width: '100%',
    maxWidth: 280,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
