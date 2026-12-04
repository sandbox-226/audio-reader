// Persistent browser storage: IndexedDB (books, profiles, dictionary, audio chunks, settings)
// + Cache Storage & Persistent Storage inspection for ZONOS3-Mini WebGPU model shards.

const DB_NAME = 'epub-zonos-reader-v1';
const DB_VERSION = 1;
export const APP_SHELL_CACHE_PREFIX = 'epub-zonos-shell-';
export const ZONOS_MODEL_CACHE_PREFIX = 'zonos3-web-models-';
export const ZONOS_ACTIVE_MODEL_CACHE = 'zonos3-web-models-v6';

let dbPromise = null;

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
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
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
export async function saveBookRecord(record) {
  const now = new Date().toISOString();
  const full = {
    ...record,
    updatedAt: now,
    addedAt: record.addedAt || now,
  };
  await txReq('books', 'readwrite', (s) => s.put(full));
  return full;
}

export async function listBookSummaries() {
  const rows = await txReq('books', 'readonly', (s) => s.getAll());
  return (rows || [])
    .map(({ epubBytes: _bytes, ...summary }) => summary)
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

export async function getBookRecord(bookId) {
  return (await txReq('books', 'readonly', (s) => s.get(bookId))) || null;
}

export async function updateBookProgress(bookId, chapterIndex, chunkIndex) {
  const rec = await getBookRecord(bookId);
  if (!rec) return;
  rec.currentChapter = chapterIndex;
  rec.currentChunk = chunkIndex;
  rec.updatedAt = new Date().toISOString();
  await txReq('books', 'readwrite', (s) => s.put(rec));
}

export async function deleteBookRecord(bookId) {
  await txReq('books', 'readwrite', (s) => s.delete(bookId));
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
export const AUDIO_CACHE_MAX_BYTES = 250 * 1024 * 1024; // 250 MiB (~6h of 96 kbps mono MP3)

export function makeAudioCacheKey(bookId, chapterIndex, chunkIndex, profileSig) {
  return `${bookId}::ch${chapterIndex}::ck${chunkIndex}::${profileSig}`;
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

export async function getCachedChunkAudio(key) {
  return (await txReq('audio_cache', 'readonly', (s) => s.get(key))) || null;
}

export async function getAudioCacheStats() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audio_cache', 'readonly');
    const store = tx.objectStore('audio_cache');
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
  });
}

export async function pruneAudioCache({
  maxBytes = AUDIO_CACHE_MAX_BYTES,
  targetFreeBytes = 0,
  protectBookId = null,
  protectChapterIndex = null,
} = {}) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audio_cache', 'readwrite');
    const store = tx.objectStore('audio_cache');
    if (typeof store.index !== 'function') {
      resolve({ evictedCount: 0, freedBytes: 0, remainingBytes: 0 });
      return;
    }
    const idx = store.index('createdAt');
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
          store.delete(entry.key);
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
  });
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

  const writeRecord = () =>
    txReq('audio_cache', 'readwrite', (s) =>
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
        createdAt: Date.now(),
      })
    );

  try {
    await writeRecord();
  } catch (err) {
    if (err?.name === 'QuotaExceededError') {
      await pruneAudioCache({
        maxBytes: Math.floor(maxCacheBytes / 2),
        targetFreeBytes: Math.max(byteLength * 4, 16 * 1024 * 1024),
        protectBookId: bookId,
        protectChapterIndex: chapterIndex,
      }).catch(() => {});
      await writeRecord();
    } else {
      throw err;
    }
  }

  if (typeof maxCacheBytes === 'number' && maxCacheBytes >= 0) {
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

export async function countChapterCachedChunks(bookId, chapterIndex, totalChunks, profileSig) {
  let count = 0;
  for (let i = 0; i < totalChunks; i++) {
    const k = makeAudioCacheKey(bookId, chapterIndex, i, profileSig);
    const hit = await getCachedChunkAudio(k);
    if (extractCachedAudio(hit)) count++;
  }
  return count;
}

export async function clearBookAudioCache(bookId) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('audio_cache', 'readwrite');
    const store = tx.objectStore('audio_cache');
    const idx = store.index('bookId');
    const req = idx.openKeyCursor(IDBKeyRange.only(bookId));
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        store.delete(cursor.primaryKey);
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllAudioCache() {
  await txReq('audio_cache', 'readwrite', (s) => s.clear());
}

// ------------------------------------------------------------------ ZONOS3 Model Disk Cache (Cache Storage)
export async function requestPersistentStorage() {
  if (!navigator.storage?.persist) return { supported: false, persisted: false };
  try {
    const already = await navigator.storage.persisted();
    if (already) return { supported: true, persisted: true };
    const granted = await navigator.storage.persist();
    return { supported: true, persisted: granted };
  } catch {
    return { supported: true, persisted: false };
  }
}

export async function inspectModelDiskCache() {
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

  if (navigator.storage?.persisted) {
    try {
      info.persisted = await navigator.storage.persisted();
    } catch {
      /* ignore */
    }
  }
  if (navigator.storage?.estimate) {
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

  try {
    const keys = await caches.keys();
    const modelCaches = keys.filter((k) => k.startsWith(ZONOS_MODEL_CACHE_PREFIX));
    let hasEncoder = false;
    let hasTeacher = false;
    for (const cname of modelCaches) {
      const cache = await caches.open(cname);
      const reqs = await cache.keys();
      for (const req of reqs) {
        const u = req.url || '';
        if (u.includes('/spk/')) info.hasSpkCached = true;
        if (u.includes('/encoder/')) hasEncoder = true;
        if (u.includes('/teacher/')) hasTeacher = true;
        const res = await cache.match(req);
        if (!res) continue;
        info.shardCount += 1;
        const cl = Number(res.headers.get('content-length') || 0);
        const entryBytes = cl > 0 ? cl : (await res.blob()).size;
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
    info.hasRefEncoderCached = hasEncoder && hasTeacher;
    info.hasCachedShards = info.shardCount > 0 && info.baseModelBytes > 50 * 1024 * 1024;
  } catch (err) {
    console.warn('Chyba při kontrole diskové cache modelu:', err);
  }
  return info;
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
  if (typeof caches === 'undefined') return 0;
  const keys = await caches.keys();
  let removed = 0;
  for (const k of keys) {
    if (k.startsWith(ZONOS_MODEL_CACHE_PREFIX) || k.startsWith('zonos3-models-')) {
      await caches.delete(k);
      removed++;
    }
  }
  return removed;
}
