import * as SQLite from 'expo-sqlite';
import { Book, BookFormat, Bookmark, Collection, UserPreferences } from '@/types';

let dbInstance: SQLite.SQLiteDatabase | null = null;

async function ensureColumn(
  db: SQLite.SQLiteDatabase,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!columns.some((c) => c.name === column)) {
    await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) return dbInstance;
  const db = await SQLite.openDatabaseAsync('folio.db');
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS collections (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY NOT NULL,
      format TEXT NOT NULL DEFAULT 'pdf',
      title TEXT NOT NULL,
      author TEXT,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      file_hash TEXT NOT NULL,
      thumbnail_path TEXT,
      page_count INTEGER NOT NULL DEFAULT 0,
      current_page INTEGER NOT NULL DEFAULT 1,
      current_location TEXT,
      progress REAL NOT NULL DEFAULT 0,
      is_password_protected INTEGER NOT NULL DEFAULT 0,
      collection_id TEXT REFERENCES collections(id) ON DELETE SET NULL,
      added_at INTEGER NOT NULL,
      last_opened_at INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_books_hash ON books(file_hash);
    CREATE INDEX IF NOT EXISTS idx_books_last_opened ON books(last_opened_at DESC);

    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY NOT NULL,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      page INTEGER NOT NULL,
      location TEXT,
      label TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_bookmarks_book ON bookmarks(book_id, page ASC);

    CREATE TABLE IF NOT EXISTS preferences (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);

  // Backwards-compatible migrations for libraries created before EPUB support
  await ensureColumn(db, 'books', 'format', "TEXT NOT NULL DEFAULT 'pdf'");
  await ensureColumn(db, 'books', 'current_location', 'TEXT');
  await ensureColumn(db, 'bookmarks', 'location', 'TEXT');

  dbInstance = db;
  return db;
}

interface BookRow {
  id: string;
  format: string | null;
  title: string;
  author: string | null;
  file_name: string;
  file_path: string;
  file_size: number;
  file_hash: string;
  thumbnail_path: string | null;
  page_count: number;
  current_page: number;
  current_location: string | null;
  progress: number;
  is_password_protected: number;
  collection_id: string | null;
  added_at: number;
  last_opened_at: number | null;
}

function mapBookRow(row: BookRow): Book {
  const format: BookFormat = row.format === 'epub' ? 'epub' : 'pdf';
  return {
    id: row.id,
    format,
    title: row.title,
    author: row.author,
    fileName: row.file_name,
    filePath: row.file_path,
    fileSize: row.file_size,
    fileHash: row.file_hash,
    thumbnailPath: row.thumbnail_path,
    pageCount: row.page_count,
    currentPage: row.current_page,
    currentLocation: row.current_location ?? null,
    progress: row.progress,
    isPasswordProtected: row.is_password_protected === 1,
    collectionId: row.collection_id,
    addedAt: row.added_at,
    lastOpenedAt: row.last_opened_at,
  };
}

export async function dbGetAllBooks(): Promise<Book[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<BookRow>(
    'SELECT * FROM books ORDER BY COALESCE(last_opened_at, added_at) DESC'
  );
  return rows.map(mapBookRow);
}

export async function dbFindBookByHash(hash: string): Promise<Book | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<BookRow>(
    'SELECT * FROM books WHERE file_hash = ? LIMIT 1',
    [hash]
  );
  return row ? mapBookRow(row) : null;
}

export async function dbInsertBook(book: Book): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO books (
      id, format, title, author, file_name, file_path, file_size, file_hash,
      thumbnail_path, page_count, current_page, current_location, progress,
      is_password_protected, collection_id, added_at, last_opened_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      book.id,
      book.format,
      book.title,
      book.author,
      book.fileName,
      book.filePath,
      book.fileSize,
      book.fileHash,
      book.thumbnailPath,
      book.pageCount,
      book.currentPage,
      book.currentLocation,
      book.progress,
      book.isPasswordProtected ? 1 : 0,
      book.collectionId,
      book.addedAt,
      book.lastOpenedAt,
    ]
  );
}

export async function dbUpdateBookProgress(
  bookId: string,
  currentPage: number,
  pageCount: number,
  lastOpenedAt: number,
  currentLocation?: string | null,
  explicitProgress?: number
): Promise<void> {
  const db = await getDatabase();
  const safePageCount = Math.max(pageCount, 0);
  const computedProgress =
    explicitProgress !== undefined
      ? Math.min(1, Math.max(0, explicitProgress))
      : safePageCount > 1
        ? Math.min(1, Math.max(0, (currentPage - 1) / (safePageCount - 1)))
        : safePageCount === 1
          ? 1
          : 0;

  await db.runAsync(
    `UPDATE books
     SET current_page = ?,
         page_count = CASE WHEN ? > 0 THEN ? ELSE page_count END,
         current_location = ?,
         progress = ?,
         last_opened_at = ?
     WHERE id = ?`,
    [
      currentPage,
      safePageCount,
      safePageCount,
      currentLocation ?? null,
      computedProgress,
      lastOpenedAt,
      bookId,
    ]
  );
}

export async function dbUpdateBookMetadata(
  bookId: string,
  updates: { title?: string; author?: string | null; collectionId?: string | null }
): Promise<void> {
  const db = await getDatabase();
  if (updates.title !== undefined) {
    await db.runAsync('UPDATE books SET title = ? WHERE id = ?', [updates.title, bookId]);
  }
  if (updates.author !== undefined) {
    await db.runAsync('UPDATE books SET author = ? WHERE id = ?', [updates.author, bookId]);
  }
  if (updates.collectionId !== undefined) {
    await db.runAsync('UPDATE books SET collection_id = ? WHERE id = ?', [
      updates.collectionId,
      bookId,
    ]);
  }
}

export async function dbDeleteBook(bookId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM books WHERE id = ?', [bookId]);
}

// Bookmarks
interface BookmarkRow {
  id: string;
  book_id: string;
  page: number;
  location: string | null;
  label: string | null;
  created_at: number;
}

export async function dbGetBookmarksForBook(bookId: string): Promise<Bookmark[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<BookmarkRow>(
    'SELECT * FROM bookmarks WHERE book_id = ? ORDER BY page ASC, created_at DESC',
    [bookId]
  );
  return rows.map((r) => ({
    id: r.id,
    bookId: r.book_id,
    page: r.page,
    location: r.location ?? null,
    label: r.label,
    createdAt: r.created_at,
  }));
}

export async function dbGetAllBookmarks(): Promise<Bookmark[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<BookmarkRow>(
    'SELECT * FROM bookmarks ORDER BY created_at DESC'
  );
  return rows.map((r) => ({
    id: r.id,
    bookId: r.book_id,
    page: r.page,
    location: r.location ?? null,
    label: r.label,
    createdAt: r.created_at,
  }));
}

export async function dbInsertBookmark(bookmark: Bookmark): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT INTO bookmarks (id, book_id, page, location, label, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [
      bookmark.id,
      bookmark.bookId,
      bookmark.page,
      bookmark.location,
      bookmark.label,
      bookmark.createdAt,
    ]
  );
}

export async function dbDeleteBookmark(bookmarkId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM bookmarks WHERE id = ?', [bookmarkId]);
}

// Collections
interface CollectionRow {
  id: string;
  name: string;
  created_at: number;
}

export async function dbGetAllCollections(): Promise<Collection[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<CollectionRow>(
    'SELECT * FROM collections ORDER BY name COLLATE NOCASE ASC'
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    createdAt: r.created_at,
  }));
}

export async function dbInsertCollection(collection: Collection): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('INSERT INTO collections (id, name, created_at) VALUES (?, ?, ?)', [
    collection.id,
    collection.name,
    collection.createdAt,
  ]);
}

export async function dbDeleteCollection(collectionId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM collections WHERE id = ?', [collectionId]);
}

// Preferences
export async function dbGetPreferences(): Promise<Partial<UserPreferences>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM preferences'
  );
  const result: Record<string, unknown> = {};
  for (const row of rows) {
    try {
      result[row.key] = JSON.parse(row.value);
    } catch {
      result[row.key] = row.value;
    }
  }
  return result as Partial<UserPreferences>;
}

export async function dbSetPreference<K extends keyof UserPreferences>(
  key: K,
  value: UserPreferences[K]
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT OR REPLACE INTO preferences (key, value) VALUES (?, ?)',
    [key, JSON.stringify(value)]
  );
}
