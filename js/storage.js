// Persistent browser storage: IndexedDB (books, profiles, dictionary, audio chunks, settings)
// + Cache Storage & Persistent Storage inspection for ZONOS3-Mini WebGPU model shards.

const DB_NAME = 'epub-zonos-reader-v1';
const DB_VERSION = 4;
export const APP_SHELL_CACHE_PREFIX = 'epub-zonos-shell-';
export const ZONOS_MODEL_CACHE_PREFIX = 'zonos3-web-models-';
export const ZONOS_ACTIVE_MODEL_CACHE = 'zonos3-web-models-v6';

let dbPromise = null;
let _modelCacheMemo = null;
let _modelCacheInspectPromise = null;
let _modelCacheGeneration = 0;
let _shardSizeMemo = new Map();
let _shardSizeMemoPromise = null;
let _audioCacheTotalBytes = null;
let _audioCacheMetaReady = false;
let _audioCacheMetaSyncPromise = null;
let _audioCacheGeneration = 0;

export function invalidateModelDiskCacheMemo() {
  _modelCacheGeneration += 1;
  _modelCacheMemo = null;
  _modelCacheInspectPromise = null;
}

export function resetDbConnectionForTests() {
  dbPromise = null;
  _modelCacheMemo = null;
  _modelCacheInspectPromise = null;
  _modelCacheGeneration = 0;
  _shardSizeMemo = new Map();
  _shardSizeMemoPromise = null;
  _audioCacheTotalBytes = null;
  _audioCacheMetaReady = false;
  _audioCacheMetaSyncPromise = null;
  _audioCacheGeneration = 0;
}

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('books')) {
        const books = db.createObjectStore('books', { keyPath: 'id' });
        books.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('book_blobs')) {
        db.createObjectStore('book_blobs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('book_progress')) {
        db.createObjectStore('book_progress', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('profiles')) {
        db.createObjectStore('profiles', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('dictionary')) {
        db.createObjectStore('dictionary', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('audio_cache')) {
        const ac = db.createObjectStore('audio_cache', { keyPath: 'key' });
        ac.createIndex('bookId', 'bookId', { unique: false });
        ac.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('audio_cache_meta')) {
        const acm = db.createObjectStore('audio_cache_meta', { keyPath: 'key' });
        acm.createIndex('bookId', 'bookId', { unique: false });
        acm.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
      // One-time v1..v3 -> v4 migration: move epubBytes/coverDataUrl out of 'books' into 'book_blobs'
      try {
        const upgTx = req.transaction;
        if (
          upgTx &&
          typeof upgTx.objectStore === 'function' &&
          db.objectStoreNames.contains('books') &&
          db.objectStoreNames.contains('book_blobs')
        ) {
          const booksStore = upgTx.objectStore('books');
          const blobsStore = upgTx.objectStore('book_blobs');
          if (typeof booksStore.openCursor === 'function') {
            const migReq = booksStore.openCursor();
            migReq.onsuccess = () => {
              const cursor = migReq.result;
              if (!cursor) return;
              const val = cursor.value;
              if (val && ('epubBytes' in val || 'coverDataUrl' in val)) {
                const { epubBytes = null, coverDataUrl = null, ...metaOnly } = val;
                if (val.id !== undefined) {
                  blobsStore.put({ id: val.id, epubBytes, coverDataUrl });
                }
                if (typeof cursor.update === 'function') {
                  cursor.update(metaOnly);
                } else {
                  booksStore.put(metaOnly);
                }
              }
              cursor.continue();
            };
          }
        }
      } catch {
        /* ignore migration in minimal test mocks */
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        dbPromise = null;
        _audioCacheMetaReady = false;
        _audioCacheTotalBytes = null;
        _audioCacheMetaSyncPromise = null;
        _audioCacheGeneration += 1;
      };
      db.onversionchange = () => {
        dbPromise = null;
        _audioCacheMetaReady = false;
        _audioCacheTotalBytes = null;
        _audioCacheMetaSyncPromise = null;
        _audioCacheGeneration += 1;
        try {
          db.close();
        } catch {
          /* ignore */
        }
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB open blocked by another tab'));
    };
  });
  return dbPromise;
}

function txReq(storeName, mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result;
        try {
          const r = fn(store, tx);
          if (r && typeof r === 'object' && 'onsuccess' in r) {
            r.onsuccess = () => {
              result = r.result;
            };
            r.onerror = () => reject(r.error);
          } else {
            result = r;
          }
        } catch (err) {
          reject(err);
          return;
        }
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
      })
  );
}

// ------------------------------------------------------------------ Settings
export async function getSetting(key, fallback = null) {
  const row = await txReq('settings', 'readonly', (s) => s.get(key));
  return row ? row.value : fallback;
}

export async function setSetting(key, value) {
  await txReq('settings', 'readwrite', (s) => s.put({ key, value }));
}

// ------------------------------------------------------------------ Books
function hasProgressStore(db) {
  try {
    return Boolean(db.objectStoreNames?.contains?.('book_progress'));
  } catch {
    return false;
  }
}

function hasBookBlobsStore(db) {
  try {
    return Boolean(db.objectStoreNames?.contains?.('book_blobs'));
  } catch {
    return false;
  }
}

export async function saveBookRecord(record) {
  const db = await openDb();
  const useBlobs = hasBookBlobsStore(db);
  const useProgress = hasProgressStore(db);
  const now = new Date().toISOString();
  const stores = ['books'];
  if (useBlobs) stores.push('book_blobs');
  if (useProgress) stores.push('book_progress');

  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    const booksStore = tx.objectStore('books');
    const blobsStore = useBlobs ? tx.objectStore('book_blobs') : null;
    const progStore = useProgress ? tx.objectStore('book_progress') : null;
    let fullResult = null;

    const writeAll = (addedAt) => {
      const full = {
        ...record,
        updatedAt: now,
        addedAt: addedAt || now,
      };
      fullResult = full;
      if (blobsStore) {
        const { epubBytes = null, coverDataUrl = null, ...metaOnly } = full;
        booksStore.put(metaOnly);
        blobsStore.put({ id: full.id, epubBytes, coverDataUrl });
      } else {
        booksStore.put(full);
      }
      if (progStore) {
        progStore.put({
          id: full.id,
          currentChapter: full.currentChapter || 0,
          currentChunk: full.currentChunk || 0,
          updatedAt: now,
        });
      }
    };

    if (record.addedAt) {
      writeAll(record.addedAt);
    } else {
      const existingReq = booksStore.get(record.id);
      existingReq.onsuccess = () => {
        writeAll(existingReq.result?.addedAt || now);
      };
      existingReq.onerror = () => reject(existingReq.error);
    }

    tx.oncomplete = () => resolve(fullResult);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  });
}

export async function listBookSummaries() {
  const db = await openDb();
  const summaries = await new Promise((resolve, reject) => {
    const tx = db.transaction('books', 'readonly');
    const store = tx.objectStore('books');
    if (typeof store.openCursor === 'function') {
      const out = [];
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const { epubBytes: _bytes, coverDataUrl: _cover, ...summary } = cursor.value || {};
          if (summary.id) out.push(summary);
          cursor.continue();
        }
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => resolve(out);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
      return;
    }
    const req = store.getAll();
    let rows = [];
    req.onsuccess = () => {
      rows = req.result || [];
    };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () =>
      resolve(rows.map(({ epubBytes: _bytes, coverDataUrl: _cover, ...summary }) => summary));
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  });
  const progressById = new Map();
  if (hasProgressStore(db)) {
    try {
      const pRows = (await txReq('book_progress', 'readonly', (s) => s.getAll())) || [];
      for (const p of pRows) {
        if (p?.id) progressById.set(p.id, p);
      }
    } catch {
      /* ignore */
    }
  }
  return summaries
    .map((summary) => {
      const prog = progressById.get(summary.id);
      if (prog && String(prog.updatedAt || '') >= String(summary.updatedAt || '')) {
        return {
          ...summary,
          currentChapter: prog.currentChapter ?? summary.currentChapter,
          currentChunk: prog.currentChunk ?? summary.currentChunk,
          updatedAt: prog.updatedAt || summary.updatedAt,
        };
      }
      return summary;
    })
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

export async function getBookRecord(bookId, { includeBlobs = true } = {}) {
  const db = await openDb();
  const useBlobs = includeBlobs && hasBookBlobsStore(db);
  const useProgress = hasProgressStore(db);
  const stores = ['books'];
  if (useBlobs) stores.push('book_blobs');
  if (useProgress) stores.push('book_progress');

  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readonly');
    let rec = null;
    let blobRec = null;
    let prog = null;

    const bookReq = tx.objectStore('books').get(bookId);
    bookReq.onsuccess = () => {
      rec = bookReq.result ? { ...bookReq.result } : null;
    };
    bookReq.onerror = () => reject(bookReq.error);

    if (useBlobs) {
      const blobReq = tx.objectStore('book_blobs').get(bookId);
      blobReq.onsuccess = () => {
        blobRec = blobReq.result || null;
      };
      blobReq.onerror = () => reject(blobReq.error);
    }
    if (useProgress) {
      const progReq = tx.objectStore('book_progress').get(bookId);
      progReq.onsuccess = () => {
        prog = progReq.result || null;
      };
      progReq.onerror = () => reject(progReq.error);
    }

    tx.oncomplete = () => {
      if (!rec) {
        resolve(null);
        return;
      }
      if (blobRec) {
        if (rec.epubBytes === undefined && blobRec.epubBytes !== undefined) {
          rec.epubBytes = blobRec.epubBytes;
        }
        if (rec.coverDataUrl === undefined && blobRec.coverDataUrl !== undefined) {
          rec.coverDataUrl = blobRec.coverDataUrl;
        }
      }
      if (prog && String(prog.updatedAt || '') >= String(rec.updatedAt || '')) {
        rec.currentChapter = prog.currentChapter ?? rec.currentChapter;
        rec.currentChunk = prog.currentChunk ?? rec.currentChunk;
        rec.updatedAt = prog.updatedAt || rec.updatedAt;
      }
      resolve(rec);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  });
}

export async function updateBookProgress(bookId, chapterIndex, chunkIndex) {
  const db = await openDb();
  const now = new Date().toISOString();
  if (hasProgressStore(db)) {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['books', 'book_progress'], 'readwrite');
      const booksStore = tx.objectStore('books');
      const progStore = tx.objectStore('book_progress');
      const checkReq =
        typeof booksStore.getKey === 'function' ? booksStore.getKey(bookId) : booksStore.get(bookId);
      checkReq.onsuccess = () => {
        if (checkReq.result !== undefined && checkReq.result !== null) {
          progStore.put({
            id: bookId,
            currentChapter: chapterIndex,
            currentChunk: chunkIndex,
            updatedAt: now,
          });
        }
      };
      checkReq.onerror = () => reject(checkReq.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    });
    return;
  }
  const rec = await getBookRecord(bookId);
  if (!rec) return;
  rec.currentChapter = chapterIndex;
  rec.currentChunk = chunkIndex;
  rec.updatedAt = now;
  await txReq('books', 'readwrite', (s) => s.put(rec));
}

export async function deleteBookRecord(bookId) {
  const db = await openDb();
  const useBlobs = hasBookBlobsStore(db);
  const useProgress = hasProgressStore(db);
  const stores = ['books'];
  if (useBlobs) stores.push('book_blobs');
  if (useProgress) stores.push('book_progress');

  await new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore('books').delete(bookId);
    if (useBlobs) tx.objectStore('book_blobs').delete(bookId);
    if (useProgress) tx.objectStore('book_progress').delete(bookId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  });
  await clearBookAudioCache(bookId);
}

// ------------------------------------------------------------------ Profiles & Dictionary
export async function loadProfilesWithPresets() {
  let presets = [];
  try {
    const res = await fetch('./presets/profiles.json');
    if (res.ok) presets = await res.json();
  } catch (err) {
    console.warn('Nelze načíst presets/profiles.json:', err);
  }
  const stored = (await txReq('profiles', 'readonly', (s) => s.getAll())) || [];
  const byId = new Map();
  for (const p of presets) byId.set(p.id, { ...p, _source: 'preset' });
  for (const p of stored) {
    if (p._deleted) byId.delete(p.id);
    else byId.set(p.id, { ...byId.get(p.id), ...p, _source: 'user' });
  }
  return Array.from(byId.values());
}

export async function saveUserProfile(profile) {
  const copy = { ...profile, updated_at: new Date().toISOString() };
  delete copy._source;
  await txReq('profiles', 'readwrite', (s) => s.put(copy));
  return copy;
}

export async function deleteUserProfile(profileId) {
  await txReq('profiles', 'readwrite', (s) => s.put({ id: profileId, _deleted: true }));
}

export async function resetPresetsToDefaults() {
  await txReq('profiles', 'readwrite', (s) => s.clear());
  await txReq('dictionary', 'readwrite', (s) => s.clear());
}

async function fetchPresetDictionary() {
  try {
    const res = await fetch('./presets/dictionary.json');
    if (res.ok) {
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    }
  } catch (err) {
    console.warn('Nelze načíst presets/dictionary.json:', err);
  }
  return [];
}

function makeStorageDictId() {
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(16).slice(2, 10).padEnd(8, '0').slice(0, 8);
  return `dict-${suffix}`;
}

export async function loadDictionaryWithPresets() {
  const presets = await fetchPresetDictionary();
  const stored = (await txReq('dictionary', 'readonly', (s) => s.getAll())) || [];
  if (!stored.length) return presets;
  const byId = new Map();
  for (const e of presets) byId.set(e.id, { ...e });
  for (const e of stored) {
    if (e._deleted) byId.delete(e.id);
    else byId.set(e.id, { ...byId.get(e.id), ...e });
  }
  return Array.from(byId.values());
}

export async function saveDictionaryEntry(entry) {
  const item = {
    ...entry,
    id: entry.id || makeStorageDictId(),
  };
  delete item._deleted;
  await txReq('dictionary', 'readwrite', (s) => s.put(item));
  return item;
}

export async function saveDictionaryEntries(entries) {
  const items = (Array.isArray(entries) ? entries : []).map((entry) => {
    const item = {
      ...entry,
      id: entry?.id || makeStorageDictId(),
    };
    delete item._deleted;
    return item;
  });
  await txReq('dictionary', 'readwrite', (s) => {
    for (const item of items) {
      s.put(item);
    }
  });
  return items;
}

export async function syncDictionaryEntriesFromRemote(entries, supersededIds = []) {
  const presets = await fetchPresetDictionary();
  const presetIds = new Set(presets.map((p) => p?.id).filter(Boolean));
  const items = (Array.isArray(entries) ? entries : []).map((entry) => {
    const item = {
      ...entry,
      id: entry?.id || makeStorageDictId(),
    };
    delete item._deleted;
    return item;
  });
  const writtenIds = new Set(items.map((e) => e.id));
  await txReq('dictionary', 'readwrite', (s) => {
    for (const oldId of Array.isArray(supersededIds) ? supersededIds : []) {
      if (!oldId || writtenIds.has(oldId)) continue;
      if (presetIds.has(oldId)) {
        s.put({ id: oldId, _deleted: true });
      } else {
        s.delete(oldId);
      }
    }
    for (const item of items) {
      s.put(item);
    }
  });
  return items;
}

export async function replaceDictionaryEntries(entries) {
  const presets = await fetchPresetDictionary();
  const items = (Array.isArray(entries) ? entries : []).map((entry) => {
    const item = {
      ...entry,
      id: entry?.id || makeStorageDictId(),
    };
    delete item._deleted;
    return item;
  });
  const importedIds = new Set(items.map((e) => e.id));
  await txReq('dictionary', 'readwrite', (s) => {
    s.clear();
    for (const p of presets) {
      if (p?.id && !importedIds.has(p.id)) {
        s.put({ id: p.id, _deleted: true });
      }
    }
    for (const item of items) {
      s.put(item);
    }
  });
  return items;
}

export async function deleteDictionaryEntry(entryId) {
  await txReq('dictionary', 'readwrite', (s) => s.put({ id: entryId, _deleted: true }));
}

// ------------------------------------------------------------------ Synthesized Chunk Audio Cache
export const AUDIO_CACHE_MIN_MB = 200;
export const AUDIO_CACHE_MAX_MB = 10240; // 10 GiB (10 * 1024 MB)
export const AUDIO_CACHE_DEFAULT_MB = 1024; // 1 GiB
export const AUDIO_CACHE_MAX_BYTES = AUDIO_CACHE_DEFAULT_MB * 1024 * 1024; // 1 GiB (~18h of 128 kbps mono MP3)

export function clampAudioCacheMaxMb(mb) {
  const num = Number(mb);
  if (!Number.isFinite(num)) return AUDIO_CACHE_DEFAULT_MB;
  return Math.max(AUDIO_CACHE_MIN_MB, Math.min(AUDIO_CACHE_MAX_MB, Math.round(num)));
}

export function audioCacheMbToBytes(mb) {
  return clampAudioCacheMaxMb(mb) * 1024 * 1024;
}

export function hashTextForCacheKey(text) {
  const str = String(text || '');
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function makeAudioCacheKey(bookId, chapterIndex, chunkIndex, profileSig, textHash = '') {
  const base = `${bookId}::ch${chapterIndex}::ck${chunkIndex}::${profileSig}`;
  return textHash ? `${base}::${textHash}` : base;
}

function parseAudioCacheKey(key) {
  const m = String(key || '').match(/::ch(\d+)::ck(\d+)::([^:]+)(?:::([^:]*))?$/);
  if (!m) return null;
  return {
    chapterIndex: Number(m[1]),
    chunkIndex: Number(m[2]),
    profileSig: m[3],
    textHash: m[4] || '',
  };
}

export function extractCachedAudio(record) {
  if (!record) return null;
  if (record.audioBuffer) {
    return {
      buffer: record.audioBuffer,
      mimeType: record.mimeType || 'audio/mpeg',
      durationSec: record.durationSec || 0,
    };
  }
  if (record.wavBuffer) {
    return {
      buffer: record.wavBuffer,
      mimeType: 'audio/wav',
      durationSec: record.durationSec || 0,
    };
  }
  return null;
}

function getRecordByteLength(rec) {
  if (!rec) return 0;
  if (typeof rec.byteLength === 'number' && rec.byteLength >= 0) return rec.byteLength;
  return rec.audioBuffer?.byteLength || rec.wavBuffer?.byteLength || 0;
}

function hasAudioCacheMetaStore(db) {
  try {
    return Boolean(db?.version >= 3 && db.objectStoreNames?.contains?.('audio_cache_meta'));
  } catch {
    return false;
  }
}

function makeAudioCacheMetaEntry({ key, bookId, chapterIndex, byteLength, createdAt }) {
  return {
    key,
    bookId,
    chapterIndex,
    byteLength: Number(byteLength) || 0,
    createdAt: Number(createdAt) || 0,
  };
}

async function ensureAudioCacheMetaSynced(db) {
  if (_audioCacheMetaReady || !hasAudioCacheMetaStore(db)) return;
  if (_audioCacheMetaSyncPromise) return _audioCacheMetaSyncPromise;
  _audioCacheMetaSyncPromise = (async () => {
    const counts = await new Promise((resolve, reject) => {
      const tx = db.transaction(['audio_cache', 'audio_cache_meta'], 'readonly');
      const audioStore = tx.objectStore('audio_cache');
      const metaStore = tx.objectStore('audio_cache_meta');
      if (
        typeof metaStore.count !== 'function' ||
        typeof audioStore.count !== 'function' ||
        typeof audioStore.openCursor !== 'function'
      ) {
        tx.oncomplete = () => resolve({ unsupported: true, metaCount: 0, audioCount: 0 });
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
        return;
      }
      let metaCount = 0;
      let audioCount = 0;
      const mReq = metaStore.count();
      const aReq = audioStore.count();
      mReq.onsuccess = () => {
        metaCount = Number(mReq.result) || 0;
      };
      aReq.onsuccess = () => {
        audioCount = Number(aReq.result) || 0;
      };
      mReq.onerror = () => reject(mReq.error);
      aReq.onerror = () => reject(aReq.error);
      tx.oncomplete = () => resolve({ unsupported: false, metaCount, audioCount });
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    });

    if (counts.unsupported || counts.audioCount === 0 || counts.metaCount >= counts.audioCount) {
      _audioCacheMetaReady = true;
      return;
    }

    // One-time v2 -> v3 metadata backfill, streaming one record at a time without retaining buffers
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['audio_cache', 'audio_cache_meta'], 'readwrite');
      const audioStore = tx.objectStore('audio_cache');
      const metaStore = tx.objectStore('audio_cache_meta');
      const req = audioStore.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const rec = cursor.value;
          if (rec?.key !== undefined) {
            metaStore.put(
              makeAudioCacheMetaEntry({
                key: rec.key,
                bookId: rec.bookId,
                chapterIndex: rec.chapterIndex,
                byteLength: getRecordByteLength(rec),
                createdAt: rec.createdAt,
              })
            );
          }
          cursor.continue();
        }
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    });
    _audioCacheMetaReady = true;
  })();
  try {
    await _audioCacheMetaSyncPromise;
  } finally {
    _audioCacheMetaSyncPromise = null;
  }
}

export async function getCachedChunkAudio(key, { touch = true } = {}) {
  const rec = (await txReq('audio_cache', 'readonly', (s) => s.get(key))) || null;
  if (rec && touch) {
    try {
      const db = await openDb();
      if (hasAudioCacheMetaStore(db)) {
        const genBeforeTouch = _audioCacheGeneration;
        await ensureAudioCacheMetaSynced(db);
        const now = Date.now();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(['audio_cache', 'audio_cache_meta'], 'readwrite');
          const audioStore = tx.objectStore('audio_cache');
          const metaStore = tx.objectStore('audio_cache_meta');
          let hasAudioCheck = false;
          let stillPresent = false;
          let hasMeta = false;
          let meta = null;

          const tryTouch = () => {
            if (!hasAudioCheck || !hasMeta || !stillPresent) return;
            if (_audioCacheGeneration !== genBeforeTouch) return;
            const prevAt = Number(meta?.createdAt) || 0;
            if (!meta || Math.abs(now - prevAt) >= 1000) {
              metaStore.put(
                makeAudioCacheMetaEntry({
                  key,
                  bookId: meta?.bookId ?? rec.bookId,
                  chapterIndex: meta?.chapterIndex ?? rec.chapterIndex,
                  byteLength: meta ? getRecordByteLength(meta) : getRecordByteLength(rec),
                  createdAt: now,
                })
              );
            }
          };

          const checkReq =
            typeof audioStore.getKey === 'function' ? audioStore.getKey(key) : audioStore.get(key);
          checkReq.onsuccess = () => {
            stillPresent = checkReq.result !== undefined && checkReq.result !== null;
            hasAudioCheck = true;
            tryTouch();
          };
          checkReq.onerror = () => reject(checkReq.error);

          const getReq = metaStore.get(key);
          getReq.onsuccess = () => {
            meta = getReq.result || null;
            hasMeta = true;
            tryTouch();
          };
          getReq.onerror = () => reject(getReq.error);

          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
        });
      }
    } catch {
      /* best-effort LRU timestamp touch */
    }
  }
  return rec;
}

export async function getAudioCacheStats() {
  const db = await openDb();
  const useMeta = hasAudioCacheMetaStore(db);
  if (useMeta) {
    await ensureAudioCacheMetaSynced(db);
  }
  const storeName = useMeta ? 'audio_cache_meta' : 'audio_cache';
  const stats = await new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    let count = 0;
    let totalBytes = 0;
    if (typeof store.openCursor !== 'function') {
      resolve({ count: 0, totalBytes: 0 });
      return;
    }
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        count += 1;
        totalBytes += getRecordByteLength(cursor.value);
        cursor.continue();
      }
    };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => resolve({ count, totalBytes });
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  });
  _audioCacheTotalBytes = stats.totalBytes;
  return stats;
}

export async function pruneAudioCache({
  maxBytes = AUDIO_CACHE_MAX_BYTES,
  targetFreeBytes = 0,
  protectBookId = null,
  protectChapterIndex = null,
} = {}) {
  const db = await openDb();
  const useMeta = hasAudioCacheMetaStore(db);
  if (useMeta) {
    await ensureAudioCacheMetaSynced(db);
  }
  const res = await new Promise((resolve, reject) => {
    const tx = db.transaction(useMeta ? ['audio_cache', 'audio_cache_meta'] : 'audio_cache', 'readwrite');
    const audioStore = tx.objectStore('audio_cache');
    const scanStore = useMeta ? tx.objectStore('audio_cache_meta') : audioStore;
    if (typeof scanStore.index !== 'function') {
      resolve({ evictedCount: 0, freedBytes: 0, remainingBytes: 0 });
      return;
    }
    const idx = scanStore.index('createdAt');
    const entries = [];
    let totalBytes = 0;
    let evictedCount = 0;
    let freedBytes = 0;

    const req = idx.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        const rec = cursor.value;
        const bytes = getRecordByteLength(rec);
        const isProtected =
          protectBookId !== null &&
          rec?.bookId === protectBookId &&
          (protectChapterIndex === null || rec?.chapterIndex === protectChapterIndex);
        totalBytes += bytes;
        entries.push({ key: cursor.primaryKey ?? rec?.key, bytes, protected: isProtected });
        cursor.continue();
        return;
      }

      const overLimit = Math.max(0, totalBytes - maxBytes);
      const bytesToFree = Math.max(overLimit, targetFreeBytes);
      if (bytesToFree > 0) {
        for (const entry of entries) {
          if (freedBytes >= bytesToFree) break;
          if (entry.protected || entry.key === undefined) continue;
          audioStore.delete(entry.key);
          if (useMeta) scanStore.delete(entry.key);
          freedBytes += entry.bytes;
          evictedCount += 1;
        }
      }
    };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () =>
      resolve({
        evictedCount,
        freedBytes,
        remainingBytes: Math.max(0, totalBytes - freedBytes),
      });
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  });
  _audioCacheGeneration += 1;
  _audioCacheTotalBytes = res.remainingBytes;
  return res;
}

export async function putCachedChunkAudio({
  key,
  bookId,
  chapterIndex,
  chunkIndex,
  profileSig,
  audioBuffer = null,
  wavBuffer = null,
  mimeType = null,
  durationSec = 0,
  maxCacheBytes = AUDIO_CACHE_MAX_BYTES,
}) {
  const buf = audioBuffer || wavBuffer;
  const mime = mimeType || (audioBuffer ? 'audio/mpeg' : 'audio/wav');
  const byteLength = buf?.byteLength || 0;
  const createdAt = Date.now();

  const db = await openDb();
  if (hasAudioCacheMetaStore(db)) {
    await ensureAudioCacheMetaSynced(db);
  }

  const writeRecord = async () => {
    const curDb = await openDb();
    const useMeta = hasAudioCacheMetaStore(curDb);
    if (!useMeta) {
      await txReq('audio_cache', 'readwrite', (s) =>
        s.put({
          key,
          bookId,
          chapterIndex,
          chunkIndex,
          profileSig,
          audioBuffer: buf,
          mimeType: mime,
          durationSec,
          byteLength,
          createdAt,
        })
      );
      return 0;
    }
    return new Promise((resolve, reject) => {
      const tx = curDb.transaction(['audio_cache', 'audio_cache_meta'], 'readwrite');
      const audioStore = tx.objectStore('audio_cache');
      const metaStore = tx.objectStore('audio_cache_meta');
      let prevByteLength = 0;
      const prevReq = metaStore.get(key);
      prevReq.onsuccess = () => {
        prevByteLength = prevReq.result ? getRecordByteLength(prevReq.result) : 0;
      };
      prevReq.onerror = () => reject(prevReq.error);
      audioStore.put({
        key,
        bookId,
        chapterIndex,
        chunkIndex,
        profileSig,
        audioBuffer: buf,
        mimeType: mime,
        durationSec,
        byteLength,
        createdAt,
      });
      metaStore.put(
        makeAudioCacheMetaEntry({
          key,
          bookId,
          chapterIndex,
          byteLength,
          createdAt,
        })
      );
      tx.oncomplete = () => resolve(prevByteLength);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    });
  };

  const genBeforeWrite = _audioCacheGeneration;
  let prevByteLength = 0;
  try {
    prevByteLength = await writeRecord();
  } catch (err) {
    if (err?.name === 'QuotaExceededError') {
      await pruneAudioCache({
        maxBytes: Math.floor(maxCacheBytes / 2),
        targetFreeBytes: Math.max(byteLength * 4, 16 * 1024 * 1024),
        protectBookId: bookId,
        protectChapterIndex: chapterIndex,
      }).catch(() => {});
      prevByteLength = await writeRecord();
    } else {
      throw err;
    }
  }

  if (_audioCacheGeneration !== genBeforeWrite) {
    _audioCacheTotalBytes = null;
  } else if (_audioCacheTotalBytes !== null) {
    _audioCacheTotalBytes = Math.max(0, _audioCacheTotalBytes + byteLength - prevByteLength);
  }

  if (
    typeof maxCacheBytes === 'number' &&
    maxCacheBytes >= 0 &&
    (_audioCacheTotalBytes === null || _audioCacheTotalBytes > maxCacheBytes)
  ) {
    try {
      await pruneAudioCache({
        maxBytes: maxCacheBytes,
        protectBookId: bookId,
        protectChapterIndex: chapterIndex,
      });
    } catch {
      /* ignore best-effort pruning failure */
    }
  }
}

export async function countChapterCachedChunks(bookId, chapterIndex, chunksOrCount, profileSig) {
  const keys = [];
  if (Array.isArray(chunksOrCount)) {
    for (let i = 0; i < chunksOrCount.length; i++) {
      const th = chunksOrCount[i]?.normalizedText ? hashTextForCacheKey(chunksOrCount[i].normalizedText) : '';
      keys.push(makeAudioCacheKey(bookId, chapterIndex, i, profileSig, th));
    }
  } else {
    // Legacy count-only lookup without textHash (retained for backwards compatibility & unit tests)
    const total = Number(chunksOrCount) || 0;
    for (let i = 0; i < total; i++) {
      keys.push(makeAudioCacheKey(bookId, chapterIndex, i, profileSig));
    }
  }
  if (!keys.length) return 0;

  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audio_cache', 'readonly');
    const store = tx.objectStore('audio_cache');
    const useGetKey = typeof store.getKey === 'function';
    let count = 0;
    for (const k of keys) {
      const req = useGetKey ? store.getKey(k) : store.get(k);
      req.onsuccess = () => {
        if (useGetKey ? req.result !== undefined : extractCachedAudio(req.result)) {
          count++;
        }
      };
      req.onerror = () => reject(req.error);
    }
    tx.oncomplete = () => resolve(count);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  });
}

export async function listBookCachedChaptersByProfile(bookId, profileSig) {
  if (!bookId || !profileSig) return [];
  const db = await openDb();
  const useMeta = hasAudioCacheMetaStore(db);
  if (useMeta) {
    await ensureAudioCacheMetaSynced(db);
  }
  const storeName = useMeta ? 'audio_cache_meta' : 'audio_cache';

  const byChapter = new Map();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const idx = store.index('bookId');
    const req = idx.openCursor(IDBKeyRange.only(bookId));
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const rec = cursor.value;
      const parsed = parseAudioCacheKey(rec?.key);
      const recSig = parsed?.profileSig || rec?.profileSig || '';
      if (recSig === profileSig) {
        const chIdx = parsed ? parsed.chapterIndex : Number(rec?.chapterIndex);
        const ckIdx = parsed ? parsed.chunkIndex : Number(rec?.chunkIndex);
        if (Number.isInteger(chIdx) && chIdx >= 0 && Number.isInteger(ckIdx) && ckIdx >= 0) {
          let chMap = byChapter.get(chIdx);
          if (!chMap) {
            chMap = new Map();
            byChapter.set(chIdx, chMap);
          }
          const createdAt = Number(rec?.createdAt) || 0;
          const prev = chMap.get(ckIdx);
          if (!prev || createdAt >= prev.createdAt) {
            chMap.set(ckIdx, { key: rec.key, createdAt });
          }
        }
      }
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  });

  const sortedChapters = [...byChapter.keys()].sort((a, b) => a - b);
  return sortedChapters.map((chapterIndex) => {
    const chMap = byChapter.get(chapterIndex);
    const keys = [...chMap.keys()].sort((a, b) => a - b).map((ckIdx) => chMap.get(ckIdx).key);
    return { chapterIndex, keys, chunkCount: keys.length };
  });
}

export async function clearBookAudioCache(bookId) {
  const db = await openDb();
  const useMeta = hasAudioCacheMetaStore(db);
  await new Promise((resolve, reject) => {
    const tx = db.transaction(useMeta ? ['audio_cache', 'audio_cache_meta'] : 'audio_cache', 'readwrite');
    const audioStore = tx.objectStore('audio_cache');
    const metaStore = useMeta ? tx.objectStore('audio_cache_meta') : null;
    const idx = audioStore.index('bookId');
    const req = idx.openKeyCursor(IDBKeyRange.only(bookId));
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        audioStore.delete(cursor.primaryKey);
        if (metaStore) metaStore.delete(cursor.primaryKey);
        cursor.continue();
      }
    };
    req.onerror = () => reject(req.error);
    if (metaStore) {
      const metaIdx = metaStore.index('bookId');
      const metaReq = metaIdx.openKeyCursor(IDBKeyRange.only(bookId));
      metaReq.onsuccess = () => {
        const cursor = metaReq.result;
        if (cursor) {
          metaStore.delete(cursor.primaryKey);
          cursor.continue();
        }
      };
      metaReq.onerror = () => reject(metaReq.error);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  });
  _audioCacheGeneration += 1;
  _audioCacheTotalBytes = null;
}

export async function clearAllAudioCache() {
  const db = await openDb();
  const useMeta = hasAudioCacheMetaStore(db);
  if (!useMeta) {
    await txReq('audio_cache', 'readwrite', (s) => s.clear());
  } else {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['audio_cache', 'audio_cache_meta'], 'readwrite');
      tx.objectStore('audio_cache').clear();
      tx.objectStore('audio_cache_meta').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    });
  }
  _audioCacheGeneration += 1;
  _audioCacheTotalBytes = 0;
}

// ------------------------------------------------------------------ ZONOS3 Model Disk Cache (Cache Storage)
export async function requestPersistentStorage() {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return { supported: false, persisted: false };
  }
  try {
    const already = await navigator.storage.persisted();
    if (already) return { supported: true, persisted: true };
    const granted = await navigator.storage.persist();
    return { supported: true, persisted: granted };
  } catch {
    return { supported: true, persisted: false };
  }
}

async function measureResponseBytesStreaming(res) {
  const cl = Number(res.headers?.get?.('content-length') || 0);
  if (cl > 0) {
    await res.body?.cancel?.().catch(() => {});
    return cl;
  }
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value?.byteLength || 0;
      }
    } finally {
      reader.releaseLock?.();
    }
    return total;
  }
  return (await res.blob()).size;
}

export async function inspectModelDiskCache({ forceRefresh = false } = {}) {
  if (!forceRefresh && _modelCacheMemo && Date.now() - _modelCacheMemo.ts < 30000) {
    return { ..._modelCacheMemo.info };
  }
  if (!forceRefresh && _modelCacheInspectPromise) {
    return _modelCacheInspectPromise.then((res) => ({ ...res }));
  }

  const gen = _modelCacheGeneration;
  const runPromise = (async () => {
    const info = {
      cacheApiAvailable: typeof caches !== 'undefined',
      hasCachedShards: false,
      hasSpkCached: false,
      hasRefEncoderCached: false,
      shardCount: 0,
      cachedBytes: 0,
      baseModelBytes: 0,
      persisted: false,
      quotaBytes: null,
      usageBytes: null,
      freeQuotaBytes: null,
    };

    if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
      try {
        info.persisted = await navigator.storage.persisted();
      } catch {
        /* ignore */
      }
    }
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        info.quotaBytes = est.quota ?? null;
        info.usageBytes = est.usage ?? null;
        if (typeof info.quotaBytes === 'number' && info.quotaBytes > 0) {
          info.freeQuotaBytes = Math.max(0, info.quotaBytes - (info.usageBytes || 0));
        }
      } catch {
        /* ignore */
      }
    }

    if (typeof caches === 'undefined') return info;

    if (!_shardSizeMemoPromise) {
      const loadGen = _modelCacheGeneration;
      _shardSizeMemoPromise = (async () => {
        try {
          const persistedSizes = await getSetting('modelShardSizes', null);
          if (loadGen === _modelCacheGeneration && persistedSizes && typeof persistedSizes === 'object') {
            for (const [k, v] of Object.entries(persistedSizes)) {
              if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
                _shardSizeMemo.set(k, v);
              }
            }
          }
        } catch {
          /* ignore when IDB is unavailable */
        }
      })();
    }
    await _shardSizeMemoPromise;

    const localSizes = new Map(gen === _modelCacheGeneration ? _shardSizeMemo : []);
    let sizesDirty = false;
    const seenSizeKeys = new Set();

    try {
      const keys = await caches.keys();
      const modelCaches = keys.filter((k) => k === ZONOS_ACTIVE_MODEL_CACHE);
      let hasEncoder = false;
      let hasTeacher = false;
      for (const cname of modelCaches) {
        const cache = await caches.open(cname);
        const reqs = await cache.keys();
        for (const req of reqs) {
          const u = req.url || '';
          const sizeKey = `${cname}::${u}`;
          let entryBytes = localSizes.get(sizeKey);
          if (entryBytes === undefined) {
            const res = await cache.match(req);
            if (!res) continue;
            entryBytes = await measureResponseBytesStreaming(res);
            localSizes.set(sizeKey, entryBytes);
            sizesDirty = true;
          }
          seenSizeKeys.add(sizeKey);
          if (u.includes('/spk/')) info.hasSpkCached = true;
          if (u.includes('/encoder/')) hasEncoder = true;
          if (u.includes('/teacher/')) hasTeacher = true;
          info.shardCount += 1;
          info.cachedBytes += entryBytes;
          const isOptionalAddon =
            u.includes('/spk/') ||
            u.includes('/encoder/') ||
            u.includes('/teacher/') ||
            u.includes('/edit/') ||
            u.includes('/aligner/') ||
            u.includes('/zac-full_mr/');
          if (!isOptionalAddon) {
            info.baseModelBytes += entryBytes;
          }
        }
      }
      for (const k of Array.from(localSizes.keys())) {
        if (!seenSizeKeys.has(k)) {
          localSizes.delete(k);
          sizesDirty = true;
        }
      }
      if (gen === _modelCacheGeneration) {
        _shardSizeMemo = localSizes;
        if (sizesDirty) {
          await setSetting('modelShardSizes', Object.fromEntries(localSizes)).catch(() => {});
        }
      }
      info.hasRefEncoderCached = hasEncoder && hasTeacher;
      info.hasCachedShards = info.shardCount > 0 && info.baseModelBytes > 50 * 1024 * 1024;
    } catch (err) {
      console.warn('Chyba při kontrole diskové cache modelu:', err);
    }
    if (gen === _modelCacheGeneration) {
      _modelCacheMemo = { ts: Date.now(), info };
    }
    return info;
  })();

  _modelCacheInspectPromise = runPromise;
  try {
    return { ...(await runPromise) };
  } finally {
    if (_modelCacheInspectPromise === runPromise) {
      _modelCacheInspectPromise = null;
    }
  }
}

export async function clearAppShellCaches() {
  if (typeof caches === 'undefined') return 0;
  const keys = await caches.keys();
  let removed = 0;
  for (const k of keys) {
    if (k.startsWith(APP_SHELL_CACHE_PREFIX)) {
      await caches.delete(k);
      removed++;
    }
  }
  return removed;
}

export async function clearModelDiskCache() {
  invalidateModelDiskCacheMemo();
  _shardSizeMemo.clear();
  _shardSizeMemoPromise = Promise.resolve();
  await setSetting('modelShardSizes', {}).catch(() => {});
  if (typeof caches === 'undefined') return 0;
  const keys = await caches.keys();
  let removed = 0;
  for (const k of keys) {
    if (k.startsWith(ZONOS_MODEL_CACHE_PREFIX) || k.startsWith('zonos3-models-')) {
      await caches.delete(k);
      removed++;
    }
  }
  invalidateModelDiskCacheMemo();
  return removed;
}
