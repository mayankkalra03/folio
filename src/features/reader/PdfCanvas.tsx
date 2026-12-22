import React, { forwardRef, memo, useImperativeHandle, useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  NativeModules,
  Pressable,
  StyleSheet,
  Text,
  TurboModuleRegistry,
  View,
} from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { File } from 'expo-file-system';
import type { PdfProps, PdfRef, TableContent } from 'react-native-pdf';
import { useTheme } from '@/theme';
import { ReadingMode, TocItem } from '@/types';

export interface PdfCanvasHandle {
  setPage: (pageNumber: number) => void;
}

interface PdfCanvasProps {
  filePath: string;
  initialPage: number;
  readingMode: ReadingMode;
  fitPolicy: 0 | 1 | 2;
  password?: string;
  onLoadComplete: (numberOfPages: number, toc: TocItem[]) => void;
  onPageChanged: (page: number, numberOfPages: number) => void;
  onSingleTap: () => void;
  onError: (message: string, isPasswordError: boolean) => void;
}

function normalizeToc(items?: TableContent[]): TocItem[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  return items
    .filter((item) => item && typeof item.title === 'string')
    .map((item) => ({
      title: item.title.trim() || 'Untitled section',
      // react-native-pdf pageIdx is 0-based on Android and 1-based on some iOS versions;
      // clamp safely to >= 1
      page: Math.max(1, (item.pageIdx ?? 0) + 1),
      children: item.children?.length ? normalizeToc(item.children) : undefined,
    }));
}

let NativePdfComponent: React.ForwardRefExoticComponent<
  PdfProps & React.RefAttributes<PdfRef>
> | null = null;

const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const hasBlobUtilNative = Boolean(
  NativeModules?.ReactNativeBlobUtil ||
    (typeof TurboModuleRegistry?.get === 'function' &&
      TurboModuleRegistry.get('ReactNativeBlobUtil'))
);

if (!isExpoGo && hasBlobUtilNative) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    NativePdfComponent = require('react-native-pdf').default;
  } catch {
    NativePdfComponent = null;
  }
}

export const PdfCanvas = memo(
  forwardRef<PdfCanvasHandle, PdfCanvasProps>(function PdfCanvas(
    {
      filePath,
      initialPage,
      readingMode,
      fitPolicy,
      password,
      onLoadComplete,
      onPageChanged,
      onSingleTap,
      onError,
    },
    ref
  ) {
    const { colors, typography } = useTheme();
    const pdfRef = useRef<PdfRef>(null);
    const source = useMemo(() => ({ uri: filePath, cache: false }), [filePath]);

    useImperativeHandle(ref, () => ({
      setPage: (pageNumber: number) => {
        pdfRef.current?.setPage(pageNumber);
      },
    }));

    if (!NativePdfComponent) {
      return (
        <View style={[styles.fallback, { backgroundColor: colors.readerBackground }]}>
          <Text style={[typography.sectionTitle, { color: colors.text, textAlign: 'center' }]}>
            Previewing in Expo Go
          </Text>
          <Text
            style={[
              typography.body,
              {
                color: colors.textSecondary,
                textAlign: 'center',
                marginTop: 10,
                maxWidth: 300,
              },
            ]}
          >
            Inline native PDF rendering requires a development build. While testing in Expo Go, you
            can open this book in your device’s native PDF viewer.
          </Text>
          <Pressable
            onPress={() => {
              void new File(filePath).preview().catch(() => {});
            }}
            style={({ pressed }) => ({
              marginTop: 22,
              backgroundColor: colors.accent,
              paddingHorizontal: 22,
              paddingVertical: 12,
              borderRadius: 8,
              opacity: pressed ? 0.85 : 1,
            })}
            accessibilityRole="button"
            accessibilityLabel="Open in device PDF viewer"
          >
            <Text style={[typography.button, { color: '#FCFBF8' }]}>
              Open in device viewer
            </Text>
          </Pressable>
        </View>
      );
    }

    const Pdf = NativePdfComponent;

    return (
      <Pdf
        ref={pdfRef}
        source={source}
        page={initialPage}
        password={password}
        horizontal={readingMode === 'horizontal'}
        enablePaging={readingMode === 'horizontal'}
        fitPolicy={fitPolicy}
        minScale={1.0}
        maxScale={4.0}
        spacing={readingMode === 'vertical' ? 10 : 0}
        enableAntialiasing
        enableAnnotationRendering
        enableDoubleTapZoom
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        style={[styles.pdf, { backgroundColor: colors.readerBackground }]}
        renderActivityIndicator={() => (
          <ActivityIndicator size="small" color={colors.accent} />
        )}
        onLoadComplete={(numberOfPages, _path, _size, tableContents) => {
          onLoadComplete(numberOfPages, normalizeToc(tableContents));
        }}
        onPageChanged={(page, numberOfPages) => {
          onPageChanged(page, numberOfPages);
        }}
        onPageSingleTap={() => {
          onSingleTap();
        }}
        onError={(err) => {
          const msg = err?.message || 'Unable to open this PDF document.';
          const lower = msg.toLowerCase();
          const isPwd =
            lower.includes('password') ||
            lower.includes('encrypted') ||
            lower.includes('decrypt');
          onError(msg, isPwd);
        }}
      />
    );
  })
);

const styles = StyleSheet.create({
  pdf: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
});
