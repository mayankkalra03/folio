import { create } from 'zustand';
import {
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
}

const defaults: UserPreferences = {
  theme: 'system',
  readingMode: 'vertical',
  keepScreenAwake: true,
  customBrightness: null,
  libraryViewMode: 'grid',
  librarySortBy: 'recent_opened',
  fitPolicy: 0,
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
}));
