// ZONOS3-Mini WebGPU & Optional Remote Server Engine Wrapper.
// Uses ./web-engine/engine.js (with Cache Storage 'zonos3-web-models-v6') and translates
// project VoiceProfile objects into /v2/generate calls.

import { inspectModelDiskCache, requestPersistentStorage } from './storage.js';
import { resolveZonosLanguage } from './text-norm.js';

export const DEFAULT_HF_WEB_MODELS_URL = 'https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/main/web/';

function isEnZonosLocale() {
  if (typeof document === 'undefined') return false;
  return String(document.documentElement?.lang || 'cs').trim().toLowerCase().startsWith('en');
}

function zeMsg(cs, en) {
  return isEnZonosLocale() ? en : cs;
}

function bytesToAscii(bytes) {
  let out = '';
  const step = 0x4000;
  for (let i = 0; i < bytes.length; i += step) {
    out += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return out;
}

const RAW_CONTROL_SETS = new Set([
  'identity',
  'pitch',
  'accents_en',
  'accents_l1',
  'mandarin',
  'texture',
  'room',
]);

export function isRawControl(controlId, controlsDoc = null) {
  if (controlsDoc?.directions?.[controlId]?.space) {
    return controlsDoc.directions[controlId].space === 'raw';
  }
  const prefix = String(controlId).split('.', 1)[0];
  return RAW_CONTROL_SETS.has(prefix);
}

const BASE_MODEL_EST_BYTES = 900 * 1024 * 1024;
const MIN_EMBEDDING_GPU_LIMIT_BYTES = 256 * 1024 * 1024; // isolated spk encoder (~45 MB weights + <= 61 MB activations for <= 15 s)
const MIN_EMBEDDING_DISK_FREE_BYTES = 65 * 1024 * 1024; // spk shards on disk (~45 MB)
const MIN_REFERENCE_FREE_BYTES = Math.round(2.75 * 1024 * 1024 * 1024); // needs 4096 MB WebGPU tier + ~2.75 GiB disk

const BASE64_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64(bytes) {
  if (typeof btoa === 'function') {
    let bin = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      bin += String.fromCharCode(...bytes.subarray(i, i + step));
    }
    return btoa(bin);
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_ALPHA[(n >> 18) & 63];
    out += BASE64_ALPHA[(n >> 12) & 63];
    out += i + 1 < bytes.length ? BASE64_ALPHA[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? BASE64_ALPHA[n & 63] : '=';
  }
  return out;
}

function base64ToBytes(b64) {
  let clean = String(b64 || '').trim();
  if (clean.startsWith('data:')) {
    const idx = clean.indexOf(',');
    if (idx < 0) throw new Error(zeMsg('Neplatný data URL pro base64.', 'Invalid base64 data URL.'));
    clean = clean.slice(idx + 1);
  }
  clean = clean.replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  const cleanNoPad = clean.replace(/=+$/, '');
  const pad = clean.length - cleanNoPad.length;
  if (pad > 2 || clean.length % 4 !== 0) {
    throw new Error(zeMsg('Neplatný formát base64.', 'Invalid base64 format.'));
  }
  const out = new Uint8Array(Math.floor((cleanNoPad.length * 3) / 4));
  let p = 0;
  for (let i = 0; i < cleanNoPad.length; i += 4) {
    const a = BASE64_ALPHA.indexOf(cleanNoPad[i]);
    const b = BASE64_ALPHA.indexOf(cleanNoPad[i + 1]);
    const c = i + 2 < cleanNoPad.length ? BASE64_ALPHA.indexOf(cleanNoPad[i + 2]) : 0;
    const d = i + 3 < cleanNoPad.length ? BASE64_ALPHA.indexOf(cleanNoPad[i + 3]) : 0;
    if (a < 0 || b < 0 || c < 0 || d < 0) {
      throw new Error(zeMsg('Neplatný znak v base64.', 'Invalid character in base64.'));
    }
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    out[p++] = (n >> 16) & 255;
    if (i + 2 < cleanNoPad.length) out[p++] = (n >> 8) & 255;
    if (i + 3 < cleanNoPad.length) out[p++] = n & 255;
  }
  return out;
}

export function encodeFloat32NpyBase64(values) {
  const arr = values instanceof Float32Array ? values : Float32Array.from(values || []);
  const dict = `{'descr': '<f4', 'fortran_order': False, 'shape': (${arr.length},), }`;
  const unpaddedLen = 10 + dict.length + 1;
  const totalHeaderLen = Math.ceil(unpaddedLen / 64) * 64;
  const headerLen = totalHeaderLen - 10;
  const padLen = totalHeaderLen - unpaddedLen;
  const headerText = `${dict}${' '.repeat(padLen)}\n`;

  const buf = new ArrayBuffer(totalHeaderLen + arr.byteLength);
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  u8[0] = 0x93;
  const magic = 'NUMPY';
  for (let i = 0; i < magic.length; i++) u8[1 + i] = magic.charCodeAt(i);
  u8[6] = 1;
  u8[7] = 0;
  dv.setUint16(8, headerLen, true);
  for (let i = 0; i < headerText.length; i++) u8[10 + i] = headerText.charCodeAt(i);

  let off = totalHeaderLen;
  for (let i = 0; i < arr.length; i++) {
    dv.setFloat32(off, arr[i], true);
    off += 4;
  }
  return bytesToBase64(u8);
}

export function decodeFloat32NpyBase64(b64) {
  const u8 = base64ToBytes(b64);
  if (
    u8.length < 10 ||
    u8[0] !== 0x93 ||
    bytesToAscii(u8.subarray(1, 6)) !== 'NUMPY'
  ) {
    throw new Error(zeMsg('Neplatná hlavička .npy souboru.', 'Invalid .npy header.'));
  }
  const major = u8[6];
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let headerLen = 0;
  let dataOffset = 0;
  if (major === 1) {
    headerLen = dv.getUint16(8, true);
    dataOffset = 10 + headerLen;
  } else if ((major === 2 || major === 3) && u8.length >= 12) {
    headerLen = dv.getUint32(8, true);
    dataOffset = 12 + headerLen;
  } else {
    throw new Error(zeMsg(`Nepodporovaná verze .npy (${major}).`, `Unsupported .npy version (${major}).`));
  }
  if (dataOffset > u8.length || headerLen > 65536) {
    throw new Error(
      zeMsg(
        'Poškozený .npy soubor (neplatná nebo zkrácená hlavička).',
        'Corrupt .npy file (invalid or truncated header).'
      )
    );
  }
  const headerStr = bytesToAscii(u8.subarray(dataOffset - headerLen, dataOffset));
  const descrMatch = /'descr'\s*:\s*'([^']+)'/.exec(headerStr);
  const orderMatch = /'fortran_order'\s*:\s*(True|False)/.exec(headerStr);
  const shapeMatch = /'shape'\s*:\s*\(([^)]*)\)/.exec(headerStr);
  if (!descrMatch || !orderMatch || !shapeMatch) {
    throw new Error(zeMsg('Neúplná metadata .npy hlavičky.', 'Incomplete .npy header metadata.'));
  }
  if (descrMatch[1] !== '<f4') {
    throw new Error(
      zeMsg(
        `Nepodporovaný dtype v .npy (${descrMatch[1]}), očekáváno <f4.`,
        `Unsupported .npy dtype (${descrMatch[1]}), expected <f4.`
      )
    );
  }
  if (orderMatch[1] !== 'False') {
    throw new Error(zeMsg('Nepodporovaný Fortran order v .npy.', 'Unsupported Fortran order in .npy.'));
  }
  const dims = (shapeMatch[1].match(/\d+/g) || []).map(Number);
  if (dims.length !== 1 || !Number.isFinite(dims[0])) {
    throw new Error(
      zeMsg(
        `Očekáváno 1D pole embeddingu, nalezen tvar (${dims.join(', ')}).`,
        `Expected 1D embedding array, found shape (${dims.join(', ')}).`
      )
    );
  }
  const count = dims[0];
  if (dataOffset + count * 4 > u8.length) {
    throw new Error(zeMsg('Zkrácená data v .npy souboru.', 'Truncated data in .npy file.'));
  }
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    out[i] = dv.getFloat32(dataOffset + i * 4, true);
  }
  return out;
}

export function packReferenceCodes(flatCodes, codebooks = 10, maxFrames = 300) {
  if (!flatCodes || !flatCodes.length || codebooks <= 0) return [];
  const totalFrames = Math.floor(flatCodes.length / codebooks);
  const frames = Math.min(totalFrames, maxFrames);
  const out = new Array(frames);
  for (let f = 0; f < frames; f++) {
    const row = new Array(codebooks);
    const base = f * codebooks;
    for (let c = 0; c < codebooks; c++) {
      row[c] = Number(flatCodes[base + c]) | 0;
    }
    out[f] = row;
  }
  return out;
}

export function evaluateCloningCapabilities(cache, mode = 'webgpu', gpu = null) {
  if (mode === 'remote') {
    return {
      allowEmbedding: true,
      allowReference: true,
      isolatedEmbedding: false,
      gpuLimitBytes: null,
      gpuFreeBytes: null,
      freeQuotaBytes: cache?.freeQuotaBytes ?? null,
      effectiveFreeBytes: cache?.freeQuotaBytes ?? null,
      gpuAllowsEmbedding: true,
      gpuAllowsReference: true,
      diskAllowsEmbedding: true,
      diskAllowsReference: true,
    };
  }

  const baseBytes =
    typeof cache?.baseModelBytes === 'number' && cache.baseModelBytes > 50 * 1024 * 1024
      ? cache.baseModelBytes
      : BASE_MODEL_EST_BYTES;

  // 1. WebGPU buffer headroom check (runtime memory — applies even if shards are already on disk)
  const gpuLimitBytes =
    gpu?.supported && typeof gpu?.maxBufferBytes === 'number' && gpu.maxBufferBytes > 0
      ? gpu.maxBufferBytes
      : null;
  const gpuFreeBytes =
    gpuLimitBytes !== null ? Math.max(0, gpuLimitBytes - baseBytes) : null;

  const isMobileUa =
    typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');

  // Isolated spk extraction runs in its own GPUDevice with <= 15s trim (~61 MB peak buffer)
  // and immediately calls destroy(), so even 1024 MB devices can extract 192D embeddings.
  const gpuAllowsEmbedding =
    gpuLimitBytes !== null
      ? gpuLimitBytes >= MIN_EMBEDDING_GPU_LIMIT_BYTES
      : !isMobileUa;
  const gpuAllowsReference =
    gpuLimitBytes !== null
      ? gpuLimitBytes > 2048 * 1024 * 1024 && gpuFreeBytes >= MIN_REFERENCE_FREE_BYTES
      : !isMobileUa;

  // 2. Browser disk storage quota check (applies when shards still need to be cached on disk)
  const freeQuotaBytes =
    typeof cache?.freeQuotaBytes === 'number' && Number.isFinite(cache.freeQuotaBytes)
      ? cache.freeQuotaBytes
      : null;
  const pendingBaseBytes = cache?.hasCachedShards ? 0 : BASE_MODEL_EST_BYTES;
  const effectiveFreeBytes =
    freeQuotaBytes !== null ? Math.max(0, freeQuotaBytes - pendingBaseBytes) : null;

  const diskAllowsEmbedding =
    Boolean(cache?.hasSpkCached) ||
    (effectiveFreeBytes !== null ? effectiveFreeBytes >= MIN_EMBEDDING_DISK_FREE_BYTES : true);
  const diskAllowsReference =
    Boolean(cache?.hasRefEncoderCached) ||
    (effectiveFreeBytes !== null ? effectiveFreeBytes >= MIN_REFERENCE_FREE_BYTES : !isMobileUa);

  const allowEmbedding = gpuAllowsEmbedding && diskAllowsEmbedding;
  const allowReference = gpuAllowsReference && diskAllowsReference;
  const isolatedEmbedding = Boolean(
    mode === 'webgpu' && gpuLimitBytes !== null && gpuLimitBytes <= 1024 * 1024 * 1024
  );

  return {
    allowEmbedding,
    allowReference,
    isolatedEmbedding,
    gpuLimitBytes,
    gpuFreeBytes,
    freeQuotaBytes,
    effectiveFreeBytes,
    gpuAllowsEmbedding,
    gpuAllowsReference,
    diskAllowsEmbedding,
    diskAllowsReference,
  };
}

function fnv1aHex(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function computeProfileSignature(profile) {
  const p = profile || {};
  const rawControls = p.controls || {};
  const sortedControls = {};
  for (const k of Object.keys(rawControls).sort()) {
    sortedControls[k] = rawControls[k];
  }
  const refB64 = p.reference_audio_base64 ? String(p.reference_audio_base64) : '';
  const embB64 = p.speaker_embedding_base64 ? String(p.speaker_embedding_base64) : '';
  const refCodes = Array.isArray(p.speaker_reference_codes) ? p.speaker_reference_codes : null;
  const relevant = {
    speaker_mode: p.speaker_mode,
    conditioning_mode: p.conditioning_mode || 'auto',
    speaker_id: p.speaker_id || '',
    has_ref: Boolean(refB64),
    ref_sig: refB64 ? fnv1aHex(refB64) : '',
    ref_name: p.reference_audio_filename || '',
    has_emb: Boolean(embB64),
    emb_sig: embB64 ? fnv1aHex(embB64) : '',
    ref_codes_len: refCodes ? refCodes.length : 0,
    ref_codes_sig: refCodes ? fnv1aHex(JSON.stringify(refCodes)) : '',
    language: p.language || 'cs',
    use_textnorm: p.use_textnorm !== false,
    use_custom_dict: p.use_custom_dict !== false,
    speaking_rate: p.speaking_rate ?? null,
    loudness: p.loudness ?? null,
    fmax: p.fmax ?? null,
    temperature: Number(p.temperature ?? 0.75).toFixed(2),
    topk: p.topk ?? 80,
    top_p: Number(p.top_p ?? 0.69).toFixed(2),
    min_p: Number(p.min_p ?? 0.0).toFixed(2),
    repetition_penalty: Number(p.repetition_penalty ?? 2.4).toFixed(2),
    repetition_window: p.repetition_window ?? 96,
    speaker_cfg_scale: Number(p.speaker_cfg_scale ?? 1.0).toFixed(2),
    seed: p.seed ?? null,
    laci: Boolean(p.laci),
    controls: sortedControls,
    min_chunk_words: p.min_chunk_words ?? 48,
    max_chunk_chars: p.max_chunk_chars ?? 680,
    normalize_chunk_loudness: p.normalize_chunk_loudness !== false,
    target_lufs: Number(p.target_lufs ?? -18.0).toFixed(1),
    voice_cleanup_enabled: Boolean(p.voice_cleanup_enabled),
    highpass_hz: Math.round(Number(p.highpass_hz ?? 85)),
    limiter_ceiling_db: Number(p.limiter_ceiling_db ?? -1.5).toFixed(1),
    mp3_bitrate_kbps: 128,
    sentence_pause_ms: p.sentence_pause_ms ?? 250,
    paragraph_pause_ms: p.paragraph_pause_ms ?? 650,
    chapter_pause_ms: p.chapter_pause_ms ?? 1400,
  };
  return fnv1aHex(JSON.stringify(relevant));
}

export class ZonosBrowserEngine {
  constructor() {
    this.mode = 'webgpu'; // 'webgpu' | 'remote'
    this.modelsUrl = DEFAULT_HF_WEB_MODELS_URL;
    this.remoteUrl = 'http://127.0.0.1:1919';

    this._webMod = null;
    this.ready = false;
    this.loading = false;
    this.lastError = null;

    this.capabilities = null;
    this.speakers = [];
    this.controlsDoc = null;

    this._progressListeners = new Set();
    this._encoderProgressListeners = new Set();
    this._stateListeners = new Set();

    this.cloningCapabilities = {
      allowEmbedding: true,
      allowReference: true,
      isolatedEmbedding: false,
      gpuLimitBytes: null,
      gpuFreeBytes: null,
      freeQuotaBytes: null,
      effectiveFreeBytes: null,
      gpuAllowsEmbedding: true,
      gpuAllowsReference: true,
      diskAllowsEmbedding: true,
      diskAllowsReference: true,
    };

    // Serialize synthesis requests (WebGPU worker processes one generation at a time)
    this._queue = Promise.resolve();
    this._gpuProbeMemo = null;
    this._gpuProbePromise = null;
    this._webModPromise = null;
    this._initToken = 0;
    this._initPromise = null;
    this._initAbortCtrl = null;
  }

  _abortPendingInit() {
    if (this._initAbortCtrl) {
      try {
        this._initAbortCtrl.abort();
      } catch {
        /* ignore */
      }
      this._initAbortCtrl = null;
    }
  }

  setCloningCapabilities(caps) {
    if (!caps) return;
    this.cloningCapabilities = {
      allowEmbedding: Boolean(caps.allowEmbedding),
      allowReference: Boolean(caps.allowReference),
      isolatedEmbedding: Boolean(caps.isolatedEmbedding),
      gpuLimitBytes: caps.gpuLimitBytes ?? null,
      gpuFreeBytes: caps.gpuFreeBytes ?? null,
      freeQuotaBytes: caps.freeQuotaBytes ?? null,
      effectiveFreeBytes: caps.effectiveFreeBytes ?? null,
      gpuAllowsEmbedding: caps.gpuAllowsEmbedding !== false,
      gpuAllowsReference: caps.gpuAllowsReference !== false,
      diskAllowsEmbedding: caps.diskAllowsEmbedding !== false,
      diskAllowsReference: caps.diskAllowsReference !== false,
    };
  }

  onProgress(cb) {
    this._progressListeners.add(cb);
    return () => this._progressListeners.delete(cb);
  }

  onEncoderProgress(cb) {
    this._encoderProgressListeners.add(cb);
    return () => this._encoderProgressListeners.delete(cb);
  }

  onStateChange(cb) {
    this._stateListeners.add(cb);
    return () => this._stateListeners.delete(cb);
  }

  _emitState() {
    for (const cb of this._stateListeners) {
      try {
        cb(this.getStatus());
      } catch {
        /* ignore */
      }
    }
  }

  getStatus() {
    return {
      mode: this.mode,
      ready: this.ready,
      loading: this.loading,
      lastError: this.lastError,
      modelsUrl: this.modelsUrl,
      remoteUrl: this.remoteUrl,
      webgpuSupported: typeof navigator !== 'undefined' && 'gpu' in navigator && Boolean(navigator.gpu),
      speakerCount: this.speakers.length,
    };
  }

  async probeWebGpuSupport() {
    if (this._gpuProbeMemo) {
      return { ...this._gpuProbeMemo };
    }
    if (this._gpuProbePromise) {
      return this._gpuProbePromise.then((res) => ({ ...res }));
    }
    if (typeof navigator === 'undefined' || !('gpu' in navigator) || !navigator.gpu) {
      return {
        supported: false,
        reason: zeMsg(
          'Tento prohlížeč nemá zapnuté WebGPU (vyžaduje Chrome 121+ na Androidu 12+ / desktopu nebo Safari na iOS 18.2+).',
          'WebGPU is not enabled in this browser (requires Chrome 121+ on Android 12+ / desktop or Safari on iOS 18.2+).'
        ),
      };
    }
    const probePromise = (async () => {
      try {
        const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
        if (!adapter) {
          return {
            supported: false,
            reason: zeMsg('WebGPU adaptér nebyl nalezen.', 'No WebGPU adapter found.'),
          };
        }
        const info = adapter.info || {};
        const maxStorageBuf = adapter.limits?.maxStorageBufferBindingSize || 0;
        const maxBuf = Math.max(maxStorageBuf, adapter.limits?.maxBufferSize || 0);
        this._gpuProbeMemo = {
          supported: true,
          vendor: info.vendor || '',
          architecture: info.architecture || '',
          description: info.description || info.device || 'WebGPU GPU',
          maxStorageBufferMB: Math.round(maxStorageBuf / (1024 * 1024)),
          maxBufferMB: Math.round(maxBuf / (1024 * 1024)),
          maxBufferBytes: maxBuf,
        };
        return { ...this._gpuProbeMemo };
      } catch (err) {
        return { supported: false, reason: err?.message || String(err) };
      }
    })();
    this._gpuProbePromise = probePromise;
    try {
      return { ...(await probePromise) };
    } finally {
      if (this._gpuProbePromise === probePromise) {
        this._gpuProbePromise = null;
      }
    }
  }

  disposeWebGpu() {
    this._initToken += 1;
    this._abortPendingInit();
    this._initPromise = null;
    try {
      this._webMod?.engine?.dispose?.();
    } catch {
      /* ignore */
    }
    this.ready = false;
    this.loading = false;
  }

  configure({ mode, modelsUrl, remoteUrl }) {
    if (mode && mode !== this.mode) {
      if (this.mode === 'webgpu' && mode === 'remote') {
        this.disposeWebGpu();
      } else {
        this._initToken += 1;
        this._abortPendingInit();
        this._initPromise = null;
        this.loading = false;
      }
      this.mode = mode;
      this.ready = false;
      this.lastError = null;
    }
    if (modelsUrl) {
      const nextModels = modelsUrl.endsWith('/') ? modelsUrl : `${modelsUrl}/`;
      if (nextModels !== this.modelsUrl) {
        this.modelsUrl = nextModels;
        if (this.mode === 'webgpu') {
          this.disposeWebGpu();
          this.lastError = null;
        }
      }
    }
    if (remoteUrl) {
      const nextRemote = remoteUrl.replace(/\/+$/, '');
      if (nextRemote !== this.remoteUrl) {
        this.remoteUrl = nextRemote;
        if (this.mode === 'remote') {
          this._initToken += 1;
          this._abortPendingInit();
          this._initPromise = null;
          this.loading = false;
          this.ready = false;
          this.lastError = null;
        }
      }
    }
    this._emitState();
  }

  async _apiFetch(path, init = {}) {
    if (this.mode === 'remote') {
      return fetch(`${this.remoteUrl}${path}`, init);
    }
    if (!this._webMod) {
      throw new Error(zeMsg('WebGPU engine ještě není načten.', 'WebGPU engine is not loaded yet.'));
    }
    // Always pass an explicit origin so URL.pathname inside engine.js resolves to '/v2/...'
    // even when hosted under a GitHub Pages repository subdirectory!
    return this._webMod.localFetch(`http://zonos.local${path}`, init);
  }

  async init() {
    if (this.ready) return;
    if (this.loading && this._initPromise) {
      return this._initPromise;
    }
    if (this.loading) {
      return new Promise((resolve, reject) => {
        const unsub = this.onStateChange((st) => {
          if (!st.loading) {
            unsub();
            if (st.ready) resolve();
            else reject(new Error(st.lastError || zeMsg('Inicializace ZONOS3 selhala.', 'ZONOS3 initialization failed.')));
          }
        });
      });
    }

    const token = ++this._initToken;
    const initCtrl = typeof AbortController === 'function' ? new AbortController() : null;
    this._initAbortCtrl = initCtrl;
    const targetMode = this.mode;
    const targetModelsUrl = this.modelsUrl;
    const targetRemoteUrl = this.remoteUrl;

    const isCurrentInit = () =>
      token === this._initToken &&
      this.mode === targetMode &&
      (targetMode === 'webgpu' ? this.modelsUrl === targetModelsUrl : this.remoteUrl === targetRemoteUrl);

    const assertCurrentInit = () => {
      if (!isCurrentInit()) {
        const err = new Error(
          zeMsg(
            'Inicializace ZONOS3 byla přerušena změnou nastavení.',
            'ZONOS3 initialization was cancelled due to settings change.'
          )
        );
        err.superseded = true;
        throw err;
      }
    };

    this.loading = true;
    this.lastError = null;
    this._emitState();

    const runPromise = (async () => {
      try {
        if (targetMode === 'remote') {
          const healthCtrl = typeof AbortController === 'function' ? new AbortController() : null;
          let timedOut = false;
          const onParentAbort = () => healthCtrl?.abort();
          if (initCtrl?.signal && healthCtrl) {
            if (initCtrl.signal.aborted) healthCtrl.abort();
            else initCtrl.signal.addEventListener('abort', onParentAbort, { once: true });
          }
          const healthTimer =
            healthCtrl && typeof setTimeout === 'function'
              ? setTimeout(() => {
                  timedOut = true;
                  healthCtrl.abort();
                }, 8000)
              : null;
          let healthRes;
          try {
            healthRes = await fetch(
              `${targetRemoteUrl}/v2/health`,
              healthCtrl ? { signal: healthCtrl.signal } : {}
            );
          } catch (err) {
            assertCurrentInit();
            if (timedOut) {
              throw new Error(
                zeMsg(
                  `Vzdálený ZONOS3 server na ${targetRemoteUrl} neodpověděl včas (timeout).`,
                  `Remote ZONOS3 server at ${targetRemoteUrl} did not respond in time (timeout).`
                )
              );
            }
            throw err;
          } finally {
            if (healthTimer !== null && typeof clearTimeout === 'function') {
              clearTimeout(healthTimer);
            }
            if (initCtrl?.signal && typeof initCtrl.signal.removeEventListener === 'function') {
              initCtrl.signal.removeEventListener('abort', onParentAbort);
            }
          }
          assertCurrentInit();
          if (!healthRes.ok) {
            throw new Error(
              zeMsg(
                `Vzdálený ZONOS3 server na ${targetRemoteUrl} neodpovídá (${healthRes.status}).`,
                `Remote ZONOS3 server at ${targetRemoteUrl} is unreachable (${healthRes.status}).`
              )
            );
          }
        } else {
          // Request Persistent Storage so Safari/iOS/Chrome keeps the ~1 GB model cache on disk
          await requestPersistentStorage();
          assertCurrentInit();

          await this._ensureWebMod();
          assertCurrentInit();

          await this._webMod.engine.init(
            (progress) => {
              if (token !== this._initToken) return;
              for (const cb of this._progressListeners) cb(progress);
            },
            {
              base: targetModelsUrl,
              cache: true,
            }
          );
          assertCurrentInit();
        }

        // Fetch capabilities, speakers & controls metadata
        const fetchInit = initCtrl ? { signal: initCtrl.signal } : {};
        const [capRes, spkRes, ctrlRes] = await Promise.all([
          this._apiFetch('/v2/capabilities', fetchInit),
          this._apiFetch('/v2/speakers', fetchInit),
          this._apiFetch('/v2/controls', fetchInit),
        ]);
        assertCurrentInit();

        const nextCaps = capRes.ok ? await capRes.json() : null;
        const nextSpeakers = spkRes.ok ? (await spkRes.json()).speakers || [] : null;
        const nextControls = ctrlRes.ok ? await ctrlRes.json() : null;
        assertCurrentInit();

        const [gpuInfo, diskCache] = await Promise.all([
          targetMode === 'webgpu' ? this.probeWebGpuSupport() : Promise.resolve(null),
          inspectModelDiskCache({ forceRefresh: targetMode === 'webgpu' }),
        ]);
        assertCurrentInit();

        if (nextCaps !== null) this.capabilities = nextCaps;
        if (nextSpeakers !== null) this.speakers = nextSpeakers;
        if (nextControls !== null) this.controlsDoc = nextControls;
        this.setCloningCapabilities(evaluateCloningCapabilities(diskCache, targetMode, gpuInfo));

        this.ready = true;
        this.loading = false;
        this._emitState();
      } catch (err) {
        if (isCurrentInit()) {
          this.loading = false;
          this.ready = false;
          this.lastError = err?.message || String(err);
          this._emitState();
        } else if (err && typeof err === 'object') {
          err.superseded = true;
        }
        throw err;
      } finally {
        if (this._initAbortCtrl === initCtrl) {
          this._initAbortCtrl = null;
        }
        if (this._initPromise === runPromise) {
          this._initPromise = null;
        }
      }
    })();

    this._initPromise = runPromise;
    return runPromise;
  }

  buildGeneratePayload(text, profile, bookLanguage = 'cs', { expectedWordCount = null } = {}) {
    const cleanText = String(text ?? '').trim();
    if (!cleanText) {
      throw new Error(zeMsg('Nelze odeslat prázdný text do modelu ZONOS3.', 'Cannot send empty text to ZONOS3 model.'));
    }
    const inputWords = countPayloadWords(cleanText);
    if (expectedWordCount !== null && expectedWordCount !== undefined) {
      const expectedNum = Number(expectedWordCount);
      if (!Number.isFinite(expectedNum) || inputWords !== expectedNum) {
        throw new Error(
          zeMsg(
            `Ochrana proti vynechání textu: počet slov pro LLM (${inputWords}) neodpovídá vybranému počtu slov (${expectedWordCount}).`,
            `Text integrity guard: LLM word count (${inputWords}) does not match selected word count (${expectedWordCount}).`
          )
        );
      }
    }

    const zonosLang = resolveZonosLanguage(profile?.language || bookLanguage || 'cs');
    const warnings = [];

    const payload = {
      text: cleanText,
      stream: false,
      format: 'wav',
      language: zonosLang,
      text_normalization: false, // normalized by our client-side pipeline
      temperature: Number(profile?.temperature ?? 0.75),
      topk: Number(profile?.topk ?? 80),
      top_p: Number(profile?.top_p ?? 0.69),
      min_p: Number(profile?.min_p ?? 0.0),
      repetition_penalty: Number(profile?.repetition_penalty ?? 2.4),
      repetition_window: Number(profile?.repetition_window ?? 96),
      speaker_cfg_scale: Number(profile?.speaker_cfg_scale ?? 1.0),
      laci: Boolean(profile?.laci),
    };

    if (profile?.seed !== null && profile?.seed !== undefined && String(profile.seed).trim() !== '') {
      const seedNum = Number(profile.seed);
      if (Number.isFinite(seedNum)) {
        payload.seed = Math.round(seedNum);
      }
    }

    const condValues = {};
    if (
      profile?.speaking_rate !== null &&
      profile?.speaking_rate !== undefined &&
      String(profile.speaking_rate).trim() !== ''
    ) {
      const rateNum = Number(profile.speaking_rate);
      if (Number.isFinite(rateNum)) condValues.speaking_rate = rateNum;
    }
    if (profile?.loudness !== null && profile?.loudness !== undefined && String(profile.loudness).trim() !== '') {
      const loudNum = Number(profile.loudness);
      if (Number.isFinite(loudNum)) condValues.loudness = loudNum;
    }
    if (profile?.fmax !== null && profile?.fmax !== undefined && String(profile.fmax).trim() !== '') {
      const fmaxNum = Number(profile.fmax);
      if (Number.isFinite(fmaxNum)) condValues.fmax = fmaxNum;
    }
    if (Object.keys(condValues).length) {
      payload.condition_values = condValues;
    }

    const caps = this.cloningCapabilities || { allowEmbedding: true, allowReference: true };
    const canClone = caps.allowEmbedding || caps.allowReference;
    const hasPrecomputedEmb = Boolean(profile?.speaker_embedding_base64);
    const hasPrecomputedRef =
      Array.isArray(profile?.speaker_reference_codes) && profile.speaker_reference_codes.length > 0;
    const hasRawAudio = Boolean(profile?.reference_audio_base64);
    const hasAnyCloneSource = hasPrecomputedEmb || hasPrecomputedRef || hasRawAudio;

    const resolveFallbackSpeakerId = () => {
      const candidate = profile?.speaker_id;
      if (candidate && (!this.speakers.length || this.speakers.some((s) => s.id === candidate))) {
        return candidate;
      }
      return this.speakers[0]?.id || candidate || null;
    };

    const useFallbackSpeaker = (reason) => {
      if (reason) warnings.push(reason);
      const spkId = resolveFallbackSpeakerId();
      if (spkId) payload.speaker_embedding_id = spkId;
    };

    // Steering controls & automatic speaker_mode=embedding switch for raw speaker controls
    const activeControls = {};
    for (const [k, v] of Object.entries(profile?.controls || {})) {
      const numVal = Number(v);
      if (Number.isFinite(numVal) && Math.abs(numVal) > 1e-6) {
        activeControls[k] = numVal;
      }
    }
    const rawKeys = Object.keys(activeControls).filter((k) => isRawControl(k, this.controlsDoc));
    const condMode = profile?.conditioning_mode || 'auto';

    const attachPrecomputedEmbedding = () => {
      payload.speaker_embedding_base64 = profile.speaker_embedding_base64;
      payload.speaker_embedding_name =
        profile.speaker_embedding_name || profile.reference_audio_filename || 'speaker.npy';
      payload.speaker_mode = 'embedding';
    };

    const attachPrecomputedReference = () => {
      payload.speaker_reference_codes = profile.speaker_reference_codes;
      payload.speaker_mode = 'reference';
      if (rawKeys.length) {
        for (const rk of rawKeys) delete activeControls[rk];
        warnings.push(
          zeMsg(
            `Vynechány raw posuvníky v režimu reference: ${rawKeys.join(', ')}`,
            `Skipped raw sliders in reference mode: ${rawKeys.join(', ')}`
          )
        );
      }
    };

    const attachRawAudio = (mode) => {
      payload.speaker_audio_base64 = profile.reference_audio_base64;
      payload.speaker_audio_name = profile.reference_audio_filename || 'reference.wav';
      payload.speaker_mode = mode;
      if (mode === 'reference' && rawKeys.length) {
        for (const rk of rawKeys) delete activeControls[rk];
        warnings.push(
          zeMsg(
            `Vynechány raw posuvníky v režimu reference: ${rawKeys.join(', ')}`,
            `Skipped raw sliders in reference mode: ${rawKeys.join(', ')}`
          )
        );
      }
    };

    if (profile?.speaker_mode === 'clone') {
      if (!hasAnyCloneSource) {
        useFallbackSpeaker(
          zeMsg(
            'Profil je nastaven na klonování, ale v prohlížeči nemá nahraný vzorek WAV ani předpočítaný hlas — použit záložní vestavěný hlas.',
            'Profile is set to voice cloning, but has no uploaded WAV sample or precomputed voice in this browser — using built-in fallback voice.'
          )
        );
      } else if (condMode === 'reference') {
        if (hasPrecomputedRef) {
          attachPrecomputedReference();
        } else if (caps.allowReference && hasRawAudio) {
          attachRawAudio('reference');
        } else if (hasPrecomputedEmb) {
          attachPrecomputedEmbedding();
          warnings.push(
            zeMsg(
              'Režim „Referenční prefix“ vyžaduje ~2,8 GB volného místa — použit předpočítaný Speaker embedding (192D).',
              '“Reference prefix” mode requires ~2.8 GB of free memory — using precomputed Speaker embedding (192D).'
            )
          );
        } else if (caps.allowEmbedding && hasRawAudio) {
          attachRawAudio('embedding');
          warnings.push(
            zeMsg(
              'Režim „Referenční prefix“ vyžaduje ~2,8 GB volného místa — použit Speaker embedding (192D).',
              '“Reference prefix” mode requires ~2.8 GB of free memory — using Speaker embedding (192D).'
            )
          );
        } else {
          useFallbackSpeaker(
            zeMsg(
              'Nedostatek volné paměti prohlížeče pro klonování hlasu — použit záložní vestavěný hlas.',
              'Insufficient browser memory/storage for voice cloning — using built-in fallback voice.'
            )
          );
        }
      } else if (condMode === 'embedding' || rawKeys.length > 0) {
        if (hasPrecomputedEmb) {
          attachPrecomputedEmbedding();
        } else if (caps.allowEmbedding && hasRawAudio) {
          attachRawAudio('embedding');
        } else if (hasPrecomputedRef && !rawKeys.length) {
          attachPrecomputedReference();
        } else {
          useFallbackSpeaker(
            canClone
              ? zeMsg(
                  'Nedostatek volné paměti pro Speaker embedding (~45 MB) — použit záložní vestavěný hlas.',
                  'Insufficient free memory for Speaker embedding (~45 MB) — using built-in fallback voice.'
                )
              : zeMsg(
                  'Nedostatek volné paměti prohlížeče pro klonování hlasu — použit záložní vestavěný hlas.',
                  'Insufficient browser memory/storage for voice cloning — using built-in fallback voice.'
                )
          );
        }
      } else {
        // condMode === 'auto' without raw controls
        if (hasPrecomputedRef) {
          attachPrecomputedReference();
        } else if (caps.allowReference && hasRawAudio) {
          attachRawAudio('reference');
        } else if (hasPrecomputedEmb) {
          attachPrecomputedEmbedding();
        } else if (caps.allowEmbedding && hasRawAudio) {
          attachRawAudio('embedding');
        } else {
          useFallbackSpeaker(
            zeMsg(
              'Nedostatek volné paměti prohlížeče pro klonování hlasu — použit záložní vestavěný hlas.',
              'Insufficient browser memory/storage for voice cloning — using built-in fallback voice.'
            )
          );
        }
      }
    } else {
      useFallbackSpeaker(null);
      if (condMode === 'embedding') {
        payload.speaker_mode = 'embedding';
      } else if (condMode === 'reference') {
        if (caps.allowReference) {
          payload.speaker_mode = 'reference';
          if (rawKeys.length) {
            for (const rk of rawKeys) delete activeControls[rk];
            warnings.push(
              zeMsg(
                `Vynechány raw posuvníky v režimu reference: ${rawKeys.join(', ')}`,
                `Skipped raw sliders in reference mode: ${rawKeys.join(', ')}`
              )
            );
          }
        } else {
          payload.speaker_mode = 'embedding';
          warnings.push(
            zeMsg(
              'Režim „Referenční prefix“ vyžaduje ~2,8 GB volného místa — použit Speaker embedding (192D).',
              '“Reference prefix” mode requires ~2.8 GB of free memory — using Speaker embedding (192D).'
            )
          );
        }
      } else if (rawKeys.length) {
        payload.speaker_mode = 'embedding';
      }
    }

    if (Object.keys(activeControls).length) {
      payload.controls = activeControls;
    }

    // LACI guardrails
    if (payload.laci) {
      const laciLangs = this.capabilities?.laci_languages;
      if (Array.isArray(laciLangs) && !laciLangs.includes(zonosLang)) {
        payload.laci = false;
        warnings.push(
          laciLangs.length === 0
            ? zeMsg(
                'Engine nemá načtené LACI hlavy — generuji bez LACI.',
                'Engine has no LACI heads loaded — generating without LACI.'
              )
            : zeMsg(
                `Engine nemá načtené LACI hlavy pro jazyk „${zonosLang}“ — generuji bez LACI.`,
                `Engine has no LACI heads loaded for language "${zonosLang}" — generating without LACI.`
              )
        );
      } else if (payload.speaker_cfg_scale !== 1.0) {
        payload.speaker_cfg_scale = 1.0;
        warnings.push(
          zeMsg(
            'Při zapnutém LACI byla věrnost hlasu (speaker_cfg_scale) automaticky nastavena na 1.0.',
            'With LACI enabled, speaker fidelity (speaker_cfg_scale) was automatically locked to 1.0.'
          )
        );
      }
    }

    if (
      !payload.speaker_audio_base64 &&
      !payload.speaker_embedding_base64 &&
      !payload.speaker_reference_codes &&
      !payload.speaker_embedding_id
    ) {
      payload.speaker_cfg_scale = 1.0;
    }

    return { payload, warnings };
  }

  async _ensureWebMod() {
    if (this._webMod) return this._webMod;
    if (!this._webModPromise) {
      this._webModPromise = import('../web-engine/engine.js')
        .then((mod) => {
          this._webMod = mod;
          mod.engine.onEncoderProgress((p) => {
            for (const cb of this._encoderProgressListeners) cb(p);
          });
          mod.engine.onFatal((msg) => {
            if (this.mode !== 'webgpu') return;
            this.lastError = msg;
            this.ready = false;
            this.loading = false;
            this._emitState();
          });
          return mod;
        })
        .catch((err) => {
          this._webModPromise = null;
          throw err;
        });
    }
    return this._webModPromise;
  }

  async extractVoiceEmbedding(
    audioBase64,
    { filename = 'reference.wav', onProgress = null, signal = null } = {}
  ) {
    if (signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    if (!audioBase64) {
      throw new Error(
        zeMsg(
          'Chybí referenční nahrávka pro výpočet embeddingu.',
          'Missing reference audio for embedding extraction.'
        )
      );
    }
    const baseName = String(filename || 'reference').replace(/\.[^.]+$/, '');
    const embeddingName = `${baseName || 'speaker'}.npy`;

    if (this.mode === 'remote') {
      const sessionId = 'epub-reader-precompute';
      const createRes = await fetch(`${this.remoteUrl}/v2/speakers`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-tts-session-id': sessionId,
        },
        body: JSON.stringify({
          speaker_audio_base64: audioBase64,
          speaker_audio_name: filename,
          label: baseName || 'speaker',
        }),
        signal,
      });
      if (!createRes.ok) {
        throw new Error(
          zeMsg(
            `Vzdálené uložení vzorku selhalo (${createRes.status}).`,
            `Remote speaker sample upload failed (${createRes.status}).`
          )
        );
      }
      const created = await createRes.json();
      if (!created?.id) {
        throw new Error(
          zeMsg(
            'Vzdálený server nevrátil ID dočasného hlasu.',
            'Remote server did not return a temporary speaker ID.'
          )
        );
      }
      const speakerId = encodeURIComponent(created.id);
      let embJson;
      try {
        const embRes = await fetch(`${this.remoteUrl}/v2/speakers/${speakerId}/embedding`, {
          headers: { 'x-tts-session-id': sessionId },
          signal,
        });
        if (!embRes.ok) {
          throw new Error(
            zeMsg(
              `Vzdálený výpočet embeddingu selhal (${embRes.status}).`,
              `Remote embedding extraction failed (${embRes.status}).`
            )
          );
        }
        embJson = await embRes.json();
      } finally {
        await fetch(`${this.remoteUrl}/v2/speakers/${speakerId}`, {
          method: 'DELETE',
          headers: { 'x-tts-session-id': sessionId },
        }).catch(() => {});
      }
      const rawVec = embJson?.embedding;
      if (
        !Array.isArray(rawVec) ||
        rawVec.length !== 192 ||
        !rawVec.every((v) => typeof v === 'number' && Number.isFinite(v))
      ) {
        throw new Error(
          zeMsg(
            'Vzdálený server nevrátil platný 192D vektor embeddingu.',
            'Remote server did not return a valid 192D embedding vector.'
          )
        );
      }
      const arr = Float32Array.from(rawVec);
      return {
        embeddingBase64: encodeFloat32NpyBase64(arr),
        embeddingName,
        dim: arr.length,
        seconds: null,
      };
    }

    await requestPersistentStorage();
    if (signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    const mod = await this._ensureWebMod();
    const maxSeconds = this.cloningCapabilities?.isolatedEmbedding ? 15 : 30;
    const res = await mod.extractVoiceIsolated({
      kind: 'embedding',
      audioBase64,
      base: this.modelsUrl,
      cache: true,
      maxSeconds,
      onProgress,
      signal,
    });
    await inspectModelDiskCache({ forceRefresh: true }).catch(() => {});
    return {
      embeddingBase64: encodeFloat32NpyBase64(res.embedding),
      embeddingName,
      dim: res.embedding.length,
      seconds: res.seconds,
    };
  }

  async extractVoiceReferenceCodes(audioBase64, { onProgress = null, signal = null } = {}) {
    if (signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    if (!audioBase64) {
      throw new Error(
        zeMsg(
          'Chybí referenční nahrávka pro výpočet referenčních kódů.',
          'Missing reference audio for reference-code extraction.'
        )
      );
    }
    if (this.mode === 'remote') {
      throw new Error(
        zeMsg(
          'Předpočítání referenčních kódů v prohlížeči vyžaduje režim WebGPU (≥ 4096 MB).',
          'Precomputing reference codes in the browser requires WebGPU mode (≥ 4096 MB).'
        )
      );
    }
    if (!this.cloningCapabilities?.allowReference) {
      throw new Error(
        zeMsg(
          'Referenční prefix vyžaduje WebGPU ≥ 4096 MB a ~2,8 GB volného úložiště.',
          'Reference prefix requires WebGPU ≥ 4096 MB and ~2.8 GB of free storage.'
        )
      );
    }
    await requestPersistentStorage();
    if (signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    const mod = await this._ensureWebMod();
    const res = await mod.extractVoiceIsolated({
      kind: 'reference',
      audioBase64,
      base: this.modelsUrl,
      cache: true,
      maxSeconds: 20,
      onProgress,
      signal,
    });
    await inspectModelDiskCache({ forceRefresh: true }).catch(() => {});
    const referenceCodes = packReferenceCodes(res.codes, res.codebooks || 10, 300);
    return {
      referenceCodes,
      frames: referenceCodes.length,
      seconds: res.seconds,
    };
  }

  async _requestGenerateWav(text, profile, bookLanguage, signal, expectedWordCount = null) {
    const { payload, warnings } = this.buildGeneratePayload(text, profile, bookLanguage, {
      expectedWordCount,
    });
    const sentWords = countPayloadWords(payload.text);
    const expectedWords = countPayloadWords(text);
    if (sentWords !== expectedWords) {
      throw new Error(
        zeMsg(
          `Ochrana proti vynechání textu: počet slov v požadavku (${sentWords}) neodpovídá vstupu (${expectedWords}).`,
          `Text integrity guard: payload word count (${sentWords}) does not match input (${expectedWords}).`
        )
      );
    }
    const res = await this._apiFetch('/v2/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    if (!res.ok) {
      let detail = `${res.status}`;
      try {
        if (typeof res.text === 'function') {
          const rawText = await res.text();
          if (rawText) {
            try {
              const errJson = JSON.parse(rawText);
              detail = errJson?.detail || JSON.stringify(errJson);
            } catch {
              detail = rawText;
            }
          }
        } else if (typeof res.json === 'function') {
          const errJson = await res.json();
          detail = errJson?.detail || JSON.stringify(errJson);
        }
      } catch {
        /* keep HTTP status code as detail */
      }
      throw new Error(zeMsg(`ZONOS3 chyba (${res.status}): ${detail}`, `ZONOS3 error (${res.status}): ${detail}`));
    }
    const wavBuffer = await res.arrayBuffer();
    return { wavBuffer, warnings };
  }

  /**
   * Queued synthesis call returning a raw 44.1 kHz 16-bit WAV ArrayBuffer.
   * Enforces exact LLM word-count parity and guards against early-EOS / skipped-sentence truncation.
   */
  synthesizeWav(
    text,
    profile,
    { bookLanguage = 'cs', signal = null, expectedWordCount = null, allowSkipRecovery = true } = {}
  ) {
    const cleanText = String(text ?? '').trim();
    const inputWords = countPayloadWords(cleanText);
    if (!cleanText || inputWords === 0) {
      return Promise.reject(
        new Error(zeMsg('Nelze syntetizovat prázdný text.', 'Cannot synthesize empty text.'))
      );
    }
    if (expectedWordCount !== null && expectedWordCount !== undefined) {
      const expectedNum = Number(expectedWordCount);
      if (!Number.isFinite(expectedNum) || inputWords !== expectedNum) {
        return Promise.reject(
          new Error(
            zeMsg(
              `Ochrana proti vynechání textu: počet slov pro LLM (${inputWords}) neodpovídá vybranému počtu slov (${expectedWordCount}).`,
              `Text integrity guard: LLM word count (${inputWords}) does not match selected word count (${expectedWordCount}).`
            )
          )
        );
      }
    }

    const run = async () => {
      if (signal?.aborted) {
        throw new DOMException(zeMsg('Syntéza zrušena.', 'Synthesis aborted.'), 'AbortError');
      }
      if (!this.ready) {
        await this.init();
      }
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const first = await this._requestGenerateWav(cleanText, profile, bookLanguage, signal, expectedWordCount);
      if (!allowSkipRecovery || signal?.aborted) {
        return first;
      }

      const minExpectedSec = computeMinExpectedSpeechSec(cleanText);
      if (minExpectedSec <= 0) {
        return first;
      }

      let best = first;
      let bestInfo = parseWavAudioInfo(first.wavBuffer);
      if (!bestInfo.valid || bestInfo.durationSec >= minExpectedSec) {
        return first;
      }

      // Audio was suspiciously short relative to text length (early EOS / skipped sentences):
      // 1) Retry once with LACI enabled (if supported) and a fresh seed.
      const baseSeed =
        profile?.seed !== null && profile?.seed !== undefined && String(profile.seed).trim() !== ''
          ? Number(profile.seed)
          : null;
      const retryProfile = {
        ...profile,
        laci: true,
        speaker_cfg_scale: 1.0,
        seed: Number.isFinite(baseSeed) ? Math.round(baseSeed) + 1 : Math.floor(Math.random() * 1_000_000) + 1,
      };
      try {
        const retry = await this._requestGenerateWav(cleanText, retryProfile, bookLanguage, signal, expectedWordCount);
        const retryInfo = parseWavAudioInfo(retry.wavBuffer);
        if (retryInfo.valid && retryInfo.durationSec > bestInfo.durationSec) {
          best = retry;
          bestInfo = retryInfo;
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) throw err;
      }

      if (bestInfo.durationSec >= minExpectedSec) {
        return {
          wavBuffer: best.wavBuffer,
          warnings: [
            ...(best.warnings || []),
            zeMsg(
              'Ochrana proti vynechání vět zachytila zkrácenou syntézu a automaticky blok zopakovala.',
              'Skipped-sentence protection caught truncated audio and automatically retried the chunk.'
            ),
          ],
        };
      }

      // 2) Sentence-by-sentence fallback when single-pass chunk still came back truncated
      const sentenceGroups = splitTextIntoSentenceGroups(cleanText, 0);
      if (
        sentenceGroups.length >= 2 &&
        countPayloadWords(sentenceGroups.join(' ')) === inputWords
      ) {
        try {
          const groupWavs = [];
          const groupWarnings = new Set(best.warnings || []);
          for (const groupText of sentenceGroups) {
            if (signal?.aborted) {
              throw new DOMException(zeMsg('Syntéza zrušena.', 'Synthesis aborted.'), 'AbortError');
            }
            const gRes = await this._requestGenerateWav(
              groupText,
              retryProfile,
              bookLanguage,
              signal,
              countPayloadWords(groupText)
            );
            for (const w of gRes.warnings || []) groupWarnings.add(w);
            groupWavs.push(gRes.wavBuffer);
          }
          const pauseMs = Math.max(0, Math.min(400, Number(profile?.sentence_pause_ms ?? 250)));
          const stitchedWav = concatWavPcm16(groupWavs, pauseMs);
          const stitchedInfo = parseWavAudioInfo(stitchedWav);
          if (stitchedInfo.valid && stitchedInfo.durationSec > bestInfo.durationSec) {
            groupWarnings.add(
              zeMsg(
                `Ochrana proti vynechání vět rozdělila úsek na ${sentenceGroups.length} částí a spojila kompletní řeč.`,
                `Skipped-sentence protection split the chunk into ${sentenceGroups.length} parts to ensure complete speech.`
              )
            );
            return {
              wavBuffer: stitchedWav,
              warnings: Array.from(groupWarnings),
            };
          }
        } catch (err) {
          if (err?.name === 'AbortError' || signal?.aborted) throw err;
        }
      }

      return best;
    };

    const next = this._queue.then(run, run);
    // Keep queue alive even if a task rejects/aborts
    this._queue = next.catch(() => { });
    return next;
  }
}

function countPayloadWords(s) {
  return s ? String(s).trim().split(/\s+/).filter(Boolean).length : 0;
}

function parseWavAudioInfo(arrayBuffer) {
  if (!arrayBuffer || arrayBuffer.byteLength < 44) {
    return { valid: false, sampleRate: 44100, numChannels: 1, bitsPerSample: 16, audioFormat: 1, dataStart: 0, dataLen: 0, durationSec: 0 };
  }
  const view = new DataView(arrayBuffer);
  if (view.getUint32(0, false) !== 0x52494646 || view.getUint32(8, false) !== 0x57415645) {
    return { valid: false, sampleRate: 44100, numChannels: 1, bitsPerSample: 16, audioFormat: 1, dataStart: 0, dataLen: 0, durationSec: 0 };
  }
  let offset = 12;
  let sampleRate = 44100;
  let numChannels = 1;
  let bitsPerSample = 16;
  let audioFormat = 1;
  let dataStart = 44;
  let dataLen = 0;
  let foundData = false;
  while (offset + 8 <= arrayBuffer.byteLength) {
    const chunkId = view.getUint32(offset, false);
    const chunkSize = view.getUint32(offset + 4, true);
    if (chunkId === 0x666d7420 && offset + 24 <= arrayBuffer.byteLength) {
      audioFormat = view.getUint16(offset + 8, true);
      numChannels = view.getUint16(offset + 10, true);
      sampleRate = view.getUint32(offset + 12, true);
      bitsPerSample = view.getUint16(offset + 22, true);
    } else if (chunkId === 0x64617461) {
      dataStart = offset + 8;
      const effectiveSize = chunkSize === 0 ? arrayBuffer.byteLength - dataStart : chunkSize;
      dataLen = Math.max(0, Math.min(effectiveSize, arrayBuffer.byteLength - dataStart));
      foundData = true;
      break;
    }
    offset += 8 + chunkSize + (chunkSize & 1);
  }
  if (!foundData || numChannels <= 0 || sampleRate <= 0 || bitsPerSample <= 0) {
    return { valid: false, sampleRate: 44100, numChannels: 1, bitsPerSample: 16, audioFormat: 1, dataStart: 0, dataLen: 0, durationSec: 0 };
  }
  const bytesPerSample = Math.max(1, bitsPerSample >> 3);
  const frameCount = Math.floor(dataLen / (bytesPerSample * numChannels));
  const durationSec = frameCount / sampleRate;
  return { valid: true, sampleRate, numChannels, bitsPerSample, audioFormat, dataStart, dataLen, durationSec };
}

function decodeWavSamplesForConcat(arrayBuffer) {
  const info = parseWavAudioInfo(arrayBuffer);
  if (!info.valid || info.dataLen <= 0) {
    return { samples: new Float32Array(0), sampleRate: 44100 };
  }
  const view = new DataView(arrayBuffer);
  const bytesPerSample = Math.max(1, info.bitsPerSample >> 3);
  const frameCount = Math.floor(info.dataLen / (bytesPerSample * info.numChannels));
  const mono = new Float32Array(frameCount);
  if (info.audioFormat === 3 && info.bitsPerSample === 32) {
    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      for (let c = 0; c < info.numChannels; c++) {
        sum += view.getFloat32(info.dataStart + (i * info.numChannels + c) * 4, true);
      }
      mono[i] = sum / info.numChannels;
    }
  } else if (info.bitsPerSample === 16) {
    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      for (let c = 0; c < info.numChannels; c++) {
        sum += view.getInt16(info.dataStart + (i * info.numChannels + c) * 2, true) / 32768.0;
      }
      mono[i] = sum / info.numChannels;
    }
  } else if (info.bitsPerSample === 32) {
    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      for (let c = 0; c < info.numChannels; c++) {
        sum += view.getInt32(info.dataStart + (i * info.numChannels + c) * 4, true) / 2147483648.0;
      }
      mono[i] = sum / info.numChannels;
    }
  } else {
    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      for (let c = 0; c < info.numChannels; c++) {
        sum += (view.getUint8(info.dataStart + i * info.numChannels + c) - 128) / 128.0;
      }
      mono[i] = sum / info.numChannels;
    }
  }
  return { samples: mono, sampleRate: info.sampleRate };
}

function encodeMonoWav16(samples, sampleRate = 44100) {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);
  let pos = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(pos, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    pos += 2;
  }
  return buffer;
}

function concatWavPcm16(wavBuffers, pauseMs = 200) {
  const decoded = wavBuffers.map((buf) => decodeWavSamplesForConcat(buf));
  const sampleRate = decoded.find((d) => d.samples.length > 0)?.sampleRate || 44100;
  const pauseSamples = Math.max(0, Math.round((pauseMs / 1000) * sampleRate));
  let totalLen = 0;
  for (let i = 0; i < decoded.length; i++) {
    totalLen += decoded[i].samples.length;
    if (i < decoded.length - 1) totalLen += pauseSamples;
  }
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (let i = 0; i < decoded.length; i++) {
    merged.set(decoded[i].samples, offset);
    offset += decoded[i].samples.length;
    if (i < decoded.length - 1) offset += pauseSamples;
  }
  return encodeMonoWav16(merged, sampleRate);
}

function splitTextIntoSentenceGroups(text, maxGroupChars = 260) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const rawParts = cleaned.split(/(?<=[.!?…]["'”“`‘»«)\]]?)\s+(?=[„"«'‘(\[]?[\p{L}\d])/u);
  const sentences = [];
  for (const part of rawParts) {
    const p = part.trim();
    if (!p) continue;
    const prev = sentences[sentences.length - 1];
    if (
      prev &&
      (/\b(?:tzv|např|atd|apod|tj|č|str|kap|dr|ing|mgr|bc|mudr|judr|sv|p|st)\.$|\b\p{Lu}\.$/iu.test(prev) ||
        (/\b\d+\.$/.test(prev) && /^\p{Ll}/u.test(p)))
    ) {
      sentences[sentences.length - 1] = `${prev} ${p}`;
    } else {
      sentences.push(p);
    }
  }
  if (sentences.length <= 1) {
    // Fall back to clause or midpoint word split so long single-sentence runs can still be guarded
    const words = cleaned.split(/\s+/);
    if (words.length < 16) return [cleaned];
    const mid = Math.ceil(words.length / 2);
    return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
  }
  if (maxGroupChars <= 0) {
    return sentences;
  }
  const groups = [];
  let cur = '';
  for (const s of sentences) {
    if (!cur) {
      cur = s;
    } else if (cur.length + 1 + s.length <= maxGroupChars) {
      cur = `${cur} ${s}`;
    } else {
      groups.push(cur);
      cur = s;
    }
  }
  if (cur) groups.push(cur);
  return groups;
}

function computeMinExpectedSpeechSec(text) {
  const clean = String(text || '').trim();
  const words = countPayloadWords(clean);
  if (words < 12 || clean.length < 70) return 0;
  return Math.max(1.2, Math.min(words * 0.09, clean.length * 0.015));
}
