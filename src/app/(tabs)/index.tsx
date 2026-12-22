import React, { useMemo } from 'react';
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
import { Plus, Search } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useLibraryStore } from '@/store/useLibraryStore';
import { usePdfImport } from '@/hooks/usePdfImport';
import { BookCover } from '@/components/BookCover';
import { BookListItem } from '@/components/BookListItem';
import { EmptyState } from '@/components/EmptyState';
import { ReadingProgress } from '@/components/ReadingProgress';
import { SectionHeader } from '@/components/SectionHeader';
import { formatRelativeTime, getTimeGreeting } from '@/utils/format';

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, spacing, typography, radius, fontFamilies, iconSize, iconStroke } = useTheme();
  const books = useLibraryStore((s) => s.books);
  const isLoading = useLibraryStore((s) => s.isLoading);
  const { handleImport, isImporting } = usePdfImport();

  const { featuredBook, recentlyOpened, recentlyAdded } = useMemo(() => {
    const opened = books
      .filter((b) => b.lastOpenedAt !== null)
      .sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0));

    const added = [...books].sort((a, b) => b.addedAt - a.addedAt);
    const featured = opened[0] ?? added[0] ?? null;

    const otherOpened = opened.filter((b) => b.id !== featured?.id).slice(0, 8);
    const recentImports = added.filter((b) => b.id !== featured?.id).slice(0, 5);

    return {
      featuredBook: featured,
      recentlyOpened: otherOpened,
      recentlyAdded: recentImports,
    };
  }, [books]);

  const greeting = getTimeGreeting();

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
              accessibilityLabel="Import PDF"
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
              description="Add books from your device to begin your personal library. Everything stays privately on this device."
              actionLabel={isImporting ? 'Adding...' : 'Add a book'}
              onAction={() => void handleImport()}
            />
          </View>
        ) : (
          <>
            {/* Continue Reading Feature */}
            <View style={[styles.section, { marginTop: 28 }]}>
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
                        unitLabel={featuredBook.format === 'epub' ? 'Chapter' : 'Page'}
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

            {/* Recently Opened Shelf */}
            {recentlyOpened.length > 0 ? (
              <View style={[styles.section, { marginTop: 32 }]}>
                <SectionHeader title="Recently opened" />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalShelf}
                  style={{ marginHorizontal: -spacing.screenHorizontal }}
                >
                  {recentlyOpened.map((book) => (
                    <Pressable
                      key={book.id}
                      onPress={() => router.push(`/reader/${book.id}`)}
                      onLongPress={() => router.push(`/book/${book.id}`)}
                      style={({ pressed }) => [
                        styles.shelfItem,
                        { opacity: pressed ? 0.78 : 1 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${book.title}`}
                    >
                      <BookCover
                        title={book.title}
                        author={book.author}
                        thumbnailPath={book.thumbnailPath}
                        isPasswordProtected={book.isPasswordProtected}
                        width={104}
                      />
                      <Text
                        numberOfLines={2}
                        style={[
                          typography.bookTitleCompact,
                          { color: colors.text, marginTop: 8, fontSize: 13, lineHeight: 17 },
                        ]}
                      >
                        {book.title}
                      </Text>
                      {book.progress > 0 ? (
                        <ReadingProgress
                          progress={book.progress}
                          compact
                          style={{ marginTop: 6 }}
                        />
                      ) : null}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {/* Recently Imported */}
            {recentlyAdded.length > 0 ? (
              <View style={[styles.section, { marginTop: 32 }]}>
                <SectionHeader
                  title="Recently added"
                  actionLabel="See all"
                  onActionPress={() => router.push('/(tabs)/library')}
                />
                <View style={{ marginTop: 8 }}>
                  {recentlyAdded.map((book, idx) => (
                    <BookListItem
                      key={book.id}
                      book={book}
                      onPress={(b) => router.push(`/book/${b.id}`)}
                      showDivider={idx < recentlyAdded.length - 1}
                    />
                  ))}
                </View>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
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
  section: {},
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
  horizontalShelf: {
    paddingHorizontal: 22,
    paddingTop: 16,
    gap: 16,
  },
  shelfItem: {
    width: 104,
  },
});
