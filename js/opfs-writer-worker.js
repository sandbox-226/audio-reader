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
      const dir = await navigator.storage.getDirectory();
      const name = msg.filename;
      const fh = await dir.getFileHandle(name, { create: true });
      if (typeof fh.createSyncAccessHandle !== 'function') {
        throw new Error('OPFS createSyncAccessHandle is not supported.');
      }
      const handle = await fh.createSyncAccessHandle();
      try {
        handle.truncate(0);
      } catch (err) {
        try {
          handle.close();
        } catch {
          /* ignore */
        }
        throw err;
      }
      rootDir = dir;
      activeFilename = name;
      fileHandle = fh;
      accessHandle = handle;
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
      fileHandle = null;
      activeFilename = null;
      rootDir = null;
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
      fileHandle = null;
      activeFilename = null;
      rootDir = null;
      self.postMessage({ id, ok: true });
    } else {
      throw new Error(`Unknown OPFS worker message: ${type}`);
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: err?.message || String(err) });
  }
};
