import { File, FileMode } from 'expo-file-system';
import JSZip from 'jszip';
import { EpubFontFamily, TocItem } from '@/types';
import { cleanBookTitle } from '@/utils/format';
import { saveThumbnailBytes } from './fileStorage';

export interface ExtractedEpubMetadata {
  title: string;
  author: string | null;
  chapterCount: number;
  thumbnailPath: string | null;
  isDrmProtected: boolean;
}

export interface EpubSpineItem {
  id: string;
  href: string; // normalized zip path
}

export interface LoadedEpub {
  zip: JSZip;
  opfDir: string;
  spine: EpubSpineItem[];
  toc: TocItem[];
  chapterTitles: Record<number, string>;
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveZipPath(baseDir: string, relativeHref: string): string {
  const cleanHref = decodeURIComponent(relativeHref.split('#')[0].split('?')[0]);
  const combined = baseDir ? `${baseDir}/${cleanHref}` : cleanHref;
  const parts = combined.split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

function getDirName(zipPath: string): string {
  const idx = zipPath.lastIndexOf('/');
  return idx === -1 ? '' : zipPath.slice(0, idx);
}

function getAttr(tag: string, attrName: string): string | null {
  const regex = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = tag.match(regex);
  return match ? (match[1] ?? match[2] ?? null) : null;
}

function findZipFile(zip: JSZip, targetPath: string): JSZip.JSZipObject | null {
  const direct = zip.file(targetPath);
  if (direct) return direct;
  const lower = targetPath.toLowerCase();
  const key = Object.keys(zip.files).find((k) => k.toLowerCase() === lower);
  return key ? zip.file(key) : null;
}

function hasDrmEncryption(encryptionXml: string): boolean {
  if (!encryptionXml.includes('EncryptedData')) return false;
  // Font obfuscation uses idpf/adobe font algorithms, which are not book DRM
  const stripped = encryptionXml
    .replace(/http:\/\/www\.idpf\.org\/2008\/embedding/gi, '')
    .replace(/http:\/\/ns\.adobe\.com\/pdf\/enc#RC/gi, '');
  const algoMatches = stripped.match(/Algorithm\s*=\s*["'][^"']+["']/gi) ?? [];
  return algoMatches.some(
    (m) =>
      m.toLowerCase().includes('aes') ||
      m.toLowerCase().includes('rsa') ||
      m.toLowerCase().includes('tripledes')
  );
}

export async function validateZipHeader(fileUri: string): Promise<boolean> {
  try {
    const file = new File(fileUri);
    if (!file.exists) return false;
    const handle = file.open(FileMode.ReadOnly);
    try {
      const bytes = await handle.readBytes(4);
      // ZIP local file header magic: PK\x03\x04
      return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
    } finally {
      handle.close();
    }
  } catch {
    return false;
  }
}

interface ParsedOpf {
  opfDir: string;
  title: string | null;
  author: string | null;
  manifest: Map<string, { href: string; mediaType: string; properties: string }>;
  spine: EpubSpineItem[];
  coverHref: string | null;
  coverMediaType: string | null;
  navHref: string | null;
  ncxHref: string | null;
}

async function parseOpf(zip: JSZip): Promise<ParsedOpf> {
  const containerFile = findZipFile(zip, 'META-INF/container.xml');
  if (!containerFile) {
    throw new Error('This EPUB is missing META-INF/container.xml.');
  }
  const containerXml = await containerFile.async('text');
  const rootfileMatch = containerXml.match(/<rootfile[^>]*full-path\s*=\s*["']([^"']+)["']/i);
  if (!rootfileMatch?.[1]) {
    throw new Error('Could not locate the EPUB package document.');
  }

  const opfPath = rootfileMatch[1];
  const opfDir = getDirName(opfPath);
  const opfFile = findZipFile(zip, opfPath);
  if (!opfFile) {
    throw new Error('EPUB package file could not be read.');
  }

  const opfXml = await opfFile.async('text');

  // Extract title & author
  const titleMatch = opfXml.match(/<(?:dc:)?title\b[^>]*>([\s\S]*?)<\/(?:dc:)?title>/i);
  const authorMatch = opfXml.match(/<(?:dc:)?creator\b[^>]*>([\s\S]*?)<\/(?:dc:)?creator>/i);
  const title = titleMatch?.[1] ? decodeXmlEntities(titleMatch[1].replace(/<[^>]+>/g, '')) : null;
  const author = authorMatch?.[1]
    ? decodeXmlEntities(authorMatch[1].replace(/<[^>]+>/g, ''))
    : null;

  // Extract manifest items
  const manifest = new Map<string, { href: string; mediaType: string; properties: string }>();
  const itemRegex = /<item\b[^>]*>/gi;
  let itemMatch: RegExpExecArray | null;
  while ((itemMatch = itemRegex.exec(opfXml)) !== null) {
    const tag = itemMatch[0];
    const id = getAttr(tag, 'id');
    const href = getAttr(tag, 'href');
    const mediaType = getAttr(tag, 'media-type') ?? '';
    const properties = getAttr(tag, 'properties') ?? '';
    if (id && href) {
      manifest.set(id, {
        href: resolveZipPath(opfDir, href),
        mediaType,
        properties,
      });
    }
  }

  // Extract spine order
  const spine: EpubSpineItem[] = [];
  const itemrefRegex = /<itemref\b[^>]*>/gi;
  let refMatch: RegExpExecArray | null;
  while ((refMatch = itemrefRegex.exec(opfXml)) !== null) {
    const idref = getAttr(refMatch[0], 'idref');
    if (idref && manifest.has(idref)) {
      spine.push({ id: idref, href: manifest.get(idref)!.href });
    }
  }

  // Locate cover image (EPUB 3 properties="cover-image" -> EPUB 2 meta cover -> id heuristic)
  let coverHref: string | null = null;
  let coverMediaType: string | null = null;

  for (const entry of manifest.values()) {
    if (entry.properties.split(/\s+/).includes('cover-image')) {
      coverHref = entry.href;
      coverMediaType = entry.mediaType;
      break;
    }
  }

  if (!coverHref) {
    const metaCoverMatch =
      opfXml.match(/<meta\b[^>]*name\s*=\s*["']cover["'][^>]*content\s*=\s*["']([^"']+)["']/i) ??
      opfXml.match(/<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*name\s*=\s*["']cover["']/i);
    const coverId = metaCoverMatch?.[1];
    if (coverId && manifest.has(coverId)) {
      const entry = manifest.get(coverId)!;
      if (entry.mediaType.startsWith('image/')) {
        coverHref = entry.href;
        coverMediaType = entry.mediaType;
      }
    }
  }

  if (!coverHref) {
    for (const [id, entry] of manifest.entries()) {
      if (
        entry.mediaType.startsWith('image/') &&
        (id.toLowerCase().includes('cover') || entry.href.toLowerCase().includes('cover'))
      ) {
        coverHref = entry.href;
        coverMediaType = entry.mediaType;
        break;
      }
    }
  }

  // Locate TOC (EPUB 3 nav or EPUB 2 toc.ncx)
  let navHref: string | null = null;
  let ncxHref: string | null = null;
  for (const entry of manifest.values()) {
    if (!navHref && entry.properties.split(/\s+/).includes('nav')) {
      navHref = entry.href;
    }
    if (!ncxHref && entry.mediaType === 'application/x-dtbncx+xml') {
      ncxHref = entry.href;
    }
  }

  return {
    opfDir,
    title,
    author,
    manifest,
    spine,
    coverHref,
    coverMediaType,
    navHref,
    ncxHref,
  };
}

export async function extractEpubMetadata(
  fileUri: string,
  fileName: string,
  bookId: string
): Promise<ExtractedEpubMetadata> {
  const fallbackTitle = cleanBookTitle(fileName);
  const file = new File(fileUri);
  const bytes = await file.bytes();
  const zip = await JSZip.loadAsync(bytes);

  const encFile = findZipFile(zip, 'META-INF/encryption.xml');
  if (encFile) {
    const encXml = await encFile.async('text');
    if (hasDrmEncryption(encXml)) {
      return {
        title: fallbackTitle,
        author: null,
        chapterCount: 0,
        thumbnailPath: null,
        isDrmProtected: true,
      };
    }
  }

  const opf = await parseOpf(zip);
  let thumbnailPath: string | null = null;

  if (opf.coverHref) {
    const coverEntry = findZipFile(zip, opf.coverHref);
    if (coverEntry) {
      const coverBytes = await coverEntry.async('uint8array');
      const ext = opf.coverMediaType?.includes('png') ? 'png' : 'jpg';
      thumbnailPath = await saveThumbnailBytes(coverBytes, bookId, ext);
    }
  }

  return {
    title: opf.title && opf.title.length > 0 ? opf.title : fallbackTitle,
    author: opf.author && opf.author.length > 0 ? opf.author : null,
    chapterCount: opf.spine.length,
    thumbnailPath,
    isDrmProtected: false,
  };
}

async function parseToc(
  zip: JSZip,
  opf: ParsedOpf
): Promise<{ toc: TocItem[]; chapterTitles: Record<number, string> }> {
  const spineMap = new Map<string, number>();
  opf.spine.forEach((item, idx) => {
    spineMap.set(item.href.toLowerCase(), idx + 1);
  });

  const toc: TocItem[] = [];
  const chapterTitles: Record<number, string> = {};

  // Prefer EPUB 3 nav.xhtml
  if (opf.navHref) {
    const navFile = findZipFile(zip, opf.navHref);
    if (navFile) {
      const navHtml = await navFile.async('text');
      const navDir = getDirName(opf.navHref);
      const navBlockMatch = navHtml.match(/<nav\b[^>]*epub:type\s*=\s*["']toc["'][^>]*>([\s\S]*?)<\/nav>/i);
      const block = navBlockMatch?.[1] ?? navHtml;
      const linkRegex = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let m: RegExpExecArray | null;
      while ((m = linkRegex.exec(block)) !== null) {
        const resolved = resolveZipPath(navDir, m[1]).toLowerCase();
        const page = spineMap.get(resolved);
        const label = decodeXmlEntities(m[2].replace(/<[^>]+>/g, ''));
        if (page && label) {
          toc.push({ title: label, page });
          if (!chapterTitles[page]) chapterTitles[page] = label;
        }
      }
    }
  }

  // Fallback to EPUB 2 toc.ncx
  if (toc.length === 0 && opf.ncxHref) {
    const ncxFile = findZipFile(zip, opf.ncxHref);
    if (ncxFile) {
      const ncxXml = await ncxFile.async('text');
      const ncxDir = getDirName(opf.ncxHref);
      const navPointRegex =
        /<navPoint\b[^>]*>[\s\S]*?<text>([\s\S]*?)<\/text>[\s\S]*?<content\b[^>]*src\s*=\s*["']([^"']+)["']/gi;
      let m: RegExpExecArray | null;
      while ((m = navPointRegex.exec(ncxXml)) !== null) {
        const label = decodeXmlEntities(m[1].replace(/<[^>]+>/g, ''));
        const resolved = resolveZipPath(ncxDir, m[2]).toLowerCase();
        const page = spineMap.get(resolved);
        if (page && label) {
          toc.push({ title: label, page });
          if (!chapterTitles[page]) chapterTitles[page] = label;
        }
      }
    }
  }

  return { toc, chapterTitles };
}

export async function loadEpubBook(fileUri: string): Promise<LoadedEpub> {
  const file = new File(fileUri);
  const bytes = await file.bytes();
  const zip = await JSZip.loadAsync(bytes);
  const opf = await parseOpf(zip);
  const { toc, chapterTitles } = await parseToc(zip, opf);

  return {
    zip,
    opfDir: opf.opfDir,
    spine: opf.spine,
    toc,
    chapterTitles,
  };
}

function guessMimeType(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export interface EpubRenderOptions {
  backgroundColor: string;
  textColor: string;
  mutedColor: string;
  accentColor: string;
  borderColor: string;
  fontFamily: EpubFontFamily;
  fontSize: number;
  lineHeight: number;
  initialScrollRatio: number;
  topInset: number;
  bottomInset: number;
}

export async function renderEpubChapterHtml(
  book: LoadedEpub,
  chapterNumber: number,
  options: EpubRenderOptions
): Promise<string> {
  const idx = Math.max(0, Math.min(book.spine.length - 1, chapterNumber - 1));
  const spineItem = book.spine[idx];
  if (!spineItem) {
    return `<!doctype html><html><body style="background:${options.backgroundColor};color:${options.textColor};font-family:Georgia,serif;padding:48px 24px;">Chapter unavailable.</body></html>`;
  }

  const chapterFile = findZipFile(book.zip, spineItem.href);
  const rawHtml = chapterFile ? await chapterFile.async('text') : '<p>Unable to load chapter.</p>';
  const chapterDir = getDirName(spineItem.href);

  // Extract body inner HTML and strip script tags
  const bodyMatch = rawHtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  let bodyContent = (bodyMatch?.[1] ?? rawHtml).replace(/<script\b[\s\S]*?<\/script>/gi, '');

  // Inline local images from the EPUB archive as base64 data URIs
  const imgMatches = [...bodyContent.matchAll(/(src|xlink:href)\s*=\s*["']([^"']+)["']/gi)];
  const replacements = new Map<string, string>();

  for (const m of imgMatches) {
    const rawRef = m[2];
    if (
      !rawRef ||
      rawRef.startsWith('data:') ||
      rawRef.startsWith('http:') ||
      rawRef.startsWith('https:') ||
      rawRef.startsWith('#')
    ) {
      continue;
    }
    const resolved = resolveZipPath(chapterDir, rawRef);
    if (replacements.has(rawRef)) continue;

    const assetFile = findZipFile(book.zip, resolved);
    if (assetFile) {
      const lower = resolved.toLowerCase();
      if (
        lower.endsWith('.jpg') ||
        lower.endsWith('.jpeg') ||
        lower.endsWith('.png') ||
        lower.endsWith('.gif') ||
        lower.endsWith('.webp') ||
        lower.endsWith('.svg')
      ) {
        try {
          const b64 = await assetFile.async('base64');
          replacements.set(rawRef, `data:${guessMimeType(resolved)};base64,${b64}`);
        } catch {
          // Skip unreadable image asset
        }
      }
    }
  }

  for (const [rawRef, dataUri] of replacements.entries()) {
    bodyContent = bodyContent.split(`"${rawRef}"`).join(`"${dataUri}"`);
    bodyContent = bodyContent.split(`'${rawRef}'`).join(`'${dataUri}'`);
  }

  // Rewrite internal chapter links so tapping them navigates via bridge
  const spineLookup: Record<string, number> = {};
  book.spine.forEach((item, i) => {
    spineLookup[item.href.toLowerCase()] = i + 1;
  });

  bodyContent = bodyContent.replace(
    /<a\b([^>]*)href\s*=\s*["']([^"']+)["']([^>]*)>/gi,
    (full, pre, href, post) => {
      if (href.startsWith('http:') || href.startsWith('https:') || href.startsWith('mailto:')) {
        return full;
      }
      const targetPath = resolveZipPath(chapterDir, href).toLowerCase();
      const targetChapter = spineLookup[targetPath];
      if (targetChapter) {
        return `<a${pre}href="#" data-folio-chapter="${targetChapter}"${post}>`;
      }
      return full;
    }
  );

  const fontStack =
    options.fontFamily === 'sans'
      ? `-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif`
      : options.fontFamily === 'publisher'
        ? `Georgia, 'Times New Roman', serif`
        : `Georgia, 'Lora', 'Palatino Linotype', 'Book Antiqua', serif`;

  const hasPrev = chapterNumber > 1;
  const hasNext = chapterNumber < book.spine.length;
  const clampedScroll = Math.max(0, Math.min(1, options.initialScrollRatio || 0));

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=2.0, user-scalable=yes" />
<style>
  * {
    box-sizing: border-box;
    -webkit-tap-highlight-color: transparent;
  }
  html, body {
    margin: 0;
    padding: 0;
    background-color: ${options.backgroundColor} !important;
    color: ${options.textColor} !important;
    font-family: ${fontStack};
    font-size: ${options.fontSize}px;
    line-height: ${options.lineHeight};
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
    word-wrap: break-word;
    overflow-wrap: break-word;
  }
  body {
    padding: ${Math.max(options.topInset + 28, 48)}px 24px ${Math.max(options.bottomInset + 40, 64)}px 24px;
    max-width: 680px;
    margin: 0 auto;
  }
  p, div, span, li, blockquote, td, th, dd, dt {
    color: ${options.textColor} !important;
    background-color: transparent !important;
    font-family: ${options.fontFamily === 'publisher' ? 'inherit' : fontStack} !important;
    line-height: ${options.lineHeight} !important;
  }
  h1, h2, h3, h4, h5, h6 {
    color: ${options.textColor} !important;
    font-family: Georgia, 'Lora', serif !important;
    font-weight: 500;
    line-height: 1.3 !important;
    margin-top: 1.4em;
    margin-bottom: 0.6em;
  }
  p {
    margin: 0 0 0.9em 0;
  }
  a {
    color: ${options.accentColor} !important;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  img, svg {
    max-width: 100% !important;
    height: auto !important;
    display: block;
    margin: 1.2em auto;
    border-radius: 3px;
  }
  blockquote {
    margin: 1.2em 0;
    padding-left: 16px;
    border-left: 2px solid ${options.borderColor};
    font-style: italic;
  }
  hr {
    border: none;
    border-top: 1px solid ${options.borderColor};
    margin: 2em auto;
    width: 40%;
  }
  .folio-chapter-nav {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-top: 44px;
    padding-top: 20px;
    border-top: 1px solid ${options.borderColor};
    font-family: -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
    font-size: 14px;
  }
  .folio-nav-btn {
    padding: 10px 16px;
    border-radius: 8px;
    border: 1px solid ${options.borderColor};
    background: transparent;
    color: ${options.textColor} !important;
    font-size: 14px;
    font-weight: 500;
    text-decoration: none !important;
  }
  .folio-nav-btn.primary {
    background: ${options.accentColor};
    border-color: ${options.accentColor};
    color: #FCFBF8 !important;
  }
</style>
</head>
<body>
  <article id="folio-content">${bodyContent}</article>
  <div class="folio-chapter-nav">
    ${hasPrev ? `<a href="#" class="folio-nav-btn" data-folio-chapter="${chapterNumber - 1}">← Previous</a>` : '<span></span>'}
    ${hasNext ? `<a href="#" class="folio-nav-btn primary" data-folio-chapter="${chapterNumber + 1}">Next chapter →</a>` : `<span style="color:${options.mutedColor};font-size:13px;">End of book</span>`}
  </div>
  <script>
    (function() {
      var initialRatio = ${clampedScroll};
      var restored = false;

      function restoreScroll() {
        if (restored || initialRatio <= 0) return;
        var maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        if (maxScroll > 0) {
          window.scrollTo(0, Math.round(maxScroll * initialRatio));
          restored = true;
        }
      }

      window.addEventListener('DOMContentLoaded', function() {
        setTimeout(restoreScroll, 40);
      });
      window.addEventListener('load', function() {
        setTimeout(restoreScroll, 80);
      });

      var scrollTimer = null;
      window.addEventListener('scroll', function() {
        if (scrollTimer) clearTimeout(scrollTimer);
        scrollTimer = setTimeout(function() {
          var maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
          var ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
          window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'scroll',
            ratio: ratio
          }));
        }, 180);
      }, { passive: true });

      document.addEventListener('click', function(e) {
        var target = e.target;
        while (target && target !== document.body) {
          if (target.tagName === 'A') {
            var ch = target.getAttribute('data-folio-chapter');
            if (ch) {
              e.preventDefault();
              window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'chapter',
                chapter: parseInt(ch, 10)
              }));
              return;
            }
            return;
          }
          target = target.parentElement;
        }
        window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'tap'
        }));
      });
    })();
  </script>
</body>
</html>`;
}
