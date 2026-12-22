import { create } from 'zustand';
import {
  EpubFontFamily,
  LibrarySortBy,
  LibraryViewMode,
  ReadingMode,
  ThemePreference,
  UserPreferences,
} from '@/types';
import { dbGetPreferences, dbSetPreference } from '@/database';

interface PreferencesState extends UserPreferences {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setTheme: (theme: ThemePreference) => void;
  setReadingMode: (mode: ReadingMode) => void;
  setKeepScreenAwake: (awake: boolean) => void;
  setCustomBrightness: (brightness: number | null) => void;
  setLibraryViewMode: (viewMode: LibraryViewMode) => void;
  setLibrarySortBy: (sortBy: LibrarySortBy) => void;
  setFitPolicy: (fitPolicy: 0 | 1 | 2) => void;
  setEpubFontFamily: (font: EpubFontFamily) => void;
  setEpubFontSize: (size: number) => void;
  setEpubLineHeight: (lineHeight: number) => void;
}

const defaults: UserPreferences = {
  theme: 'system',
  readingMode: 'vertical',
  keepScreenAwake: true,
  customBrightness: null,
  libraryViewMode: 'grid',
  librarySortBy: 'recent_opened',
  fitPolicy: 0,
  epubFontFamily: 'serif',
  epubFontSize: 18,
  epubLineHeight: 1.65,
};

export const usePreferencesStore = create<PreferencesState>((set) => ({
  ...defaults,
  hydrated: false,

  hydrate: async () => {
    try {
      const saved = await dbGetPreferences();
      set({ ...defaults, ...saved, hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },

  setTheme: (theme) => {
    set({ theme });
    void dbSetPreference('theme', theme);
  },

  setReadingMode: (readingMode) => {
    set({ readingMode });
    void dbSetPreference('readingMode', readingMode);
  },

  setKeepScreenAwake: (keepScreenAwake) => {
    set({ keepScreenAwake });
    void dbSetPreference('keepScreenAwake', keepScreenAwake);
  },

  setCustomBrightness: (customBrightness) => {
    set({ customBrightness });
    void dbSetPreference('customBrightness', customBrightness);
  },

  setLibraryViewMode: (libraryViewMode) => {
    set({ libraryViewMode });
    void dbSetPreference('libraryViewMode', libraryViewMode);
  },

  setLibrarySortBy: (librarySortBy) => {
    set({ librarySortBy });
    void dbSetPreference('librarySortBy', librarySortBy);
  },

  setFitPolicy: (fitPolicy) => {
    set({ fitPolicy });
    void dbSetPreference('fitPolicy', fitPolicy);
  },

  setEpubFontFamily: (epubFontFamily) => {
    set({ epubFontFamily });
    void dbSetPreference('epubFontFamily', epubFontFamily);
  },

  setEpubFontSize: (epubFontSize) => {
    const clamped = Math.min(26, Math.max(14, Math.round(epubFontSize)));
    set({ epubFontSize: clamped });
    void dbSetPreference('epubFontSize', clamped);
  },

  setEpubLineHeight: (epubLineHeight) => {
    const clamped = Math.round(Math.min(2.0, Math.max(1.4, epubLineHeight)) * 20) / 20;
    set({ epubLineHeight: clamped });
    void dbSetPreference('epubLineHeight', clamped);
  },
}));
