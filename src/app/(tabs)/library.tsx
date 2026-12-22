import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
  ArrowUpDown,
  BookOpen,
  Check,
  FolderPlus,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useLibraryStore } from '@/store/useLibraryStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { usePdfImport } from '@/hooks/usePdfImport';
import { Book, LibrarySortBy } from '@/types';
import { BookGrid } from '@/components/BookGrid';
import { BookListItem } from '@/components/BookListItem';
import { BottomSheet } from '@/components/BottomSheet';
import { EmptyState } from '@/components/EmptyState';

const SORT_OPTIONS: { value: LibrarySortBy; label: string }[] = [
  { value: 'recent_opened', label: 'Recently opened' },
  { value: 'recent_added', label: 'Recently added' },
  { value: 'title', label: 'Title (A–Z)' },
];

export default function LibraryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ focusSearch?: string }>();
  const insets = useSafeAreaInsets();
  const searchInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const { colors, spacing, typography, radius, iconSize, iconStroke } = useTheme();
  const books = useLibraryStore((s) => s.books);
  const collections = useLibraryStore((s) => s.collections);
  const isLoading = useLibraryStore((s) => s.isLoading);
  const error = useLibraryStore((s) => s.error);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const deleteBook = useLibraryStore((s) => s.deleteBook);
  const updateBookDetails = useLibraryStore((s) => s.updateBookDetails);
  const createCollection = useLibraryStore((s) => s.createCollection);

  const viewMode = usePreferencesStore((s) => s.libraryViewMode);
  const sortBy = usePreferencesStore((s) => s.librarySortBy);
  const setViewMode = usePreferencesStore((s) => s.setLibraryViewMode);
  const setSortBy = usePreferencesStore((s) => s.setLibrarySortBy);

  const { handleImport, isImporting } = usePdfImport();

  const [query, setQuery] = useState('');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [newCollectionSheetOpen, setNewCollectionSheetOpen] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [actionBook, setActionBook] = useState<Book | null>(null);

  useEffect(() => {
    if (params.focusSearch === '1') {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 160);
      return () => clearTimeout(timer);
    }
  }, [params.focusSearch]);

  const filteredBooks = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const list = books.filter((book) => {
      if (selectedCollectionId && book.collectionId !== selectedCollectionId) {
        return false;
      }
      if (!trimmed) return true;
      return (
        book.title.toLowerCase().includes(trimmed) ||
        book.fileName.toLowerCase().includes(trimmed) ||
        (book.author ? book.author.toLowerCase().includes(trimmed) : false)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title);
      }
      if (sortBy === 'recent_added') {
        return b.addedAt - a.addedAt;
      }
      const aTime = a.lastOpenedAt ?? a.addedAt;
      const bTime = b.lastOpenedAt ?? b.addedAt;
      return bTime - aTime;
    });
  }, [books, query, selectedCollectionId, sortBy]);

  const handleCreateCollection = async () => {
    const trimmed = newCollectionName.trim();
    if (!trimmed) return;
    const created = await createCollection(trimmed);
    setNewCollectionName('');
    setNewCollectionSheetOpen(false);
    setSelectedCollectionId(created.id);
  };

  const confirmDelete = (book: Book) => {
    setActionBook(null);
    Alert.alert(
      'Remove from library',
      `Remove "${book.title}" and delete its stored copy from Folio?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => void deleteBook(book.id),
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingBottom: 40,
          paddingHorizontal: spacing.screenHorizontal,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View>
            <Text style={[typography.editorialLarge, { color: colors.text }]}>Library</Text>
            <Text style={[typography.metadata, { color: colors.textSecondary, marginTop: 2 }]}>
              {books.length === 1 ? '1 book' : `${books.length} books`}
            </Text>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.65 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Switch to ${viewMode === 'grid' ? 'list' : 'grid'} view`}
            >
              {viewMode === 'grid' ? (
                <List size={iconSize.md} color={colors.text} strokeWidth={iconStroke} />
              ) : (
                <LayoutGrid size={iconSize.md} color={colors.text} strokeWidth={iconStroke} />
              )}
            </Pressable>

            <Pressable
              onPress={() => setSortSheetOpen(true)}
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.65 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Sort books"
            >
              <ArrowUpDown size={iconSize.md} color={colors.text} strokeWidth={iconStroke} />
            </Pressable>

            <Pressable
              onPress={() => void handleImport()}
              disabled={isImporting}
              style={({ pressed }) => [
                styles.importBtn,
                {
                  backgroundColor: colors.accent,
                  borderRadius: radius.button,
                  opacity: pressed || isImporting ? 0.75 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Import PDF"
            >
              {isImporting ? (
                <ActivityIndicator size="small" color="#FCFBF8" />
              ) : (
                <>
                  <Plus size={16} color="#FCFBF8" strokeWidth={2} />
                  <Text style={[typography.button, { color: '#FCFBF8' }]}>Import</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>

        {/* Search Input */}
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radius.input,
            },
          ]}
        >
          <Search size={iconSize.sm} color={colors.textMuted} strokeWidth={iconStroke} />
          <TextInput
            ref={searchInputRef}
            value={query}
            onChangeText={setQuery}
            placeholder="Search by title or filename"
            placeholderTextColor={colors.textMuted}
            style={[typography.body, styles.searchInput, { color: colors.text }]}
            returnKeyType="search"
            autoCorrect={false}
            clearButtonMode="never"
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <X size={iconSize.sm} color={colors.textMuted} strokeWidth={iconStroke} />
            </Pressable>
          ) : null}
        </View>

        {/* Collections Filter Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.collectionStrip}
          style={{ marginHorizontal: -spacing.screenHorizontal }}
        >
          <Pressable
            onPress={() => setSelectedCollectionId(null)}
            style={[
              styles.chip,
              {
                backgroundColor:
                  selectedCollectionId === null ? colors.accentSubtle : 'transparent',
                borderColor:
                  selectedCollectionId === null ? colors.accent : colors.border,
              },
            ]}
          >
            <Text
              style={[
                typography.metadataMedium,
                {
                  color: selectedCollectionId === null ? colors.accent : colors.textSecondary,
                },
              ]}
            >
              All
            </Text>
          </Pressable>

          {collections.map((col) => {
            const active = selectedCollectionId === col.id;
            return (
              <Pressable
                key={col.id}
                onPress={() => setSelectedCollectionId(active ? null : col.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.accentSubtle : 'transparent',
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.metadataMedium,
                    { color: active ? colors.accent : colors.textSecondary },
                  ]}
                >
                  {col.name}
                </Text>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => setNewCollectionSheetOpen(true)}
            style={[styles.chip, { borderColor: colors.border, borderStyle: 'dashed' }]}
            accessibilityRole="button"
            accessibilityLabel="Create collection"
          >
            <FolderPlus size={14} color={colors.textMuted} strokeWidth={iconStroke} />
            <Text style={[typography.metadata, { color: colors.textMuted, marginLeft: 5 }]}>
              Collection
            </Text>
          </Pressable>
        </ScrollView>

        {/* Content States */}
        <View style={{ marginTop: 22 }}>
          {isLoading ? (
            <View style={styles.centerBlock}>
              <ActivityIndicator size="small" color={colors.accent} />
            </View>
          ) : error ? (
            <EmptyState
              title="Could not load library"
              description={error}
              actionLabel="Try again"
              onAction={() => void loadLibrary()}
            />
          ) : books.length === 0 ? (
            <EmptyState
              title="Your shelf is quiet"
              description="Import PDF books from your device to build a personal library you own."
              actionLabel="Import PDF"
              onAction={() => void handleImport()}
            />
          ) : filteredBooks.length === 0 ? (
            <EmptyState
              title="No matching books"
              description={
                query.trim()
                  ? `No books matched "${query.trim()}".`
                  : 'This collection does not have any books yet.'
              }
              actionLabel="Clear filters"
              onAction={() => {
                setQuery('');
                setSelectedCollectionId(null);
              }}
            />
          ) : viewMode === 'grid' ? (
            <BookGrid
              books={filteredBooks}
              onPressBook={(b) => router.push(`/book/${b.id}`)}
              onLongPressBook={(b) => setActionBook(b)}
            />
          ) : (
            <View>
              {filteredBooks.map((book, idx) => (
                <BookListItem
                  key={book.id}
                  book={book}
                  onPress={(b) => router.push(`/book/${b.id}`)}
                  onLongPress={(b) => setActionBook(b)}
                  showDivider={idx < filteredBooks.length - 1}
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Sort Sheet */}
      <BottomSheet
        visible={sortSheetOpen}
        onClose={() => setSortSheetOpen(false)}
        title="Sort library"
      >
        {SORT_OPTIONS.map((option) => {
          const selected = sortBy === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => {
                setSortBy(option.value);
                setSortSheetOpen(false);
              }}
              style={({ pressed }) => [
                styles.sheetRow,
                {
                  borderBottomColor: colors.border,
                  opacity: pressed ? 0.65 : 1,
                },
              ]}
            >
              <Text
                style={[
                  typography.body,
                  { color: selected ? colors.accent : colors.text },
                ]}
              >
                {option.label}
              </Text>
              {selected ? (
                <Check size={iconSize.md} color={colors.accent} strokeWidth={2} />
              ) : null}
            </Pressable>
          );
        })}
      </BottomSheet>

      {/* New Collection Sheet */}
      <BottomSheet
        visible={newCollectionSheetOpen}
        onClose={() => setNewCollectionSheetOpen(false)}
        title="New collection"
      >
        <TextInput
          value={newCollectionName}
          onChangeText={setNewCollectionName}
          placeholder="e.g. Essays, Fiction, Reference"
          placeholderTextColor={colors.textMuted}
          autoFocus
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
          onSubmitEditing={() => void handleCreateCollection()}
        />
        <Pressable
          onPress={() => void handleCreateCollection()}
          disabled={!newCollectionName.trim()}
          style={({ pressed }) => [
            styles.modalPrimaryBtn,
            {
              backgroundColor: colors.accent,
              borderRadius: radius.button,
              opacity: !newCollectionName.trim() ? 0.45 : pressed ? 0.8 : 1,
            },
          ]}
        >
          <Text style={[typography.button, { color: '#FCFBF8' }]}>Create collection</Text>
        </Pressable>
      </BottomSheet>

      {/* Quick Actions Sheet on Long Press */}
      <BottomSheet
        visible={Boolean(actionBook)}
        onClose={() => setActionBook(null)}
        title={actionBook?.title}
      >
        {actionBook ? (
          <View>
            <Pressable
              onPress={() => {
                const id = actionBook.id;
                setActionBook(null);
                router.push(`/reader/${id}`);
              }}
              style={[styles.sheetRow, { borderBottomColor: colors.border }]}
            >
              <View style={styles.sheetRowLeft}>
                <BookOpen size={iconSize.md} color={colors.text} strokeWidth={iconStroke} />
                <Text style={[typography.body, { color: colors.text }]}>Read now</Text>
              </View>
            </Pressable>

            {collections.length > 0 ? (
              <View style={{ paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
                <Text style={[typography.label, { color: colors.textMuted, marginBottom: 10 }]}>
                  Collection
                </Text>
                <View style={styles.collectionPillsWrap}>
                  <Pressable
                    onPress={() => {
                      void updateBookDetails(actionBook.id, { collectionId: null });
                      setActionBook(null);
                    }}
                    style={[
                      styles.chip,
                      {
                        borderColor: actionBook.collectionId === null ? colors.accent : colors.border,
                        backgroundColor:
                          actionBook.collectionId === null ? colors.accentSubtle : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typography.metadata,
                        {
                          color:
                            actionBook.collectionId === null
                              ? colors.accent
                              : colors.textSecondary,
                        },
                      ]}
                    >
                      None
                    </Text>
                  </Pressable>
                  {collections.map((c) => {
                    const active = actionBook.collectionId === c.id;
                    return (
                      <Pressable
                        key={c.id}
                        onPress={() => {
                          void updateBookDetails(actionBook.id, { collectionId: c.id });
                          setActionBook(null);
                        }}
                        style={[
                          styles.chip,
                          {
                            borderColor: active ? colors.accent : colors.border,
                            backgroundColor: active ? colors.accentSubtle : 'transparent',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            typography.metadata,
                            { color: active ? colors.accent : colors.textSecondary },
                          ]}
                        >
                          {c.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <Pressable
              onPress={() => confirmDelete(actionBook)}
              style={styles.sheetRowLast}
            >
              <View style={styles.sheetRowLeft}>
                <Trash2 size={iconSize.md} color={colors.destructive} strokeWidth={iconStroke} />
                <Text style={[typography.body, { color: colors.destructive }]}>
                  Remove from library
                </Text>
              </View>
            </Pressable>
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    height: 38,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    height: 44,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 18,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
  },
  collectionStrip: {
    paddingHorizontal: 22,
    paddingTop: 14,
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  centerBlock: {
    paddingVertical: 64,
    alignItems: 'center',
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetRowLast: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
  },
  sheetRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalInput: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  modalPrimaryBtn: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectionPillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});
