import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUpDown, Check, Plus, Search } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useLibraryStore } from '@/store/useLibraryStore';
import { usePdfImport } from '@/hooks/usePdfImport';
import { BookCover } from '@/components/BookCover';
import { BookGrid } from '@/components/BookGrid';
import { BottomSheet } from '@/components/BottomSheet';
import { EmptyState } from '@/components/EmptyState';
import { ReadingProgress } from '@/components/ReadingProgress';
import { formatRelativeTime, getTimeGreeting } from '@/utils/format';

type HomeSortOption = 'recent' | 'added' | 'title' | 'progress';
type HomeFilterOption = 'all' | 'reading' | 'unread';

const SORT_OPTIONS: { value: HomeSortOption; label: string }[] = [
  { value: 'recent', label: 'Recently read' },
  { value: 'added', label: 'Recently added' },
  { value: 'title', label: 'Name (A–Z)' },
  { value: 'progress', label: 'Reading progress' },
];

const FILTER_OPTIONS: { value: HomeFilterOption; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'reading', label: 'In progress' },
  { value: 'unread', label: 'Not started' },
];

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, spacing, typography, radius, fontFamilies, iconSize, iconStroke } = useTheme();
  const books = useLibraryStore((s) => s.books);
  const isLoading = useLibraryStore((s) => s.isLoading);
  const { handleImport, isImporting } = usePdfImport();

  const [sortBy, setSortBy] = useState<HomeSortOption>('recent');
  const [filterBy, setFilterBy] = useState<HomeFilterOption>('all');
  const [sortSheetOpen, setSortSheetOpen] = useState(false);

  const { featuredBook, allBooks } = useMemo(() => {
    const opened = books
      .filter((b) => b.lastOpenedAt !== null)
      .sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0));

    const added = [...books].sort((a, b) => b.addedAt - a.addedAt);
    const featured = opened[0] ?? added[0] ?? null;

    const filtered = books.filter((b) => {
      if (filterBy === 'reading') return b.progress > 0 && b.progress < 1;
      if (filterBy === 'unread') return b.progress === 0;
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'added') return b.addedAt - a.addedAt;
      if (sortBy === 'progress') return b.progress - a.progress;
      const aTime = a.lastOpenedAt ?? a.addedAt;
      const bTime = b.lastOpenedAt ?? b.addedAt;
      return bTime - aTime;
    });

    return {
      featuredBook: featured,
      allBooks: sorted,
    };
  }, [books, sortBy, filterBy]);

  const greeting = getTimeGreeting();
  const activeSortLabel = SORT_OPTIONS.find((o) => o.value === sortBy)?.label ?? 'Recent';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingBottom: 40,
          paddingHorizontal: spacing.screenHorizontal,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Header */}
        <View style={styles.topBar}>
          <View>
            <Text
              style={{
                fontFamily: fontFamilies.serifMedium,
                fontSize: 28,
                lineHeight: 34,
                letterSpacing: -0.4,
                color: colors.text,
              }}
            >
              folio.
            </Text>
            <Text style={[typography.metadata, { color: colors.textSecondary, marginTop: 2 }]}>
              {greeting}
            </Text>
          </View>

          <View style={styles.topActions}>
            <Pressable
              onPress={() => router.push({ pathname: '/(tabs)/library', params: { focusSearch: '1' } })}
              style={({ pressed }) => [
                styles.iconButton,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.65 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Search library"
            >
              <Search size={iconSize.md} color={colors.text} strokeWidth={iconStroke} />
            </Pressable>

            <Pressable
              onPress={() => void handleImport()}
              disabled={isImporting}
              style={({ pressed }) => [
                styles.iconButton,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed || isImporting ? 0.65 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Add book"
            >
              {isImporting ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Plus size={iconSize.md} color={colors.text} strokeWidth={iconStroke} />
              )}
            </Pressable>
          </View>
        </View>

        {/* Body */}
        {isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.accent} />
          </View>
        ) : !featuredBook ? (
          <View style={styles.emptyWrap}>
            <EmptyState
              title="A little world of books."
              description="Add books from your device to begin your personal library. Everything stays privately on your device."
              actionLabel={isImporting ? 'Adding...' : 'Add a book'}
              onAction={() => void handleImport()}
            />
          </View>
        ) : (
          <>
            {/* Continue Reading Feature */}
            <View style={{ marginTop: 28 }}>
              <Text style={[typography.label, { color: colors.textMuted, marginBottom: 14 }]}>
                {featuredBook.lastOpenedAt ? 'Continue reading' : 'Ready to read'}
              </Text>

              <View
                style={[
                  styles.featuredBlock,
                  {
                    borderBottomColor: colors.border,
                  },
                ]}
              >
                <Pressable
                  onPress={() => router.push(`/book/${featuredBook.id}`)}
                  style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
                  accessibilityRole="button"
                  accessibilityLabel={`View details for ${featuredBook.title}`}
                >
                  <BookCover
                    title={featuredBook.title}
                    author={featuredBook.author}
                    thumbnailPath={featuredBook.thumbnailPath}
                    isPasswordProtected={featuredBook.isPasswordProtected}
                    width={128}
                    height={186}
                  />
                </Pressable>

                <View style={styles.featuredMeta}>
                  <View>
                    <Pressable
                      onPress={() => router.push(`/book/${featuredBook.id}`)}
                      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
                    >
                      <Text
                        numberOfLines={2}
                        style={[typography.bookTitleLarge, { color: colors.text }]}
                      >
                        {featuredBook.title}
                      </Text>
                      {featuredBook.author ? (
                        <Text
                          numberOfLines={1}
                          style={[
                            typography.metadata,
                            { color: colors.textSecondary, marginTop: 3 },
                          ]}
                        >
                          {featuredBook.author}
                        </Text>
                      ) : null}
                    </Pressable>

                    <View style={{ marginTop: 12 }}>
                      <ReadingProgress
                        progress={featuredBook.progress}
                        currentPage={featuredBook.currentPage}
                        pageCount={featuredBook.pageCount}
                        hidePageCounts={featuredBook.format === 'epub'}
                        showLabel
                      />
                      {featuredBook.lastOpenedAt ? (
                        <Text
                          style={[
                            typography.caption,
                            { color: colors.textMuted, marginTop: 4 },
                          ]}
                        >
                          Last read {formatRelativeTime(featuredBook.lastOpenedAt).toLowerCase()}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.featuredActions}>
                    <Pressable
                      onPress={() => router.push(`/reader/${featuredBook.id}`)}
                      style={({ pressed }) => [
                        styles.primaryButton,
                        {
                          backgroundColor: colors.accent,
                          borderRadius: radius.button,
                          opacity: pressed ? 0.85 : 1,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={
                        featuredBook.lastOpenedAt ? 'Resume reading' : 'Start reading'
                      }
                    >
                      <Text style={[typography.button, { color: '#FCFBF8' }]}>
                        {featuredBook.lastOpenedAt ? 'Resume' : 'Read'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => router.push(`/book/${featuredBook.id}`)}
                      style={({ pressed }) => [
                        styles.ghostButton,
                        { opacity: pressed ? 0.6 : 1 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Book details"
                    >
                      <Text style={[typography.metadataMedium, { color: colors.textSecondary }]}>
                        Details
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            </View>

            {/* Single All Books Section with Sort/Filter */}
            <View style={{ marginTop: 28 }}>
              <View style={styles.shelfHeader}>
                <Text style={[typography.sectionTitle, { color: colors.text }]}>
                  Your books
                </Text>

                <Pressable
                  onPress={() => setSortSheetOpen(true)}
                  style={({ pressed }) => [
                    styles.sortButton,
                    {
                      backgroundColor: colors.surface,
                      borderColor: filterBy !== 'all' ? colors.accent : colors.border,
                      opacity: pressed ? 0.65 : 1,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Filter and sort books"
                >
                  <ArrowUpDown
                    size={14}
                    color={filterBy !== 'all' ? colors.accent : colors.textSecondary}
                    strokeWidth={iconStroke}
                  />
                  <Text
                    style={[
                      typography.caption,
                      {
                        color: filterBy !== 'all' ? colors.accent : colors.textSecondary,
                      },
                    ]}
                  >
                    {filterBy === 'all' ? activeSortLabel : `${activeSortLabel} · Filtered`}
                  </Text>
                </Pressable>
              </View>

              <View style={{ marginTop: 18 }}>
                {allBooks.length === 0 ? (
                  <EmptyState
                    title="No matching books"
                    description="No books match this filter right now."
                    actionLabel="Show all"
                    onAction={() => setFilterBy('all')}
                  />
                ) : (
                  <BookGrid
                    books={allBooks}
                    onPressBook={(b) => router.push(`/book/${b.id}`)}
                  />
                )}
              </View>
            </View>
          </>
        )}
      </ScrollView>

      {/* Filter & Sort Sheet */}
      <BottomSheet
        visible={sortSheetOpen}
        onClose={() => setSortSheetOpen(false)}
        title="Filter & sort"
      >
        <Text style={[typography.label, { color: colors.textMuted, marginBottom: 10 }]}>
          Show
        </Text>
        <View style={styles.filterPills}>
          {FILTER_OPTIONS.map((opt) => {
            const active = filterBy === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => setFilterBy(opt.value)}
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
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[typography.label, { color: colors.textMuted, marginTop: 22, marginBottom: 6 }]}>
          Sort by
        </Text>
        {SORT_OPTIONS.map((option, idx) => {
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
                idx < SORT_OPTIONS.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.border,
                },
                { opacity: pressed ? 0.65 : 1 },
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
  },
  topActions: {
    flexDirection: 'row',
    gap: 10,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingWrap: {
    paddingVertical: 80,
    alignItems: 'center',
  },
  emptyWrap: {
    marginTop: 28,
  },
  featuredBlock: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 18,
    paddingBottom: 28,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  featuredMeta: {
    flex: 1,
    justifyContent: 'space-between',
    minHeight: 186,
  },
  featuredActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 10,
  },
  primaryButton: {
    paddingHorizontal: 20,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ghostButton: {
    paddingHorizontal: 8,
    height: 38,
    justifyContent: 'center',
  },
  shelfHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
});
