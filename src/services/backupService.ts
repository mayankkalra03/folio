import { File } from 'expo-file-system';
import { Book, BookFormat, Bookmark, Collection, UserPreferences } from '@/types';
import {
  dbGetAllBookmarks,
  dbGetAllBooks,
  dbGetAllCollections,
  dbGetPreferences,
  dbInsertBookmark,
  dbInsertCollection,
  dbSetPreference,
  dbUpdateBookMetadata,
  dbUpdateBookProgress,
  getDatabase,
} from '@/database';
import { generateId } from '@/utils/format';

const PENDING_RESTORE_KEY = '__pending_restore_v1';

const ALLOWED_PREF_KEYS: (keyof UserPreferences)[] = [
  'theme',
  'readingMode',
  'keepScreenAwake',
  'customBrightness',
  'libraryViewMode',
  'librarySortBy',
  'fitPolicy',
  'epubFontFamily',
  'epubFontSize',
  'epubLineHeight',
];

export interface BackupBookEntry {
  id?: string;
  format?: BookFormat;
  title: string;
  author: string | null;
  fileName: string;
  fileHash?: string;
  pageCount: number;
  currentPage: number;
  currentLocation?: string | null;
  progress: number;
  collectionId?: string | null;
  collectionName?: string | null;
  addedAt: number;
  lastOpenedAt: number | null;
}

export interface FolioBackupPayload {
  app: 'Folio';
  schemaVersion: 2;
  version: string;
  exportedAt: string;
  books: BackupBookEntry[];
  bookmarks: Bookmark[];
  collections: Collection[];
  preferences?: Partial<UserPreferences>;
}

interface PendingBookmark {
  page: number;
  location: string | null;
  label: string | null;
  createdAt: number;
}

interface PendingBookRestore {
  fileHash?: string;
  fileName: string;
  title: string;
  pageCount: number;
  currentPage: number;
  currentLocation: string | null;
  progress: number;
  collectionName: string | null;
  lastOpenedAt: number | null;
  bookmarks: PendingBookmark[];
}

export interface RestoreBackupSummary {
  matchedBooks: number;
  pendingBooks: number;
  restoredBookmarks: number;
  restoredCollections: number;
  restoredPreferences: boolean;
}

function norm(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

async function getPendingRestores(): Promise<PendingBookRestore[]> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM preferences WHERE key = ?',
    [PENDING_RESTORE_KEY]
  );
  if (!row?.value) return [];
  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? (parsed as PendingBookRestore[]) : [];
  } catch {
    return [];
  }
}

async function savePendingRestores(items: PendingBookRestore[]): Promise<void> {
  const db = await getDatabase();
  if (items.length === 0) {
    await db.runAsync('DELETE FROM preferences WHERE key = ?', [PENDING_RESTORE_KEY]);
    return;
  }
  await db.runAsync(
    'INSERT OR REPLACE INTO preferences (key, value) VALUES (?, ?)',
    [PENDING_RESTORE_KEY, JSON.stringify(items)]
  );
}

export async function buildBackupPayload(): Promise<FolioBackupPayload> {
  const [books, bookmarks, collections, rawPrefs] = await Promise.all([
    dbGetAllBooks(),
    dbGetAllBookmarks(),
    dbGetAllCollections(),
    dbGetPreferences(),
  ]);

  const collectionNameById = new Map(collections.map((c) => [c.id, c.name]));

  const cleanPrefs: Partial<UserPreferences> = {};
  for (const key of ALLOWED_PREF_KEYS) {
    if (key in rawPrefs) {
      (cleanPrefs as Record<string, unknown>)[key] = rawPrefs[key];
    }
  }

  return {
    app: 'Folio',
    schemaVersion: 2,
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    books: books.map((b) => ({
      id: b.id,
      format: b.format,
      title: b.title,
      author: b.author,
      fileName: b.fileName,
      fileHash: b.fileHash,
      pageCount: b.pageCount,
      currentPage: b.currentPage,
      currentLocation: b.currentLocation,
      progress: b.progress,
      collectionId: b.collectionId,
      collectionName: b.collectionId ? collectionNameById.get(b.collectionId) ?? null : null,
      addedAt: b.addedAt,
      lastOpenedAt: b.lastOpenedAt,
    })),
    bookmarks,
    collections,
    preferences: cleanPrefs,
  };
}

export async function pickAndRestoreBackup(): Promise<RestoreBackupSummary | null> {
  const pickerResult = await File.pickFileAsync({
    multipleFiles: false,
    mimeTypes: ['application/json', 'text/plain', '*/*'],
  });

  if (pickerResult.canceled || !pickerResult.result) {
    return null;
  }

  const picked = Array.isArray(pickerResult.result)
    ? pickerResult.result[0]
    : pickerResult.result;
  if (!picked) {
    return null;
  }
  let rawText: string;
  try {
    rawText = await picked.text();
  } catch {
    const bytes = await picked.bytes();
    rawText = new TextDecoder().decode(bytes);
  }

  let payload: Partial<FolioBackupPayload>;
  try {
    payload = JSON.parse(rawText) as Partial<FolioBackupPayload>;
  } catch {
    throw new Error('This file is not a valid JSON backup.');
  }

  if (payload.app !== 'Folio' || !Array.isArray(payload.books)) {
    throw new Error('This file does not look like a Folio backup.');
  }

  // 1. Restore collections (deduplicated by case-insensitive name)
  const existingCollections = await dbGetAllCollections();
  const collectionIdByName = new Map<string, string>(
    existingCollections.map((c) => [norm(c.name), c.id])
  );
  const backupCollectionNameById = new Map<string, string>();
  let restoredCollections = 0;

  if (Array.isArray(payload.collections)) {
    for (const col of payload.collections) {
      if (!col?.name) continue;
      if (col.id) {
        backupCollectionNameById.set(col.id, col.name);
      }
      const key = norm(col.name);
      if (!collectionIdByName.has(key)) {
        const newCol: Collection = {
          id: generateId(),
          name: col.name.trim(),
          createdAt: typeof col.createdAt === 'number' ? col.createdAt : Date.now(),
        };
        await dbInsertCollection(newCol);
        collectionIdByName.set(key, newCol.id);
        restoredCollections += 1;
      }
    }
  }

  // 2. Restore preferences (only whitelisted keys)
  let restoredPreferences = false;
  if (payload.preferences && typeof payload.preferences === 'object') {
    for (const key of ALLOWED_PREF_KEYS) {
      if (key in payload.preferences) {
        const val = payload.preferences[key];
        if (val !== undefined) {
          await dbSetPreference(key, val as UserPreferences[typeof key]);
          restoredPreferences = true;
        }
      }
    }
  }

  // Group backup bookmarks by backup bookId
  const bookmarksByBackupBookId = new Map<string, PendingBookmark[]>();
  if (Array.isArray(payload.bookmarks)) {
    for (const bm of payload.bookmarks) {
      if (!bm || typeof bm.bookId !== 'string' || typeof bm.page !== 'number') continue;
      const list = bookmarksByBackupBookId.get(bm.bookId) ?? [];
      list.push({
        page: bm.page,
        location: bm.location ?? null,
        label: bm.label ?? null,
        createdAt: typeof bm.createdAt === 'number' ? bm.createdAt : Date.now(),
      });
      bookmarksByBackupBookId.set(bm.bookId, list);
    }
  }

  // 3. Match backup books against current library, queue unmatched ones for auto-restore on import
  const existingBooks = await dbGetAllBooks();
  const existingBookmarks = await dbGetAllBookmarks();
  const existingBmKeys = new Set(existingBookmarks.map((bm) => `${bm.bookId}::${bm.page}`));
  const pendingList = await getPendingRestores();

  let matchedBooks = 0;
  let pendingBooks = 0;
  let restoredBookmarks = 0;

  for (const entry of payload.books) {
    if (!entry || typeof entry.title !== 'string') continue;

    const resolvedColName =
      entry.collectionName ??
      (entry.collectionId ? backupCollectionNameById.get(entry.collectionId) ?? null : null);

    const entryBookmarks = entry.id ? bookmarksByBackupBookId.get(entry.id) ?? [] : [];

    const matched = existingBooks.find(
      (b) =>
        (entry.fileHash && b.fileHash === entry.fileHash) ||
        (entry.fileName && norm(b.fileName) === norm(entry.fileName)) ||
        norm(b.title) === norm(entry.title)
    );

    if (matched) {
      const targetPage = Math.max(1, entry.currentPage || 1);
      const targetTotal = Math.max(matched.pageCount, entry.pageCount || 0);
      const targetOpened = entry.lastOpenedAt ?? matched.lastOpenedAt ?? Date.now();
      await dbUpdateBookProgress(
        matched.id,
        targetPage,
        targetTotal,
        targetOpened,
        entry.currentLocation ?? matched.currentLocation,
        entry.progress
      );

      if (resolvedColName) {
        const targetColId = collectionIdByName.get(norm(resolvedColName));
        if (targetColId && matched.collectionId !== targetColId) {
          await dbUpdateBookMetadata(matched.id, { collectionId: targetColId });
        }
      }

      for (const bm of entryBookmarks) {
        const dedupeKey = `${matched.id}::${bm.page}`;
        if (!existingBmKeys.has(dedupeKey)) {
          await dbInsertBookmark({
            id: generateId(),
            bookId: matched.id,
            page: bm.page,
            location: bm.location,
            label: bm.label,
            createdAt: bm.createdAt,
          });
          existingBmKeys.add(dedupeKey);
          restoredBookmarks += 1;
        }
      }

      matchedBooks += 1;
    } else {
      const pendingEntry: PendingBookRestore = {
        fileHash: entry.fileHash,
        fileName: entry.fileName || entry.title,
        title: entry.title,
        pageCount: entry.pageCount || 0,
        currentPage: Math.max(1, entry.currentPage || 1),
        currentLocation: entry.currentLocation ?? null,
        progress: typeof entry.progress === 'number' ? entry.progress : 0,
        collectionName: resolvedColName,
        lastOpenedAt: entry.lastOpenedAt ?? null,
        bookmarks: entryBookmarks,
      };

      const existingIdx = pendingList.findIndex(
        (p) =>
          (pendingEntry.fileHash && p.fileHash === pendingEntry.fileHash) ||
          norm(p.fileName) === norm(pendingEntry.fileName) ||
          norm(p.title) === norm(pendingEntry.title)
      );
      if (existingIdx >= 0) {
        pendingList[existingIdx] = pendingEntry;
      } else {
        pendingList.push(pendingEntry);
      }
      pendingBooks += 1;
    }
  }

  await savePendingRestores(pendingList);

  return {
    matchedBooks,
    pendingBooks,
    restoredBookmarks,
    restoredCollections,
    restoredPreferences,
  };
}

export async function consumePendingRestoreForBook(book: Book): Promise<Book> {
  const pendingList = await getPendingRestores();
  if (pendingList.length === 0) return book;

  const idx = pendingList.findIndex(
    (p) =>
      (p.fileHash && p.fileHash === book.fileHash) ||
      (p.fileName && norm(p.fileName) === norm(book.fileName)) ||
      norm(p.title) === norm(book.title)
  );
  if (idx === -1) return book;

  const match = pendingList[idx];
  const targetPage = Math.max(1, match.currentPage || 1);
  const targetTotal = Math.max(book.pageCount, match.pageCount || 0);
  const targetOpened = match.lastOpenedAt ?? Date.now();

  await dbUpdateBookProgress(
    book.id,
    targetPage,
    targetTotal,
    targetOpened,
    match.currentLocation ?? book.currentLocation,
    match.progress
  );

  let resolvedCollectionId = book.collectionId;
  if (match.collectionName) {
    const collections = await dbGetAllCollections();
    const existingCol = collections.find((c) => norm(c.name) === norm(match.collectionName));
    if (existingCol) {
      resolvedCollectionId = existingCol.id;
    } else {
      const created: Collection = {
        id: generateId(),
        name: match.collectionName,
        createdAt: Date.now(),
      };
      await dbInsertCollection(created);
      resolvedCollectionId = created.id;
    }
    await dbUpdateBookMetadata(book.id, { collectionId: resolvedCollectionId });
  }

  for (const bm of match.bookmarks) {
    await dbInsertBookmark({
      id: generateId(),
      bookId: book.id,
      page: bm.page,
      location: bm.location,
      label: bm.label,
      createdAt: bm.createdAt,
    });
  }

  pendingList.splice(idx, 1);
  await savePendingRestores(pendingList);

  return {
    ...book,
    currentPage: targetPage,
    pageCount: targetTotal,
    currentLocation: match.currentLocation ?? book.currentLocation,
    progress: match.progress,
    lastOpenedAt: targetOpened,
    collectionId: resolvedCollectionId,
  };
}
