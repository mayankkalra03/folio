# folio.

*A little world of books.*

Folio is a quiet, offline-first personal PDF & EPUB book reader designed around warm paper tones, editorial typography, and personal ownership — with no accounts, no cloud lock-in, and no clutter.

---

## Download

<p>
  <a href="https://github.com/mayankkalra03/folio/releases/latest/download/folio-v1.0.0.apk">
    <img src="https://img.shields.io/badge/Download_APK-v1.0.0-777C63?style=for-the-badge&logo=android&logoColor=FCFBF8" alt="Download Folio APK" />
  </a>
  &nbsp;
  <a href="https://github.com/mayankkalra03/folio/releases/latest">
    <img src="https://img.shields.io/badge/GitHub_Releases-Latest-292923?style=for-the-badge&logo=github&logoColor=EEECE4" alt="GitHub Releases" />
  </a>
</p>

> Download `folio-v1.0.0.apk` directly on Android, or view all versions on [GitHub Releases](https://github.com/mayankkalra03/folio/releases/latest).

---

## Features

- **Personal Library** — Cover-first grid and compact list views for both PDF and EPUB books, real cover thumbnails extracted directly from your books, search, sorting, and custom collections.
- **Immersive Reader** — Native PDF rendering (`Scroll` / `Pages`, pinch & double-tap zoom) and reflowable horizontal swipe-to-flip EPUB reading (typeface, text size, line spacing, and warm paper / dark theme styling), with tap-to-hide toolbars, interactive progress scrubber, table of contents, bookmarks, password-protected PDF support, and in-reader brightness control.
- **Reading Continuity** — Automatic reading-position persistence, a restrained *Continue reading* home view, and recently opened / recently added shelves.
- **Offline-First & Private** — Books are stored locally on your device with duplicate detection, on-device storage overview, and one-tap catalog & bookmark backup export.
- **Adaptive Warm Themes** — Warm paper light mode, deep charcoal dark mode, and automatic system theme support.

---

## Tech Stack

<p>
  <img src="https://img.shields.io/badge/React_Native-292923?style=for-the-badge&logo=react&logoColor=EEECE4" alt="React Native" />
  <img src="https://img.shields.io/badge/Expo-292923?style=for-the-badge&logo=expo&logoColor=EEECE4" alt="Expo" />
  <img src="https://img.shields.io/badge/TypeScript-292923?style=for-the-badge&logo=typescript&logoColor=EEECE4" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Expo_Router-777C63?style=for-the-badge&logo=expo&logoColor=FCFBF8" alt="Expo Router" />
  <img src="https://img.shields.io/badge/SQLite-777C63?style=for-the-badge&logo=sqlite&logoColor=FCFBF8" alt="SQLite" />
  <img src="https://img.shields.io/badge/Zustand-55554E?style=for-the-badge&logo=react&logoColor=FCFBF8" alt="Zustand" />
  <img src="https://img.shields.io/badge/Reanimated-55554E?style=for-the-badge&logo=react&logoColor=FCFBF8" alt="React Native Reanimated" />
  <img src="https://img.shields.io/badge/Lucide_Icons-55554E?style=for-the-badge&logo=lucide&logoColor=FCFBF8" alt="Lucide" />
</p>

---

## Getting Started

### Prerequisites

- **Node.js** 22+
- An [Expo](https://expo.dev) account (free) if building in the cloud with EAS — no local Android Studio or Xcode required.

### Install Dependencies

```bash
npm install
```

*(Includes `.npmrc` with `legacy-peer-deps=true` for Expo SDK 58 peer compatibility.)*

---

## Running the App

Because inline native PDF rendering (`react-native-pdf`) and page-1 cover thumbnails (`react-native-pdf-thumbnail`) use native modules not bundled in Expo Go, an **Expo Development Build** is recommended for the full experience.

### 1. Development Build with Live Reload (Recommended)

Build the Android development APK once in the cloud using EAS:

```bash
npx eas-cli@latest login
npx eas-cli@latest build --profile development --platform android
```

Install the generated `.apk` on your Android phone, then start Metro for instant Fast Refresh:

```bash
npx expo start --dev-client
```

### 2. Standalone Release / Test APK (No PC Required)

Build a self-contained Android `.apk` you can install and share via GitHub Releases:

```bash
npx eas-cli@latest build --profile preview --platform android
```

### 3. Local Native Build (Requires Android Studio / Xcode)

```bash
npx expo run:android
npx expo run:ios
```

### 4. Quick UI Preview in Expo Go

```bash
npx expo start --go
```

In Expo Go, library management, SQLite persistence, PDF import, metadata extraction, bookmarks, and themes work out of the box, and the reader provides a fallback to open imported PDFs in your device's system viewer.

---

## Useful Commands

```bash
npm run typecheck                     # TypeScript check (tsc --noEmit)
npm run lint                          # Expo lint
npx expo start --dev-client --clear   # Clear Metro cache and start dev server
```

---

## License

Personal project — all rights reserved.
