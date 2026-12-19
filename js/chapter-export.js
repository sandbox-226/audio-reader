// Streaming chapter MP3 exporter using Origin Private File System (OPFS) so peak RAM
// stays ~1-2 MB regardless of chapter duration (with automatic Blob fallback).

import {
  DEFAULT_MP3_BITRATE_KBPS,
  decodeWavPcm,
  encodeMp3Pcm16,
  stripMp3NonAudioHeaders,
} from './audio-norm.js';

export const OPFS_EXPORT_PREFIX = 'chapter-export-tmp-';

export async function cleanupStaleOpfsExports() {
  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return 0;
  try {
    const root = await navigator.storage.getDirectory();
    if (typeof root.entries !== 'function') return 0;
    const toRemove = [];
    for await (const [name] of root.entries()) {
      if (typeof name === 'string' && name.startsWith(OPFS_EXPORT_PREFIX)) {
        toRemove.push(name);
      }
    }
    for (const name of toRemove) {
      await root.removeEntry(name).catch(() => {});
    }
    return toRemove.length;
  } catch {
    return 0;
  }
}

function createWorkerRpc(worker) {
  let nextId = 1;
  let dead = false;
  let deadError = null;
  const pending = new Map();
  worker.onmessage = (ev) => {
    const { id, ok, error } = ev.data || {};
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    if (entry.timer !== null && typeof clearTimeout === 'function') clearTimeout(entry.timer);
    if (ok) entry.resolve();
    else entry.reject(new Error(error || 'OPFS worker error'));
  };
  worker.onerror = (ev) => {
    dead = true;
    deadError = new Error(ev?.message || 'OPFS worker failed');
    for (const entry of pending.values()) {
      if (entry.timer !== null && typeof clearTimeout === 'function') clearTimeout(entry.timer);
      entry.reject(deadError);
    }
    pending.clear();
  };
  return (payload, transfer = [], { timeoutMs = 0 } = {}) =>
    new Promise((resolve, reject) => {
      if (dead) {
        reject(deadError || new Error('OPFS worker is dead'));
        return;
      }
      const id = nextId++;
      let timer = null;
      if (timeoutMs > 0 && typeof setTimeout === 'function') {
        timer = setTimeout(() => {
          if (pending.delete(id)) {
            reject(new Error('OPFS worker RPC timeout'));
          }
        }, timeoutMs);
      }
      pending.set(id, { resolve, reject, timer });
      try {
        worker.postMessage({ ...payload, id }, transfer);
      } catch (err) {
        if (timer !== null && typeof clearTimeout === 'function') clearTimeout(timer);
        pending.delete(id);
        reject(err);
      }
    });
}

export async function createDiskStreamWriter(
  filename,
  { preferWorker = false, mimeType = 'audio/mpeg' } = {}
) {
  const canTryOpfs =
    typeof navigator !== 'undefined' && typeof navigator.storage?.getDirectory === 'function';

  if (canTryOpfs) {
    try {
      const root = await navigator.storage.getDirectory();
      const fileHandle = await root.getFileHandle(filename, { create: true });

      if (!preferWorker && typeof fileHandle.createWritable === 'function') {
        const writable = await fileHandle.createWritable();
        let closed = false;
        return {
          mode: 'opfs-writable',
          async write(bytes) {
            if (bytes && bytes.byteLength > 0) {
              await writable.write(bytes);
            }
          },
          async finalize() {
            if (!closed) {
              await writable.close();
              closed = true;
            }
            return fileHandle.getFile();
          },
          async cleanup() {
            if (!closed) {
              closed = true;
              if (typeof writable.abort === 'function') {
                await writable.abort().catch(() => {});
              } else if (typeof writable.close === 'function') {
                await writable.close().catch(() => {});
              }
            }
            await root.removeEntry(filename).catch(() => {});
          },
        };
      }

      if (typeof Worker === 'function') {
        let workerUrl = './js/opfs-writer-worker.js';
        try {
          if (typeof location !== 'undefined' && location.href) {
            let baseUrl = location.href;
            if (
              location.pathname &&
              !location.pathname.endsWith('/') &&
              !/\/[^/]+\.[a-z0-9]+$/i.test(location.pathname)
            ) {
              baseUrl = `${location.origin}${location.pathname}/${location.search || ''}`;
            }
            workerUrl = new URL('./js/opfs-writer-worker.js', baseUrl).href;
          }
        } catch {
          /* fallback */
        }
        const worker = new Worker(workerUrl);
        const call = createWorkerRpc(worker);
        try {
          await call({ type: 'open', filename }, [], { timeoutMs: 15000 });
          let closed = false;
          return {
            mode: 'opfs-worker',
            async write(bytes) {
              if (!bytes || bytes.byteLength === 0) return;
              const copy = new Uint8Array(bytes.byteLength);
              copy.set(bytes);
              await call({ type: 'write', buffer: copy.buffer }, [copy.buffer], { timeoutMs: 15000 });
            },
            async finalize() {
              if (!closed) {
                await call({ type: 'close' }, [], { timeoutMs: 15000 });
                closed = true;
              }
              worker.terminate();
              return fileHandle.getFile();
            },
            async cleanup() {
              if (!closed) {
                closed = true;
                await call({ type: 'abort' }, [], { timeoutMs: 5000 }).catch(() => {});
              }
              worker.terminate();
              await root.removeEntry(filename).catch(() => {});
            },
          };
        } catch {
          worker.terminate();
          await root.removeEntry(filename).catch(() => {});
        }
      }

      await root.removeEntry(filename).catch(() => {});
    } catch {
      /* OPFS unavailable (e.g. Safari Private Mode) -> fall back to in-memory MP3 Blob */
    }
  }

  const parts = [];
  return {
    mode: 'blob-fallback',
    async write(bytes) {
      if (!bytes || bytes.byteLength === 0) return;
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      parts.push(copy);
    },
    async finalize() {
      const blob = new Blob([...parts], { type: mimeType });
      parts.length = 0;
      return blob;
    },
    async cleanup() {
      parts.length = 0;
    },
  };
}

export async function exportChapterAsMp3({
  totalChunks,
  getChunkAudio,
  onProgress = null,
  bitrateKbps = DEFAULT_MP3_BITRATE_KBPS,
  filename = null,
  preferWorker = false,
}) {
  const tempName =
    filename ||
    `${OPFS_EXPORT_PREFIX}${Date.now()}_${Math.random().toString(16).slice(2, 8)}.mp3`;
  const writer = await createDiskStreamWriter(tempName, { preferWorker });

  try {
    for (let i = 0; i < totalChunks; i++) {
      onProgress?.({ current: i + 1, total: totalChunks });
      const audio = await getChunkAudio(i);
      if (!audio || !audio.buffer) continue;

      let mp3Bytes;
      if (audio.mimeType === 'audio/mpeg') {
        mp3Bytes = stripMp3NonAudioHeaders(new Uint8Array(audio.buffer));
      } else {
        const { samples, sampleRate } = decodeWavPcm(audio.buffer);
        mp3Bytes = new Uint8Array(encodeMp3Pcm16(samples, sampleRate, bitrateKbps));
      }

      if (mp3Bytes.byteLength > 0) {
        await writer.write(mp3Bytes);
      }
    }

    const file = await writer.finalize();
    return {
      file,
      mode: writer.mode,
      cleanup: writer.cleanup,
    };
  } catch (err) {
    await writer.cleanup().catch(() => {});
    throw err;
  }
}

// ------------------------------------------------------------------ Streaming Uncompressed ZIP (STORE)
let _crc32Table = null;
function getCrc32Table() {
  if (_crc32Table) return _crc32Table;
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  _crc32Table = table;
  return table;
}

function updateCrc32(crc, bytes) {
  const table = getCrc32Table();
  let c = crc >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    c = (c >>> 8) ^ table[(c ^ bytes[i]) & 0xff];
  }
  return c >>> 0;
}

function encodeUtf8Bytes(str) {
  const s = String(str ?? '');
  if (typeof TextEncoder === 'function') {
    return new TextEncoder().encode(s);
  }
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let cp = s.codePointAt(i);
    if (cp > 0xffff) i += 1;
    if (cp < 0x80) {
      out.push(cp);
    } else if (cp < 0x800) {
      out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp < 0x10000) {
      out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      out.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    }
  }
  return new Uint8Array(out);
}

function toDosDateTime(date = new Date()) {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

function buildZipLocalHeader(nameBytes, dosTime, dosDate) {
  const buf = new Uint8Array(30 + nameBytes.length);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, 0x04034b50, true); // Local file header signature
  dv.setUint16(4, 20, true); // Version needed (2.0)
  dv.setUint16(6, 0x0808, true); // Flags: bit 3 (Data Descriptor) + bit 11 (UTF-8)
  dv.setUint16(8, 0, true); // Compression method: 0 (STORE)
  dv.setUint16(10, dosTime, true);
  dv.setUint16(12, dosDate, true);
  dv.setUint32(14, 0, true); // CRC-32 (deferred to data descriptor)
  dv.setUint32(18, 0, true); // Compressed size (deferred)
  dv.setUint32(22, 0, true); // Uncompressed size (deferred)
  dv.setUint16(26, nameBytes.length, true);
  dv.setUint16(28, 0, true); // Extra field length
  buf.set(nameBytes, 30);
  return buf;
}

function buildZipDataDescriptor(crc32, size) {
  const buf = new Uint8Array(16);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, 0x08074b50, true); // Data descriptor signature
  dv.setUint32(4, crc32 >>> 0, true);
  dv.setUint32(8, size >>> 0, true);
  dv.setUint32(12, size >>> 0, true);
  return buf;
}

function buildZipCentralHeader(entry) {
  const { nameBytes, dosTime, dosDate, crc32, size, localHeaderOffset } = entry;
  const buf = new Uint8Array(46 + nameBytes.length);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, 0x02014b50, true); // Central directory file header signature
  dv.setUint16(4, 20, true); // Version made by (2.0)
  dv.setUint16(6, 20, true); // Version needed (2.0)
  dv.setUint16(8, 0x0808, true); // Flags: Data Descriptor + UTF-8
  dv.setUint16(10, 0, true); // Method: STORE
  dv.setUint16(12, dosTime, true);
  dv.setUint16(14, dosDate, true);
  dv.setUint32(16, crc32 >>> 0, true);
  dv.setUint32(20, size >>> 0, true);
  dv.setUint32(24, size >>> 0, true);
  dv.setUint16(28, nameBytes.length, true);
  dv.setUint16(30, 0, true); // Extra length
  dv.setUint16(32, 0, true); // Comment length
  dv.setUint16(34, 0, true); // Disk number start
  dv.setUint16(36, 0, true); // Internal attrs
  dv.setUint32(38, 0, true); // External attrs
  dv.setUint32(42, localHeaderOffset >>> 0, true);
  buf.set(nameBytes, 46);
  return buf;
}

function buildZipEocd(entryCount, centralDirSize, centralDirOffset) {
  const buf = new Uint8Array(22);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, 0x06054b50, true); // End of central directory signature
  dv.setUint16(4, 0, true); // Disk number
  dv.setUint16(6, 0, true); // Central directory start disk
  dv.setUint16(8, entryCount, true);
  dv.setUint16(10, entryCount, true);
  dv.setUint32(12, centralDirSize >>> 0, true);
  dv.setUint32(16, centralDirOffset >>> 0, true);
  dv.setUint16(20, 0, true); // Comment length
  return buf;
}

export async function exportChaptersAsZip({
  chapters,
  onChapterStart = null,
  onChapterComplete = null,
  shouldStopAfterChapter = null,
  bitrateKbps = DEFAULT_MP3_BITRATE_KBPS,
  filename = null,
  preferWorker = false,
}) {
  const tempName =
    filename ||
    `${OPFS_EXPORT_PREFIX}${Date.now()}_${Math.random().toString(16).slice(2, 8)}.zip`;
  const writer = await createDiskStreamWriter(tempName, {
    preferWorker,
    mimeType: 'application/zip',
  });
  const { dosTime, dosDate } = toDosDateTime(new Date());
  const entries = [];
  let offset = 0;
  let chaptersProcessed = 0;

  try {
    for (let cIdx = 0; cIdx < chapters.length; cIdx++) {
      const ch = chapters[cIdx];
      onChapterStart?.({ index: cIdx, total: chapters.length, chapter: ch });
      chaptersProcessed = cIdx + 1;

      const nameBytes = encodeUtf8Bytes(ch.filename || `chapter_${cIdx + 1}.mp3`);
      let entryStarted = false;
      let localHeaderOffset = 0;
      let entrySize = 0;
      let crc = 0xffffffff;

      for (let i = 0; i < ch.totalChunks; i++) {
        const audio = await ch.getChunkAudio(i);
        if (!audio || !audio.buffer) continue;

        let mp3Bytes;
        if (audio.mimeType === 'audio/mpeg') {
          mp3Bytes = stripMp3NonAudioHeaders(new Uint8Array(audio.buffer));
        } else {
          const { samples, sampleRate } = decodeWavPcm(audio.buffer);
          mp3Bytes = new Uint8Array(encodeMp3Pcm16(samples, sampleRate, bitrateKbps));
        }

        if (!mp3Bytes.byteLength) continue;

        if (!entryStarted) {
          entryStarted = true;
          localHeaderOffset = offset;
          const lh = buildZipLocalHeader(nameBytes, dosTime, dosDate);
          await writer.write(lh);
          offset += lh.byteLength;
        }

        crc = updateCrc32(crc, mp3Bytes);
        await writer.write(mp3Bytes);
        entrySize += mp3Bytes.byteLength;
        offset += mp3Bytes.byteLength;
      }

      if (entryStarted) {
        const finalCrc = (crc ^ 0xffffffff) >>> 0;
        const dd = buildZipDataDescriptor(finalCrc, entrySize);
        await writer.write(dd);
        offset += dd.byteLength;
        entries.push({
          nameBytes,
          dosTime,
          dosDate,
          crc32: finalCrc,
          size: entrySize,
          localHeaderOffset,
          chapter: ch,
        });
        onChapterComplete?.({
          index: cIdx,
          chapter: ch,
          entrySize,
          writtenBytes: offset,
          entryCount: entries.length,
        });
        if (
          typeof shouldStopAfterChapter === 'function' &&
          cIdx + 1 < chapters.length &&
          shouldStopAfterChapter({
            writtenBytes: offset,
            entryCount: entries.length,
            index: cIdx,
          })
        ) {
          break;
        }
      }
    }

    if (!entries.length) {
      await writer.cleanup().catch(() => {});
      return {
        file: null,
        entryCount: 0,
        chaptersProcessed,
        firstChapterNum: null,
        lastChapterNum: null,
        mode: writer.mode,
        cleanup: async () => {},
      };
    }

    const centralDirOffset = offset;
    for (const entry of entries) {
      const chHeader = buildZipCentralHeader(entry);
      await writer.write(chHeader);
      offset += chHeader.byteLength;
    }
    const centralDirSize = offset - centralDirOffset;
    const eocd = buildZipEocd(entries.length, centralDirSize, centralDirOffset);
    await writer.write(eocd);

    const file = await writer.finalize();
    return {
      file,
      entryCount: entries.length,
      chaptersProcessed,
      firstChapterNum: entries[0].chapter?.chapterNum ?? null,
      lastChapterNum: entries[entries.length - 1].chapter?.chapterNum ?? null,
      mode: writer.mode,
      cleanup: writer.cleanup,
    };
  } catch (err) {
    await writer.cleanup().catch(() => {});
    throw err;
  }
}
