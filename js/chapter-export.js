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

export async function createDiskStreamWriter(filename, { preferWorker = false } = {}) {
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
      const blob = new Blob([...parts], { type: 'audio/mpeg' });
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
