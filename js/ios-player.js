// iOS Lock-Screen & Background Audiobook Player Engine.
//
// How continuous iOS locked-screen playback works here:
// 1. Both <audio id="tts-main-audio" playsinline> and <audio id="tts-keepalive-audio" playsinline loop>
//    are unlocked synchronously inside the user's Play tap gesture, activating AVAudioSessionCategoryPlayback
//    (plays even when the iPhone hardware mute switch is ON and continues when the screen locks).
// 2. While `playing === true`, `keepaliveAudio` loops a tiny -90 dBFS dithered WAV so iOS WebKit never
//    drops the media playback session during micro-transitions between chunks or brief synthesis waits.
//    As soon as the user pauses or stops, BOTH audio elements pause immediately so Lock Screen state matches.
// 3. Lookahead Pre-Buffer Queue renders chunks ahead (default 10 chunks ahead on iOS, 5 on desktop)
//    and stores normalized 128 kbps mono MP3s in IndexedDB ('audio_cache'). A dedicated `prebufferChapter()` mode
//    renders the whole chapter ahead (holding Screen Wake Lock while unlocked) so iOS Metal's background
//    WebGPU restrictions never interrupt locked-screen listening!
// 4. Full MediaSession API integration: Lock Screen / Control Center / AirPods metadata & transport controls.

import { createSilentKeepAliveWavUrl, processChunkAudio } from './audio-norm.js';
import {
  extractCachedAudio,
  getCachedChunkAudio,
  hashTextForCacheKey,
  makeAudioCacheKey,
  putCachedChunkAudio,
} from './storage.js';
import { computeProfileSignature } from './zonos-engine.js';

function isEnPlayerLocale() {
  if (typeof document === 'undefined') return false;
  return String(document.documentElement?.lang || 'cs').trim().toLowerCase().startsWith('en');
}

function plMsg(cs, en) {
  return isEnPlayerLocale() ? en : cs;
}

function countChunkWords(s) {
  return s ? String(s).trim().split(/\s+/).filter(Boolean).length : 0;
}

export function isIOSDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export class AudiobookPlayer {
  constructor({ mainAudioEl, keepaliveAudioEl, zonosEngine, onEvent }) {
    this.mainAudio = mainAudioEl;
    this.keepaliveAudio = keepaliveAudioEl;
    this.zonos = zonosEngine;
    this.onEvent = onEvent || (() => {});

    this.keepaliveUrl = createSilentKeepAliveWavUrl();
    this.keepaliveAudio.src = this.keepaliveUrl;
    this.keepaliveAudio.loop = true;
    // Note: iOS WebKit treats HTMLMediaElement.volume as read-only (real silence comes from -90 dBFS dither)
    this.keepaliveAudio.volume = 0.02;

    this.book = null; // { id, title, author, language, coverDataUrl, chapters }
    this.chapterIndex = 0;
    this.chunks = [];
    this.chunkIndex = 0;
    this.profile = null;

    this.playing = false;
    this.synthesizing = false;
    this.prebufferingChapter = false;
    this.playbackRate = 1.0;
    this.lookaheadCount = 4;
    this.keepScreenAwake = true;
    this.synthCooldownMs = 0;
    this.audioCacheMaxBytes = 1024 * 1024 * 1024;

    this._currentBlobUrl = null;
    this._inFlightMap = new Map(); // cacheKey -> Promise<ArrayBuffer>
    this._sessionToken = 0;
    this._abortController = null;
    this._lookaheadAbortController = null;
    this._lookaheadToken = 0;
    this._wakeLock = null;
    this._wakeLockPending = false;
    this._unlocked = false;
    this._activePlaybackReady = false;

    this._bindAudioEvents();
    this._bindMediaSession();
    this._bindVisibilityWakeLock();
  }

  _emit(type, detail = {}) {
    try {
      const ret = this.onEvent({ type, ...detail });
      if (ret && typeof ret.catch === 'function') {
        ret.catch(() => {});
      }
    } catch {
      /* ignore listener errors */
    }
  }

  _bindAudioEvents() {
    this._onMainEnded = () => {
      if (!this.playing || !this._activePlaybackReady) return;
      this._activePlaybackReady = false;
      this._advanceToNextChunk();
    };
    this._onMainTimeUpdate = () => {
      if (!this._activePlaybackReady) return;
      this._updateMediaPositionState();
      this._emit('timeupdate', {
        currentTime: this.mainAudio.currentTime || 0,
        duration: this.mainAudio.duration || 0,
      });
    };
    this._onMainPause = () => {
      // Handle system-initiated pause (e.g. AirPods unplugged, Lock Screen pause, or phone call)
      if (
        this.playing &&
        this._activePlaybackReady &&
        !this.mainAudio.ended &&
        this._switchingSrc !== true
      ) {
        this.pause();
      }
    };
    this.mainAudio.addEventListener('ended', this._onMainEnded);
    this.mainAudio.addEventListener('timeupdate', this._onMainTimeUpdate);
    this.mainAudio.addEventListener('pause', this._onMainPause);
  }

  _bindMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeHandler = (action, fn) => {
      try {
        ms.setActionHandler(action, fn);
      } catch {
        /* unsupported action on this OS */
      }
    };

    safeHandler('play', () => this.play());
    safeHandler('pause', () => this.pause());
    safeHandler('stop', () => this.pause());
    safeHandler('previoustrack', () => this.prevChunk());
    safeHandler('nexttrack', () => this.nextChunk());
    safeHandler('seekbackward', (details) => {
      const skip = details.seekOffset || 10;
      if (this.mainAudio.currentTime > skip + 1) {
        this.mainAudio.currentTime = Math.max(0, this.mainAudio.currentTime - skip);
        this._updateMediaPositionState();
      } else {
        this.prevChunk();
      }
    });
    safeHandler('seekforward', (details) => {
      const skip = details.seekOffset || 10;
      if (Number.isFinite(this.mainAudio.duration) && this.mainAudio.currentTime + skip < this.mainAudio.duration - 0.5) {
        this.mainAudio.currentTime += skip;
        this._updateMediaPositionState();
      } else {
        this.nextChunk();
      }
    });
    safeHandler('seekto', (details) => {
      if (
        Number.isFinite(details?.seekTime) &&
        Number.isFinite(this.mainAudio.duration) &&
        this.mainAudio.duration > 0
      ) {
        this.mainAudio.currentTime = Math.max(0, Math.min(this.mainAudio.duration, details.seekTime));
        this._updateMediaPositionState();
      }
    });
  }

  _updateMediaMetadata() {
    if (!('mediaSession' in navigator) || !this.book) return;
    const chapter = this.book.chapters[this.chapterIndex];
    const artwork = [];
    if (this.book.coverDataUrl) {
      const mimeMatch = String(this.book.coverDataUrl).match(/^data:(image\/[a-z0-9.+-]+);/i);
      const art = { src: this.book.coverDataUrl };
      if (mimeMatch) art.type = mimeMatch[1].toLowerCase();
      artwork.push(art);
    } else if (typeof location !== 'undefined') {
      artwork.push({ src: new URL('./icons/icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' });
    }
    try {
      const chFallback = plMsg(`Kapitola ${this.chapterIndex + 1}`, `Chapter ${this.chapterIndex + 1}`);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${chapter?.title || chFallback} (${this.chunkIndex + 1}/${Math.max(1, this.chunks.length)})`,
        artist: this.book.author || plMsg('EPUB Čtečka', 'EPUB Reader'),
        album: this.book.title || plMsg('Audiokniha', 'Audiobook'),
        artwork,
      });
    } catch {
      /* ignore */
    }
  }

  _updateMediaPositionState() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    const dur = this.mainAudio.duration;
    const pos = this.mainAudio.currentTime;
    if (Number.isFinite(dur) && dur > 0 && Number.isFinite(pos)) {
      try {
        navigator.mediaSession.setPositionState({
          duration: dur,
          playbackRate: this.mainAudio.playbackRate || 1.0,
          position: Math.min(dur, Math.max(0, pos)),
        });
      } catch {
        /* ignore */
      }
    }
  }

  _bindVisibilityWakeLock() {
    if (typeof document === 'undefined') return;
    this._onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && (this.playing || this.prebufferingChapter) && this.keepScreenAwake) {
        this._acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  async _acquireWakeLock() {
    if (!this.keepScreenAwake || !('wakeLock' in navigator) || this._wakeLock || this._wakeLockPending) return;
    this._wakeLockPending = true;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      if (!this.playing && !this.prebufferingChapter) {
        await sentinel?.release?.().catch(() => {});
        return;
      }
      this._wakeLock = sentinel;
      this._wakeLock.addEventListener('release', () => {
        if (this._wakeLock === sentinel) {
          this._wakeLock = null;
        }
      });
    } catch {
      /* ignore wakeLock denial */
    } finally {
      this._wakeLockPending = false;
    }
  }

  _sleepAbortable(ms, signal = null) {
    if (!ms || ms <= 0) return Promise.resolve();
    if (signal?.aborted) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      let timer = null;
      const finish = () => {
        if (done) return;
        done = true;
        if (timer !== null) clearTimeout(timer);
        if (signal && typeof signal.removeEventListener === 'function') {
          signal.removeEventListener('abort', finish);
        }
        resolve();
      };
      timer = setTimeout(finish, ms);
      if (signal && typeof signal.addEventListener === 'function') {
        signal.addEventListener('abort', finish, { once: true });
      }
    });
  }

  async _releaseWakeLock() {
    const sentinel = this._wakeLock;
    if (!sentinel) return;
    this._wakeLock = null;
    try {
      await sentinel.release();
    } catch {
      /* ignore */
    }
  }

  /**
   * Must be invoked synchronously inside user tap/click handler on iOS!
   */
  unlockAudioFromGesture() {
    if (this._unlocked) return;
    try {
      this.keepaliveAudio
        .play()
        .then(() => {
          this._unlocked = true;
          if (!this.playing) this.keepaliveAudio.pause();
        })
        .catch(() => {});
      if (!this.mainAudio.src && !this.playing) {
        this.mainAudio.src = this.keepaliveUrl;
        this.mainAudio
          .play()
          .then(() => {
            this._unlocked = true;
            if (!this._activePlaybackReady && !this.playing) this.mainAudio.pause();
          })
          .catch(() => {});
      }
    } catch {
      /* ignore */
    }
  }

  setPlaybackRate(rate) {
    this.playbackRate = Math.max(0.7, Math.min(2.0, Number(rate) || 1.0));
    this.mainAudio.preservesPitch = true;
    this.mainAudio.playbackRate = this.playbackRate;
    this._updateMediaPositionState();
  }

  _clearLoadedAudio() {
    if (this._currentBlobUrl) {
      URL.revokeObjectURL(this._currentBlobUrl);
      this._currentBlobUrl = null;
    }
    this._loadedChunkKey = null;
    if (this.mainAudio && !this.playing) {
      this.mainAudio.removeAttribute?.('src');
      if (typeof this.mainAudio.load === 'function') {
        try {
          this.mainAudio.load();
        } catch {
          /* ignore */
        }
      }
    }
  }

  _prepareChapterTransition() {
    this._activePlaybackReady = false;
    this._sessionToken += 1;
    this._abortController?.abort();
    this._abortController = null;
    this._cancelLookahead();
    this._switchingSrc = true;
    try {
      this.mainAudio.pause();
    } catch {
      /* ignore */
    }
    this._switchingSrc = false;
  }

  setContext({ book, chapterIndex, chunks, chunkIndex = 0, profile }) {
    const changedChapter = !this.book || this.book.id !== book?.id || this.chapterIndex !== chapterIndex;
    const prevSig = this.profile ? computeProfileSignature(this.profile) : '';
    const nextSig = profile ? computeProfileSignature(profile) : '';
    const changedProfile = prevSig !== nextSig;
    const nextChunks = chunks || [];
    const changedChunks =
      this.chunks.length !== nextChunks.length ||
      this.chunks.some((ck, idx) => (ck?.normalizedText || '') !== (nextChunks[idx]?.normalizedText || ''));

    if ((changedChapter || changedProfile || changedChunks) && this.prebufferingChapter) {
      this.cancelPrebuffer();
    }
    if (!book && this.playing) {
      this.pause();
    }
    if (!book || ((changedChapter || changedProfile || changedChunks) && !this.playing)) {
      this._clearLoadedAudio();
    }
    this.book = book;
    this.chapterIndex = chapterIndex;
    this.chunks = nextChunks;
    this.chunkIndex = Math.max(0, Math.min(chunkIndex, Math.max(0, this.chunks.length - 1)));
    this.profile = profile;
    if (changedChapter) {
      if (this.playing) {
        this._activePlaybackReady = false;
        this._cancelLookahead();
      }
      this._updateMediaMetadata();
    } else if ((changedProfile || changedChunks) && this.playing) {
      this._cancelLookahead();
      if (this._activePlaybackReady) {
        this._pumpLookahead(this._sessionToken, this.chunkIndex);
      }
      this._updateMediaMetadata();
    }
  }

  updateProfile(profile, rebuiltChunks = null) {
    this.profile = profile;
    if (rebuiltChunks) {
      this.chunks = rebuiltChunks;
      this.chunkIndex = Math.min(this.chunkIndex, Math.max(0, this.chunks.length - 1));
    }
  }

  _chunkCacheKey(targetChunkIndex, sig = computeProfileSignature(this.profile)) {
    const chunk = this.chunks[targetChunkIndex];
    const th = chunk?.normalizedText ? hashTextForCacheKey(chunk.normalizedText) : '';
    return makeAudioCacheKey(this.book.id, this.chapterIndex, targetChunkIndex, sig, th);
  }

  async isChunkCached(targetChunkIndex) {
    if (!this.book || !this.profile || targetChunkIndex < 0 || targetChunkIndex >= this.chunks.length) {
      return false;
    }
    const cacheKey = this._chunkCacheKey(targetChunkIndex);
    const cached = await getCachedChunkAudio(cacheKey, { touch: false });
    return Boolean(extractCachedAudio(cached));
  }

  async ensureChunkAudio(targetChunkIndex, { signal = null } = {}) {
    if (!this.book || !this.profile || targetChunkIndex < 0 || targetChunkIndex >= this.chunks.length) {
      return null;
    }
    if (signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    const snapBookId = this.book.id;
    const snapBookLanguage = this.book.language || 'cs';
    const snapChapterIndex = this.chapterIndex;
    const snapTotalChunks = this.chunks.length;
    const snapProfile = { ...this.profile };
    const chunk = this.chunks[targetChunkIndex];
    const sig = computeProfileSignature(snapProfile);
    const cacheKey = this._chunkCacheKey(targetChunkIndex, sig);

    const cached = await getCachedChunkAudio(cacheKey);
    if (signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    const hit = extractCachedAudio(cached);
    if (hit) {
      return hit;
    }

    let entry = this._inFlightMap.get(cacheKey);
    if (!entry) {
      const ctrl = new AbortController();
      const createdEntry = { promise: null, ctrl, waiters: 0 };
      createdEntry.promise = (async () => {
        this.synthesizing = true;
        this._emit('synth-start', { chunkIndex: targetChunkIndex, totalChunks: snapTotalChunks });
        try {
          const textToSynthesize = String(chunk?.normalizedText || '').trim();
          if (!textToSynthesize) {
            throw new Error(
              plMsg(
                `Úsek ${targetChunkIndex + 1} neobsahuje žádný text k syntéze.`,
                `Chunk ${targetChunkIndex + 1} contains no text to synthesize.`
              )
            );
          }
          if (chunk.rawText !== undefined && chunk.rawWordCount !== undefined) {
            const actualRawWords = countChunkWords(chunk.rawText);
            if (actualRawWords !== Number(chunk.rawWordCount)) {
              throw new Error(
                plMsg(
                  `Ochrana proti vynechání textu: zdrojový počet slov úseku (${actualRawWords}) nesouhlasí (${chunk.rawWordCount}).`,
                  `Text integrity guard: chunk source word count (${actualRawWords}) mismatch (${chunk.rawWordCount}).`
                )
              );
            }
          }
          const actualNormWords = countChunkWords(textToSynthesize);
          const expectedWordCount =
            chunk.wordCount !== undefined && chunk.wordCount !== null
              ? Number(chunk.wordCount)
              : actualNormWords;
          if (!Number.isFinite(expectedWordCount) || actualNormWords !== expectedWordCount) {
            throw new Error(
              plMsg(
                `Ochrana proti vynechání textu: počet slov pro LLM (${actualNormWords}) neodpovídá vybranému úseku (${expectedWordCount}).`,
                `Text integrity guard: LLM word count (${actualNormWords}) does not match selected chunk (${expectedWordCount}).`
              )
            );
          }

          const { wavBuffer: rawWav, warnings } = await this.zonos.synthesizeWav(
            textToSynthesize,
            snapProfile,
            {
              bookLanguage: snapBookLanguage,
              signal: ctrl.signal,
              expectedWordCount,
            }
          );
          if (ctrl.signal.aborted) {
            throw new DOMException('The operation was aborted.', 'AbortError');
          }

          const isLastInChapter = targetChunkIndex === snapTotalChunks - 1;
          const rawPauseAfterMs = isLastInChapter
            ? Number(snapProfile.chapter_pause_ms ?? 1400)
            : chunk.endsParagraph
              ? Number(snapProfile.paragraph_pause_ms ?? 650)
              : Number(snapProfile.sentence_pause_ms ?? 250);
          const pauseAfterMs = Number.isFinite(rawPauseAfterMs)
            ? Math.max(0, Math.min(30_000, rawPauseAfterMs))
            : isLastInChapter
              ? 1400
              : chunk.endsParagraph
                ? 650
                : 250;

          const processed = processChunkAudio(rawWav, {
            normalizeLoudness: snapProfile.normalize_chunk_loudness !== false,
            targetLufs: Number.isFinite(Number(snapProfile.target_lufs))
              ? Number(snapProfile.target_lufs)
              : -18.0,
            pauseAfterMs,
            voiceCleanupEnabled: Boolean(snapProfile.voice_cleanup_enabled),
            highpassHz: Number.isFinite(Number(snapProfile.highpass_hz))
              ? Number(snapProfile.highpass_hz)
              : 85,
            limiterCeilingDb: Number.isFinite(Number(snapProfile.limiter_ceiling_db))
              ? Number(snapProfile.limiter_ceiling_db)
              : -1.5,
            format: 'mp3',
          });

          if (ctrl.signal.aborted) {
            throw new DOMException('The operation was aborted.', 'AbortError');
          }

          if (this.book?.id === snapBookId) {
            await putCachedChunkAudio({
              key: cacheKey,
              bookId: snapBookId,
              chapterIndex: snapChapterIndex,
              chunkIndex: targetChunkIndex,
              profileSig: sig,
              audioBuffer: processed.audioBuffer,
              mimeType: processed.mimeType,
              durationSec: processed.durationSec,
              maxCacheBytes: this.audioCacheMaxBytes,
            });
          }

          if (this.book?.id === snapBookId) {
            this._emit('chunk-cached', {
              chunkIndex: targetChunkIndex,
              warnings,
            });
          }
          return {
            buffer: processed.audioBuffer,
            mimeType: processed.mimeType,
          };
        } finally {
          if (this._inFlightMap.get(cacheKey) === createdEntry) {
            this._inFlightMap.delete(cacheKey);
          }
          this.synthesizing = this._inFlightMap.size > 0;
          this._emit('synth-end', { chunkIndex: targetChunkIndex });
        }
      })();
      createdEntry.promise.catch(() => {});
      entry = createdEntry;
      this._inFlightMap.set(cacheKey, entry);
    }

    entry.waiters += 1;
    let cleaned = false;
    const detach = () => {
      if (cleaned) return;
      cleaned = true;
      entry.waiters = Math.max(0, entry.waiters - 1);
      if (entry.waiters === 0) {
        if (this._inFlightMap.get(cacheKey) === entry) {
          this._inFlightMap.delete(cacheKey);
        }
        entry.ctrl.abort();
      }
    };

    if (!signal) {
      try {
        return await entry.promise;
      } finally {
        detach();
      }
    }

    return await new Promise((resolve, reject) => {
      const cleanupListener = () => {
        if (typeof signal.removeEventListener === 'function') {
          signal.removeEventListener('abort', onAbort);
        }
      };
      const onAbort = () => {
        detach();
        reject(new DOMException('The operation was aborted.', 'AbortError'));
      };
      if (signal.aborted) {
        onAbort();
        return;
      }
      if (typeof signal.addEventListener === 'function') {
        signal.addEventListener('abort', onAbort, { once: true });
      }
      entry.promise.then(
        (res) => {
          cleanupListener();
          if (!cleaned) {
            cleaned = true;
            entry.waiters = Math.max(0, entry.waiters - 1);
          }
          resolve(res);
        },
        (err) => {
          cleanupListener();
          if (!cleaned) {
            cleaned = true;
            entry.waiters = Math.max(0, entry.waiters - 1);
          }
          reject(err);
        }
      );
    });
  }

  async ensureChunkWav(targetChunkIndex, opts = {}) {
    const audio = await this.ensureChunkAudio(targetChunkIndex, opts);
    return audio?.buffer || null;
  }

  _cancelLookahead() {
    this._lookaheadToken += 1;
    this._lookaheadAbortController?.abort();
    this._lookaheadAbortController = null;
  }

  async _pumpLookahead(token, startFromChunk) {
    this._cancelLookahead();
    const lookaheadToken = this._lookaheadToken;
    const ctrl = new AbortController();
    this._lookaheadAbortController = ctrl;
    const end = Math.min(this.chunks.length, startFromChunk + 1 + this.lookaheadCount);
    let consecutiveErrors = 0;
    for (let idx = startFromChunk + 1; idx < end; idx++) {
      if (token !== this._sessionToken || lookaheadToken !== this._lookaheadToken || !this.playing) return;
      try {
        const wasCached = await this.isChunkCached(idx);
        await this.ensureChunkWav(idx, { signal: ctrl.signal });
        consecutiveErrors = 0;
        if (!wasCached && this.synthCooldownMs > 0 && idx + 1 < end) {
          await this._sleepAbortable(this.synthCooldownMs, ctrl.signal);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || ctrl.signal.aborted) return;
        await this._sleepAbortable(400, ctrl.signal);
        if (token !== this._sessionToken || lookaheadToken !== this._lookaheadToken || !this.playing || ctrl.signal.aborted) {
          return;
        }
        try {
          const wasCachedRetry = await this.isChunkCached(idx);
          await this.ensureChunkWav(idx, { signal: ctrl.signal });
          consecutiveErrors = 0;
          if (!wasCachedRetry && this.synthCooldownMs > 0 && idx + 1 < end) {
            await this._sleepAbortable(this.synthCooldownMs, ctrl.signal);
          }
        } catch (retryErr) {
          if (retryErr?.name === 'AbortError' || ctrl.signal.aborted) return;
          consecutiveErrors += 1;
          console.warn(plMsg('Přednačítání bloku selhalo:', 'Lookahead chunk synthesis failed:'), retryErr);
          if (consecutiveErrors >= 3) return;
        }
      }
    }
  }

  async play(specificChunkIndex = null) {
    if (!this.book || !this.chunks.length) {
      if (this.playing) this.pause();
      return;
    }
    this.unlockAudioFromGesture();

    if (specificChunkIndex !== null && specificChunkIndex >= 0 && specificChunkIndex < this.chunks.length) {
      this.chunkIndex = specificChunkIndex;
    }

    // Resume mid-chunk if already paused on the exact same chunk blob
    if (
      specificChunkIndex === null &&
      !this.playing &&
      this._currentBlobUrl &&
      this._loadedChunkKey === this._chunkCacheKey(this.chunkIndex) &&
      this.mainAudio.currentTime > 0 &&
      !this.mainAudio.ended
    ) {
      this.playing = true;
      this.keepaliveAudio.play().catch(() => {});
      try {
        await this.mainAudio.play();
      } catch (err) {
        this.pause();
        this._emit('error', { message: err?.message || String(err) });
        return;
      }
      this._activePlaybackReady = true;
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
      this._acquireWakeLock();
      this._emit('state', { playing: true, chunkIndex: this.chunkIndex });
      this._pumpLookahead(this._sessionToken, this.chunkIndex);
      return;
    }

    this._activePlaybackReady = false;
    this._sessionToken += 1;
    const token = this._sessionToken;
    this._abortController?.abort();
    this._abortController = new AbortController();
    this._cancelLookahead();

    this.playing = true;
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
    this._acquireWakeLock();
    // Start silent bridge immediately so iOS holds the audio session while WebGPU generates the first chunk!
    this.keepaliveAudio.play().catch(() => {});

    this._emit('state', { playing: true, chunkIndex: this.chunkIndex });
    await this._playCurrentChunk(token);
  }

  async _playCurrentChunk(token) {
    if (token !== this._sessionToken || !this.playing) return;
    this._activePlaybackReady = false;
    this._updateMediaMetadata();
    this._emit('chunk-active', {
      chapterIndex: this.chapterIndex,
      chunkIndex: this.chunkIndex,
      chunk: this.chunks[this.chunkIndex],
    });

    try {
      const activeCacheKey = this._chunkCacheKey(this.chunkIndex);
      const audio = await this.ensureChunkAudio(this.chunkIndex, {
        signal: this._abortController?.signal,
      });
      if (token !== this._sessionToken || !this.playing || !audio?.buffer) return;

      // Kick off lookahead synthesis for upcoming chunks in background!
      this._pumpLookahead(token, this.chunkIndex);

      this._switchingSrc = true;
      if (this._currentBlobUrl) {
        URL.revokeObjectURL(this._currentBlobUrl);
      }
      this._currentBlobUrl = URL.createObjectURL(
        new Blob([audio.buffer], { type: audio.mimeType || 'audio/mpeg' })
      );
      this._loadedChunkKey = activeCacheKey;

      this.mainAudio.src = this._currentBlobUrl;
      this.mainAudio.preservesPitch = true;
      this.mainAudio.playbackRate = this.playbackRate;
      await this.mainAudio.play();
      if (token !== this._sessionToken || !this.playing) {
        this._switchingSrc = false;
        try {
          this.mainAudio.pause();
        } catch {
          /* ignore */
        }
        return;
      }
      this._activePlaybackReady = true;
      this._switchingSrc = false;
      this._updateMediaPositionState();
    } catch (err) {
      this._switchingSrc = false;
      if (err?.name === 'AbortError' && (token !== this._sessionToken || !this.playing)) return;
      this.pause();
      this._emit('error', { message: err?.message || String(err) });
    }
  }

  async _advanceToNextChunk() {
    if (!this.playing) return;
    if (this.chunkIndex + 1 < this.chunks.length) {
      this.chunkIndex += 1;
      await this._playCurrentChunk(this._sessionToken);
    } else if (this.book && this.chapterIndex + 1 < this.book.chapters.length) {
      this._prepareChapterTransition();
      // Request app controller to switch to the next chapter and continue seamless playback
      this._emit('chapter-ended', { nextChapterIndex: this.chapterIndex + 1 });
    } else {
      this.pause();
      this._emit('book-ended');
    }
  }

  pause() {
    this.playing = false;
    this._activePlaybackReady = false;
    this._sessionToken += 1;
    this._abortController?.abort();
    this._abortController = null;
    this._cancelLookahead();
    try {
      this.mainAudio.pause();
    } catch {
      /* ignore */
    }
    try {
      this.keepaliveAudio.pause();
    } catch {
      /* ignore */
    }
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'paused';
    }
    if (!this.prebufferingChapter) {
      this._releaseWakeLock();
    }
    this._emit('state', { playing: false, chunkIndex: this.chunkIndex });
  }

  async prevChunk() {
    if (!this.chunks.length) return;
    if (this.chunkIndex === 0 && this.book && this.chapterIndex > 0) {
      const autoPlay = this.playing;
      if (this.playing) {
        this._prepareChapterTransition();
      } else {
        this._clearLoadedAudio();
      }
      this._emit('chapter-prev', { prevChapterIndex: this.chapterIndex - 1, autoPlay });
      return;
    }
    const nextIdx = Math.max(0, this.chunkIndex - 1);
    if (this.playing) {
      await this.play(nextIdx);
    } else {
      this.chunkIndex = nextIdx;
      this._clearLoadedAudio();
      this._updateMediaMetadata();
      this._emit('chunk-active', {
        chapterIndex: this.chapterIndex,
        chunkIndex: this.chunkIndex,
        chunk: this.chunks[this.chunkIndex],
      });
    }
  }

  async nextChunk() {
    if (!this.chunks.length) return;
    if (this.chunkIndex + 1 < this.chunks.length) {
      const nextIdx = this.chunkIndex + 1;
      if (this.playing) {
        await this.play(nextIdx);
      } else {
        this.chunkIndex = nextIdx;
        this._clearLoadedAudio();
        this._updateMediaMetadata();
        this._emit('chunk-active', {
          chapterIndex: this.chapterIndex,
          chunkIndex: this.chunkIndex,
          chunk: this.chunks[this.chunkIndex],
        });
      }
    } else if (this.book && this.chapterIndex + 1 < this.book.chapters.length) {
      const autoPlay = this.playing;
      if (this.playing) {
        this._prepareChapterTransition();
      } else {
        this._clearLoadedAudio();
      }
      this._emit('chapter-ended', { nextChapterIndex: this.chapterIndex + 1, autoPlay });
    }
  }

  /**
   * Pre-renders the entire current chapter into IndexedDB while the screen is unlocked
   * (holding WakeLock) so iOS locked-screen playback runs 100% from cached WAVs without GPU background limits.
   */
  async prebufferWholeChapter(onProgress) {
    if (!this.book || !this.chunks.length || this.prebufferingChapter) return;
    this.prebufferingChapter = true;
    const ctrl = new AbortController();
    this._prebufferAbort = ctrl;
    await this._acquireWakeLock();

    let doneCount = 0;
    try {
      try {
        for (let i = 0; i < this.chunks.length; i++) {
          if (ctrl.signal.aborted) break;
          onProgress?.({ done: i, total: this.chunks.length });
          const wasCached = await this.isChunkCached(i);
          await this.ensureChunkWav(i, { signal: ctrl.signal });
          doneCount = i + 1;
          if (!wasCached && this.synthCooldownMs > 0 && i + 1 < this.chunks.length && !ctrl.signal.aborted) {
            await this._sleepAbortable(this.synthCooldownMs, ctrl.signal);
          }
        }
      } catch (err) {
        if (err?.name !== 'AbortError') throw err;
      }
      if (ctrl.signal.aborted) {
        onProgress?.({ done: doneCount, total: this.chunks.length, completed: false, aborted: true });
      } else {
        onProgress?.({ done: this.chunks.length, total: this.chunks.length, completed: true, aborted: false });
      }
    } finally {
      this.prebufferingChapter = false;
      this._prebufferAbort = null;
      if (!this.playing) {
        await this._releaseWakeLock();
      }
    }
  }

  cancelPrebuffer() {
    this._prebufferAbort?.abort();
  }

  dispose() {
    this.pause();
    this.cancelPrebuffer();
    this._cancelLookahead();
    for (const entry of this._inFlightMap.values()) {
      entry?.ctrl?.abort?.();
    }
    this._inFlightMap.clear();
    this._clearLoadedAudio();
    if (this.mainAudio && typeof this.mainAudio.removeEventListener === 'function') {
      if (this._onMainEnded) this.mainAudio.removeEventListener('ended', this._onMainEnded);
      if (this._onMainTimeUpdate) this.mainAudio.removeEventListener('timeupdate', this._onMainTimeUpdate);
      if (this._onMainPause) this.mainAudio.removeEventListener('pause', this._onMainPause);
    }
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function' && this._onVisibilityChange) {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
    }
    if (this.keepaliveAudio) {
      try {
        this.keepaliveAudio.pause?.();
        this.keepaliveAudio.removeAttribute?.('src');
        this.keepaliveAudio.load?.();
      } catch {
        /* ignore */
      }
    }
    if (this.keepaliveUrl) {
      try {
        URL.revokeObjectURL(this.keepaliveUrl);
      } catch {
        /* ignore */
      }
      this.keepaliveUrl = null;
    }
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      const ms = navigator.mediaSession;
      for (const action of [
        'play',
        'pause',
        'stop',
        'previoustrack',
        'nexttrack',
        'seekbackward',
        'seekforward',
        'seekto',
      ]) {
        try {
          ms.setActionHandler(action, null);
        } catch {
          /* ignore */
        }
      }
    }
    this._releaseWakeLock?.().catch?.(() => {});
  }
}
