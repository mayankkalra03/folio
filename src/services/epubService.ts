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
  htmlSlice?: string; // pre-sliced body HTML when a bundled spine file is split by TOC anchors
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

  const { spine: splitSpine } = await buildSplitSpineAndToc(zip, opf);

  return {
    title: opf.title && opf.title.length > 0 ? opf.title : fallbackTitle,
    author: opf.author && opf.author.length > 0 ? opf.author : null,
    chapterCount: splitSpine.length,
    thumbnailPath,
    isDrmProtected: false,
  };
}

interface RawTocEntry {
  title: string;
  href: string; // lowercase normalized zip path
  anchor?: string;
}

async function extractRawTocEntries(zip: JSZip, opf: ParsedOpf): Promise<RawTocEntry[]> {
  const entries: RawTocEntry[] = [];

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
        const rawHref = m[1];
        const hashIdx = rawHref.indexOf('#');
        const anchor = hashIdx !== -1 ? decodeURIComponent(rawHref.slice(hashIdx + 1)) : undefined;
        const resolved = resolveZipPath(navDir, rawHref).toLowerCase();
        const label = decodeXmlEntities(m[2].replace(/<[^>]+>/g, ''));
        if (resolved && label) {
          entries.push({ title: label, href: resolved, anchor });
        }
      }
    }
  }

  // Fallback to EPUB 2 toc.ncx
  if (entries.length === 0 && opf.ncxHref) {
    const ncxFile = findZipFile(zip, opf.ncxHref);
    if (ncxFile) {
      const ncxXml = await ncxFile.async('text');
      const ncxDir = getDirName(opf.ncxHref);
      const navPointRegex =
        /<navPoint\b[^>]*>[\s\S]*?<text>([\s\S]*?)<\/text>[\s\S]*?<content\b[^>]*src\s*=\s*["']([^"']+)["']/gi;
      let m: RegExpExecArray | null;
      while ((m = navPointRegex.exec(ncxXml)) !== null) {
        const label = decodeXmlEntities(m[1].replace(/<[^>]+>/g, ''));
        const rawSrc = m[2];
        const hashIdx = rawSrc.indexOf('#');
        const anchor = hashIdx !== -1 ? decodeURIComponent(rawSrc.slice(hashIdx + 1)) : undefined;
        const resolved = resolveZipPath(ncxDir, rawSrc).toLowerCase();
        if (resolved && label) {
          entries.push({ title: label, href: resolved, anchor });
        }
      }
    }
  }

  return entries;
}

function findAnchorSplitOffset(bodyHtml: string, anchorId: string): number {
  const escaped = anchorId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const attrRegex = new RegExp(`(?:id|name)\\s*=\\s*["']${escaped}["']`, 'i');
  const match = attrRegex.exec(bodyHtml);
  if (!match) return -1;
  // Walk backward to the opening '<' of the tag carrying this id/name
  const tagStart = bodyHtml.lastIndexOf('<', match.index);
  return tagStart >= 0 ? tagStart : match.index;
}

async function buildSplitSpineAndToc(
  zip: JSZip,
  opf: ParsedOpf
): Promise<{
  spine: EpubSpineItem[];
  toc: TocItem[];
  chapterTitles: Record<number, string>;
}> {
  const rawToc = await extractRawTocEntries(zip, opf);

  // Group TOC anchors by spine href
  const anchorsByHref = new Map<string, RawTocEntry[]>();
  for (const entry of rawToc) {
    const list = anchorsByHref.get(entry.href) ?? [];
    list.push(entry);
    anchorsByHref.set(entry.href, list);
  }

  const expandedSpine: EpubSpineItem[] = [];
  // Map (href, anchor?) -> 1-based expanded chapter index
  const exactLookup = new Map<string, number>();
  const hrefFallback = new Map<string, number>();

  for (const item of opf.spine) {
    const hrefLower = item.href.toLowerCase();
    const tocEntries = anchorsByHref.get(hrefLower) ?? [];
    const distinctAnchored = tocEntries.filter((e) => Boolean(e.anchor));

    if (distinctAnchored.length >= 2) {
      const file = findZipFile(zip, item.href);
      const rawHtml = file ? await file.async('text') : '';
      const bodyMatch = rawHtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
      const bodyHtml = bodyMatch?.[1] ?? rawHtml;

      // Locate unique split offsets in document order
      const cuts: { offset: number; anchor: string; title: string }[] = [];
      const seenOffsets = new Set<number>();
      for (const e of distinctAnchored) {
        const off = findAnchorSplitOffset(bodyHtml, e.anchor!);
        if (off >= 0 && !seenOffsets.has(off)) {
          seenOffsets.add(off);
          cuts.push({ offset: off, anchor: e.anchor!, title: e.title });
        }
      }
      cuts.sort((a, b) => a.offset - b.offset);

      if (cuts.length >= 2) {
        // Optional preamble before first anchor if it has meaningful visible text
        const preamble = bodyHtml.slice(0, cuts[0].offset).trim();
        const preambleText = preamble.replace(/<[^>]+>/g, '').trim();
        if (preambleText.length > 20 || /<img\b/i.test(preamble)) {
          expandedSpine.push({
            id: `${item.id}__pre`,
            href: item.href,
            htmlSlice: preamble,
          });
          if (!hrefFallback.has(hrefLower)) {
            hrefFallback.set(hrefLower, expandedSpine.length);
          }
        }

        for (let i = 0; i < cuts.length; i++) {
          const start = cuts[i].offset;
          const end = i + 1 < cuts.length ? cuts[i + 1].offset : bodyHtml.length;
          const slice = bodyHtml.slice(start, end);
          expandedSpine.push({
            id: `${item.id}__${i}`,
            href: item.href,
            htmlSlice: slice,
          });
          const chapterNum = expandedSpine.length;
          exactLookup.set(`${hrefLower}#${cuts[i].anchor.toLowerCase()}`, chapterNum);
          if (!hrefFallback.has(hrefLower)) {
            hrefFallback.set(hrefLower, chapterNum);
          }
        }
        continue;
      }
    }

    expandedSpine.push(item);
    const chapterNum = expandedSpine.length;
    if (!hrefFallback.has(hrefLower)) {
      hrefFallback.set(hrefLower, chapterNum);
    }
    for (const e of tocEntries) {
      if (e.anchor) {
        exactLookup.set(`${hrefLower}#${e.anchor.toLowerCase()}`, chapterNum);
      }
    }
  }

  const toc: TocItem[] = [];
  const chapterTitles: Record<number, string> = {};

  for (const entry of rawToc) {
    const key = entry.anchor ? `${entry.href}#${entry.anchor.toLowerCase()}` : '';
    const page = (key ? exactLookup.get(key) : undefined) ?? hrefFallback.get(entry.href);
    if (page) {
      // Only attach anchor if multiple TOC entries still share this chapter
      toc.push({
        title: entry.title,
        page,
        ...(entry.anchor && !expandedSpine[page - 1]?.htmlSlice ? { anchor: entry.anchor } : {}),
      });
      if (!chapterTitles[page]) {
        chapterTitles[page] = entry.title;
      }
    }
  }

  return { spine: expandedSpine, toc, chapterTitles };
}

export async function loadEpubBook(fileUri: string): Promise<LoadedEpub> {
  const file = new File(fileUri);
  const bytes = await file.bytes();
  const zip = await JSZip.loadAsync(bytes);
  const opf = await parseOpf(zip);
  const { spine, toc, chapterTitles } = await buildSplitSpineAndToc(zip, opf);

  return {
    zip,
    opfDir: opf.opfDir,
    spine,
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
  initialAnchor?: string | null;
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

  let bodyContent: string;
  if (spineItem.htmlSlice !== undefined) {
    bodyContent = spineItem.htmlSlice.replace(/<script\b[\s\S]*?<\/script>/gi, '');
  } else {
    const chapterFile = findZipFile(book.zip, spineItem.href);
    const rawHtml = chapterFile ? await chapterFile.async('text') : '<p>Unable to load chapter.</p>';
    const bodyMatch = rawHtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    bodyContent = (bodyMatch?.[1] ?? rawHtml).replace(/<script\b[\s\S]*?<\/script>/gi, '');
  }
  const chapterDir = getDirName(spineItem.href);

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
      const hashIdx = href.indexOf('#');
      const frag = hashIdx !== -1 ? decodeURIComponent(href.slice(hashIdx + 1)) : '';
      if (href.startsWith('#') && frag) {
        return `<a${pre}href="#" data-folio-chapter="${chapterNumber}" data-folio-anchor="${frag.replace(/"/g, '&quot;')}"${post}>`;
      }
      const targetPath = resolveZipPath(chapterDir, href).toLowerCase();
      const targetChapter = spineLookup[targetPath];
      if (targetChapter) {
        const anchorAttr = frag ? ` data-folio-anchor="${frag.replace(/"/g, '&quot;')}"` : '';
        return `<a${pre}href="#" data-folio-chapter="${targetChapter}"${anchorAttr}${post}>`;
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

  const clampedScroll = Math.max(0, Math.min(1, options.initialScrollRatio || 0));
  const initialAnchorJson = JSON.stringify(options.initialAnchor ?? null);
  const padTop = Math.max(options.topInset, 28);
  const padBottom = Math.max(options.bottomInset, 32);

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  * {
    box-sizing: border-box;
    -webkit-tap-highlight-color: transparent;
  }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background-color: ${options.backgroundColor} !important;
    color: ${options.textColor} !important;
    font-family: ${fontStack};
    font-size: ${options.fontSize}px;
    line-height: ${options.lineHeight};
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
    overflow-wrap: break-word;
    word-wrap: break-word;
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;
  }
  #folio-viewport {
    position: fixed;
    top: ${padTop}px;
    bottom: ${padBottom}px;
    left: 0;
    right: 0;
    overflow: hidden;
    opacity: 0;
    transition: opacity 90ms ease-out;
  }
  #folio-viewport.ready {
    opacity: 1;
  }
  #folio-track {
    height: 100%;
    padding: 0 24px;
    column-fill: auto;
    column-gap: 48px;
    -webkit-column-gap: 48px;
    will-change: transform;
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
    margin-top: 0.8em;
    margin-bottom: 0.6em;
    break-after: avoid;
    -webkit-column-break-after: avoid;
  }
  p {
    margin: 0 0 0.55em 0;
    text-align: left;
    orphans: 2;
    widows: 2;
  }
  p + p {
    text-indent: 1.3em;
  }
  a {
    color: ${options.accentColor} !important;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  img, svg {
    max-width: 100% !important;
    max-height: 82vh !important;
    width: auto !important;
    height: auto !important;
    object-fit: contain;
    display: block;
    margin: 0.8em auto;
    border-radius: 3px;
    break-inside: avoid;
    -webkit-column-break-inside: avoid;
  }
  blockquote {
    margin: 1em 0;
    padding-left: 14px;
    border-left: 2px solid ${options.borderColor};
    font-style: italic;
  }
  hr {
    border: none;
    border-top: 1px solid ${options.borderColor};
    margin: 1.4em auto;
    width: 36%;
  }
</style>
</head>
<body>
  <div id="folio-viewport">
    <article id="folio-track">${bodyContent}</article>
  </div>
  <script>
    (function() {
      var track = document.getElementById('folio-track');
      var viewport = document.getElementById('folio-viewport');
      var chapterNum = ${chapterNumber};
      var totalChapters = ${book.spine.length};
      var initialRatio = ${clampedScroll};
      var pendingAnchor = ${initialAnchorJson};
      var pageStride = Math.floor(window.innerWidth || document.documentElement.clientWidth || 360);
      var currentPage = 0;
      var currentOffset = 0;
      var totalPages = 1;
      var initialized = false;
      var animFrame = null;

      function post(payload) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }

      function setOffset(offset) {
        currentOffset = offset;
        var tx = 'translate3d(' + (-offset) + 'px, 0, 0)';
        track.style.transform = tx;
        track.style.webkitTransform = tx;
      }

      function computeTotalPages() {
        return Math.max(1, Math.ceil((track.scrollWidth - 4) / pageStride));
      }

      function findAnchorPage(anchorId) {
        if (!anchorId) return null;
        var el = document.getElementById(anchorId) || document.querySelector('[name="' + anchorId.replace(/"/g, '') + '"]');
        if (!el) return null;
        var vpRect = viewport.getBoundingClientRect();
        var elRect = el.getBoundingClientRect();
        var absoluteLeft = (elRect.left - vpRect.left) + currentOffset;
        return Math.min(totalPages - 1, Math.max(0, Math.floor(absoluteLeft / pageStride)));
      }

      function animateScrollTo(targetLeft, durationMs) {
        if (animFrame) cancelAnimationFrame(animFrame);
        if (!durationMs) {
          setOffset(targetLeft);
          return;
        }
        var startLeft = currentOffset;
        var delta = targetLeft - startLeft;
        if (Math.abs(delta) < 1) {
          setOffset(targetLeft);
          return;
        }
        var startTs = performance.now();
        function step(now) {
          var t = Math.min(1, (now - startTs) / durationMs);
          var ease = 1 - Math.pow(1 - t, 3);
          setOffset(Math.round(startLeft + delta * ease));
          if (t < 1) {
            animFrame = requestAnimationFrame(step);
          } else {
            setOffset(targetLeft);
            animFrame = null;
          }
        }
        animFrame = requestAnimationFrame(step);
      }

      function layoutPages(preserveRatio) {
        var vw = Math.floor(window.innerWidth || document.documentElement.clientWidth || 360);
        var colW = Math.max(100, vw - 48);
        pageStride = colW + 48;
        viewport.scrollLeft = 0;
        viewport.style.width = pageStride + 'px';
        track.style.width = pageStride + 'px';
        track.style.columnWidth = colW + 'px';
        track.style.webkitColumnWidth = colW + 'px';
        track.style.height = viewport.clientHeight + 'px';

        var computedTotal = computeTotalPages();

        if (initialized && computedTotal === totalPages && typeof preserveRatio === 'undefined') {
          return;
        }
        totalPages = computedTotal;

        if (!initialized) {
          var anchorPage = pendingAnchor ? findAnchorPage(pendingAnchor) : null;
          if (anchorPage !== null) {
            currentPage = anchorPage;
          } else if (initialRatio >= 0.999) {
            currentPage = totalPages - 1;
          } else {
            currentPage = Math.min(totalPages - 1, Math.max(0, Math.round(initialRatio * (totalPages - 1))));
          }
          initialized = true;
        } else if (pendingAnchor) {
          var reAnchor = findAnchorPage(pendingAnchor);
          if (reAnchor !== null) currentPage = reAnchor;
        } else if (typeof preserveRatio === 'number') {
          currentPage = Math.min(totalPages - 1, Math.max(0, Math.round(preserveRatio * (totalPages - 1))));
        } else {
          currentPage = Math.min(totalPages - 1, Math.max(0, currentPage));
        }

        animateScrollTo(currentPage * pageStride, 0);
        reportPage();
        if (!viewport.classList.contains('ready')) {
          requestAnimationFrame(function() {
            viewport.classList.add('ready');
          });
        }
      }

      window.__folioJumpAnchor = function(anchorId) {
        var p = findAnchorPage(anchorId);
        if (p !== null) {
          currentPage = p;
          animateScrollTo(currentPage * pageStride, 0);
          reportPage();
        }
      };

      function reportPage() {
        var ratio = totalPages > 1 ? currentPage / (totalPages - 1) : 1;
        post({
          type: 'page',
          page: currentPage + 1,
          totalPages: totalPages,
          ratio: ratio
        });
      }

      function goNext() {
        if (currentPage < totalPages - 1) {
          currentPage += 1;
          animateScrollTo(currentPage * pageStride, 190);
          reportPage();
        } else if (chapterNum < totalChapters) {
          viewport.style.opacity = '0';
          post({ type: 'chapter', chapter: chapterNum + 1, scrollRatio: 0 });
        } else {
          animateScrollTo(currentPage * pageStride, 160);
        }
      }

      function goPrev() {
        if (currentPage > 0) {
          currentPage -= 1;
          animateScrollTo(currentPage * pageStride, 190);
          reportPage();
        } else if (chapterNum > 1) {
          viewport.style.opacity = '0';
          post({ type: 'chapter', chapter: chapterNum - 1, scrollRatio: 1 });
        } else {
          animateScrollTo(currentPage * pageStride, 160);
        }
      }

      var startX = 0;
      var startY = 0;
      var lastX = 0;
      var baseScroll = 0;
      var startTime = 0;
      var dragging = false;
      var moved = false;

      document.addEventListener('touchstart', function(e) {
        if (!e.touches || e.touches.length !== 1) return;
        if (animFrame) { cancelAnimationFrame(animFrame); animFrame = null; }
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        lastX = startX;
        baseScroll = currentOffset;
        startTime = Date.now();
        dragging = true;
        moved = false;
      }, { passive: true });

      document.addEventListener('touchmove', function(e) {
        if (!dragging || !e.touches || e.touches.length !== 1) return;
        var x = e.touches[0].clientX;
        var y = e.touches[0].clientY;
        var dx = x - startX;
        var dy = y - startY;
        lastX = x;
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          moved = true;
        }
        if (Math.abs(dx) > Math.abs(dy)) {
          var target = baseScroll - dx;
          var maxScroll = Math.max(0, (totalPages - 1) * pageStride);
          setOffset(Math.min(maxScroll, Math.max(0, target)));
        }
      }, { passive: true });

      document.addEventListener('touchend', function(e) {
        if (!dragging) return;
        dragging = false;
        var dx = lastX - startX;
        var elapsed = Math.max(1, Date.now() - startTime);
        var velocity = Math.abs(dx) / elapsed;

        if (!moved) {
          var target = e.target;
          while (target && target !== document.body) {
            if (target.tagName === 'A') {
              var ch = target.getAttribute('data-folio-chapter');
              var anc = target.getAttribute('data-folio-anchor');
              if (ch) {
                e.preventDefault();
                var chNum = parseInt(ch, 10);
                if (chNum === chapterNum && anc) {
                  window.__folioJumpAnchor(anc);
                } else {
                  post({ type: 'chapter', chapter: chNum, scrollRatio: 0, anchor: anc || undefined });
                }
                return;
              }
              return;
            }
            target = target.parentElement;
          }

          if (startX < pageStride * 0.25) {
            goPrev();
          } else if (startX > pageStride * 0.75) {
            goNext();
          } else {
            post({ type: 'tap' });
          }
          return;
        }

        if (dx < -40 || (dx < -16 && velocity > 0.3)) {
          goNext();
        } else if (dx > 40 || (dx > 16 && velocity > 0.3)) {
          goPrev();
        } else {
          animateScrollTo(currentPage * pageStride, 160);
        }
      }, { passive: false });

      layoutPages();
      window.addEventListener('load', function() {
        var prevTotal = totalPages;
        var newTotal = computeTotalPages();
        if (newTotal !== prevTotal || pendingAnchor) {
          var r = prevTotal > 1 ? currentPage / (prevTotal - 1) : initialRatio;
          layoutPages(r);
          pendingAnchor = null;
        }
      });
      window.addEventListener('resize', function() {
        var r = totalPages > 1 ? currentPage / (totalPages - 1) : 0;
        layoutPages(r);
      });
    })();
  </script>
</body>
</html>`;
}
