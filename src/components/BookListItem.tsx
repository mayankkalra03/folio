import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Book } from '@/types';
import { useTheme } from '@/theme';
import { BookCover } from './BookCover';
import { ReadingProgress } from './ReadingProgress';
import { formatProgressPercent, formatRelativeTime } from '@/utils/format';

interface BookListItemProps {
  book: Book;
  onPress: (book: Book) => void;
  onLongPress?: (book: Book) => void;
  showDivider?: boolean;
}

export function BookListItem({
  book,
  onPress,
  onLongPress,
  showDivider = true,
}: BookListItemProps) {
  const { colors, typography, iconSize, iconStroke } = useTheme();

  const subtitleParts: string[] = [];
  if (book.author) subtitleParts.push(book.author);
  if (book.pageCount > 0) {
    subtitleParts.push(
      book.format === 'epub'
        ? `${book.pageCount} ${book.pageCount === 1 ? 'chapter' : 'chapters'}`
        : `${book.pageCount} pages`
    );
  }
  if (book.lastOpenedAt) subtitleParts.push(formatRelativeTime(book.lastOpenedAt));

  return (
    <Pressable
      onPress={() => onPress(book)}
      onLongPress={onLongPress ? () => onLongPress(book) : undefined}
      style={({ pressed }) => [
        styles.row,
        showDivider && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.border,
        },
        { opacity: pressed ? 0.65 : 1 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={book.title}
    >
      <BookCover
        title={book.title}
        author={book.author}
        thumbnailPath={book.thumbnailPath}
        isPasswordProtected={book.isPasswordProtected}
        width={48}
        height={68}
      />
      <View style={styles.content}>
        <Text
          numberOfLines={2}
          style={[typography.bookTitleCompact, { color: colors.text }]}
        >
          {book.title}
        </Text>
        {subtitleParts.length > 0 ? (
          <Text
            numberOfLines={1}
            style={[typography.metadata, styles.subtitle, { color: colors.textSecondary }]}
          >
            {subtitleParts.join(' · ')}
          </Text>
        ) : null}
        {book.progress > 0 ? (
          <View style={styles.progressRow}>
            <ReadingProgress progress={book.progress} compact style={styles.progressBar} />
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {formatProgressPercent(book.progress)}
            </Text>
          </View>
        ) : null}
      </View>
      <ChevronRight
        size={iconSize.sm}
        color={colors.textMuted}
        strokeWidth={iconStroke}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 14,
  },
  content: {
    flex: 1,
  },
  subtitle: {
    marginTop: 3,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  progressBar: {
    flex: 1,
    maxWidth: 120,
  },
});
