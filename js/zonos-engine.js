// ZONOS3-Mini WebGPU & Optional Remote Server Engine Wrapper.
// Uses ./web-engine/engine.js (with Cache Storage 'zonos3-web-models-v6') and translates
// project VoiceProfile objects into /v2/generate calls.

import { inspectModelDiskCache, requestPersistentStorage } from './storage.js';
import { resolveZonosLanguage } from './text-norm.js';

export const DEFAULT_HF_WEB_MODELS_URL = 'https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/main/web/';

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
const MIN_EMBEDDING_GPU_FREE_BYTES = 512 * 1024 * 1024; // needs >= 2048 MB WebGPU tier (KV-cache + MECT-B2 activations)
const MIN_EMBEDDING_DISK_FREE_BYTES = 65 * 1024 * 1024; // spk shards on disk (~45 MB)
const MIN_REFERENCE_FREE_BYTES = Math.round(2.75 * 1024 * 1024 * 1024); // needs 4096 MB WebGPU tier + ~2.75 GiB disk

export function evaluateCloningCapabilities(cache, mode = 'webgpu', gpu = null) {
  if (mode === 'remote') {
    return {
      allowEmbedding: true,
      allowReference: true,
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

  const gpuAllowsEmbedding =
    gpuLimitBytes !== null
      ? gpuLimitBytes > 1024 * 1024 * 1024 && gpuFreeBytes >= MIN_EMBEDDING_GPU_FREE_BYTES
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

  return {
    allowEmbedding,
    allowReference,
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

export function computeProfileSignature(profile) {
  const relevant = {
    speaker_mode: profile.speaker_mode,
    conditioning_mode: profile.conditioning_mode || 'auto',
    speaker_id: profile.speaker_id || '',
    has_ref: Boolean(profile.reference_audio_base64),
    ref_name: profile.reference_audio_filename || '',
    language: profile.language || 'cs',
    use_textnorm: profile.use_textnorm !== false,
    use_custom_dict: profile.use_custom_dict !== false,
    speaking_rate: profile.speaking_rate ?? null,
    loudness: profile.loudness ?? null,
    fmax: profile.fmax ?? null,
    temperature: Number(profile.temperature ?? 0.55).toFixed(2),
    topk: profile.topk ?? 80,
    top_p: Number(profile.top_p ?? 0.72).toFixed(2),
    min_p: Number(profile.min_p ?? 0.0).toFixed(2),
    repetition_penalty: Number(profile.repetition_penalty ?? 2.4).toFixed(2),
    repetition_window: profile.repetition_window ?? 96,
    speaker_cfg_scale: Number(profile.speaker_cfg_scale ?? 1.0).toFixed(2),
    laci: Boolean(profile.laci),
    controls: profile.controls || {},
    normalize_chunk_loudness: profile.normalize_chunk_loudness !== false,
    target_lufs: Number(profile.target_lufs ?? -18.0).toFixed(1),
    sentence_pause_ms: profile.sentence_pause_ms ?? 250,
    paragraph_pause_ms: profile.paragraph_pause_ms ?? 650,
  };
  const json = JSON.stringify(relevant);
  let hash = 2166136261;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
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
  }

  setCloningCapabilities(caps) {
    if (!caps) return;
    this.cloningCapabilities = {
      allowEmbedding: Boolean(caps.allowEmbedding),
      allowReference: Boolean(caps.allowReference),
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
    if (typeof navigator === 'undefined' || !('gpu' in navigator) || !navigator.gpu) {
      return {
        supported: false,
        reason: 'Tento prohlížeč nemá zapnuté WebGPU (na iOS je vyžadován Safari / iOS 18.2+ nebo iOS 26+).',
      };
    }
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) {
        return { supported: false, reason: 'WebGPU adaptér nebyl nalezen.' };
      }
      const info = adapter.info || {};
      const maxStorageBuf = adapter.limits?.maxStorageBufferBindingSize || 0;
      const maxBuf = Math.max(maxStorageBuf, adapter.limits?.maxBufferSize || 0);
      return {
        supported: true,
        vendor: info.vendor || '',
        architecture: info.architecture || '',
        description: info.description || info.device || 'WebGPU GPU',
        maxStorageBufferMB: Math.round(maxStorageBuf / (1024 * 1024)),
        maxBufferMB: Math.round(maxBuf / (1024 * 1024)),
        maxBufferBytes: maxBuf,
      };
    } catch (err) {
      return { supported: false, reason: err?.message || String(err) };
    }
  }

  configure({ mode, modelsUrl, remoteUrl }) {
    if (mode && mode !== this.mode) {
      this.mode = mode;
      this.ready = false;
      this.lastError = null;
    }
    if (modelsUrl) {
      this.modelsUrl = modelsUrl.endsWith('/') ? modelsUrl : `${modelsUrl}/`;
    }
    if (remoteUrl) {
      this.remoteUrl = remoteUrl.replace(/\/+$/, '');
    }
    this._emitState();
  }

  async _apiFetch(path, init = {}) {
    if (this.mode === 'remote') {
      return fetch(`${this.remoteUrl}${path}`, init);
    }
    if (!this._webMod) {
      throw new Error('WebGPU engine ještě není načten.');
    }
    // Always pass an explicit origin so URL.pathname inside engine.js resolves to '/v2/...'
    // even when hosted under a GitHub Pages repository subdirectory!
    return this._webMod.localFetch(`http://zonos.local${path}`, init);
  }

  async init() {
    if (this.ready) return;
    if (this.loading) {
      return new Promise((resolve, reject) => {
        const unsub = this.onStateChange((st) => {
          if (!st.loading) {
            unsub();
            if (st.ready) resolve();
            else reject(new Error(st.lastError || 'Inicializace ZONOS3 selhala.'));
          }
        });
      });
    }

    this.loading = true;
    this.lastError = null;
    this._emitState();

    try {
      if (this.mode === 'remote') {
        const healthRes = await fetch(`${this.remoteUrl}/v2/health`);
        if (!healthRes.ok) {
          throw new Error(`Vzdálený ZONOS3 server na ${this.remoteUrl} neodpovídá (${healthRes.status}).`);
        }
      } else {
        // Request Persistent Storage so Safari/iOS/Chrome keeps the ~1 GB model cache on disk
        await requestPersistentStorage();

        if (!this._webMod) {
          this._webMod = await import('../web-engine/engine.js');
          this._webMod.engine.onEncoderProgress((p) => {
            for (const cb of this._encoderProgressListeners) cb(p);
          });
          this._webMod.engine.onFatal((msg) => {
            this.lastError = msg;
            this.ready = false;
            this._emitState();
          });
        }

        await this._webMod.engine.init(
          (progress) => {
            for (const cb of this._progressListeners) cb(progress);
          },
          {
            base: this.modelsUrl,
            cache: true,
          }
        );
      }

      // Fetch capabilities, speakers & controls metadata
      const [capRes, spkRes, ctrlRes] = await Promise.all([
        this._apiFetch('/v2/capabilities'),
        this._apiFetch('/v2/speakers'),
        this._apiFetch('/v2/controls'),
      ]);

      if (capRes.ok) this.capabilities = await capRes.json();
      if (spkRes.ok) {
        const spkJson = await spkRes.json();
        this.speakers = spkJson.speakers || [];
      }
      if (ctrlRes.ok) this.controlsDoc = await ctrlRes.json();

      const [gpuInfo, diskCache] = await Promise.all([
        this.mode === 'webgpu' ? this.probeWebGpuSupport() : Promise.resolve(null),
        inspectModelDiskCache(),
      ]);
      this.setCloningCapabilities(evaluateCloningCapabilities(diskCache, this.mode, gpuInfo));

      this.ready = true;
      this.loading = false;
      this._emitState();
    } catch (err) {
      this.loading = false;
      this.ready = false;
      this.lastError = err?.message || String(err);
      this._emitState();
      throw err;
    }
  }

  buildGeneratePayload(text, profile, bookLanguage = 'cs') {
    const zonosLang = resolveZonosLanguage(profile?.language || bookLanguage || 'cs');
    const warnings = [];

    const payload = {
      text,
      stream: false,
      format: 'wav',
      language: zonosLang,
      text_normalization: false, // normalized by our client-side pipeline
      temperature: Number(profile?.temperature ?? 0.55),
      topk: Number(profile?.topk ?? 80),
      top_p: Number(profile?.top_p ?? 0.72),
      min_p: Number(profile?.min_p ?? 0.0),
      repetition_penalty: Number(profile?.repetition_penalty ?? 2.4),
      repetition_window: Number(profile?.repetition_window ?? 96),
      speaker_cfg_scale: Number(profile?.speaker_cfg_scale ?? 1.0),
      laci: Boolean(profile?.laci),
    };

    if (profile?.seed !== null && profile?.seed !== undefined && profile?.seed !== '') {
      payload.seed = Number(profile.seed);
    }

    const condValues = {};
    if (profile?.speaking_rate !== null && profile?.speaking_rate !== undefined && profile?.speaking_rate !== '') {
      condValues.speaking_rate = Number(profile.speaking_rate);
    }
    if (profile?.loudness !== null && profile?.loudness !== undefined && profile?.loudness !== '') {
      condValues.loudness = Number(profile.loudness);
    }
    if (profile?.fmax !== null && profile?.fmax !== undefined && profile?.fmax !== '') {
      condValues.fmax = Number(profile.fmax);
    }
    if (Object.keys(condValues).length) {
      payload.condition_values = condValues;
    }

    const caps = this.cloningCapabilities || { allowEmbedding: true, allowReference: true };
    const canClone = caps.allowEmbedding || caps.allowReference;
    const resolveFallbackSpeakerId = () => {
      const candidate = profile?.speaker_id;
      if (candidate && (!this.speakers.length || this.speakers.some((s) => s.id === candidate))) {
        return candidate;
      }
      return this.speakers[0]?.id || candidate || null;
    };

    // Speaker resolution (with graceful fallback when a clone profile lacks uploaded audio or browser quota)
    if (profile?.speaker_mode === 'clone' && profile?.reference_audio_base64 && canClone) {
      payload.speaker_audio_base64 = profile.reference_audio_base64;
      payload.speaker_audio_name = profile.reference_audio_filename || 'reference.wav';
    } else {
      if (profile?.speaker_mode === 'clone' && profile?.reference_audio_base64 && !canClone) {
        warnings.push(
          'Nedostatek volné paměti prohlížeče pro klonování hlasu — použit záložní vestavěný hlas.'
        );
      } else if (profile?.speaker_mode === 'clone' && !profile?.reference_audio_base64) {
        warnings.push(
          'Profil je nastaven na klonování, ale v prohlížeči nemá nahraný vzorek WAV — použit záložní vestavěný hlas.'
        );
      }
      const spkId = resolveFallbackSpeakerId();
      if (spkId) payload.speaker_embedding_id = spkId;
    }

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

    if (condMode === 'embedding') {
      payload.speaker_mode = 'embedding';
    } else if (condMode === 'reference') {
      if (caps.allowReference) {
        payload.speaker_mode = 'reference';
        if (rawKeys.length) {
          for (const rk of rawKeys) delete activeControls[rk];
          warnings.push(`Vynechány raw posuvníky v režimu reference: ${rawKeys.join(', ')}`);
        }
      } else {
        payload.speaker_mode = 'embedding';
        warnings.push(
          'Režim „Referenční prefix“ vyžaduje ~2,8 GB volného místa — použit Speaker embedding (192D).'
        );
      }
    } else if (rawKeys.length || (payload.speaker_audio_base64 && !caps.allowReference)) {
      payload.speaker_mode = 'embedding';
    }

    if (payload.speaker_audio_base64 && payload.speaker_mode === 'embedding' && !caps.allowEmbedding) {
      delete payload.speaker_audio_base64;
      delete payload.speaker_audio_name;
      const spkId = resolveFallbackSpeakerId();
      if (spkId) payload.speaker_embedding_id = spkId;
      warnings.push(
        'Nedostatek volné paměti pro Speaker embedding (~45 MB) — použit záložní vestavěný hlas.'
      );
    }

    if (Object.keys(activeControls).length) {
      payload.controls = activeControls;
    }

    // LACI guardrails
    if (payload.laci) {
      const laciLangs = this.capabilities?.laci_languages || [];
      if (laciLangs.length && !laciLangs.includes(zonosLang)) {
        payload.laci = false;
      } else if (payload.speaker_cfg_scale !== 1.0) {
        payload.speaker_cfg_scale = 1.0;
      }
    }

    if (!payload.speaker_audio_base64 && !payload.speaker_embedding_id) {
      payload.speaker_cfg_scale = 1.0;
    }

    return { payload, warnings };
  }

  /**
   * Queued synthesis call returning a raw 44.1 kHz 16-bit WAV ArrayBuffer.
   */
  synthesizeWav(text, profile, { bookLanguage = 'cs', signal = null } = {}) {
    const run = async () => {
      if (signal?.aborted) {
        throw new DOMException('Syntéza zrušena.', 'AbortError');
      }
      if (!this.ready) {
        await this.init();
      }
      const { payload, warnings } = this.buildGeneratePayload(text, profile, bookLanguage);
      const res = await this._apiFetch('/v2/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
      if (!res.ok) {
        let detail = `${res.status}`;
        try {
          const errJson = await res.json();
          detail = errJson.detail || JSON.stringify(errJson);
        } catch {
          detail = await res.text();
        }
        throw new Error(`ZONOS3 chyba (${res.status}): ${detail}`);
      }
      const wavBuffer = await res.arrayBuffer();
      return { wavBuffer, warnings };
    };

    const next = this._queue.then(run, run);
    // Keep queue alive even if a task rejects/aborts
    this._queue = next.catch(() => {});
    return next;
  }
}
