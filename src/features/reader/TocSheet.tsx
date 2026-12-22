import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Bookmark as BookmarkIcon, Trash2 } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { Bookmark, TocItem } from '@/types';
import { BottomSheet } from '@/components/BottomSheet';
import { formatDateShort } from '@/utils/format';

interface TocSheetProps {
  visible: boolean;
  onClose: () => void;
  toc: TocItem[];
  bookmarks: Bookmark[];
  currentPage: number;
  totalPages: number;
  unitLabel?: 'page' | 'chapter';
  onSelectPage: (page: number, location?: string | null, anchor?: string | null) => void;
  onRemoveBookmark: (bookmarkId: string) => void;
}

export function TocSheet({
  visible,
  onClose,
  toc,
  bookmarks,
  currentPage,
  totalPages,
  unitLabel = 'page',
  onSelectPage,
  onRemoveBookmark,
}: TocSheetProps) {
  const { colors, typography, radius, iconSize, iconStroke } = useTheme();
  const [activeTab, setActiveTab] = useState<'toc' | 'bookmarks'>(
    toc.length > 0 ? 'toc' : 'bookmarks'
  );
  const [pageInput, setPageInput] = useState('');

  const handleJumpInput = () => {
    const parsed = parseInt(pageInput.trim(), 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && (totalPages === 0 || parsed <= totalPages)) {
      onSelectPage(parsed);
      setPageInput('');
      onClose();
    }
  };

  const renderTocItems = (items: TocItem[], depth = 0): React.ReactNode => {
    return items.map((item, idx) => {
      const isCurrent = item.page === currentPage;
      return (
        <View key={`${depth}-${idx}-${item.title}`}>
          <Pressable
            onPress={() => {
              onSelectPage(item.page, null, item.anchor ?? null);
              onClose();
            }}
            style={({ pressed }) => [
              styles.tocRow,
              {
                paddingLeft: depth * 16,
                borderBottomColor: colors.border,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            <Text
              numberOfLines={2}
              style={[
                depth === 0 ? typography.body : typography.metadata,
                styles.tocTitle,
                { color: isCurrent ? colors.accent : colors.text },
              ]}
            >
              {item.title}
            </Text>
            {unitLabel === 'page' ? (
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                {item.page}
              </Text>
            ) : null}
          </Pressable>
          {item.children?.length ? renderTocItems(item.children, depth + 1) : null}
        </View>
      );
    });
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Contents & Bookmarks">
      {/* Direct page jump (PDF only — EPUB uses Contents) */}
      {unitLabel === 'page' ? (
        <View style={styles.jumpRow}>
          <TextInput
            value={pageInput}
            onChangeText={setPageInput}
            placeholder={totalPages > 0 ? `Go to page (1–${totalPages})` : 'Go to page'}
            placeholderTextColor={colors.textMuted}
            keyboardType="number-pad"
            returnKeyType="go"
            onSubmitEditing={handleJumpInput}
            style={[
              typography.body,
              styles.jumpInput,
              {
                color: colors.text,
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderRadius: radius.input,
              },
            ]}
          />
          <Pressable
            onPress={handleJumpInput}
            disabled={!pageInput.trim()}
            style={[
              styles.jumpBtn,
              {
                backgroundColor: colors.accent,
                borderRadius: radius.button,
                opacity: pageInput.trim() ? 1 : 0.45,
              },
            ]}
          >
            <Text style={[typography.button, { color: '#FCFBF8' }]}>Go</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Segmented switcher */}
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
        <Pressable
          onPress={() => setActiveTab('toc')}
          style={[
            styles.segment,
            activeTab === 'toc' && {
              backgroundColor: colors.surface,
              borderRadius: radius.button - 2,
            },
          ]}
        >
          <Text
            style={[
              typography.metadataMedium,
              { color: activeTab === 'toc' ? colors.text : colors.textSecondary },
            ]}
          >
            Contents
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('bookmarks')}
          style={[
            styles.segment,
            activeTab === 'bookmarks' && {
              backgroundColor: colors.surface,
              borderRadius: radius.button - 2,
            },
          ]}
        >
          <Text
            style={[
              typography.metadataMedium,
              { color: activeTab === 'bookmarks' ? colors.text : colors.textSecondary },
            ]}
          >
            Bookmarks ({bookmarks.length})
          </Text>
        </Pressable>
      </View>

      {/* Tab Body */}
      <View style={{ marginTop: 12 }}>
        {activeTab === 'toc' ? (
          toc.length === 0 ? (
            <Text style={[typography.metadata, styles.emptyText, { color: colors.textMuted }]}>
              This book has no table of contents.
            </Text>
          ) : (
            renderTocItems(toc)
          )
        ) : bookmarks.length === 0 ? (
          <Text style={[typography.metadata, styles.emptyText, { color: colors.textMuted }]}>
            No bookmarks yet. Tap the bookmark ribbon while reading to mark your place.
          </Text>
        ) : (
          bookmarks.map((bm) => (
            <View
              key={bm.id}
              style={[styles.bookmarkRow, { borderBottomColor: colors.border }]}
            >
              <Pressable
                onPress={() => {
                  onSelectPage(bm.page, bm.location);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.bookmarkMain,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <BookmarkIcon
                  size={iconSize.sm}
                  color={colors.accent}
                  fill={colors.accent}
                  strokeWidth={iconStroke}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[typography.bodyMedium, { color: colors.text }]}>
                    {bm.label || `${unitLabel === 'chapter' ? 'Chapter' : 'Page'} ${bm.page}`}
                  </Text>
                  <Text style={[typography.caption, { color: colors.textMuted }]}>
                    {unitLabel === 'chapter' ? 'Chapter' : 'Page'} {bm.page} · {formatDateShort(bm.createdAt)}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => onRemoveBookmark(bm.id)}
                hitSlop={10}
                style={{ padding: 6 }}
              >
                <Trash2 size={15} color={colors.textMuted} strokeWidth={iconStroke} />
              </Pressable>
            </View>
          ))
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  jumpRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  jumpInput: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    height: 42,
  },
  jumpBtn: {
    paddingHorizontal: 18,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
  },
  emptyText: {
    textAlign: 'center',
    paddingVertical: 28,
  },
  tocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tocTitle: {
    flex: 1,
  },
  bookmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  bookmarkMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
