// Zero-dependency native browser EPUB 2 / EPUB 3 parser.
// Uses DecompressionStream('deflate-raw') for ZIP unpacking + DOMParser for OPF, NCX/Nav TOC, and XHTML chapters.

const TEXT_DECODER = new TextDecoder('utf-8');

function isEnLocale() {
  if (typeof document === 'undefined') return false;
  return String(document.documentElement?.lang || 'cs').trim().toLowerCase().startsWith('en');
}

function epubMsg(cs, en) {
  return isEnLocale() ? en : cs;
}

function decodeTextBytes(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  if (u8.length >= 3 && u8[0] === 0xef && u8[1] === 0xbb && u8[2] === 0xbf) {
    return TEXT_DECODER.decode(u8.subarray(3));
  }
  if (u8.length >= 2 && u8[0] === 0xff && u8[1] === 0xfe) {
    try {
      return new TextDecoder('utf-16le').decode(u8.subarray(2));
    } catch {
      /* fallback */
    }
  }
  if (u8.length >= 2 && u8[0] === 0xfe && u8[1] === 0xff) {
    try {
      return new TextDecoder('utf-16be').decode(u8.subarray(2));
    } catch {
      /* fallback */
    }
  }
  const headLen = Math.min(u8.length, 512);
  let headAscii = '';
  for (let i = 0; i < headLen; i++) {
    headAscii += String.fromCharCode(u8[i]);
  }
  const xmlEnc = headAscii.match(/<\?xml[^>]*\bencoding\s*=\s*["']([A-Za-z0-9._-]+)["']/i);
  const metaEnc = headAscii.match(/<meta[^>]*\bcharset\s*=\s*["']?\s*([A-Za-z0-9._-]+)/i);
  const label = (xmlEnc?.[1] || metaEnc?.[1] || '').trim();
  if (label && !/^utf-?8$/i.test(label)) {
    try {
      return new TextDecoder(label).decode(u8);
    } catch {
      /* fallback to UTF-8 if encoding label is unsupported */
    }
  }
  return TEXT_DECODER.decode(u8);
}

function normalizeZipPath(path) {
  const parts = [];
  for (const raw of String(path || '').replace(/\\/g, '/').split('/')) {
    if (!raw || raw === '.') continue;
    if (raw === '..') parts.pop();
    else parts.push(raw);
  }
  return parts.join('/');
}

function resolveRelativePath(baseFile, href) {
  if (!href) return '';
  const cleanHref = href.split('#')[0].split('?')[0];
  let decoded = cleanHref;
  try {
    decoded = decodeURIComponent(cleanHref);
  } catch {
    /* keep raw */
  }
  const baseParts = normalizeZipPath(baseFile).split('/');
  baseParts.pop(); // directory
  return normalizeZipPath([...baseParts, decoded].join('/'));
}

const MAX_ZIP_ENTRY_BYTES = 25 * 1024 * 1024;
const MAX_EPUB_TOTAL_UNCOMPRESSED_BYTES = 150 * 1024 * 1024;
const ALLOWED_COVER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

async function inflateRaw(compressedBytes, { maxBytes = MAX_ZIP_ENTRY_BYTES } = {}) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error(
      epubMsg(
        'Tento prohlížeč nepodporuje DecompressionStream pro rozbalení EPUB archivu.',
        'This browser does not support DecompressionStream to unpack EPUB archives.'
      )
    );
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const writeDone = Promise.all([
    writer.write(compressedBytes),
    writer.close(),
  ]).catch(() => {});
  const reader = ds.readable.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        await writer.abort().catch(() => {});
        throw new Error(
          epubMsg(
            'Rozbalená položka EPUBu překračuje maximální povolenou velikost.',
            'An unpacked EPUB entry exceeds the maximum allowed size.'
          )
        );
      }
      chunks.push(value);
    }
  } catch (err) {
    await reader.cancel().catch(() => {});
    await writer.abort().catch(() => {});
    throw err;
  } finally {
    await writeDone;
    try {
      reader.releaseLock();
    } catch {
      /* ignore */
    }
    try {
      writer.releaseLock();
    } catch {
      /* ignore */
    }
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export class ZipArchive {
  constructor(arrayBuffer) {
    this.bytes = new Uint8Array(arrayBuffer);
    this.view = new DataView(arrayBuffer);
    this.entries = new Map();
    this.lowerIndex = new Map();
    this.totalUncompressedRead = 0;
    this._parseCentralDirectory();
  }

  _parseCentralDirectory() {
    const len = this.bytes.byteLength;
    if (len < 22) {
      throw new Error(
        epubMsg(
          'Soubor není platný EPUB/ZIP archiv (chybí EOCD záznam).',
          'File is not a valid EPUB/ZIP archive (missing EOCD record).'
        )
      );
    }
    const minPos = Math.max(0, len - 65557);
    let eocdPos = -1;
    for (let i = len - 22; i >= minPos; i--) {
      if (this.view.getUint32(i, true) === 0x06054b50) {
        eocdPos = i;
        break;
      }
    }
    if (eocdPos < 0) {
      throw new Error(
        epubMsg(
          'Soubor není platný EPUB/ZIP archiv (chybí EOCD záznam).',
          'File is not a valid EPUB/ZIP archive (missing EOCD record).'
        )
      );
    }

    const totalEntries = this.view.getUint16(eocdPos + 10, true);
    const cdOffset = this.view.getUint32(eocdPos + 16, true);
    if (totalEntries === 0xffff || cdOffset === 0xffffffff) {
      throw new Error(
        epubMsg(
          'EPUB archiv ve formátu ZIP64 není podporován.',
          'ZIP64 EPUB archives are not supported.'
        )
      );
    }
    if (cdOffset >= len) {
      throw new Error(
        epubMsg(
          'Poškozený centrální adresář ZIP archivu.',
          'Corrupt ZIP central directory.'
        )
      );
    }
    let ptr = cdOffset;

    for (let i = 0; i < totalEntries && ptr + 46 <= len; i++) {
      const sig = this.view.getUint32(ptr, true);
      if (sig !== 0x02014b50) break;
      const compression = this.view.getUint16(ptr + 10, true);
      const compressedSize = this.view.getUint32(ptr + 20, true);
      const uncompressedSize = this.view.getUint32(ptr + 24, true);
      const nameLen = this.view.getUint16(ptr + 28, true);
      const extraLen = this.view.getUint16(ptr + 30, true);
      const commentLen = this.view.getUint16(ptr + 32, true);
      const localHeaderOffset = this.view.getUint32(ptr + 42, true);
      if (
        compressedSize === 0xffffffff ||
        uncompressedSize === 0xffffffff ||
        localHeaderOffset === 0xffffffff
      ) {
        throw new Error(
          epubMsg(
            'EPUB archiv ve formátu ZIP64 není podporován.',
            'ZIP64 EPUB archives are not supported.'
          )
        );
      }
      const nextPtr = ptr + 46 + nameLen + extraLen + commentLen;
      if (ptr + 46 + nameLen > len || nextPtr > len) {
        throw new Error(
          epubMsg(
            'Poškozený záznam centrálního adresáře EPUB archivu.',
            'Corrupt entry in EPUB central directory.'
          )
        );
      }

      const rawName = TEXT_DECODER.decode(this.bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      const name = normalizeZipPath(rawName);
      if (name && !rawName.endsWith('/')) {
        const entry = { name, compression, compressedSize, uncompressedSize, localHeaderOffset };
        this.entries.set(name, entry);
        this.lowerIndex.set(name.toLowerCase(), entry);
      }
      ptr = nextPtr;
    }
  }

  findEntry(path) {
    const norm = normalizeZipPath(path);
    return this.entries.get(norm) || this.lowerIndex.get(norm.toLowerCase()) || null;
  }

  async readBytes(path, { maxBytes = MAX_ZIP_ENTRY_BYTES } = {}) {
    const entry = this.findEntry(path);
    if (!entry) return null;
    const len = this.bytes.byteLength;
    const lho = entry.localHeaderOffset;
    if (lho < 0 || lho + 30 > len || this.view.getUint32(lho, true) !== 0x04034b50) {
      throw new Error(
        epubMsg(
          `Poškozená hlavička souboru v EPUBu: ${entry.name}`,
          `Corrupt EPUB local file header: ${entry.name}`
        )
      );
    }
    const nameLen = this.view.getUint16(lho + 26, true);
    const extraLen = this.view.getUint16(lho + 28, true);
    const dataStart = lho + 30 + nameLen + extraLen;
    if (dataStart > len || dataStart + entry.compressedSize > len) {
      throw new Error(
        epubMsg(
          `Zkrácená data položky v EPUBu: ${entry.name}`,
          `Truncated entry data in EPUB: ${entry.name}`
        )
      );
    }
    if (entry.uncompressedSize > maxBytes && entry.uncompressedSize !== 0xffffffff) {
      throw new Error(
        epubMsg(
          `Položka v EPUBu (${entry.name}) překračuje limit velikosti.`,
          `EPUB entry (${entry.name}) exceeds the size limit.`
        )
      );
    }
    const slice = this.bytes.subarray(dataStart, dataStart + entry.compressedSize);
    let out;
    if (entry.compression === 0) {
      if (slice.byteLength > maxBytes) {
        throw new Error(
          epubMsg(
            `Položka v EPUBu (${entry.name}) překračuje limit velikosti.`,
            `EPUB entry (${entry.name}) exceeds the size limit.`
          )
        );
      }
      out = slice.slice();
    } else if (entry.compression === 8) {
      out = await inflateRaw(slice, { maxBytes });
    } else {
      throw new Error(
        epubMsg(
          `Nepodporovaná ZIP komprese (${entry.compression}) u souboru ${entry.name}.`,
          `Unsupported ZIP compression (${entry.compression}) for ${entry.name}.`
        )
      );
    }
    this.totalUncompressedRead += out.byteLength;
    if (this.totalUncompressedRead > MAX_EPUB_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error(
        epubMsg(
          'Celková rozbalená velikost EPUBu překračuje povolený limit.',
          'Total unpacked EPUB size exceeds the allowed limit.'
        )
      );
    }
    return out;
  }

  async readText(path) {
    const bytes = await this.readBytes(path);
    if (!bytes) return null;
    return decodeTextBytes(bytes);
  }
}

function parseXml(xmlText, mime = 'application/xml') {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, mime);
  if (doc.querySelector('parsererror')) {
    return parser.parseFromString(xmlText, 'text/html');
  }
  return doc;
}

function firstByLocalName(root, localName) {
  const want = String(localName || '').toLowerCase();
  const all = root.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const ln = String(all[i].localName || all[i].tagName || '').split(':').pop().toLowerCase();
    if (ln === want) return all[i];
  }
  return null;
}

function allByLocalName(root, localName) {
  const want = String(localName || '').toLowerCase();
  const out = [];
  const all = root.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const ln = String(all[i].localName || all[i].tagName || '').split(':').pop().toLowerCase();
    if (ln === want) out.push(all[i]);
  }
  return out;
}

function bytesToDataUrl(bytes, mediaType = 'image/jpeg') {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mediaType};base64,${btoa(binary)}`;
}

async function parseTocMap(zip, opfPath, manifestById, spineTocId) {
  const tocMap = new Map();

  // 1. EPUB 3 <item properties="nav">
  for (const item of manifestById.values()) {
    if (item.properties.split(/\s+/).includes('nav')) {
      const navText = await zip.readText(item.fullPath);
      if (navText) {
        const doc = parseXml(navText, 'application/xhtml+xml');
        const links = allByLocalName(doc, 'a');
        for (const a of links) {
          const href = a.getAttribute('href');
          const label = cleanText(a.textContent);
          if (href && label) {
            const target = resolveRelativePath(item.fullPath, href);
            if (target && !tocMap.has(target)) tocMap.set(target, label);
          }
        }
      }
    }
  }

  // 2. EPUB 2 NCX
  const ncxItem =
    (spineTocId && manifestById.get(spineTocId)) ||
    Array.from(manifestById.values()).find((it) => it.mediaType.includes('dtbncx'));
  if (ncxItem) {
    const ncxText = await zip.readText(ncxItem.fullPath);
    if (ncxText) {
      const doc = parseXml(ncxText, 'application/xml');
      const navPoints = allByLocalName(doc, 'navPoint');
      for (const np of navPoints) {
        const textEl = firstByLocalName(np, 'text');
        const contentEl = firstByLocalName(np, 'content');
        const label = cleanText(textEl?.textContent);
        const src = contentEl?.getAttribute('src');
        if (label && src) {
          const target = resolveRelativePath(ncxItem.fullPath, src);
          if (target && !tocMap.has(target)) tocMap.set(target, label);
        }
      }
    }
  }
  return tocMap;
}

function cleanText(str) {
  return String(str || '')
    .replace(/\u00ad/g, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const BLOCK_TAGS = new Set([
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'li',
  'blockquote',
  'dt',
  'dd',
  'figcaption',
  'pre',
]);
const LEAF_CONTAINER_TAGS = new Set([
  'div',
  'section',
  'article',
  'aside',
  'header',
  'footer',
  'main',
  'td',
  'th',
  'caption',
  'summary',
]);
const STRUCTURAL_CONTAINER_TAGS = new Set(['ul', 'ol', 'dl', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'figure', 'details']);
const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'svg', 'math', 'nav', 'head', 'audio', 'video']);

function extractChapterBlocks(xhtmlText) {
  const doc = parseXml(xhtmlText, 'application/xhtml+xml');
  const body = firstByLocalName(doc, 'body') || doc.documentElement;
  if (!body) return { heading: '', blocks: [] };

  for (const tag of SKIP_TAGS) {
    for (const el of Array.from(allByLocalName(body, tag))) {
      el.remove();
    }
  }

  // Distinguish single <br> (line break -> space) from consecutive <br><br> (paragraph break)
  const PARA_BREAK = '\uE000';
  const brList = Array.from(allByLocalName(body, 'br'));
  const brSet = new Set(brList);
  const consumedBr = new Set();
  for (const br of brList) {
    if (consumedBr.has(br) || !br.parentNode) continue;
    const siblings = br.parentNode.childNodes || [];
    const startIdx = Array.prototype.indexOf.call(siblings, br);
    const run = [br];
    if (startIdx >= 0) {
      for (let j = startIdx + 1; j < siblings.length; j++) {
        const sib = siblings[j];
        if (sib.nodeType === 3 || sib.nodeType === 4) {
          if (!/^\s*$/.test(sib.nodeValue || '')) break;
        } else if (sib.nodeType === 8) {
          // ignore XML comments between consecutive <br> tags
        } else if (sib.nodeType === 1 && brSet.has(sib)) {
          run.push(sib);
        } else {
          break;
        }
      }
    }
    if (run.length >= 2) {
      br.parentNode.replaceChild(doc.createTextNode(PARA_BREAK), br);
      for (let k = 1; k < run.length; k++) {
        consumedBr.add(run[k]);
        run[k].parentNode?.replaceChild(doc.createTextNode(''), run[k]);
      }
    } else {
      br.parentNode.replaceChild(doc.createTextNode(' '), br);
    }
  }

  const blocks = [];
  let firstHeading = '';
  const nestedBlockMemo = new WeakMap();
  const nestedSemanticMemo = new WeakMap();

  function pushBlocks(rawText, { type = 'p', tag = 'p', splitOnBlankLines = false } = {}) {
    const raw = String(rawText || '');
    if (!raw) return;
    for (const seg of raw.split(PARA_BREAK)) {
      const parts = splitOnBlankLines ? seg.split(/\r?\n[ \t\r]*\n+/) : [seg];
      for (const part of parts) {
        const text = cleanText(part);
        if (text) blocks.push({ type, tag, text });
      }
    }
  }

  function hasNestedBlock(el) {
    if (nestedBlockMemo.has(el)) return nestedBlockMemo.get(el);
    let found = false;
    for (const child of el.children) {
      const ln = (child.localName || '').toLowerCase();
      if (SKIP_TAGS.has(ln)) continue;
      if (BLOCK_TAGS.has(ln) || LEAF_CONTAINER_TAGS.has(ln) || hasNestedBlock(child)) {
        found = true;
        break;
      }
    }
    nestedBlockMemo.set(el, found);
    return found;
  }

  function hasNestedSemanticBlock(el) {
    if (nestedSemanticMemo.has(el)) return nestedSemanticMemo.get(el);
    let found = false;
    for (const child of el.children) {
      const ln = (child.localName || '').toLowerCase();
      if (SKIP_TAGS.has(ln)) continue;
      if (BLOCK_TAGS.has(ln) || STRUCTURAL_CONTAINER_TAGS.has(ln) || hasNestedSemanticBlock(child)) {
        found = true;
        break;
      }
    }
    nestedSemanticMemo.set(el, found);
    return found;
  }

  function extractHeadingText(node) {
    const parts = [];
    const collect = (n) => {
      for (const child of n.childNodes || []) {
        if (child.nodeType === 3 || child.nodeType === 4) {
          if (child.nodeValue) parts.push(child.nodeValue);
        } else if (child.nodeType === 1) {
          const ctag = (child.localName || '').toLowerCase();
          if (SKIP_TAGS.has(ctag)) continue;
          if (LEAF_CONTAINER_TAGS.has(ctag)) {
            parts.push(' ');
            collect(child);
            parts.push(' ');
          } else {
            collect(child);
          }
        }
      }
    };
    collect(node);
    return cleanText(parts.join('').replaceAll(PARA_BREAK, ' '));
  }

  function walk(node) {
    if (!node || node.nodeType !== 1) return;
    const tag = (node.localName || '').toLowerCase();
    if (SKIP_TAGS.has(tag)) return;

    const isHeading = /^h[1-6]$/.test(tag);
    if (isHeading && !hasNestedSemanticBlock(node)) {
      const text = extractHeadingText(node);
      if (text) {
        if (!firstHeading) firstHeading = text;
        blocks.push({ type: 'heading', tag, text });
      }
      return;
    }

    if (BLOCK_TAGS.has(tag) && !hasNestedBlock(node)) {
      pushBlocks(node.textContent, {
        type: tag === 'blockquote' ? 'quote' : 'p',
        tag,
        splitOnBlankLines: false,
      });
      return;
    }

    if (LEAF_CONTAINER_TAGS.has(tag) && !hasNestedBlock(node)) {
      pushBlocks(node.textContent, { type: 'p', tag: 'p', splitOnBlankLines: true });
      return;
    }

    let inlineParts = [];
    const flushInline = () => {
      if (!inlineParts.length) return;
      const joined = inlineParts.join('');
      inlineParts = [];
      pushBlocks(joined, { type: 'p', tag: 'p', splitOnBlankLines: true });
    };

    for (const child of node.childNodes || []) {
      if (child.nodeType === 3 || child.nodeType === 4) {
        if (child.nodeValue) inlineParts.push(child.nodeValue);
      } else if (child.nodeType === 1) {
        const ctag = (child.localName || '').toLowerCase();
        if (SKIP_TAGS.has(ctag)) continue;
        if (
          BLOCK_TAGS.has(ctag) ||
          LEAF_CONTAINER_TAGS.has(ctag) ||
          STRUCTURAL_CONTAINER_TAGS.has(ctag) ||
          hasNestedBlock(child)
        ) {
          flushInline();
          walk(child);
        } else if (child.textContent) {
          inlineParts.push(child.textContent);
        }
      }
    }
    flushInline();
  }

  walk(body);
  return { heading: firstHeading, blocks };
}

const FONT_OBFUSCATION_ALGORITHMS = new Set([
  'http://www.idpf.org/2008/embedding',
  'http://ns.adobe.com/pdf/enc#rc',
]);

async function assertNoContentDrm(zip) {
  const encXml = await zip.readText('META-INF/encryption.xml');
  if (!encXml) return;
  const doc = parseXml(encXml, 'application/xml');
  const encryptedNodes = allByLocalName(doc, 'EncryptedData');
  for (const node of encryptedNodes) {
    const methodEl = firstByLocalName(node, 'EncryptionMethod');
    const alg = (methodEl?.getAttribute('Algorithm') || '').trim();
    if (FONT_OBFUSCATION_ALGORITHMS.has(alg)) continue;
    const cipherRef = firstByLocalName(node, 'CipherReference');
    const uri = (cipherRef?.getAttribute('URI') || '').trim();
    if (!alg && /\.(?:ttf|otf|woff2?)(?:$|[?#])/i.test(uri)) continue;
    throw new Error(
      epubMsg(
        'Tento EPUB je chráněn DRM (šifrovaný obsah nelze číst).',
        'This EPUB is DRM-protected (encrypted content cannot be read).'
      )
    );
  }
}

export async function parseEpubBuffer(arrayBuffer, fallbackFilename = 'kniha.epub') {
  const zip = new ZipArchive(arrayBuffer);
  await assertNoContentDrm(zip);

  const containerXml = await zip.readText('META-INF/container.xml');
  if (!containerXml) {
    throw new Error(
      epubMsg(
        'Neplatný EPUB: chybí soubor META-INF/container.xml.',
        'Invalid EPUB: missing META-INF/container.xml.'
      )
    );
  }
  const containerDoc = parseXml(containerXml, 'application/xml');
  const rootfileEl = firstByLocalName(containerDoc, 'rootfile');
  const opfPath = normalizeZipPath(rootfileEl?.getAttribute('full-path') || '');
  if (!opfPath) {
    throw new Error(
      epubMsg(
        'Neplatný EPUB: nelze najít cestu k OPF balíčku.',
        'Invalid EPUB: OPF package path not found.'
      )
    );
  }

  const opfXml = await zip.readText(opfPath);
  if (!opfXml) {
    throw new Error(
      epubMsg(
        `Neplatný EPUB: soubor ${opfPath} nebyl v archivu nalezen.`,
        `Invalid EPUB: ${opfPath} was not found in the archive.`
      )
    );
  }
  const opfDoc = parseXml(opfXml, 'application/xml');

  const title =
    (firstByLocalName(opfDoc, 'title')?.textContent || '').trim() ||
    fallbackFilename.replace(/\.epub$/i, '');
  const author = (firstByLocalName(opfDoc, 'creator')?.textContent || '').trim();
  const rawLang = (firstByLocalName(opfDoc, 'language')?.textContent || 'cs').trim();

  const manifestById = new Map();
  for (const itemEl of allByLocalName(opfDoc, 'item')) {
    const id = itemEl.getAttribute('id');
    const href = itemEl.getAttribute('href');
    if (!id || !href) continue;
    const mediaType = (itemEl.getAttribute('media-type') || '').toLowerCase();
    const properties = itemEl.getAttribute('properties') || '';
    const fullPath = resolveRelativePath(opfPath, href);
    manifestById.set(id, { id, href, fullPath, mediaType, properties });
  }

  // Extract cover image if present (kept compact as Data URL for IndexedDB & iOS Lock Screen artwork)
  let coverDataUrl = null;
  let coverItem = Array.from(manifestById.values()).find((it) =>
    it.properties.split(/\s+/).includes('cover-image')
  );
  if (!coverItem) {
    for (const metaEl of allByLocalName(opfDoc, 'meta')) {
      if ((metaEl.getAttribute('name') || '').toLowerCase() === 'cover') {
        const cid = metaEl.getAttribute('content');
        if (cid && manifestById.has(cid)) {
          coverItem = manifestById.get(cid);
          break;
        }
      }
    }
  }
  if (!coverItem) {
    coverItem = Array.from(manifestById.values()).find(
      (it) => it.mediaType.startsWith('image/') && /cover/i.test(it.href)
    );
  }
  if (coverItem && ALLOWED_COVER_MIME_TYPES.has(coverItem.mediaType)) {
    try {
      const entry = zip.findEntry(coverItem.fullPath);
      if (entry && (entry.uncompressedSize === 0xffffffff || entry.uncompressedSize < 2_500_000)) {
        const imgBytes = await zip.readBytes(coverItem.fullPath, { maxBytes: 2_500_000 });
        if (imgBytes && imgBytes.byteLength < 2_500_000) {
          coverDataUrl = bytesToDataUrl(imgBytes, coverItem.mediaType);
        }
      }
    } catch {
      /* ignore optional cover error */
    }
  }

  const spineEl = firstByLocalName(opfDoc, 'spine');
  const spineTocId = spineEl?.getAttribute('toc') || '';
  const tocMap = await parseTocMap(zip, opfPath, manifestById, spineTocId);

  const chapters = [];
  let totalWords = 0;
  const itemrefs = spineEl ? allByLocalName(spineEl, 'itemref') : [];

  for (const ref of itemrefs) {
    if ((ref.getAttribute('linear') || 'yes').toLowerCase() === 'no') continue;
    const idref = ref.getAttribute('idref');
    const item = idref ? manifestById.get(idref) : null;
    if (!item) continue;
    if (
      !item.mediaType.includes('html') &&
      !item.mediaType.includes('xml') &&
      !/\.(x?html?|xml)$/i.test(item.href)
    ) {
      continue;
    }
    if (item.properties.split(/\s+/).includes('nav')) continue;

    const xhtml = await zip.readText(item.fullPath);
    if (!xhtml) continue;
    const { heading, blocks } = extractChapterBlocks(xhtml);
    const wordCount = blocks.reduce((acc, b) => acc + b.text.split(/\s+/).filter(Boolean).length, 0);
    if (blocks.length === 0 || wordCount === 0) continue;

    const chapterIndex = chapters.length;
    const tocTitle = tocMap.get(item.fullPath);
    const chapterTitle =
      tocTitle ||
      heading ||
      (blocks[0].text.length <= 72
        ? blocks[0].text
        : epubMsg(`Kapitola ${chapterIndex + 1}`, `Chapter ${chapterIndex + 1}`));

    chapters.push({
      index: chapterIndex,
      href: item.fullPath,
      title: chapterTitle,
      wordCount,
      blocks,
    });
    totalWords += wordCount;
  }

  if (!chapters.length) {
    throw new Error(
      epubMsg(
        'V EPUB knize se nepodařilo nalézt žádné čitelné textové kapitoly.',
        'No readable text chapters were found in this EPUB book.'
      )
    );
  }

  return {
    title,
    author,
    language: rawLang,
    coverDataUrl,
    chapters,
    totalWords,
  };
}
