import { create } from 'zustand';
import { Book, Bookmark, Collection, ImportResult } from '@/types';
import {
  dbDeleteBook,
  dbDeleteBookmark,
  dbDeleteCollection,
  dbGetAllBookmarks,
  dbGetAllBooks,
  dbGetAllCollections,
  dbInsertBookmark,
  dbInsertCollection,
  dbUpdateBookMetadata,
  dbUpdateBookProgress,
} from '@/database';
import { deleteBookFiles } from '@/services/fileStorage';
import { pickAndImportPdfs } from '@/features/import/importService';
import { generateId } from '@/utils/format';

interface LibraryState {
  books: Book[];
  bookmarks: Bookmark[];
  collections: Collection[];
  isLoading: boolean;
  isImporting: boolean;
  error: string | null;

  loadLibrary: () => Promise<void>;
  importPdfs: () => Promise<ImportResult | null>;
  updateReadingProgress: (
    bookId: string,
    page: number,
    totalPages?: number,
    location?: string | null,
    explicitProgress?: number
  ) => Promise<void>;
  updateBookDetails: (
    bookId: string,
    updates: { title?: string; author?: string | null; collectionId?: string | null }
  ) => Promise<void>;
  deleteBook: (bookId: string) => Promise<void>;

  toggleBookmark: (
    bookId: string,
    page: number,
    label?: string | null,
    location?: string | null
  ) => Promise<boolean>;
  removeBookmark: (bookmarkId: string) => Promise<void>;

  createCollection: (name: string) => Promise<Collection>;
  deleteCollection: (collectionId: string) => Promise<void>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  books: [],
  bookmarks: [],
  collections: [],
  isLoading: true,
  isImporting: false,
  error: null,

  loadLibrary: async () => {
    set({ isLoading: true, error: null });
    try {
      const [books, bookmarks, collections] = await Promise.all([
        dbGetAllBooks(),
        dbGetAllBookmarks(),
        dbGetAllCollections(),
      ]);
      set({ books, bookmarks, collections, isLoading: false });
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Unable to load your library.',
      });
    }
  },

  importPdfs: async () => {
    set({ isImporting: true, error: null });
    try {
      const result = await pickAndImportPdfs();
      if (result && result.imported.length > 0) {
        const [books, bookmarks, collections] = await Promise.all([
          dbGetAllBooks(),
          dbGetAllBookmarks(),
          dbGetAllCollections(),
        ]);
        set({ books, bookmarks, collections });
      }
      set({ isImporting: false });
      return result;
    } catch (err) {
      set({
        isImporting: false,
        error: err instanceof Error ? err.message : 'Import failed.',
      });
      return null;
    }
  },

  updateReadingProgress: async (bookId, page, totalPages, location, explicitProgress) => {
    const existing = get().books.find((b) => b.id === bookId);
    if (!existing) return;

    const finalTotal = totalPages && totalPages > 0 ? totalPages : existing.pageCount;
    const now = Date.now();
    const progress =
      explicitProgress !== undefined
        ? Math.min(1, Math.max(0, explicitProgress))
        : finalTotal > 1
          ? Math.min(1, Math.max(0, (page - 1) / (finalTotal - 1)))
          : finalTotal === 1
            ? 1
            : 0;
    const nextLocation = location !== undefined ? location : existing.currentLocation;

    set((state) => ({
      books: state.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              currentPage: page,
              pageCount: finalTotal,
              currentLocation: nextLocation,
              progress,
              lastOpenedAt: now,
            }
          : b
      ),
    }));

    await dbUpdateBookProgress(bookId, page, finalTotal, now, nextLocation, progress);
  },

  updateBookDetails: async (bookId, updates) => {
    set((state) => ({
      books: state.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              ...(updates.title !== undefined ? { title: updates.title } : {}),
              ...(updates.author !== undefined ? { author: updates.author } : {}),
              ...(updates.collectionId !== undefined
                ? { collectionId: updates.collectionId }
                : {}),
            }
          : b
      ),
    }));
    await dbUpdateBookMetadata(bookId, updates);
  },

  deleteBook: async (bookId) => {
    const book = get().books.find((b) => b.id === bookId);
    if (!book) return;

    await dbDeleteBook(bookId);
    deleteBookFiles(book.filePath, book.thumbnailPath);

    set((state) => ({
      books: state.books.filter((b) => b.id !== bookId),
      bookmarks: state.bookmarks.filter((bm) => bm.bookId !== bookId),
    }));
  },

  toggleBookmark: async (bookId, page, label = null, location = null) => {
    const existing = get().bookmarks.find((bm) => bm.bookId === bookId && bm.page === page);
    if (existing) {
      await dbDeleteBookmark(existing.id);
      set((state) => ({
        bookmarks: state.bookmarks.filter((bm) => bm.id !== existing.id),
      }));
      return false;
    }

    const bookmark: Bookmark = {
      id: generateId(),
      bookId,
      page,
      location,
      label,
      createdAt: Date.now(),
    };
    await dbInsertBookmark(bookmark);
    set((state) => ({
      bookmarks: [bookmark, ...state.bookmarks].sort((a, b) => a.page - b.page),
    }));
    return true;
  },

  removeBookmark: async (bookmarkId) => {
    await dbDeleteBookmark(bookmarkId);
    set((state) => ({
      bookmarks: state.bookmarks.filter((bm) => bm.id !== bookmarkId),
    }));
  },

  createCollection: async (name) => {
    const trimmed = name.trim();
    const collection: Collection = {
      id: generateId(),
      name: trimmed,
      createdAt: Date.now(),
    };
    await dbInsertCollection(collection);
    set((state) => ({
      collections: [...state.collections, collection].sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
    }));
    return collection;
  },

  deleteCollection: async (collectionId) => {
    await dbDeleteCollection(collectionId);
    set((state) => ({
      collections: state.collections.filter((c) => c.id !== collectionId),
      books: state.books.map((b) =>
        b.collectionId === collectionId ? { ...b, collectionId: null } : b
      ),
    }));
  },
}));
