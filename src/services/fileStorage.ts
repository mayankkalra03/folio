import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

function ensureDirectory(dir: Directory): Directory {
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function getBooksDirectory(): Directory {
  return ensureDirectory(new Directory(Paths.document, 'books'));
}

export function getThumbnailsDirectory(): Directory {
  return ensureDirectory(new Directory(Paths.document, 'thumbnails'));
}

export async function copyBookToStorage(
  source: File | string,
  bookId: string,
  extension: 'pdf' | 'epub' = 'pdf'
): Promise<{
  uri: string;
  size: number;
}> {
  const booksDir = getBooksDirectory();
  const sourceFile = typeof source === 'string' ? new File(source) : source;
  const destFile = new File(booksDir, `${bookId}.${extension}`);

  if (destFile.exists) {
    destFile.delete();
  }

  try {
    await sourceFile.copy(destFile);
  } catch {
    // Fallback for Android SAF content:// URIs where direct copy may fail
    const bytes = await sourceFile.bytes();
    await destFile.write(bytes);
  }

  return {
    uri: destFile.uri,
    size: destFile.size || 0,
  };
}

export async function saveThumbnailBytes(
  bytes: Uint8Array,
  bookId: string,
  extension: 'jpg' | 'png' = 'jpg'
): Promise<string | null> {
  try {
    const thumbsDir = getThumbnailsDirectory();
    const destFile = new File(thumbsDir, `${bookId}.${extension}`);
    if (destFile.exists) {
      destFile.delete();
    }
    await destFile.write(bytes);
    return destFile.uri;
  } catch {
    return null;
  }
}

export async function computeFileHash(fileUri: string): Promise<string> {
  const file = new File(fileUri);
  return file.digest('SHA-256');
}

export async function saveThumbnailToStorage(
  tempThumbnailUri: string,
  bookId: string
): Promise<string | null> {
  try {
    const thumbsDir = getThumbnailsDirectory();
    const sourceFile = new File(tempThumbnailUri);
    if (!sourceFile.exists) return null;

    const destFile = new File(thumbsDir, `${bookId}.jpg`);
    if (destFile.exists) {
      destFile.delete();
    }

    await sourceFile.copy(destFile);
    try {
      sourceFile.delete();
    } catch {
      // Ignore cache cleanup errors
    }
    return destFile.uri;
  } catch {
    return null;
  }
}

export function deleteBookFiles(filePath: string, thumbnailPath: string | null): void {
  try {
    const pdfFile = new File(filePath);
    if (pdfFile.exists) {
      pdfFile.delete();
    }
  } catch {
    // Ignore missing file errors
  }

  if (thumbnailPath) {
    try {
      const thumbFile = new File(thumbnailPath);
      if (thumbFile.exists) {
        thumbFile.delete();
      }
    } catch {
      // Ignore missing thumbnail errors
    }
  }
}

export function calculateStorageUsage(): {
  booksBytes: number;
  thumbnailsBytes: number;
  totalBytes: number;
} {
  let booksBytes = 0;
  let thumbnailsBytes = 0;

  try {
    const booksDir = getBooksDirectory();
    for (const item of booksDir.list()) {
      if (item instanceof File) {
        booksBytes += item.size || 0;
      }
    }
  } catch {
    // Directory empty or unreadable
  }

  try {
    const thumbsDir = getThumbnailsDirectory();
    for (const item of thumbsDir.list()) {
      if (item instanceof File) {
        thumbnailsBytes += item.size || 0;
      }
    }
  } catch {
    // Directory empty or unreadable
  }

  return {
    booksBytes,
    thumbnailsBytes,
    totalBytes: booksBytes + thumbnailsBytes,
  };
}

export async function exportLibraryBackupFile(payload: object): Promise<boolean> {
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) return false;

  const dateStamp = new Date().toISOString().slice(0, 10);
  const backupFile = new File(Paths.cache, `folio-library-backup-${dateStamp}.json`);
  if (backupFile.exists) {
    backupFile.delete();
  }
  await backupFile.write(JSON.stringify(payload, null, 2));
  await Sharing.shareAsync(backupFile.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Export Folio Library Backup',
    UTI: 'public.json',
  });
  return true;
}

export function fileExists(uri: string | null): boolean {
  if (!uri) return false;
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}
