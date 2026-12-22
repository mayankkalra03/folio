import React, {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { EpubFontFamily, TocItem } from '@/types';
import {
  LoadedEpub,
  loadEpubBook,
  renderEpubChapterHtml,
} from '@/services/epubService';

export interface EpubCanvasHandle {
  setChapter: (chapterNumber: number, scrollRatio?: number) => void;
}

interface EpubCanvasProps {
  filePath: string;
  initialChapter: number;
  initialScrollRatio: number;
  fontFamily: EpubFontFamily;
  fontSize: number;
  lineHeight: number;
  onLoadComplete: (
    totalChapters: number,
    toc: TocItem[],
    chapterTitles: Record<number, string>
  ) => void;
  onPositionChanged: (
    chapter: number,
    totalChapters: number,
    scrollRatio: number
  ) => void;
  onSingleTap: () => void;
  onError: (message: string) => void;
}

export const EpubCanvas = memo(
  forwardRef<EpubCanvasHandle, EpubCanvasProps>(function EpubCanvas(
    {
      filePath,
      initialChapter,
      initialScrollRatio,
      fontFamily,
      fontSize,
      lineHeight,
      onLoadComplete,
      onPositionChanged,
      onSingleTap,
      onError,
    },
    ref
  ) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();

    const loadedBookRef = useRef<LoadedEpub | null>(null);
    const currentScrollRef = useRef<number>(initialScrollRatio);

    const [activeChapter, setActiveChapter] = useState(initialChapter);
    const [pendingScrollRatio, setPendingScrollRatio] = useState(initialScrollRatio);
    const [html, setHtml] = useState<string | null>(null);
    const [bookReady, setBookReady] = useState(false);

    useImperativeHandle(ref, () => ({
      setChapter: (chapterNumber: number, scrollRatio = 0) => {
        const total = loadedBookRef.current?.spine.length ?? 1;
        const clamped = Math.max(1, Math.min(total, chapterNumber));
        currentScrollRef.current = scrollRatio;
        setPendingScrollRatio(scrollRatio);
        setActiveChapter(clamped);
        onPositionChanged(clamped, total, scrollRatio);
      },
    }));

    // Load EPUB archive once
    useEffect(() => {
      let cancelled = false;
      async function load() {
        try {
          const loaded = await loadEpubBook(filePath);
          if (cancelled) return;
          loadedBookRef.current = loaded;
          setBookReady(true);
          onLoadComplete(loaded.spine.length, loaded.toc, loaded.chapterTitles);
        } catch (err) {
          if (cancelled) return;
          onError(
            err instanceof Error ? err.message : 'Unable to open this EPUB book.'
          );
        }
      }
      void load();
      return () => {
        cancelled = true;
      };
    }, [filePath, onLoadComplete, onError]);

    // Render active chapter whenever chapter or typography/theme changes
    useEffect(() => {
      if (!bookReady || !loadedBookRef.current) return;
      let cancelled = false;

      async function renderChapter() {
        const book = loadedBookRef.current;
        if (!book) return;
        const rendered = await renderEpubChapterHtml(book, activeChapter, {
          backgroundColor: colors.background,
          textColor: colors.text,
          mutedColor: colors.textMuted,
          accentColor: colors.accent,
          borderColor: colors.border,
          fontFamily,
          fontSize,
          lineHeight,
          initialScrollRatio: currentScrollRef.current || pendingScrollRatio,
          topInset: insets.top + 44,
          bottomInset: insets.bottom + 72,
        });
        if (!cancelled) {
          setHtml(rendered);
        }
      }

      void renderChapter();
      return () => {
        cancelled = true;
      };
    }, [
      bookReady,
      activeChapter,
      pendingScrollRatio,
      colors.background,
      colors.text,
      colors.textMuted,
      colors.accent,
      colors.border,
      fontFamily,
      fontSize,
      lineHeight,
      insets.top,
      insets.bottom,
    ]);

    const handleMessage = (event: WebViewMessageEvent) => {
      try {
        const msg = JSON.parse(event.nativeEvent.data) as
          | { type: 'tap' }
          | { type: 'scroll'; ratio: number }
          | { type: 'chapter'; chapter: number };

        if (msg.type === 'tap') {
          onSingleTap();
        } else if (msg.type === 'scroll') {
          const total = loadedBookRef.current?.spine.length ?? 1;
          currentScrollRef.current = msg.ratio;
          onPositionChanged(activeChapter, total, msg.ratio);
        } else if (msg.type === 'chapter') {
          const total = loadedBookRef.current?.spine.length ?? 1;
          const clamped = Math.max(1, Math.min(total, msg.chapter));
          currentScrollRef.current = 0;
          setPendingScrollRatio(0);
          setActiveChapter(clamped);
          onPositionChanged(clamped, total, 0);
        }
      } catch {
        // Ignore malformed bridge messages
      }
    };

    if (!html) {
      return (
        <View style={[styles.loading, { backgroundColor: colors.background }]}>
          <ActivityIndicator size="small" color={colors.accent} />
        </View>
      );
    }

    return (
      <WebView
        key={`${activeChapter}`}
        originWhitelist={['*']}
        source={{ html }}
        style={[styles.webview, { backgroundColor: colors.background }]}
        containerStyle={{ backgroundColor: colors.background }}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess={false}
        onMessage={handleMessage}
        setBuiltInZoomControls={false}
        overScrollMode="never"
      />
    );
  })
);

const styles = StyleSheet.create({
  webview: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
