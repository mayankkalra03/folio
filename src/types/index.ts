export type BookFormat = 'pdf' | 'epub';
export type ThemePreference = 'system' | 'light' | 'dark';
export type ReadingMode = 'vertical' | 'horizontal';
export type LibraryViewMode = 'grid' | 'list';
export type LibrarySortBy = 'recent_opened' | 'recent_added' | 'title';
export type EpubFontFamily = 'serif' | 'sans' | 'publisher';

export interface Book {
  id: string;
  format: BookFormat;
  title: string;
  author: string | null;
  fileName: string;
  filePath: string;
  fileSize: number;
  fileHash: string;
  thumbnailPath: string | null;
  pageCount: number; // total pages for PDF, total chapters for EPUB
  currentPage: number; // 1-based page for PDF, 1-based chapter for EPUB
  currentLocation: string | null; // e.g. "0.42" scroll ratio inside current EPUB chapter
  progress: number; // 0 to 1
  isPasswordProtected: boolean;
  collectionId: string | null;
  addedAt: number;
  lastOpenedAt: number | null;
}

export interface Bookmark {
  id: string;
  bookId: string;
  page: number; // 1-based page (PDF) or 1-based chapter (EPUB)
  location: string | null; // optional intra-chapter scroll ratio for EPUB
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
  page: number; // 1-based page (PDF) or 1-based spine section (EPUB)
  anchor?: string; // optional #fragment id inside an EPUB spine file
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
  epubFontFamily: EpubFontFamily;
  epubFontSize: number; // 14..26
  epubLineHeight: number; // 1.4..2.0
}

export interface ImportResult {
  imported: Book[];
  duplicates: string[];
  errors: { fileName: string; reason: string }[];
}
