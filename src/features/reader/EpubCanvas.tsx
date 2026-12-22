import React, {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useMemo,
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
  setChapter: (chapterNumber: number, scrollRatio?: number, anchor?: string | null) => void;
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
    scrollRatio: number,
    chapterPage?: number,
    chapterTotalPages?: number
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

    const webViewRef = useRef<React.ComponentRef<typeof WebView>>(null);
    const loadedBookRef = useRef<LoadedEpub | null>(null);
    const chapterCacheRef = useRef<Map<string, string>>(new Map());
    const currentScrollRef = useRef<number>(initialScrollRatio);
    // Lock initial safe-area insets so toggling the StatusBar when tapping to reveal
    // the menu never changes insets and never reloads the WebView HTML.
    const lockedTopInsetRef = useRef<number>(Math.max(insets.top, 28) + 12);
    const lockedBottomInsetRef = useRef<number>(Math.max(insets.bottom, 16) + 12);

    const [activeChapter, setActiveChapter] = useState(initialChapter);
    const [pendingScrollRatio, setPendingScrollRatio] = useState(initialScrollRatio);
    const pendingAnchorRef = useRef<string | null>(null);
    const [renderedChapter, setRenderedChapter] = useState<number>(initialChapter);
    const [html, setHtml] = useState<string | null>(null);
    const [bookReady, setBookReady] = useState(false);

    useImperativeHandle(ref, () => ({
      setChapter: (chapterNumber: number, scrollRatio = 0, anchor = null) => {
        const total = loadedBookRef.current?.spine.length ?? 1;
        const clamped = Math.max(1, Math.min(total, chapterNumber));
        // If jumping to an anchor inside the already-loaded spine file, jump in-place instantly!
        if (clamped === activeChapter && anchor && webViewRef.current) {
          webViewRef.current.injectJavaScript(
            `window.__folioJumpAnchor && window.__folioJumpAnchor(${JSON.stringify(anchor)}); true;`
          );
          return;
        }
        currentScrollRef.current = scrollRatio;
        pendingAnchorRef.current = anchor ?? null;
        setPendingScrollRatio(scrollRatio);
        setActiveChapter(clamped);
        onPositionChanged(clamped, total, scrollRatio);
      },
    }));

    const onLoadCompleteRef = useRef(onLoadComplete);
    onLoadCompleteRef.current = onLoadComplete;
    const onErrorRef = useRef(onError);
    onErrorRef.current = onError;

    // Load EPUB archive strictly once per filePath
    useEffect(() => {
      let cancelled = false;
      async function load() {
        try {
          const loaded = await loadEpubBook(filePath);
          if (cancelled) return;
          loadedBookRef.current = loaded;
          setBookReady(true);
          onLoadCompleteRef.current(loaded.spine.length, loaded.toc, loaded.chapterTitles);
        } catch (err) {
          if (cancelled) return;
          onErrorRef.current(
            err instanceof Error ? err.message : 'Unable to open this EPUB book.'
          );
        }
      }
      void load();
      return () => {
        cancelled = true;
      };
    }, [filePath]);

    // Render active chapter (using pre-cached HTML when available) and prefetch neighbors
    useEffect(() => {
      if (!bookReady || !loadedBookRef.current) return;
      let cancelled = false;

      const styleKey = `${colors.background}|${colors.text}|${fontFamily}|${fontSize}|${lineHeight}`;
      const makeOptions = (scrollRatio: number, anchor?: string | null) => ({
        backgroundColor: colors.background,
        textColor: colors.text,
        mutedColor: colors.textMuted,
        accentColor: colors.accent,
        borderColor: colors.border,
        fontFamily,
        fontSize,
        lineHeight,
        initialScrollRatio: scrollRatio,
        initialAnchor: anchor ?? null,
        topInset: lockedTopInsetRef.current,
        bottomInset: lockedBottomInsetRef.current,
      });

      async function renderAndPrefetch() {
        const book = loadedBookRef.current;
        if (!book) return;

        const targetScroll = currentScrollRef.current || pendingScrollRatio;
        const anchorToUse = pendingAnchorRef.current;
        pendingAnchorRef.current = null;
        const anchorKey = anchorToUse ?? '';
        const cacheKey = `${activeChapter}|${targetScroll.toFixed(2)}|${anchorKey}|${styleKey}`;
        let rendered = chapterCacheRef.current.get(cacheKey);

        if (!rendered) {
          rendered = await renderEpubChapterHtml(
            book,
            activeChapter,
            makeOptions(targetScroll, anchorToUse)
          );
          if (!anchorToUse) {
            chapterCacheRef.current.set(cacheKey, rendered);
          }
        }

        if (cancelled) return;
        setRenderedChapter(activeChapter);
        setHtml(rendered);

        // Prefetch next chapter (at start: 0) and previous chapter (at end: 1) in background
        const neighbors: { ch: number; scroll: number }[] = [];
        if (activeChapter < book.spine.length) {
          neighbors.push({ ch: activeChapter + 1, scroll: 0 });
        }
        if (activeChapter > 1) {
          neighbors.push({ ch: activeChapter - 1, scroll: 1 });
        }

        for (const n of neighbors) {
          if (cancelled) break;
          const nKey = `${n.ch}|${n.scroll.toFixed(2)}||${styleKey}`;
          if (!chapterCacheRef.current.has(nKey)) {
            const nHtml = await renderEpubChapterHtml(book, n.ch, makeOptions(n.scroll));
            if (!cancelled) {
              if (chapterCacheRef.current.size > 12) {
                const oldest = chapterCacheRef.current.keys().next().value;
                if (oldest) chapterCacheRef.current.delete(oldest);
              }
              chapterCacheRef.current.set(nKey, nHtml);
            }
          }
        }
      }

      void renderAndPrefetch();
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
    ]);

    const handleMessage = (event: WebViewMessageEvent) => {
      try {
        const msg = JSON.parse(event.nativeEvent.data) as
          | { type: 'tap' }
          | { type: 'page'; page: number; totalPages: number; ratio: number }
          | { type: 'chapter'; chapter: number; scrollRatio?: number; anchor?: string };

        if (msg.type === 'tap') {
          onSingleTap();
        } else if (msg.type === 'page') {
          const total = loadedBookRef.current?.spine.length ?? 1;
          currentScrollRef.current = msg.ratio;
          onPositionChanged(activeChapter, total, msg.ratio, msg.page, msg.totalPages);
        } else if (msg.type === 'chapter') {
          const total = loadedBookRef.current?.spine.length ?? 1;
          const clamped = Math.max(1, Math.min(total, msg.chapter));
          const targetRatio = msg.scrollRatio ?? 0;
          currentScrollRef.current = targetRatio;
          pendingAnchorRef.current = msg.anchor ?? null;
          setPendingScrollRatio(targetRatio);
          setActiveChapter(clamped);
          onPositionChanged(clamped, total, targetRatio);
        }
      } catch {
        // Ignore malformed bridge messages
      }
    };

    const webViewSource = useMemo(
      () => (html ? { html } : null),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [html, renderedChapter]
    );

    if (!webViewSource) {
      return (
        <View style={[styles.loading, { backgroundColor: colors.background }]}>
          <ActivityIndicator size="small" color={colors.accent} />
        </View>
      );
    }

    return (
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={webViewSource}
        style={[styles.webview, { backgroundColor: colors.background }]}
        containerStyle={{ backgroundColor: colors.background }}
        scrollEnabled={false}
        bounces={false}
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
