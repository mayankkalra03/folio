export type ThemePreference = 'system' | 'light' | 'dark';
export type ReadingMode = 'vertical' | 'horizontal';
export type LibraryViewMode = 'grid' | 'list';
export type LibrarySortBy = 'recent_opened' | 'recent_added' | 'title';

export interface Book {
  id: string;
  title: string;
  author: string | null;
  fileName: string;
  filePath: string;
  fileSize: number;
  fileHash: string;
  thumbnailPath: string | null;
  pageCount: number;
  currentPage: number;
  progress: number; // 0 to 1
  isPasswordProtected: boolean;
  collectionId: string | null;
  addedAt: number;
  lastOpenedAt: number | null;
}

export interface Bookmark {
  id: string;
  bookId: string;
  page: number;
  label: string | null;
  createdAt: number;
}

export interface Collection {
  id: string;
  name: string;
  createdAt: number;
}

export interface TocItem {
  title: string;
  page: number; // 1-based page number
  children?: TocItem[];
}

export interface UserPreferences {
  theme: ThemePreference;
  readingMode: ReadingMode;
  keepScreenAwake: boolean;
  customBrightness: number | null; // 0..1 or null to use system
  libraryViewMode: LibraryViewMode;
  librarySortBy: LibrarySortBy;
  fitPolicy: 0 | 1 | 2; // 0 = width, 1 = height, 2 = both
}

export interface ImportResult {
  imported: Book[];
  duplicates: string[];
  errors: { fileName: string; reason: string }[];
}
