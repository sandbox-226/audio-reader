// Classic Web Worker for synchronous OPFS file streaming (createSyncAccessHandle),
// enabling low-RAM disk-backed MP3 chapter export on iOS Safari and desktop browsers.

let rootDir = null;
let fileHandle = null;
let accessHandle = null;
let activeFilename = null;
let writeOffset = 0;

let queue = Promise.resolve();

self.onmessage = (event) => {
  queue = queue
    .then(() => handleMessage(event))
    .catch(() => {});
};

async function handleMessage(event) {
  const msg = event.data || {};
  const { id, type } = msg;
  try {
    if (type === 'open') {
      rootDir = await navigator.storage.getDirectory();
      activeFilename = msg.filename;
      fileHandle = await rootDir.getFileHandle(activeFilename, { create: true });
      if (typeof fileHandle.createSyncAccessHandle !== 'function') {
        throw new Error('OPFS createSyncAccessHandle is not supported.');
      }
      accessHandle = await fileHandle.createSyncAccessHandle();
      accessHandle.truncate(0);
      writeOffset = 0;
      self.postMessage({ id, ok: true });
    } else if (type === 'write') {
      if (!accessHandle) throw new Error('OPFS access handle is not open.');
      const view = new Uint8Array(msg.buffer);
      let writtenTotal = 0;
      while (writtenTotal < view.byteLength) {
        const written = accessHandle.write(view.subarray(writtenTotal), { at: writeOffset });
        if (written <= 0) throw new Error('OPFS sync write returned 0 bytes.');
        writtenTotal += written;
        writeOffset += written;
      }
      self.postMessage({ id, ok: true });
    } else if (type === 'close') {
      if (accessHandle) {
        accessHandle.flush();
        accessHandle.close();
        accessHandle = null;
      }
      self.postMessage({ id, ok: true });
    } else if (type === 'abort') {
      if (accessHandle) {
        try {
          accessHandle.close();
        } catch {
          /* ignore */
        }
        accessHandle = null;
      }
      if (rootDir && activeFilename) {
        await rootDir.removeEntry(activeFilename).catch(() => {});
      }
      self.postMessage({ id, ok: true });
    } else {
      throw new Error(`Unknown OPFS worker message: ${type}`);
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: err?.message || String(err) });
  }
};
