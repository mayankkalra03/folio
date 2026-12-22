import { File } from 'expo-file-system';
import { Book, ImportResult } from '@/types';
import { dbFindBookByHash, dbInsertBook } from '@/database';
import {
  computeFileHash,
  copyPdfToStorage,
  deleteBookFiles,
} from '@/services/fileStorage';
import {
  extractPdfMetadata,
  generateBookThumbnail,
  validatePdfHeader,
} from '@/services/pdfMetadata';
import { generateId } from '@/utils/format';

function isMeaningfulFileName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || /^\d+$/.test(trimmed)) return false;
  return trimmed.toLowerCase().endsWith('.pdf') || trimmed.length > 4;
}

function safeDecodeFileName(rawName: string | undefined): string {
  if (!rawName) return 'Untitled.pdf';
  try {
    const decoded = decodeURIComponent(rawName);
    const segments = decoded.split(/[/:]/);
    const candidate = segments[segments.length - 1] || '';
    return isMeaningfulFileName(candidate) ? candidate : 'Untitled.pdf';
  } catch {
    return isMeaningfulFileName(rawName) ? rawName : 'Untitled.pdf';
  }
}

export async function pickAndImportPdfs(): Promise<ImportResult | null> {
  const pickerResult = await File.pickFileAsync({
    multipleFiles: true,
    mimeTypes: ['application/pdf'],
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
      const copied = await copyPdfToStorage(pickedFile, bookId);
      storedUri = copied.uri;

      const isValidPdf = await validatePdfHeader(copied.uri);
      if (!isValidPdf) {
        deleteBookFiles(copied.uri, null);
        storedUri = null;
        errors.push({
          fileName,
          reason: 'This file does not appear to be a valid PDF document.',
        });
        continue;
      }

      const fileHash = await computeFileHash(copied.uri);
      const existing = await dbFindBookByHash(fileHash);
      if (existing) {
        deleteBookFiles(copied.uri, null);
        storedUri = null;
        duplicates.push(existing.title);
        continue;
      }

      const metadata = await extractPdfMetadata(copied.uri, fileName, copied.size);
      const resolvedFileName =
        fileName === 'Untitled.pdf' && metadata.title !== 'Untitled'
          ? `${metadata.title}.pdf`
          : fileName;

      if (!metadata.isPasswordProtected) {
        storedThumb = await generateBookThumbnail(copied.uri, bookId);
      }

      const book: Book = {
        id: bookId,
        title: metadata.title,
        author: metadata.author,
        fileName: resolvedFileName,
        filePath: copied.uri,
        fileSize: copied.size,
        fileHash,
        thumbnailPath: storedThumb,
        pageCount: metadata.pageCount,
        currentPage: 1,
        progress: 0,
        isPasswordProtected: metadata.isPasswordProtected,
        collectionId: null,
        addedAt: Date.now(),
        lastOpenedAt: null,
      };

      await dbInsertBook(book);
      imported.push(book);
    } catch (err) {
      if (storedUri) {
        deleteBookFiles(storedUri, storedThumb);
      }
      const message =
        err instanceof Error ? err.message : 'Unable to import this PDF file.';
      errors.push({ fileName, reason: message });
    }
  }

  return { imported, duplicates, errors };
}
