// ZONOS3-Mini WebGPU & Optional Remote Server Engine Wrapper.
// Uses ./web-engine/engine.js (with Cache Storage 'zonos3-web-models-v6') and translates
// project VoiceProfile objects into /v2/generate calls.

import { requestPersistentStorage } from './storage.js';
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

export function computeProfileSignature(profile) {
  const hasCloneAudio = profile.speaker_mode === 'clone' && Boolean(profile.reference_audio_base64);
  const effectiveCondMode =
    profile.conditioning_mode === 'reference' || hasCloneAudio
      ? 'embedding'
      : (profile.conditioning_mode || 'auto');
  const relevant = {
    speaker_mode: profile.speaker_mode,
    conditioning_mode: effectiveCondMode,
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

    // Serialize synthesis requests (WebGPU worker processes one generation at a time)
    this._queue = Promise.resolve();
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
      const maxBuf = adapter.limits?.maxStorageBufferBindingSize || 0;
      return {
        supported: true,
        vendor: info.vendor || '',
        architecture: info.architecture || '',
        description: info.description || info.device || 'WebGPU GPU',
        maxStorageBufferMB: Math.round(maxBuf / (1024 * 1024)),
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

    // Speaker resolution (with graceful fallback when a clone profile lacks uploaded audio in browser)
    if (profile?.speaker_mode === 'clone' && profile?.reference_audio_base64) {
      payload.speaker_audio_base64 = profile.reference_audio_base64;
      payload.speaker_audio_name = profile.reference_audio_filename || 'reference.wav';
    } else {
      if (profile?.speaker_mode === 'clone' && !profile?.reference_audio_base64) {
        warnings.push(
          'Profil je nastaven na klonování, ale v prohlížeči nemá nahraný vzorek WAV — použit záložní vestavěný hlas.'
        );
      }
      const spkId = profile?.speaker_id || this.speakers[0]?.id;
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

    // Reference-prefix mode is disabled in web-app because encodeReference downloads
    // ~2.8 GB of WebGPU weights (encoder+teacher). Force lightweight 'embedding' ('spk', ~45 MB)
    // whenever 'reference' was configured or custom clone audio is supplied.
    if (condMode === 'embedding' || condMode === 'reference' || payload.speaker_audio_base64 || rawKeys.length) {
      payload.speaker_mode = 'embedding';
      if (condMode === 'reference') {
        warnings.push(
          'Režim „Referenční prefix“ je ve web-app zakázán kvůli paměti (~2,8 GB) — použit Speaker embedding (192D).'
        );
      }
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
