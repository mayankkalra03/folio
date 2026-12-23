import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Book } from '@/types';
import { useTheme } from '@/theme';
import { BookCover } from './BookCover';
import { ReadingProgress } from './ReadingProgress';

interface BookGridProps {
  books: Book[];
  onPressBook: (book: Book) => void;
  onLongPressBook?: (book: Book) => void;
}

export function BookGrid({ books, onPressBook, onLongPressBook }: BookGridProps) {
  const { width } = useWindowDimensions();
  const { colors, spacing, typography } = useTheme();

  const columns = width >= 720 ? 4 : width >= 520 ? 3 : 2;
  const gap = 20;
  const totalHorizontalPadding = spacing.screenHorizontal * 2;
  const itemWidth = Math.floor((width - totalHorizontalPadding - gap * (columns - 1)) / columns);

  return (
    <View style={[styles.grid, { gap }]}>
      {books.map((book) => (
        <Pressable
          key={book.id}
          onPress={() => onPressBook(book)}
          onLongPress={onLongPressBook ? () => onLongPressBook(book) : undefined}
          style={({ pressed }) => [
            styles.item,
            { width: itemWidth, opacity: pressed ? 0.78 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`${book.title}${book.author ? ` by ${book.author}` : ''}`}
        >
          <BookCover
            title={book.title}
            author={book.author}
            thumbnailPath={book.thumbnailPath}
            isPasswordProtected={book.isPasswordProtected}
            width={itemWidth}
          />
          <View style={styles.progressSlot}>
            {book.progress > 0 ? (
              <ReadingProgress progress={book.progress} compact />
            ) : null}
          </View>
          <Text
            numberOfLines={2}
            style={[
              typography.bookTitleCompact,
              styles.title,
              { color: colors.text },
            ]}
          >
            {book.title}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  item: {
    marginBottom: 8,
  },
  progressSlot: {
    height: 2,
    marginTop: 7,
    justifyContent: 'center',
  },
  title: {
    marginTop: 7,
  },
});
