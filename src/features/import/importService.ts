import { File } from 'expo-file-system';
import { Book, BookFormat, ImportResult } from '@/types';
import { dbFindBookByHash, dbInsertBook } from '@/database';
import {
  computeFileHash,
  copyBookToStorage,
  deleteBookFiles,
} from '@/services/fileStorage';
import {
  extractPdfMetadata,
  generateBookThumbnail,
  validatePdfHeader,
} from '@/services/pdfMetadata';
import {
  extractEpubMetadata,
  validateZipHeader,
} from '@/services/epubService';
import { consumePendingRestoreForBook } from '@/services/backupService';
import { generateId } from '@/utils/format';

function isMeaningfulFileName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || /^\d+$/.test(trimmed)) return false;
  return (
    trimmed.toLowerCase().endsWith('.pdf') ||
    trimmed.toLowerCase().endsWith('.epub') ||
    trimmed.length > 4
  );
}

function safeDecodeFileName(rawName: string | undefined): string {
  if (!rawName) return 'Untitled';
  try {
    const decoded = decodeURIComponent(rawName);
    const segments = decoded.split(/[/:]/);
    const candidate = segments[segments.length - 1] || '';
    return isMeaningfulFileName(candidate) ? candidate : 'Untitled';
  } catch {
    return isMeaningfulFileName(rawName) ? rawName : 'Untitled';
  }
}

async function detectFormat(uri: string, fileName: string): Promise<BookFormat | null> {
  if (await validatePdfHeader(uri)) return 'pdf';
  if (await validateZipHeader(uri)) return 'epub';
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.epub')) return 'epub';
  return null;
}

export async function pickAndImportPdfs(): Promise<ImportResult | null> {
  const pickerResult = await File.pickFileAsync({
    multipleFiles: true,
    mimeTypes: ['application/pdf', 'application/epub+zip'],
  });

  if (pickerResult.canceled || !pickerResult.result.length) {
    return null;
  }

  const imported: Book[] = [];
  const duplicates: string[] = [];
  const errors: { fileName: string; reason: string }[] = [];

  for (const pickedFile of pickerResult.result) {
    const fileName = safeDecodeFileName(pickedFile.name);
    let storedUri: string | null = null;
    let storedThumb: string | null = null;

    try {
      const bookId = generateId();
      const guessedExt: BookFormat = fileName.toLowerCase().endsWith('.epub') ? 'epub' : 'pdf';
      const copied = await copyBookToStorage(pickedFile, bookId, guessedExt);
      storedUri = copied.uri;

      const format = await detectFormat(copied.uri, fileName);
      if (!format) {
        deleteBookFiles(copied.uri, null);
        storedUri = null;
        errors.push({
          fileName,
          reason: 'This file does not appear to be a valid PDF or EPUB book.',
        });
        continue;
      }

      // If detected format differs from initial guessed extension, rename cleanly
      if (format !== guessedExt) {
        const reCopied = await copyBookToStorage(copied.uri, bookId, format);
        deleteBookFiles(copied.uri, null);
        storedUri = reCopied.uri;
      }

      const fileHash = await computeFileHash(storedUri);
      const existing = await dbFindBookByHash(fileHash);
      if (existing) {
        deleteBookFiles(storedUri, null);
        storedUri = null;
        duplicates.push(existing.title);
        continue;
      }

      if (format === 'epub') {
        const epubMeta = await extractEpubMetadata(storedUri, fileName, bookId);
        storedThumb = epubMeta.thumbnailPath;

        if (epubMeta.isDrmProtected) {
          deleteBookFiles(storedUri, storedThumb);
          storedUri = null;
          storedThumb = null;
          errors.push({
            fileName: epubMeta.title || fileName,
            reason: 'This EPUB is DRM-protected and cannot be opened in Folio.',
          });
          continue;
        }

        const resolvedFileName =
          fileName === 'Untitled' && epubMeta.title !== 'Untitled Book'
            ? `${epubMeta.title}.epub`
            : fileName;

        const book: Book = {
          id: bookId,
          format: 'epub',
          title: epubMeta.title,
          author: epubMeta.author,
          fileName: resolvedFileName,
          filePath: storedUri,
          fileSize: copied.size,
          fileHash,
          thumbnailPath: storedThumb,
          pageCount: epubMeta.chapterCount,
          currentPage: 1,
          currentLocation: '0',
          progress: 0,
          isPasswordProtected: false,
          collectionId: null,
          addedAt: Date.now(),
          lastOpenedAt: null,
        };

        await dbInsertBook(book);
        const restoredBook = await consumePendingRestoreForBook(book);
        imported.push(restoredBook);
      } else {
        const metadata = await extractPdfMetadata(storedUri, fileName, copied.size);
        const resolvedFileName =
          fileName === 'Untitled' && metadata.title !== 'Untitled Book'
            ? `${metadata.title}.pdf`
            : fileName;

        if (!metadata.isPasswordProtected) {
          storedThumb = await generateBookThumbnail(storedUri, bookId);
        }

        const book: Book = {
          id: bookId,
          format: 'pdf',
          title: metadata.title,
          author: metadata.author,
          fileName: resolvedFileName,
          filePath: storedUri,
          fileSize: copied.size,
          fileHash,
          thumbnailPath: storedThumb,
          pageCount: metadata.pageCount,
          currentPage: 1,
          currentLocation: null,
          progress: 0,
          isPasswordProtected: metadata.isPasswordProtected,
          collectionId: null,
          addedAt: Date.now(),
          lastOpenedAt: null,
        };

        await dbInsertBook(book);
        const restoredBook = await consumePendingRestoreForBook(book);
        imported.push(restoredBook);
      }
    } catch (err) {
      if (storedUri) {
        deleteBookFiles(storedUri, storedThumb);
      }
      const message =
        err instanceof Error ? err.message : 'Unable to add this book.';
      errors.push({ fileName, reason: message });
    }
  }

  return { imported, duplicates, errors };
}
