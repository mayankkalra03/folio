import { File, FileMode } from 'expo-file-system';
import { PDFDocument } from 'pdf-lib';
import { cleanBookTitle } from '@/utils/format';
import { saveThumbnailToStorage } from './fileStorage';

const MAX_METADATA_PARSE_BYTES = 60 * 1024 * 1024; // 60 MB safe threshold for JS parsing

export interface ExtractedPdfMetadata {
  title: string;
  author: string | null;
  pageCount: number;
  isPasswordProtected: boolean;
}

export async function validatePdfHeader(fileUri: string): Promise<boolean> {
  try {
    const file = new File(fileUri);
    if (!file.exists) return false;

    const handle = file.open(FileMode.ReadOnly);
    try {
      // ISO 32000 allows the %PDF- header to appear anywhere in the first 1024 bytes
      const headerBytes = await handle.readBytes(1024);
      let header = '';
      for (let i = 0; i < headerBytes.length; i++) {
        header += String.fromCharCode(headerBytes[i]);
      }
      return header.includes('%PDF-');
    } finally {
      handle.close();
    }
  } catch {
    return false;
  }
}

export async function extractPdfMetadata(
  fileUri: string,
  fileName: string,
  fileSize: number
): Promise<ExtractedPdfMetadata> {
  const fallbackTitle = cleanBookTitle(fileName);

  // Skip in-JS full byte parsing for very large PDFs to keep memory usage low.
  // The native PDF viewer will supply exact page count when the book is opened.
  if (fileSize > MAX_METADATA_PARSE_BYTES) {
    return {
      title: fallbackTitle,
      author: null,
      pageCount: 0,
      isPasswordProtected: false,
    };
  }

  try {
    const file = new File(fileUri);
    const bytes = await file.bytes();
    const pdfDoc = await PDFDocument.load(bytes, {
      updateMetadata: false,
      ignoreEncryption: false,
    });

    const rawTitle = pdfDoc.getTitle()?.trim();
    const rawAuthor = pdfDoc.getAuthor()?.trim();
    const pageCount = pdfDoc.getPageCount();

    const meaningfulTitle =
      rawTitle &&
      rawTitle.length > 0 &&
      rawTitle.toLowerCase() !== 'untitled' &&
      !rawTitle.toLowerCase().startsWith('microsoft word')
        ? rawTitle
        : fallbackTitle;

    const meaningfulAuthor =
      rawAuthor && rawAuthor.length > 0 && rawAuthor.toLowerCase() !== 'unknown'
        ? rawAuthor
        : null;

    return {
      title: meaningfulTitle,
      author: meaningfulAuthor,
      pageCount,
      isPasswordProtected: false,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message.toLowerCase() : '';
    if (message.includes('encrypted') || message.includes('password')) {
      return {
        title: fallbackTitle,
        author: null,
        pageCount: 0,
        isPasswordProtected: true,
      };
    }

    // If pdf-lib encounters a non-standard PDF structure that native renderers still support,
    // allow import gracefully while keeping metadata honest (no fabricated fields).
    return {
      title: fallbackTitle,
      author: null,
      pageCount: 0,
      isPasswordProtected: false,
    };
  }
}

export async function generateBookThumbnail(
  pdfUri: string,
  bookId: string
): Promise<string | null> {
  try {
    // Dynamically import so Expo Go does not crash when native TurboModule is absent
    const mod = await import('react-native-pdf-thumbnail');
    const PdfThumbnail = mod.default;
    if (!PdfThumbnail || typeof PdfThumbnail.generate !== 'function') {
      return null;
    }

    const result = await PdfThumbnail.generate(pdfUri, 0, {
      maxWidth: 480,
      maxHeight: 720,
      quality: 82,
    });

    if (!result?.uri) return null;
    return await saveThumbnailToStorage(result.uri, bookId);
  } catch {
    return null;
  }
}
