import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  Folder,
  Lock,
  Pencil,
  Trash2,
} from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useLibraryStore } from '@/store/useLibraryStore';
import { BookCover } from '@/components/BookCover';
import { BottomSheet } from '@/components/BottomSheet';
import { EmptyState } from '@/components/EmptyState';
import { ReadingProgress } from '@/components/ReadingProgress';
import {
  formatDateShort,
  formatFileSize,
  formatRelativeTime,
} from '@/utils/format';

export default function BookDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, spacing, typography, radius, iconSize, iconStroke } = useTheme();

  const book = useLibraryStore((s) => s.books.find((b) => b.id === id));
  const allBookmarks = useLibraryStore((s) => s.bookmarks);
  const collections = useLibraryStore((s) => s.collections);
  const updateBookDetails = useLibraryStore((s) => s.updateBookDetails);
  const deleteBook = useLibraryStore((s) => s.deleteBook);
  const removeBookmark = useLibraryStore((s) => s.removeBookmark);
  const createCollection = useLibraryStore((s) => s.createCollection);

  const [collectionSheetOpen, setCollectionSheetOpen] = useState(false);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [newCollectionName, setNewCollectionName] = useState('');

  const bookBookmarks = useMemo(
    () => allBookmarks.filter((bm) => bm.bookId === id).sort((a, b) => a.page - b.page),
    [allBookmarks, id]
  );

  if (!book) {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor: colors.background, paddingTop: insets.top + 20 },
        ]}
      >
        <EmptyState
          title="Book not found"
          description="This book may have been removed from your library."
          actionLabel="Back to library"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const currentCollection = collections.find((c) => c.id === book.collectionId) ?? null;

  const openEdit = () => {
    setEditTitle(book.title);
    setEditAuthor(book.author ?? '');
    setEditSheetOpen(true);
  };

  const saveEdit = async () => {
    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) return;
    await updateBookDetails(book.id, {
      title: trimmedTitle,
      author: editAuthor.trim() || null,
    });
    setEditSheetOpen(false);
  };

  const handleCreateAndAssignCollection = async () => {
    const trimmed = newCollectionName.trim();
    if (!trimmed) return;
    const created = await createCollection(trimmed);
    await updateBookDetails(book.id, { collectionId: created.id });
    setNewCollectionName('');
    setCollectionSheetOpen(false);
  };

  const handleDelete = () => {
    Alert.alert(
      'Remove from Folio',
      `“${book.title}” and its bookmarks will be removed from your library.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await deleteBook(book.id);
            router.back();
          },
        },
      ]
    );
  };

  const metaItems: string[] = [];
  metaItems.push(book.format.toUpperCase());
  if (book.pageCount > 0) {
    metaItems.push(
      book.format === 'epub'
        ? `${book.pageCount} ${book.pageCount === 1 ? 'chapter' : 'chapters'}`
        : `${book.pageCount} pages`
    );
  }
  if (book.fileSize > 0) metaItems.push(formatFileSize(book.fileSize));
  if (book.lastOpenedAt) metaItems.push(`Last read ${formatRelativeTime(book.lastOpenedAt).toLowerCase()}`);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top Navigation */}
      <View
        style={[
          styles.topBar,
          {
            paddingTop: insets.top + 8,
            paddingHorizontal: spacing.screenHorizontal,
          },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={({ pressed }) => [styles.navBtn, { opacity: pressed ? 0.55 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={iconSize.xl} color={colors.text} strokeWidth={iconStroke} />
        </Pressable>

        <View style={styles.topRight}>
          <Pressable
            onPress={openEdit}
            hitSlop={12}
            style={({ pressed }) => [styles.navBtn, { opacity: pressed ? 0.55 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Edit book details"
          >
            <Pencil size={iconSize.md} color={colors.textSecondary} strokeWidth={iconStroke} />
          </Pressable>
          <Pressable
            onPress={handleDelete}
            hitSlop={12}
            style={({ pressed }) => [styles.navBtn, { opacity: pressed ? 0.55 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Delete book"
          >
            <Trash2 size={iconSize.md} color={colors.destructive} strokeWidth={iconStroke} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: spacing.screenHorizontal,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 24) + 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Cover & Editorial Title */}
        <View style={styles.hero}>
          <BookCover
            title={book.title}
            author={book.author}
            thumbnailPath={book.thumbnailPath}
            isPasswordProtected={book.isPasswordProtected}
            width={176}
          />

          <Text
            style={[
              typography.bookTitleLarge,
              styles.bookTitle,
              { color: colors.text },
            ]}
          >
            {book.title}
          </Text>

          {book.author ? (
            <Text style={[typography.body, styles.author, { color: colors.textSecondary }]}>
              {book.author}
            </Text>
          ) : null}

          {book.isPasswordProtected ? (
            <View style={styles.lockRow}>
              <Lock size={13} color={colors.textMuted} strokeWidth={iconStroke} />
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                Password protected
              </Text>
            </View>
          ) : null}

          {metaItems.length > 0 ? (
            <Text style={[typography.metadata, styles.metaLine, { color: colors.textMuted }]}>
              {metaItems.join(' · ')}
            </Text>
          ) : null}

          {/* Primary Read CTA */}
          <Pressable
            onPress={() => router.push(`/reader/${book.id}`)}
            style={({ pressed }) => [
              styles.readButton,
              {
                backgroundColor: colors.accent,
                borderRadius: radius.button,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={book.lastOpenedAt ? 'Continue reading' : 'Start reading'}
          >
            <Text style={[typography.button, { color: '#FCFBF8' }]}>
              {book.lastOpenedAt ? 'Continue reading' : 'Read'}
            </Text>
          </Pressable>
        </View>

        {/* Reading Progress */}
        {book.pageCount > 0 || book.progress > 0 ? (
          <View
            style={[
              styles.sectionBlock,
              { borderTopColor: colors.border },
            ]}
          >
            <Text style={[typography.label, { color: colors.textMuted, marginBottom: 12 }]}>
              Reading progress
            </Text>
            <ReadingProgress
              progress={book.progress}
              currentPage={book.currentPage}
              pageCount={book.pageCount}
              unitLabel={book.format === 'epub' ? 'Chapter' : 'Page'}
              showLabel
            />
          </View>
        ) : null}

        {/* Collection & File Info */}
        <View style={[styles.sectionBlock, { borderTopColor: colors.border }]}>
          <Pressable
            onPress={() => setCollectionSheetOpen(true)}
            style={({ pressed }) => [styles.infoRow, { opacity: pressed ? 0.65 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Assign collection"
          >
            <View style={styles.infoRowLeft}>
              <Folder size={iconSize.md} color={colors.textSecondary} strokeWidth={iconStroke} />
              <Text style={[typography.body, { color: colors.text }]}>Collection</Text>
            </View>
            <Text style={[typography.metadataMedium, { color: colors.accent }]}>
              {currentCollection ? currentCollection.name : 'Add to collection'}
            </Text>
          </Pressable>

          {book.fileName && !/^\d+$/.test(book.fileName.trim()) ? (
            <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
              <Text style={[typography.metadata, { color: colors.textMuted }]}>Original file</Text>
              <Text
                numberOfLines={1}
                style={[typography.metadata, styles.detailValue, { color: colors.textSecondary }]}
              >
                {book.fileName}
              </Text>
            </View>
          ) : null}

          <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
            <Text style={[typography.metadata, { color: colors.textMuted }]}>Added</Text>
            <Text style={[typography.metadata, { color: colors.textSecondary }]}>
              {formatDateShort(book.addedAt)}
            </Text>
          </View>
        </View>

        {/* Bookmarks */}
        <View style={[styles.sectionBlock, { borderTopColor: colors.border }]}>
          <Text style={[typography.label, { color: colors.textMuted, marginBottom: 12 }]}>
            Bookmarks ({bookBookmarks.length})
          </Text>

          {bookBookmarks.length === 0 ? (
            <Text style={[typography.metadata, { color: colors.textMuted }]}>
              No bookmarks yet. Mark any page while reading to return to it here.
            </Text>
          ) : (
            bookBookmarks.map((bm, idx) => (
              <View
                key={bm.id}
                style={[
                  styles.bookmarkRow,
                  idx < bookBookmarks.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  },
                ]}
              >
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/reader/[id]',
                      params: {
                        id: book.id,
                        page: String(bm.page),
                        ...(bm.location ? { location: bm.location } : {}),
                      },
                    })
                  }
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
                      {bm.label || `${book.format === 'epub' ? 'Chapter' : 'Page'} ${bm.page}`}
                    </Text>
                    <Text style={[typography.caption, { color: colors.textMuted }]}>
                      {book.format === 'epub' ? 'Chapter' : 'Page'} {bm.page} · Saved {formatDateShort(bm.createdAt)}
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => void removeBookmark(bm.id)}
                  hitSlop={10}
                  style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, padding: 6 })}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove bookmark on page ${bm.page}`}
                >
                  <Trash2 size={15} color={colors.textMuted} strokeWidth={iconStroke} />
                </Pressable>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Collection Picker Sheet */}
      <BottomSheet
        visible={collectionSheetOpen}
        onClose={() => setCollectionSheetOpen(false)}
        title="Collection"
      >
        <Pressable
          onPress={async () => {
            await updateBookDetails(book.id, { collectionId: null });
            setCollectionSheetOpen(false);
          }}
          style={[styles.sheetRow, { borderBottomColor: colors.border }]}
        >
          <Text
            style={[
              typography.body,
              { color: book.collectionId === null ? colors.accent : colors.text },
            ]}
          >
            None
          </Text>
        </Pressable>

        {collections.map((col) => (
          <Pressable
            key={col.id}
            onPress={async () => {
              await updateBookDetails(book.id, { collectionId: col.id });
              setCollectionSheetOpen(false);
            }}
            style={[styles.sheetRow, { borderBottomColor: colors.border }]}
          >
            <Text
              style={[
                typography.body,
                { color: book.collectionId === col.id ? colors.accent : colors.text },
              ]}
            >
              {col.name}
            </Text>
          </Pressable>
        ))}

        <View style={{ marginTop: 16 }}>
          <Text style={[typography.label, { color: colors.textMuted, marginBottom: 8 }]}>
            Or create new
          </Text>
          <View style={styles.inlineCreate}>
            <TextInput
              value={newCollectionName}
              onChangeText={setNewCollectionName}
              placeholder="Collection name"
              placeholderTextColor={colors.textMuted}
              style={[
                typography.body,
                styles.inlineInput,
                {
                  color: colors.text,
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  borderRadius: radius.input,
                },
              ]}
            />
            <Pressable
              onPress={() => void handleCreateAndAssignCollection()}
              disabled={!newCollectionName.trim()}
              style={[
                styles.inlineAddBtn,
                {
                  backgroundColor: colors.accent,
                  borderRadius: radius.button,
                  opacity: newCollectionName.trim() ? 1 : 0.45,
                },
              ]}
            >
              <Text style={[typography.button, { color: '#FCFBF8' }]}>Add</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>

      {/* Edit Metadata Sheet */}
      <BottomSheet
        visible={editSheetOpen}
        onClose={() => setEditSheetOpen(false)}
        title="Edit details"
      >
        <Text style={[typography.label, { color: colors.textMuted, marginBottom: 6 }]}>Title</Text>
        <TextInput
          value={editTitle}
          onChangeText={setEditTitle}
          placeholder="Book title"
          placeholderTextColor={colors.textMuted}
          style={[
            typography.body,
            styles.modalInput,
            {
              color: colors.text,
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderRadius: radius.input,
            },
          ]}
        />

        <Text style={[typography.label, { color: colors.textMuted, marginBottom: 6 }]}>
          Author (optional)
        </Text>
        <TextInput
          value={editAuthor}
          onChangeText={setEditAuthor}
          placeholder="Leave blank if unknown"
          placeholderTextColor={colors.textMuted}
          style={[
            typography.body,
            styles.modalInput,
            {
              color: colors.text,
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderRadius: radius.input,
            },
          ]}
        />

        <Pressable
          onPress={() => void saveEdit()}
          disabled={!editTitle.trim()}
          style={[
            styles.saveBtn,
            {
              backgroundColor: colors.accent,
              borderRadius: radius.button,
              opacity: editTitle.trim() ? 1 : 0.45,
            },
          ]}
        >
          <Text style={[typography.button, { color: '#FCFBF8' }]}>Save changes</Text>
        </Pressable>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  navBtn: {
    padding: 6,
  },
  hero: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 28,
  },
  bookTitle: {
    textAlign: 'center',
    marginTop: 22,
    paddingHorizontal: 12,
  },
  author: {
    textAlign: 'center',
    marginTop: 6,
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
  },
  metaLine: {
    textAlign: 'center',
    marginTop: 8,
  },
  readButton: {
    marginTop: 22,
    minWidth: 200,
    height: 46,
    paddingHorizontal: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBlock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 22,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
  },
  infoRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  detailValue: {
    flex: 1,
    textAlign: 'right',
  },
  bookmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    gap: 12,
  },
  bookmarkMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sheetRow: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  inlineCreate: {
    flexDirection: 'row',
    gap: 10,
  },
  inlineInput: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    height: 44,
  },
  inlineAddBtn: {
    paddingHorizontal: 18,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalInput: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
  },
  saveBtn: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
});
