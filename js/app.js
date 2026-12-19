// Main UI controller for EPUB Čtečka & ZONOS3-Mini WebGPU (GitHub Pages & iOS PWA ready).

import { processChunkWav } from './audio-norm.js';
import { cleanupStaleOpfsExports, exportChapterAsMp3, exportChaptersAsZip } from './chapter-export.js';
import { parseEpubBuffer } from './epub.js';
import { applyI18nToDom, DEFAULT_UI_LOCALE, getUiLocale, setUiLocale, t } from './i18n.js';
import { AudiobookPlayer } from './ios-player.js';
import {
  AUDIO_CACHE_DEFAULT_MB,
  audioCacheMbToBytes,
  clampAudioCacheMaxMb,
  clearAllAudioCache,
  clearAppShellCaches,
  clearModelDiskCache,
  countChapterCachedChunks,
  deleteBookRecord,
  deleteDictionaryEntry,
  deleteUserProfile,
  extractCachedAudio,
  getAudioCacheStats,
  getBookRecord,
  getCachedChunkAudio,
  getSetting,
  inspectModelDiskCache,
  invalidateModelDiskCacheMemo,
  listBookCachedChaptersByProfile,
  listBookSummaries,
  loadDictionaryWithPresets,
  loadProfilesWithPresets,
  pruneAudioCache,
  replaceDictionaryEntries,
  resetPresetsToDefaults,
  saveBookRecord,
  saveDictionaryEntries,
  saveDictionaryEntry,
  saveUserProfile,
  setSetting,
  syncDictionaryEntriesFromRemote,
  updateBookProgress,
} from './storage.js';
import {
  buildChapterChunks,
  inferRegexCaseSensitive,
  mergeDictionaryWithRemote,
  normalizeTextForTts,
  parseImportedDictionaryJson,
  serializeDictionaryForExport,
  SUPPORTED_UI_LANGUAGES,
  validateSafeRegexPattern,
  verifyChapterChunkWordIntegrity,
} from './text-norm.js';
import {
  computeProfileSignature,
  decodeFloat32NpyBase64,
  DEFAULT_HF_WEB_MODELS_URL,
  evaluateCloningCapabilities,
  ZonosBrowserEngine,
} from './zonos-engine.js';

const $ = (sel) => document.querySelector(sel);
const APP_VERSION = '1.23';
const SHELL_RELOAD_ASSETS = [
  './index.html',
  './styles.css',
  './manual_cz.md',
  './manual_en.md',
  './manifest.webmanifest',
  './sw.js',
  './presets/profiles.json',
  './presets/dictionary.json',
  './js/app.js',
  './js/i18n.js',
  './js/storage.js',
  './js/epub.js',
  './js/text-norm.js',
  './js/audio-norm.js',
  './js/chapter-export.js',
  './js/opfs-writer-worker.js',
  './js/zonos-engine.js',
  './js/ios-player.js',
  './vendor/lamejs.js',
  './web-engine/engine.js',
  './web-engine/worker.js',
  './web-engine/codec-worker.js',
];

const STEERING_CONTROL_GROUPS = [
  {
    id: 'voice',
    detailsId: 'pf-steering-voice',
    gridId: 'pf-controls-voice',
    countId: 'pf-steering-voice-count',
    defaultOpen: true,
    titleKey: 'profiles.steeringGroupVoiceTitle',
    descKey: 'profiles.steeringGroupVoiceDesc',
    controls: [
      { id: 'pitch.pitch', space: 'raw', min: -3.0, max: 3.0, step: 0.05 },
      { id: 'pitch.pitch_range', space: 'raw', min: -3.0, max: 3.0, step: 0.05 },
      { id: 'identity.age', space: 'raw', min: -3.0, max: 3.0, step: 0.05 },
      { id: 'identity.gender', space: 'raw', min: -3.0, max: 3.0, step: 0.05 },
      { id: 'texture.deep', space: 'raw', min: 0.0, max: 6.0, step: 0.05 },
      { id: 'texture.husky', space: 'raw', min: 0.0, max: 6.0, step: 0.05 },
      { id: 'texture.soft', space: 'raw', min: 0.0, max: 6.0, step: 0.05 },
      { id: 'texture.authoritative', space: 'raw', min: 0.0, max: 6.0, step: 0.05 },
      { id: 'texture.shrill', space: 'raw', min: 0.0, max: 6.0, step: 0.05 },
      { id: 'texture.raspy', space: 'raw', min: 0.0, max: 6.0, step: 0.05 },
      { id: 'room.clean', space: 'raw', min: -4.0, max: 6.0, step: 0.05 },
    ],
  },
  {
    id: 'delivery',
    detailsId: 'pf-steering-delivery',
    gridId: 'pf-controls-delivery',
    countId: 'pf-steering-delivery-count',
    defaultOpen: true,
    titleKey: 'profiles.steeringGroupDeliveryTitle',
    descKey: 'profiles.steeringGroupDeliveryDesc',
    controls: [
      { id: 'expressive.expressive', space: 'attnres_source', min: -16.0, max: 16.0, step: 0.05 },
      { id: 'delivery.tempo', space: 'attnres_source', min: -3.0, max: 3.0, step: 0.05 },
      { id: 'delivery.conversational', space: 'attnres_source', min: -5.0, max: 5.0, step: 0.05 },
      { id: 'disfluency.disfluent', space: 'attnres_source', min: -8.0, max: 20.0, step: 0.05 },
      { id: 'mood.clarity', space: 'attnres_source', min: -2.0, max: 2.0, step: 0.05 },
      { id: 'mood.articulation', space: 'attnres_source', min: -2.0, max: 2.0, step: 0.05 },
      { id: 'delivery.loud', space: 'attnres_source', min: -3.0, max: 4.0, step: 0.05 },
      { id: 'delivery.whisper', space: 'attnres_source', min: -3.0, max: 4.0, step: 0.05 },
      { id: 'delivery.pitch', space: 'attnres_source', min: -2.0, max: 2.0, step: 0.05 },
      { id: 'emphasis_nv_nodur.emphasis', space: 'attnres_source', min: 0.0, max: 6.0, step: 0.05 },
      { id: 'mood.valence', space: 'attnres_source', min: -6.0, max: 6.0, step: 0.05 },
      { id: 'mood.arousal', space: 'attnres_source', min: -6.0, max: 6.0, step: 0.05 },
      { id: 'mood.dominance', space: 'attnres_source', min: -2.0, max: 2.0, step: 0.05 },
      { id: 'mood.tempo', space: 'attnres_source', min: -2.0, max: 2.0, step: 0.05 },
      { id: 'mood.loudness', space: 'attnres_source', min: -2.0, max: 2.0, step: 0.05 },
    ],
  },
  {
    id: 'emotions',
    detailsId: 'pf-steering-emotions',
    gridId: 'pf-controls-emotions',
    countId: 'pf-steering-emotions-count',
    defaultOpen: false,
    titleKey: 'profiles.steeringGroupEmotionsTitle',
    descKey: 'profiles.steeringGroupEmotionsDesc',
    controls: [
      { id: 'emotions.cute', space: 'attnres_source', min: 0.0, max: 3.0, step: 0.05 },
      { id: 'emotions.serene', space: 'attnres_source', min: 0.0, max: 8.0, step: 0.05 },
      { id: 'emotions.happy', space: 'attnres_source', min: 0.0, max: 6.0, step: 0.05 },
      { id: 'emotions.sad', space: 'attnres_source', min: 0.0, max: 8.0, step: 0.05 },
      { id: 'emotions.angry', space: 'attnres_source', min: 0.0, max: 6.0, step: 0.05 },
      { id: 'emotions.surprised', space: 'attnres_source', min: 0.0, max: 3.0, step: 0.05 },
      { id: 'emotions.fearful', space: 'attnres_source', min: 0.0, max: 3.0, step: 0.05 },
      { id: 'emotions.scared', space: 'attnres_source', min: 0.0, max: 14.0, step: 0.05 },
      { id: 'emotions.disgusted', space: 'attnres_source', min: 0.0, max: 3.0, step: 0.05 },
      { id: 'emotions.confused', space: 'attnres_source', min: 0.0, max: 4.0, step: 0.05 },
    ],
  },
];

const CURATED_STEERING_CONTROLS = STEERING_CONTROL_GROUPS.flatMap((g) => g.controls);

const BUILTIN_FALLBACK_SPEAKERS = [
  { id: 'default_43a38d87b562b77a', label: 'BritishFemale' },
  { id: 'default_3765f0d1140c05c0', label: 'Rupert en British M 1' },
  { id: 'default_c5e098c322aae901', label: 'Sakura en anime F 1' },
  { id: 'default_de4d191ca7574982', label: 'Savannah en American F 1' },
  { id: 'default_b78b28baf5c31a1d', label: 'Imogen en British F 1' },
  { id: 'default_853b30a7338f306e', label: 'AmericanFemale' },
  { id: 'default_7fe076568a17f68e', label: 'AmericanMale' },
  { id: 'default_3c00e421e684f949', label: 'Thaddeus en announcervoice M 1' },
  { id: 'default_34370fd91e3484ef', label: 'Wyatt en American M 1' },
  { id: 'default_2c5123a959875341', label: 'Cillian en Irish M 1' },
  { id: 'default_c95cf57259ed7313', label: 'Jett en energetic M 1' },
  { id: 'default_40a3ba1017bfb68a', label: 'Morgana en witch F 1' },
  { id: 'default_940eaff39a929da0', label: 'Willow en asrm F 1' },
  { id: 'default_517319c805b927e9', label: 'Gaspard fr M 1' },
  { id: 'default_09d206a5b067ae71', label: 'Liesel de F 1' },
  { id: 'default_ec650ef042ed1f14', label: 'Wolfgang de M 1' },
  { id: 'default_792987ff6236e50d', label: 'Ginevra it F 1' },
  { id: 'default_ccb71e6596453e72', label: 'Lorenzo it M 1' },
  { id: 'default_87250baa043e5bba', label: 'Rodrigo es M 1' },
  { id: 'default_43e790fc116fd62a', label: 'Ximena es F 1' },
  { id: 'default_e11f53895cad62fa', label: 'Leonor pt F 1' },
  { id: 'default_4562e98e005b69cc', label: 'Thiago pt M 1' },
  { id: 'default_f76cf78a50cf8496', label: 'Ananya hi F 1' },
  { id: 'default_849a62ace1f85759', label: 'Arjun hi M 1' },
  { id: 'default_aa6e36b246dc01f9', label: 'Minjun ko M 1' },
  { id: 'default_b7a257a5b1478493', label: 'Seoyeon ko F 1' },
  { id: 'default_d8a9b688b64e638d', label: 'Haoran zh energetic M 1' },
  { id: 'default_eaee7325255d4783', label: 'Meilin zh energetic F 1' },
  { id: 'default_26fb443b7759bce0', label: 'Chaitanya te M 1' },
  { id: 'default_c3bb44b62cf13a5c', label: 'Sravya te F 1' },
];

const SPEAKER_HINTS_CS = {
  AmericanFemale: 'Americká angličtina · ženský',
  AmericanMale: 'Americká angličtina · mužský',
  BritishFemale: 'Britská angličtina · sametový ženský alt',
  'Cillian en Irish M 1': 'Irská angličtina · mužský',
  'Imogen en British F 1': 'Britská angličtina · ženský',
  'Jett en energetic M 1': 'Angličtina · energický mužský',
  'Morgana en witch F 1': 'Angličtina · temnější pohádkový ženský',
  'Rupert en British M 1': 'Britská angličtina · hluboký herecký baryton',
  'Sakura en anime F 1': 'Angličtina · dívčí anime hlas',
  'Savannah en American F 1': 'Americká angličtina · svěží ženský',
  'Thaddeus en announcervoice M 1': 'Angličtina · hluboký moderátorský mužský',
  'Willow en asrm F 1': 'Angličtina · tichý ASMR ženský',
  'Wyatt en American M 1': 'Americká angličtina · velmi hluboký mužský',
  'Gaspard fr M 1': 'Francouzština · hlubší mužský',
  'Liesel de F 1': 'Němčina · čistý ženský',
  'Wolfgang de M 1': 'Němčina · vyvážený mužský',
  'Ananya hi F 1': 'Hindština · ženský',
  'Arjun hi M 1': 'Hindština · mužský',
  'Ginevra it F 1': 'Italština · výrazný ženský',
  'Lorenzo it M 1': 'Italština · mužský',
  'Minjun ko M 1': 'Korejština · mužský',
  'Seoyeon ko F 1': 'Korejština · mladý ženský',
  'Haoran zh energetic M 1': 'Čínština · energický mužský',
  'Meilin zh energetic F 1': 'Čínština · energický ženský',
  'Leonor pt F 1': 'Portugalština · ženský',
  'Thiago pt M 1': 'Portugalština · mužský',
  'Rodrigo es M 1': 'Španělština · mužský',
  'Ximena es F 1': 'Španělština · nižší ženský',
  'Chaitanya te M 1': 'Telugština · mužský',
  'Sravya te F 1': 'Telugština · ženský',
};

function formatSpeakerOptionLabel(sp) {
  const raw = sp.label || sp.id;
  if (getUiLocale() === 'cs') {
    const hint = SPEAKER_HINTS_CS[raw];
    return hint ? `${raw} — ${hint}` : raw;
  }
  return raw;
}

const DEMO_BOOK = {
  id: 'demo-stanice-liberty',
  title: 'Stanice Liberty (Ukázka)',
  author: 'Ukázková kapitola pro test čtečky',
  language: 'cs',
  coverDataUrl: null,
  totalWords: 162,
  chapters: [
    {
      index: 0,
      href: 'demo-ch1.xhtml',
      title: 'Kapitola 1 – Lagrangeův bod 4',
      wordCount: 109,
      blocks: [
        { type: 'heading', tag: 'h1', text: 'STANICE LIBERTY' },
        {
          type: 'p',
          tag: 'p',
          text: 'Dne 15. března 2026 v 6:14 palubního času zakotvil raketoplán u dokovacího prstence v Lagrangeově bodě 4 na oběžné dráze Země.',
        },
        {
          type: 'p',
          tag: 'p',
          text: 'Eric vstoupil do soukromé konferenční místnosti o něco dřív, nadmíru zvědavý na důvod schůzky, na niž byl povolán. Ani admirálka neznala nic víc než místo setkání a rozkaz, aby tam byl včas.',
        },
        {
          type: 'p',
          tag: 'p',
          text: 'Po několika minutách k němu přistoupil neznámý muž. „Kapitáne,“ oslovil ho a posadil se naproti němu, „děkuji, že jste mě přijal tak narychlo.“',
        },
        {
          type: 'p',
          tag: 'p',
          text: '„Měl jsem snad na vybranou, pane?“ opáčil Eric klidně. „Říkejte mi Gordon, kapitáne,“ usmál se cizinec. „Tak tedy Gordone, předpokládám, že bychom mohli přejít rovnou k záležitosti, která nás sem svedla.“',
        },
      ],
    },
    {
      index: 1,
      href: 'demo-ch2.xhtml',
      title: 'Kapitola 2 – Hluboký vesmír',
      wordCount: 53,
      blocks: [
        { type: 'heading', tag: 'h2', text: 'HLUBOKÝ VESMÍR' },
        {
          type: 'p',
          tag: 'p',
          text: 'Za pancéřovým průzorem stanice se pomalu otáčela modrobílá polokoule Země ve vzdálenosti 384 400 kilometrů. Všechny palubní systémy hlásily 100 % připravenost k odletu.',
        },
        {
          type: 'p',
          tag: 'p',
          text: 'Kliknutím na libovolný odstavec v knize můžete okamžitě zahájit předčítání od vybraného místa, nebo si celou kapitolu přednačíst do mezipaměti pro poslech se zamknutou obrazovkou na iOS.',
        },
      ],
    },
  ],
};

const DEMO_BOOK_EN = {
  id: 'demo-liberty-station',
  title: 'Liberty Station (Sample)',
  author: 'Sample chapter for testing the reader',
  language: 'en',
  coverDataUrl: null,
  totalWords: 123,
  chapters: [
    {
      index: 0,
      href: 'demo-ch1.xhtml',
      title: 'Chapter 1 – Lagrange Point 4',
      wordCount: 75,
      blocks: [
        { type: 'heading', tag: 'h1', text: 'LIBERTY STATION' },
        {
          type: 'p',
          tag: 'p',
          text: 'On March 15, 2026 at 6:14 AM ship time, the shuttle docked at the transfer ring in Lagrange Point 4 in Earth orbit.',
        },
        {
          type: 'p',
          tag: 'p',
          text: 'Eric entered the private briefing room a few minutes early, eager to learn the purpose of the meeting to which he had been summoned.',
        },
        {
          type: 'p',
          tag: 'p',
          text: 'After a moment, a stranger stepped inside and took a seat across the table. “Captain,” he said, “thank you for seeing me on such short notice.”',
        },
      ],
    },
    {
      index: 1,
      href: 'demo-ch2.xhtml',
      title: 'Chapter 2 – Deep Space',
      wordCount: 48,
      blocks: [
        { type: 'heading', tag: 'h2', text: 'DEEP SPACE' },
        {
          type: 'p',
          tag: 'p',
          text: 'Beyond the armored viewport, the blue-and-white crescent of Earth turned slowly at a distance of 384,400 kilometers. All onboard systems reported 100% readiness.',
        },
        {
          type: 'p',
          tag: 'p',
          text: 'Tap any paragraph in a book to start reading immediately from that spot, or prebuffer the entire chapter for uninterrupted iOS locked-screen playback.',
        },
      ],
    },
  ],
};

function getDemoBook(lang = getUiLocale()) {
  return lang === 'en' ? DEMO_BOOK_EN : DEMO_BOOK;
}

function isDemoBookId(bookId) {
  return String(bookId || '').startsWith('demo-');
}

const state = {
  themes: ['sepia', 'light', 'dark'],
  themeIndex: 0,
  fontSizePx: 19,
  profiles: [],
  activeProfileId: null,
  editingProfileId: null,
  dictionary: [],
  book: null,
  chapterIndex: 0,
  chunks: [],
  blockToChunk: new Map(),
  headingBlockIndex: null,
  activeChunkIndex: 0,
  exporting: false,
  precomputing: false,
  cloningCaps: {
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
  },
};

const zonos = new ZonosBrowserEngine();
let player = null;
let lastShownWarningKey = '';
let samplePreviewBlobUrl = null;
let editingProfileDraft = null;
let activeExportAbortCtrl = null;
let activeExportBookId = null;
let activeExportUrls = [];
let activeExportCleanups = [];
let activeExportCleanupTimer = null;
// Stream all cached chapters into a single uncompressed ZIP on iOS so the user only picks
// a destination folder once. Before large iOS ZIP exports we unload WebGPU LLM weights from RAM
// (keeping disk cache intact), giving enough WebContent headroom for ~450 MB per ZIP volume.
const IOS_MP3_ZIP_MAX_BYTES = 450 * 1024 * 1024;
let precomputeSeq = 0;
let precomputeAbortCtrl = null;
let chapterNavSeq = 0;
let bookOpenSeq = 0;
let chapterRenderSeq = 0;
let pendingChapterNavAutoPlay = false;
let profileMutationBusy = false;
const MAX_REF_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_PROFILE_JSON_BYTES = 40 * 1024 * 1024;

function abortActiveChapterExport() {
  activeExportAbortCtrl?.abort();
}

async function releaseActiveExport() {
  if (activeExportCleanupTimer !== null) {
    if (typeof clearTimeout === 'function') {
      clearTimeout(activeExportCleanupTimer);
    }
    activeExportCleanupTimer = null;
  }
  while (activeExportUrls.length) {
    const url = activeExportUrls.pop();
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  }
  while (activeExportCleanups.length) {
    const cleanupFn = activeExportCleanups.pop();
    if (typeof cleanupFn === 'function') {
      await cleanupFn().catch(() => {});
    }
  }
}

async function releaseExportEntries(entries) {
  for (const entry of entries) {
    if (typeof entry?.cleanup !== 'function') continue;
    const pos = activeExportCleanups.indexOf(entry.cleanup);
    if (pos >= 0) activeExportCleanups.splice(pos, 1);
    try {
      await entry.cleanup();
    } catch {
      /* ignore */
    }
  }
}

function scheduleActiveExportRelease() {
  if (activeExportCleanupTimer !== null) {
    if (typeof clearTimeout === 'function') {
      clearTimeout(activeExportCleanupTimer);
    }
    activeExportCleanupTimer = null;
  }
  if (typeof setTimeout !== 'function') return;
  activeExportCleanupTimer = setTimeout(() => {
    releaseActiveExport();
  }, 15 * 60_000);
  activeExportCleanupTimer?.unref?.();
}

function syncLibraryExportButtonsIdle() {
  document.querySelectorAll('#library-list .btn-export-cached-mp3').forEach((el) => {
    el.disabled = false;
    el.textContent = t('library.exportMp3Btn');
  });
}

function cancelPendingPrecompute() {
  precomputeSeq += 1;
  precomputeAbortCtrl?.abort();
  precomputeAbortCtrl = null;
  state.precomputing = false;
}

const DEFAULT_PROFILE_PARAMS = {
  conditioning_mode: 'auto',
  use_textnorm: true,
  use_custom_dict: true,
  speaking_rate: null,
  loudness: null,
  fmax: null,
  temperature: 0.75,
  top_p: 0.69,
  topk: 80,
  min_p: 0.0,
  repetition_penalty: 2.4,
  repetition_window: 96,
  speaker_cfg_scale: 1.0,
  seed: null,
  laci: true,
  min_chunk_words: 48,
  max_chunk_chars: 680,
  sentence_pause_ms: 250,
  paragraph_pause_ms: 650,
  chapter_pause_ms: 1400,
  normalize_chunk_loudness: true,
  target_lufs: -18.0,
  voice_cleanup_enabled: false,
  highpass_hz: 85,
  limiter_ceiling_db: -1.5,
};

function clampProfileNumber(rawVal, fallback, { min = null, max = null, integer = false } = {}) {
  if (rawVal === null || rawVal === undefined || String(rawVal).trim() === '') return fallback;
  let num = Number(rawVal);
  if (!Number.isFinite(num)) return fallback;
  if (integer) num = Math.round(num);
  if (min !== null) num = Math.max(min, num);
  if (max !== null) num = Math.min(max, num);
  return num;
}

function sanitizeOptionalProfileNumber(rawVal, { min = null, max = null, integer = false } = {}) {
  if (rawVal === null || rawVal === undefined || String(rawVal).trim() === '') return null;
  let num = Number(rawVal);
  if (!Number.isFinite(num)) return null;
  if (integer) num = Math.round(num);
  if (min !== null) num = Math.max(min, num);
  if (max !== null) num = Math.min(max, num);
  return num;
}

function sanitizeReferenceCodes(rawCodes) {
  if (!Array.isArray(rawCodes) || !rawCodes.length || rawCodes.length > 900) return null;
  const firstRow = rawCodes[0];
  if (!Array.isArray(firstRow) || firstRow.length !== 10) return null;
  const cols = firstRow.length;
  const clean = [];
  for (const row of rawCodes) {
    if (!Array.isArray(row) || row.length !== cols) return null;
    const cleanRow = [];
    for (const val of row) {
      if (typeof val !== 'number' || !Number.isInteger(val) || val < 0 || val > 4095) return null;
      cleanRow.push(val);
    }
    clean.push(cleanRow);
  }
  return clean;
}

function sanitizeImportedProfile(rawItem) {
  const item = { ...rawItem };
  const laci = item.laci === undefined ? DEFAULT_PROFILE_PARAMS.laci : Boolean(item.laci);
  item.laci = laci;
  item.conditioning_mode =
    item.conditioning_mode === 'embedding' || item.conditioning_mode === 'reference'
      ? item.conditioning_mode
      : 'auto';
  item.speaker_mode = item.speaker_mode === 'clone' ? 'clone' : 'builtin';
  item.use_textnorm = item.use_textnorm !== false;
  item.use_custom_dict = item.use_custom_dict !== false;
  item.normalize_chunk_loudness = item.normalize_chunk_loudness !== false;
  item.voice_cleanup_enabled = Boolean(item.voice_cleanup_enabled);
  item.seed = sanitizeOptionalProfileNumber(item.seed, { min: 0, max: 4294967295, integer: true });
  item.speaking_rate = sanitizeOptionalProfileNumber(item.speaking_rate, { min: 4.0, max: 45.0 });
  item.loudness = sanitizeOptionalProfileNumber(item.loudness, { min: -60.0, max: 0.0 });
  item.fmax = sanitizeOptionalProfileNumber(item.fmax, { min: 4000.0, max: 22050.0 });
  if ('reference_audio_base64' in item) {
    const maxRefB64Len = Math.ceil((MAX_REF_AUDIO_BYTES * 4) / 3) + 128;
    if (
      typeof item.reference_audio_base64 !== 'string' ||
      item.reference_audio_base64.length > maxRefB64Len
    ) {
      delete item.reference_audio_base64;
    }
  }
  if ('speaker_reference_codes' in item) {
    const cleanCodes = sanitizeReferenceCodes(item.speaker_reference_codes);
    if (cleanCodes) {
      item.speaker_reference_codes = cleanCodes;
      item.speaker_reference_frames = cleanCodes.length;
    } else {
      delete item.speaker_reference_codes;
      delete item.speaker_reference_frames;
    }
  }
  item.temperature = clampProfileNumber(item.temperature, DEFAULT_PROFILE_PARAMS.temperature, { min: 0, max: 2 });
  item.top_p = clampProfileNumber(item.top_p, DEFAULT_PROFILE_PARAMS.top_p, { min: 0, max: 1 });
  item.topk = clampProfileNumber(item.topk, DEFAULT_PROFILE_PARAMS.topk, { min: 0, max: 500, integer: true });
  item.min_p = clampProfileNumber(item.min_p, DEFAULT_PROFILE_PARAMS.min_p, { min: 0, max: 1 });
  item.repetition_penalty = clampProfileNumber(item.repetition_penalty, DEFAULT_PROFILE_PARAMS.repetition_penalty, {
    min: 1.0,
    max: 5.0,
  });
  item.repetition_window = clampProfileNumber(item.repetition_window, DEFAULT_PROFILE_PARAMS.repetition_window, {
    min: 1,
    max: 512,
    integer: true,
  });
  item.speaker_cfg_scale = laci
    ? 1.0
    : clampProfileNumber(item.speaker_cfg_scale, DEFAULT_PROFILE_PARAMS.speaker_cfg_scale, { min: 0.0, max: 5.0 });
  item.min_chunk_words = clampProfileNumber(item.min_chunk_words, DEFAULT_PROFILE_PARAMS.min_chunk_words, {
    min: 0,
    max: 200,
    integer: true,
  });
  item.max_chunk_chars = clampProfileNumber(item.max_chunk_chars, DEFAULT_PROFILE_PARAMS.max_chunk_chars, {
    min: 80,
    max: 1800,
    integer: true,
  });
  item.sentence_pause_ms = clampProfileNumber(item.sentence_pause_ms, DEFAULT_PROFILE_PARAMS.sentence_pause_ms, {
    min: 0,
    max: 3000,
    integer: true,
  });
  item.paragraph_pause_ms = clampProfileNumber(item.paragraph_pause_ms, DEFAULT_PROFILE_PARAMS.paragraph_pause_ms, {
    min: 0,
    max: 5000,
    integer: true,
  });
  item.chapter_pause_ms = clampProfileNumber(item.chapter_pause_ms, DEFAULT_PROFILE_PARAMS.chapter_pause_ms, {
    min: 0,
    max: 8000,
    integer: true,
  });
  item.target_lufs = clampProfileNumber(item.target_lufs, DEFAULT_PROFILE_PARAMS.target_lufs, { min: -28, max: -12 });
  item.highpass_hz = clampProfileNumber(item.highpass_hz, DEFAULT_PROFILE_PARAMS.highpass_hz, {
    min: 40,
    max: 200,
    integer: true,
  });
  item.limiter_ceiling_db = clampProfileNumber(
    item.limiter_ceiling_db,
    DEFAULT_PROFILE_PARAMS.limiter_ceiling_db,
    { min: -6.0, max: -0.5 }
  );
  if (item.controls && typeof item.controls === 'object' && !Array.isArray(item.controls)) {
    const cleanControls = {};
    for (const [k, v] of Object.entries(item.controls)) {
      const nv = Number(v);
      if (Number.isFinite(nv) && Math.abs(nv) > 1e-6) {
        cleanControls[k] = nv;
      }
    }
    item.controls = cleanControls;
  } else {
    item.controls = {};
  }
  return item;
}

// ------------------------------------------------------------------ Helpers
function toast(message, kind = 'info') {
  const wrap = $('#toast-container');
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.textContent = message;
  wrap.appendChild(el);
  setTimeout(() => {
    el.classList.add('fade-out');
    setTimeout(() => el.remove(), 260);
  }, 4200);
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(0)} MB`;
}

function isIOSLike() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

let jsonExportInProgress = false;

async function exportJsonFile(jsonText, filename) {
  if (jsonExportInProgress) return 'cancelled';
  jsonExportInProgress = true;
  try {
    if (
      isIOSLike() &&
      typeof navigator?.share === 'function' &&
      typeof navigator?.canShare === 'function' &&
      typeof File === 'function'
    ) {
      let shareFile = null;
      for (const mime of ['application/json', 'text/plain']) {
        try {
          const candidate = new File([jsonText], filename, { type: mime });
          if (navigator.canShare({ files: [candidate] })) {
            shareFile = candidate;
            break;
          }
        } catch {
          /* try next mime */
        }
      }
      if (shareFile) {
        try {
          // Omit `title`/`text`: iOS Share Sheet ("Save to Files") otherwise writes
          // an extra junk `text.txt` file containing the title string.
          await navigator.share({ files: [shareFile] });
          return 'shared';
        } catch (shareErr) {
          if (shareErr?.name === 'AbortError') {
            return 'cancelled';
          }
          // Fall through to anchor download only on non-abort share failures.
        }
      }
    }

    const blob = new Blob([jsonText], {
      type: isIOSLike() ? 'application/octet-stream' : 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    return 'downloaded';
  } finally {
    jsonExportInProgress = false;
  }
}

async function confirmAction({ title = '', message = '', confirmLabel = '', danger = true } = {}) {
  const dlg = $('#dialog-confirm');
  if (dlg && dlg.dataset?.confirmDialog === 'true' && typeof dlg.showModal === 'function') {
    if (dlg.open) return false;
    const titleEl = $('#confirm-dialog-title');
    const msgEl = $('#confirm-dialog-message');
    const okBtn = $('#btn-confirm-ok');
    const cancelBtn = $('#btn-confirm-cancel');
    const closeBtn = $('#btn-close-dialog-confirm');
    if (titleEl) titleEl.textContent = title || t('confirm.defaultTitle');
    if (msgEl) msgEl.textContent = message;
    if (okBtn) {
      okBtn.textContent = confirmLabel || t('confirm.okBtn');
      okBtn.classList.toggle('danger', Boolean(danger));
      okBtn.classList.toggle('primary', !danger);
    }
    if (cancelBtn) cancelBtn.textContent = t('confirm.cancelBtn');
    return new Promise((resolve) => {
      let settled = false;
      const cleanup = () => {
        dlg.removeEventListener('close', onClose);
        dlg.removeEventListener('click', onBackdropClick);
        okBtn?.removeEventListener('click', onOk);
        cancelBtn?.removeEventListener('click', onCancel);
        closeBtn?.removeEventListener('click', onCancel);
      };
      const settle = (confirmed) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(confirmed);
      };
      const onClose = () => {
        settle(dlg.returnValue === 'confirm');
      };
      const onOk = () => {
        // Resolve synchronously inside the click gesture so iOS WebKit preserves
        // user activation for immediate navigator.share() calls after confirmAction().
        dlg.returnValue = 'confirm';
        if (dlg.open) dlg.close('confirm');
        settle(true);
      };
      const onCancel = () => {
        dlg.returnValue = 'cancel';
        if (dlg.open) dlg.close('cancel');
        settle(false);
      };
      const onBackdropClick = (e) => {
        if (e.target === dlg) onCancel();
      };
      dlg.returnValue = '';
      dlg.addEventListener('close', onClose);
      dlg.addEventListener('click', onBackdropClick);
      okBtn?.addEventListener('click', onOk);
      cancelBtn?.addEventListener('click', onCancel);
      closeBtn?.addEventListener('click', onCancel);
      try {
        dlg.showModal();
      } catch {
        cleanup();
        if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
          settle(Boolean(window.confirm(message || title)));
        } else if (typeof confirm === 'function') {
          settle(Boolean(confirm(message || title)));
        } else {
          settle(false);
        }
      }
    });
  }
  if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
    return Boolean(window.confirm(message || title));
  }
  if (typeof confirm === 'function') {
    return Boolean(confirm(message || title));
  }
  return true;
}

function updateRemotePrivacyBanner() {
  const banner = $('#remote-privacy-banner');
  if (!banner) return;
  const rawUrl = ($('#input-remote-url')?.value || zonos.remoteUrl || '').trim();
  let isMixedHttp = false;
  if (typeof location !== 'undefined' && location.protocol === 'https:' && rawUrl) {
    try {
      const parsed = new URL(rawUrl, location.href);
      const host = String(parsed.hostname || '').toLowerCase();
      const isLocalhost = host === '127.0.0.1' || host === 'localhost' || host === '[::1]' || host === '::1';
      if (parsed.protocol === 'http:' && !isLocalhost) {
        isMixedHttp = true;
      }
    } catch {
      /* ignore incomplete URL while editing */
    }
  }
  banner.className = isMixedHttp ? 'info-banner warn' : 'info-banner';
  banner.textContent = isMixedHttp
    ? `${t('model.remotePrivacyNotice')} ${t('model.remoteMixedContentWarn')}`
    : t('model.remotePrivacyNotice');
}

function getActiveProfile() {
  return state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0] || null;
}

function getEditingProfile() {
  return state.profiles.find((p) => p.id === state.editingProfileId) || getActiveProfile();
}

function getFormEditingProfile() {
  if (editingProfileDraft && editingProfileDraft.id === state.editingProfileId) {
    return editingProfileDraft;
  }
  return getEditingProfile();
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

async function hashArrayBufferHex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// ------------------------------------------------------------------ Service Worker Registration
let pendingAppUpdateReload = false;
let pendingRemoteAppVersion = null;
let notifiedUpdateVersion = null;
let appUpdateReloading = false;
let swUpdatePollTimer = null;
const SW_AUTO_UPDATE_GUARD_KEY = 'epub_reader_auto_updated_to';
const SW_AUTO_UPDATE_GUARD_MS = 120_000;

function parseAppVersionFromSwSource(source) {
  const m = String(source || '').match(/const\s+APP_VERSION\s*=\s*'([^']+)'/);
  return m ? m[1].trim() : null;
}

function wasRecentlyAutoUpdatedTo(version) {
  if (!version || typeof sessionStorage === 'undefined') return false;
  try {
    const raw = sessionStorage.getItem(SW_AUTO_UPDATE_GUARD_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    return data?.version === version && Date.now() - Number(data?.at || 0) < SW_AUTO_UPDATE_GUARD_MS;
  } catch {
    return false;
  }
}

function markAutoUpdatedTo(version) {
  if (!version || typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(SW_AUTO_UPDATE_GUARD_KEY, JSON.stringify({ version, at: Date.now() }));
  } catch {
    /* ignore */
  }
}

function clearAutoUpdateGuardIfCurrent() {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(SW_AUTO_UPDATE_GUARD_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data?.version === APP_VERSION) {
      sessionStorage.removeItem(SW_AUTO_UPDATE_GUARD_KEY);
    }
  } catch {
    /* ignore */
  }
}

function canSafelyAutoReloadApp() {
  return (
    !player?.playing &&
    !player?.prebufferingChapter &&
    !state.exporting &&
    !state.precomputing &&
    !Boolean(document.querySelector('dialog[open]'))
  );
}

async function performHardAppReload() {
  if (player?.playing) {
    player.pause();
  }

  await clearAppShellCaches();

  if ('serviceWorker' in navigator && typeof navigator.serviceWorker.getRegistrations === 'function') {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.allSettled(regs.map((r) => r.unregister()));
    } catch {
      /* ignore */
    }
  }

  if (typeof fetch === 'function') {
    await Promise.allSettled(
      SHELL_RELOAD_ASSETS.map((asset) => fetch(asset, { cache: 'reload' }).catch(() => {}))
    );
  }

  const baseHref = location.href || `${location.origin}${location.pathname || '/'}`;
  if (typeof location.replace === 'function') {
    const nextUrl = new URL(baseHref);
    if (nextUrl.searchParams && typeof nextUrl.searchParams.set === 'function') {
      nextUrl.searchParams.set('_v', String(Date.now()));
      location.replace(nextUrl.toString());
    } else {
      const sep = baseHref.includes('?') ? '&' : '?';
      location.replace(`${baseHref}${sep}_v=${Date.now()}`);
    }
  } else {
    location.reload();
  }
}

function tryApplyPendingAppUpdate() {
  if (!pendingAppUpdateReload || appUpdateReloading) return false;
  if (!canSafelyAutoReloadApp()) return false;
  appUpdateReloading = true;
  if (pendingRemoteAppVersion) {
    markAutoUpdatedTo(pendingRemoteAppVersion);
    performHardAppReload().catch(() => {
      appUpdateReloading = false;
      location.reload();
    });
    return true;
  }
  location.reload();
  return true;
}

async function checkForRemoteVersionUpdate(reg = null) {
  if (typeof fetch !== 'function') return { ok: false, foundUpdate: false };
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer =
    ctrl && typeof setTimeout === 'function' ? setTimeout(() => ctrl.abort(), 5000) : null;
  try {
    const fetchOpts = { cache: 'no-store' };
    if (ctrl) fetchOpts.signal = ctrl.signal;
    const res = await fetch(`./sw.js?_chk=${Date.now()}`, fetchOpts);
    if (!res?.ok) return { ok: false, foundUpdate: false };
    const remoteVersion = parseAppVersionFromSwSource(await res.text());
    if (remoteVersion && remoteVersion !== APP_VERSION && !wasRecentlyAutoUpdatedTo(remoteVersion)) {
      pendingRemoteAppVersion = remoteVersion;
      pendingAppUpdateReload = true;
      reg?.update?.().catch(() => {});
      if (!tryApplyPendingAppUpdate() && notifiedUpdateVersion !== remoteVersion) {
        notifiedUpdateVersion = remoteVersion;
        toast(t('sw.newVersion'), 'info');
      }
      return { ok: true, foundUpdate: true, remoteVersion };
    }
    return { ok: true, foundUpdate: false, remoteVersion };
  } catch {
    return { ok: false, foundUpdate: false };
  } finally {
    if (timer !== null && typeof clearTimeout === 'function') {
      clearTimeout(timer);
    }
  }
}

async function registerServiceWorker() {
  clearAutoUpdateGuardIfCurrent();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    try {
      let hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController) {
          hadController = true;
          return;
        }
        if (appUpdateReloading) return;
        pendingAppUpdateReload = true;
        if (!tryApplyPendingAppUpdate() && !notifiedUpdateVersion) {
          notifiedUpdateVersion = pendingRemoteAppVersion || 'sw';
          toast(t('sw.newVersion'), 'info');
        }
      });

      const activateWaiting = (worker) => {
        if (worker && navigator.serviceWorker.controller) {
          try {
            worker.postMessage({ type: 'SKIP_WAITING' });
          } catch {
            /* ignore */
          }
        }
      };

      const attachInstallingWatcher = (worker) => {
        if (worker && typeof worker.addEventListener === 'function') {
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed') {
              activateWaiting(worker);
            }
          });
        }
      };

      const reg = await navigator.serviceWorker.register('./sw.js', {
        scope: './',
        updateViaCache: 'none',
      });

      if (reg.waiting) {
        activateWaiting(reg.waiting);
      }
      if (reg.installing) {
        attachInstallingWatcher(reg.installing);
      }
      if (typeof reg.addEventListener === 'function') {
        reg.addEventListener('updatefound', () => {
          attachInstallingWatcher(reg.installing);
        });
      }

      let lastUpdateCheckAt = 0;
      const SW_UPDATE_THROTTLE_MS = 30_000;
      const SW_UPDATE_POLL_MS = 30 * 60 * 1000;
      const checkForUpdate = (force = false) => {
        const now = Date.now();
        if (!force && now - lastUpdateCheckAt < SW_UPDATE_THROTTLE_MS) return;
        lastUpdateCheckAt = now;
        const swPromise = reg.update().then(() => true, () => false);
        const probePromise = checkForRemoteVersionUpdate(reg).then((r) => Boolean(r?.ok), () => false);
        Promise.all([swPromise, probePromise]).then(([swOk, probeOk]) => {
          if (!swOk && !probeOk) {
            lastUpdateCheckAt = 0;
          }
        });
      };

      checkForUpdate(true);
      if (typeof setInterval === 'function') {
        if (swUpdatePollTimer !== null && typeof clearInterval === 'function') {
          clearInterval(swUpdatePollTimer);
        }
        swUpdatePollTimer = setInterval(() => {
          if (document.visibilityState === 'visible') {
            checkForUpdate();
          }
        }, SW_UPDATE_POLL_MS);
        swUpdatePollTimer?.unref?.();
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && !tryApplyPendingAppUpdate()) {
          checkForUpdate();
        }
      });
      window.addEventListener('pageshow', (e) => {
        if (e.persisted && !tryApplyPendingAppUpdate()) {
          checkForUpdate(true);
        }
      });
      window.addEventListener('focus', () => {
        if (!tryApplyPendingAppUpdate()) {
          checkForUpdate();
        }
      });
      window.addEventListener('online', () => {
        checkForUpdate(true);
      });
    } catch (err) {
      console.warn('Registrace Service Workeru přeskočena:', err);
    }
  }
}

async function forceReloadLatestAppVersion() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const probe = await fetch(`./index.html?_ptr=${Date.now()}`, {
      cache: 'reload',
      signal: ctrl.signal,
    });
    if (!probe.ok) {
      throw new Error(`HTTP ${probe.status}`);
    }
  } finally {
    clearTimeout(timer);
  }

  await performHardAppReload();
}

function setupPullToRefresh() {
  const indicator = $('#ptr-indicator');
  const iconEl = $('#ptr-icon');
  const labelEl = $('#ptr-label');
  if (!indicator || !iconEl || !labelEl) return;

  const DEADZONE = 10;
  const THRESHOLD = 68;
  const MAX_PULL = 110;

  let tracking = false;
  let pulling = false;
  let refreshing = false;
  let startX = 0;
  let startY = 0;
  let pullPx = 0;

  const isAtTop = () =>
    window.scrollY <= 0 &&
    (document.documentElement?.scrollTop || 0) <= 0 &&
    (document.body?.scrollTop || 0) <= 0;

  const canStartPull = (target) => {
    if (refreshing) return false;
    if (!isAtTop()) return false;
    if (document.querySelector('dialog[open]')) return false;
    if ($('#toc-drawer')?.classList.contains('open')) return false;
    if (target?.closest?.('input, textarea, select')) return false;
    return true;
  };

  const resetIndicator = () => {
    indicator.classList.add('is-settling');
    indicator.classList.remove('is-visible', 'is-ready', 'is-refreshing');
    indicator.style.setProperty('--ptr-offset', '0px');
    indicator.setAttribute('aria-hidden', 'true');
    iconEl.textContent = '↓';
    labelEl.textContent = t('ptr.pull');
  };

  window.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 1 && canStartPull(e.target)) {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        tracking = true;
        pulling = false;
        pullPx = 0;
      } else {
        tracking = false;
      }
    },
    { passive: true }
  );

  window.addEventListener(
    'touchmove',
    (e) => {
      if (!tracking) return;
      if (e.touches.length !== 1) {
        tracking = false;
        if (pulling) {
          pulling = false;
          resetIndicator();
        }
        return;
      }

      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      if (!pulling) {
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) {
          tracking = false;
          return;
        }
        if (dy > DEADZONE && isAtTop()) {
          pulling = true;
          indicator.classList.remove('is-settling');
        } else {
          return;
        }
      }

      e.preventDefault();
      pullPx = Math.min(MAX_PULL, Math.max(0, (dy - DEADZONE) * 0.55));
      indicator.style.setProperty('--ptr-offset', `${Math.round(pullPx + 18)}px`);
      indicator.classList.toggle('is-visible', pullPx > 4);
      const ready = pullPx >= THRESHOLD;
      indicator.classList.toggle('is-ready', ready);
      indicator.setAttribute('aria-hidden', 'false');
      iconEl.textContent = '↓';
      labelEl.textContent = ready ? t('ptr.release') : t('ptr.pull');
    },
    { passive: false }
  );

  const finishTouch = async (e) => {
    if (!tracking) return;
    tracking = false;
    if (!pulling) return;
    pulling = false;

    if (e.type === 'touchend' && pullPx >= THRESHOLD) {
      refreshing = true;
      indicator.classList.add('is-settling', 'is-refreshing');
      indicator.classList.remove('is-ready');
      indicator.setAttribute('aria-hidden', 'false');
      iconEl.textContent = '↻';
      labelEl.textContent = t('ptr.refreshing');
      try {
        await forceReloadLatestAppVersion();
      } catch (err) {
        console.warn('Aktualizace verze selhala:', err);
        refreshing = false;
        resetIndicator();
        toast(t('ptr.offlineError'), 'error');
      }
    } else {
      resetIndicator();
    }
  };

  window.addEventListener('touchend', finishTouch, { passive: true });
  window.addEventListener('touchcancel', finishTouch, { passive: true });
}

// ------------------------------------------------------------------ Theme & Typography
function applyTheme(themeName) {
  document.documentElement.dataset.theme = themeName;
  const idx = state.themes.indexOf(themeName);
  if (idx >= 0) state.themeIndex = idx;
  setSetting('theme', themeName).catch(() => {});
}

function applyFontSize(px) {
  state.fontSizePx = Math.max(15, Math.min(28, px));
  document.documentElement.style.setProperty('--reader-font-size', `${state.fontSizePx}px`);
  setSetting('fontSizePx', state.fontSizePx).catch(() => {});
}

// ------------------------------------------------------------------ Model & Disk Cache UI
function formatLimitReason(gpuOk, diskOk, caps, minGpuMB = 2048) {
  if (gpuOk === false && caps.gpuLimitBytes !== null) {
    const curMB = Math.round(caps.gpuLimitBytes / (1024 * 1024));
    return t('model.limitGpu', { curMB, minGpuMB });
  }
  if (diskOk === false && caps.freeQuotaBytes !== null) {
    return t('model.limitDisk', { bytes: formatBytes(caps.freeQuotaBytes) });
  }
  return t('model.limitGeneric');
}

function applyCloningCapabilitiesToUi(caps, prof = null) {
  state.cloningCaps = caps;
  zonos.setCloningCapabilities(caps);

  const hasPrecomputedEmb = Boolean(prof?.speaker_embedding_base64);
  const hasPrecomputedRef =
    Array.isArray(prof?.speaker_reference_codes) && prof.speaker_reference_codes.length > 0;
  const hasPrecomputed = hasPrecomputedEmb || hasPrecomputedRef;
  const hasRawAudio = Boolean(prof?.reference_audio_base64);

  const canClone = Boolean(caps.allowEmbedding || caps.allowReference || hasPrecomputed);
  const embEnabled = Boolean(caps.allowEmbedding || hasPrecomputedEmb);
  const refEnabled = Boolean(caps.allowReference || hasPrecomputedRef);
  const embReason = formatLimitReason(caps.gpuAllowsEmbedding, caps.diskAllowsEmbedding, caps, 256);
  const refReason = formatLimitReason(caps.gpuAllowsReference, caps.diskAllowsReference, caps, 4096);

  const cloneOpt = $('#pf-speaker-mode')?.querySelector('option[value="clone"]');
  if (cloneOpt) {
    cloneOpt.disabled = !canClone;
    cloneOpt.textContent = canClone
      ? hasPrecomputed && !caps.allowEmbedding && !caps.allowReference
        ? t('profiles.speakerModeClonePrecomputed')
        : t('profiles.speakerModeClone')
      : t('profiles.speakerModeCloneDisabled', { reason: embReason });
  }

  const embOpt = $('#pf-cond-mode')?.querySelector('option[value="embedding"]');
  if (embOpt) {
    embOpt.disabled = !embEnabled;
    embOpt.textContent = embEnabled
      ? t('profiles.condModeEmb')
      : t('profiles.condModeEmbDisabled', { reason: embReason });
  }

  const refOpt = $('#pf-cond-mode')?.querySelector('option[value="reference"]');
  if (refOpt) {
    refOpt.disabled = !refEnabled;
    refOpt.textContent = refEnabled
      ? t('profiles.condModeRef')
      : t('profiles.condModeRefDisabled', { reason: refReason });
  }

  const refUpload = $('#pf-ref-upload');
  if (refUpload) {
    refUpload.disabled = !(caps.allowEmbedding || caps.allowReference);
  }

  const btnPreEmb = $('#btn-precompute-embedding');
  if (btnPreEmb) {
    btnPreEmb.disabled = !(hasRawAudio && caps.allowEmbedding);
  }
  const btnPreRef = $('#btn-precompute-reference');
  if (btnPreRef) {
    btnPreRef.disabled = !(hasRawAudio && caps.allowReference && zonos.mode === 'webgpu');
  }
  const btnClearPre = $('#btn-clear-precomputed');
  if (btnClearPre) {
    btnClearPre.hidden = !hasPrecomputed;
  }
}

async function refreshModelModalStats({ forceRefresh = false } = {}) {
  const probeBox = $('#webgpu-probe-box');
  const cacheBox = $('#cache-status-box');

  const [gpu, cache] = await Promise.all([
    zonos.probeWebGpuSupport(),
    inspectModelDiskCache({ forceRefresh }),
  ]);
  const caps = evaluateCloningCapabilities(cache, zonos.mode, gpu);
  applyCloningCapabilitiesToUi(caps, getFormEditingProfile());

  if (gpu.supported) {
    const bufMB = gpu.maxBufferMB || gpu.maxStorageBufferMB;
    const gpuNote =
      bufMB <= 1024
        ? t('model.gpuNoteSmall')
        : caps.gpuFreeBytes !== null
          ? t('model.gpuNoteHeadroom', { bytes: formatBytes(caps.gpuFreeBytes) })
          : '';
    probeBox.className = 'info-banner ok';
    probeBox.textContent = t('model.gpuReady', {
      desc: gpu.description || gpu.vendor || 'GPU',
      bufMB,
      note: gpuNote,
    });
  } else {
    probeBox.className = 'info-banner warn';
    probeBox.textContent = t('model.gpuUnsupported', { reason: gpu.reason });
  }

  const persistLabel = cache.persisted ? t('model.persistActive') : t('model.persistStandard');
  const quotaLabel = cache.quotaBytes
    ? t('model.quotaFree', { bytes: formatBytes(cache.quotaBytes - (cache.usageBytes || 0)) })
    : '';
  const cloneLabel =
    zonos.mode === 'remote'
      ? t('model.cloneFull')
      : caps.allowReference
        ? t('model.cloneBoth')
        : caps.allowEmbedding
          ? caps.isolatedEmbedding
            ? t('model.cloneIsolated')
            : t('model.cloneEmbOnly')
          : t('model.clonePrecomputedOnly', {
              reason: formatLimitReason(caps.gpuAllowsEmbedding, caps.diskAllowsEmbedding, caps, 256),
            });

  if (cache.hasCachedShards) {
    cacheBox.className = 'info-banner ok';
    cacheBox.textContent = t('model.cachePresent', {
      bytes: formatBytes(cache.cachedBytes),
      count: cache.shardCount,
      persist: persistLabel,
      quota: quotaLabel,
      clone: cloneLabel,
    });
  } else {
    cacheBox.className = 'info-banner';
    cacheBox.textContent = t('model.cacheMissing', {
      persist: persistLabel,
      quota: quotaLabel,
      clone: cloneLabel,
    });
  }

  updateModelHeaderBadge(cache.hasCachedShards);
}

function updateModelHeaderBadge(hasCached = false) {
  const pill = $('#model-status-pill');
  const st = zonos.getStatus();
  if (st.ready) {
    pill.className = 'status-pill ready';
    pill.textContent = st.mode === 'remote' ? t('model.pillReadyRemote') : t('model.pillReadyWebgpu');
  } else if (st.loading) {
    pill.className = 'status-pill loading';
    pill.textContent = t('model.pillLoading');
  } else if (hasCached) {
    pill.className = 'status-pill cached';
    pill.textContent = t('model.pillCached');
  } else {
    pill.className = 'status-pill idle';
    pill.textContent = t('model.pillIdle');
  }
}

// ------------------------------------------------------------------ Book Rendering & Chunk Mapping
async function openParsedBook(
  bookObj,
  { saveToDb = false, epubBuffer = null, initialChapter = 0, initialChunk = 0, addedAt = null } = {}
) {
  const openSeq = ++bookOpenSeq;
  abortActiveChapterExport();
  chapterNavSeq += 1;
  pendingChapterNavAutoPlay = false;
  if (player?.playing) player.pause();
  player?.cancelPrebuffer?.();

  state.book = bookObj;
  state.chapterIndex = Math.max(0, Math.min(initialChapter, bookObj.chapters.length - 1));
  state.activeChunkIndex = Math.max(0, initialChunk);

  let shouldPersistLastBookId = !saveToDb;
  if (saveToDb && epubBuffer) {
    const bookRecordPayload = {
      id: bookObj.id,
      title: bookObj.title,
      author: bookObj.author,
      language: bookObj.language,
      coverDataUrl: bookObj.coverDataUrl,
      chapterCount: bookObj.chapters.length,
      totalWords: bookObj.totalWords,
      currentChapter: state.chapterIndex,
      currentChunk: state.activeChunkIndex,
      epubBytes: epubBuffer,
      ...(addedAt ? { addedAt } : {}),
    };
    try {
      await saveBookRecord(bookRecordPayload);
      if (openSeq !== bookOpenSeq) return;
      shouldPersistLastBookId = true;
    } catch (err) {
      if (openSeq !== bookOpenSeq) return;
      let savedAfterPrune = false;
      if (err?.name === 'QuotaExceededError') {
        const limitBytes = player?.audioCacheMaxBytes || audioCacheMbToBytes(AUDIO_CACHE_DEFAULT_MB);
        await pruneAudioCache({
          maxBytes: Math.floor(limitBytes / 2),
          targetFreeBytes: Math.max((epubBuffer?.byteLength || 0) * 2, 16 * 1024 * 1024),
          protectBookId: bookObj.id,
        }).catch(() => {});
        if (openSeq !== bookOpenSeq) return;
        try {
          await saveBookRecord(bookRecordPayload);
          if (openSeq !== bookOpenSeq) return;
          savedAfterPrune = true;
          shouldPersistLastBookId = true;
        } catch (retryErr) {
          err = retryErr;
        }
      }
      if (openSeq !== bookOpenSeq) return;
      if (!savedAfterPrune) {
        console.warn('Uložení knihy do IndexedDB selhalo:', err);
        toast(t('epub.saveWarning', { msg: err?.message || String(err) }), 'error');
      }
    }
  }
  if (openSeq !== bookOpenSeq) return;
  if (shouldPersistLastBookId) {
    await setSetting('lastBookId', bookObj.id).catch(() => {});
    if (openSeq !== bookOpenSeq) return;
  }

  $('#book-header-title').textContent = bookObj.title;
  $('#empty-reader-state').hidden = true;
  $('#reader-article').hidden = false;
  $('#player-bar').hidden = false;

  renderToc();
  await renderActiveChapter({ startChunkIndex: state.activeChunkIndex });
}

function renderToc() {
  const book = state.book;
  if (!book) return;
  $('#toc-book-title').textContent = book.title;
  $('#toc-book-author').textContent = t('toc.authorMeta', {
    author: book.author || t('book.unknownAuthor'),
    count: book.chapters.length,
  });
  const coverImg = $('#toc-book-cover');
  if (book.coverDataUrl) {
    coverImg.src = book.coverDataUrl;
    coverImg.hidden = false;
  } else {
    coverImg.removeAttribute('src');
    coverImg.hidden = true;
  }

  const list = $('#toc-chapter-list');
  list.innerHTML = '';
  book.chapters.forEach((ch, idx) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `toc-item ${idx === state.chapterIndex ? 'active' : ''}`;
    btn.innerHTML = `<span class="toc-num">${idx + 1}.</span><span class="toc-title"></span><span class="toc-words"></span>`;
    btn.querySelector('.toc-title').textContent = ch.title;
    btn.querySelector('.toc-words').textContent = t('toc.wordCount', { count: ch.wordCount });
    btn.addEventListener('click', async () => {
      $('#toc-drawer').classList.remove('open');
      try {
        await navigateToChapter(idx);
      } catch (err) {
        console.error(err);
        toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
      }
    });
    li.appendChild(btn);
    list.appendChild(li);
  });
}

function getActiveChunkFirstBlockIndex() {
  const currentChunk = state.chunks[state.activeChunkIndex];
  const firstBlock = currentChunk?.blockIndices?.[0];
  return Number.isInteger(firstBlock) ? firstBlock : null;
}

async function applyDictionaryChange() {
  if (!state.book) return;
  await renderActiveChapter({
    startChunkIndex: state.activeChunkIndex,
    preserveBlockIndex: getActiveChunkFirstBlockIndex(),
  });
}

function resolveChunkIndexForBlock(chunks, startChunkIndex = 0, preserveBlockIndex = null) {
  if (!Array.isArray(chunks) || !chunks.length) return 0;
  let resolved = startChunkIndex;
  if (preserveBlockIndex !== null) {
    const blockToChunk = new Map();
    chunks.forEach((ck) => {
      for (const bIdx of ck.blockIndices || []) {
        if (!blockToChunk.has(bIdx)) blockToChunk.set(bIdx, ck.index);
      }
    });
    if (blockToChunk.has(preserveBlockIndex)) {
      resolved = blockToChunk.get(preserveBlockIndex);
    } else {
      for (let b = preserveBlockIndex - 1; b >= 0; b--) {
        if (blockToChunk.has(b)) {
          resolved = blockToChunk.get(b);
          break;
        }
      }
    }
  }
  return Math.max(0, Math.min(resolved, chunks.length - 1));
}

async function renderActiveChapter({
  startChunkIndex = 0,
  preserveBlockIndex = null,
  startAtLastChunk = false,
} = {}) {
  const book = state.book;
  if (!book) return;
  const renderSeq = ++chapterRenderSeq;
  const chapter = book.chapters[state.chapterIndex];
  const profile = getActiveProfile();

  state.chunks = buildChapterChunks(chapter.blocks, profile, state.dictionary, book.language);
  if (typeof verifyChapterChunkWordIntegrity === 'function') {
    const integrity = verifyChapterChunkWordIntegrity(chapter.blocks, state.chunks);
    if (!integrity.ok) {
      console.warn('Chapter chunk word-count mismatch detected:', integrity);
      toast(
        t('reader.wordIntegrityWarn', {
          sent: integrity.chunkRawWords,
          selected: integrity.selectedWords,
        }),
        'error'
      );
    }
  }

  // Map each blockIndex -> first chunkIndex containing it, and collect per-block split segments
  const blockToChunk = new Map();
  const segmentsByBlock = new Map();
  state.chunks.forEach((ck) => {
    for (const bIdx of ck.blockIndices || []) {
      if (!blockToChunk.has(bIdx)) blockToChunk.set(bIdx, ck.index);
    }
    for (const seg of ck.blockSegments || []) {
      if (!segmentsByBlock.has(seg.blockIndex)) {
        segmentsByBlock.set(seg.blockIndex, []);
      }
      segmentsByBlock.get(seg.blockIndex).push({
        chunkIndex: ck.index,
        start: seg.start,
        end: seg.end,
      });
    }
  });
  state.blockToChunk = blockToChunk;
  state.headingBlockIndex = null;

  state.activeChunkIndex = startAtLastChunk
    ? Math.max(0, state.chunks.length - 1)
    : resolveChunkIndexForBlock(state.chunks, startChunkIndex, preserveBlockIndex);

  $('#chapter-kicker').textContent = t('reader.kicker', {
    current: state.chapterIndex + 1,
    total: book.chapters.length,
  });
  $('#chapter-heading').textContent = chapter.title;
  $('#chapter-meta').textContent = t('reader.meta', {
    words: chapter.wordCount,
    chunks: state.chunks.length,
  });

  const container = $('#chapter-blocks');
  container.innerHTML = '';

  chapter.blocks.forEach((block, bIdx) => {
    // Avoid duplicating exact chapter title if the first block is identical to chapter.title
    if (bIdx === 0 && block.type === 'heading' && block.text.trim() === chapter.title.trim()) {
      state.headingBlockIndex = 0;
      return;
    }
    const el = document.createElement(block.type === 'heading' ? 'h3' : block.type === 'quote' ? 'blockquote' : 'p');
    el.className = `reader-block reader-${block.type}`;
    el.dataset.blockIndex = String(bIdx);
    el.title = t('reader.blockTitle');

    const rawSegs = segmentsByBlock.get(bIdx);
    const blockText = String(block.text || '');
    let validSplitSegs = false;
    if (Array.isArray(rawSegs) && rawSegs.length >= 2) {
      validSplitSegs = true;
      let prevEnd = 0;
      for (const s of rawSegs) {
        if (
          !Number.isInteger(s.start) ||
          !Number.isInteger(s.end) ||
          s.start < prevEnd ||
          s.end <= s.start ||
          s.end > blockText.length
        ) {
          validSplitSegs = false;
          break;
        }
        prevEnd = s.end;
      }
    }

    if (validSplitSegs) {
      el.dataset.splitBlock = 'true';
      let cursor = 0;
      for (const s of rawSegs) {
        if (s.start > cursor) {
          el.appendChild(document.createTextNode(blockText.slice(cursor, s.start)));
        }
        const span = document.createElement('span');
        span.className = 'reader-chunk-seg';
        span.dataset.chunkIndex = String(s.chunkIndex);
        span.textContent = blockText.slice(s.start, s.end);
        el.appendChild(span);
        cursor = s.end;
      }
      if (cursor < blockText.length) {
        el.appendChild(document.createTextNode(blockText.slice(cursor)));
      }
    } else {
      el.textContent = block.text;
    }

    container.appendChild(el);
  });

  $('#btn-prev-chapter').disabled = state.chapterIndex <= 0;
  $('#btn-next-chapter').disabled = state.chapterIndex >= book.chapters.length - 1;

  // Update TOC highlight
  document.querySelectorAll('.toc-item').forEach((btn, idx) => {
    btn.classList.toggle('active', idx === state.chapterIndex);
  });

  player.setContext({
    book,
    chapterIndex: state.chapterIndex,
    chunks: state.chunks,
    chunkIndex: state.activeChunkIndex,
    profile,
  });

  highlightChunkBlocks(state.activeChunkIndex, { scroll: false });
  updatePlayerChunkUI();
  await refreshChapterCacheBadge();

  if (renderSeq !== chapterRenderSeq || state.book?.id !== book.id) {
    return;
  }

  if (!isDemoBookId(book.id)) {
    updateBookProgress(book.id, state.chapterIndex, state.activeChunkIndex).catch(() => {});
  }
}

async function navigateToChapter(
  targetChapterIndex,
  { autoPlay = null, startAtLastChunk = false } = {}
) {
  if (!state.book || !state.book.chapters?.length) return;
  const clamped = Math.max(0, Math.min(targetChapterIndex, state.book.chapters.length - 1));
  abortActiveChapterExport();
  const shouldPlay =
    autoPlay !== null ? Boolean(autoPlay) : Boolean(player?.playing || pendingChapterNavAutoPlay);
  const seq = ++chapterNavSeq;
  pendingChapterNavAutoPlay = shouldPlay;
  if (autoPlay === null && player?.playing) {
    player.pause();
  }
  state.chapterIndex = clamped;
  await renderActiveChapter({ startChunkIndex: 0, startAtLastChunk });
  if (seq !== chapterNavSeq || !state.book) return;
  pendingChapterNavAutoPlay = false;
  if (shouldPlay) {
    if (state.chunks.length > 0) {
      await player.play(state.activeChunkIndex);
    } else if (player?.playing) {
      player.pause();
    }
  }
}

function highlightChunkBlocks(chunkIndex, { scroll = true } = {}) {
  state.activeChunkIndex = chunkIndex;
  const chunk = state.chunks[chunkIndex];
  const activeSet = new Set(chunk?.blockIndices || []);
  let firstActiveEl = null;
  let firstActiveSegEl = null;

  const headingEl = $('#chapter-heading');
  const headingActive = state.headingBlockIndex !== null && activeSet.has(state.headingBlockIndex);
  headingEl?.classList?.toggle?.('is-speaking', headingActive);

  document.querySelectorAll('.reader-block').forEach((el) => {
    const bIdx = Number(el.dataset.blockIndex);
    const isActive = activeSet.has(bIdx);
    if (el.dataset?.splitBlock === 'true') {
      el.classList.toggle('is-speaking', false);
      el.classList.toggle('has-speaking-seg', isActive);
    } else {
      el.classList.toggle('is-speaking', isActive);
      el.classList.toggle('has-speaking-seg', false);
      if (isActive && !firstActiveEl) firstActiveEl = el;
    }
  });

  document.querySelectorAll('.reader-chunk-seg').forEach((segEl) => {
    const isSegActive = Number(segEl.dataset.chunkIndex) === chunkIndex;
    segEl.classList.toggle('is-speaking', isSegActive);
    if (isSegActive && !firstActiveSegEl) firstActiveSegEl = segEl;
  });

  const firstBlockIdx = chunk?.blockIndices?.[0];
  let scrollTarget = null;
  if (firstActiveSegEl) {
    const segParentBlockIdx = Number(firstActiveSegEl.closest?.('.reader-block')?.dataset?.blockIndex);
    if (!firstActiveEl || segParentBlockIdx === firstBlockIdx) {
      scrollTarget = firstActiveSegEl;
    } else {
      scrollTarget = firstActiveEl;
    }
  } else if (firstActiveEl) {
    scrollTarget = firstActiveEl;
  } else if (headingActive) {
    scrollTarget = headingEl;
  }

  if (scroll && scrollTarget && typeof scrollTarget.getBoundingClientRect === 'function') {
    const rect = scrollTarget.getBoundingClientRect();
    const viewH = window.innerHeight || document.documentElement.clientHeight;
    if (rect.top < 90 || rect.bottom > viewH - 130) {
      scrollTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
  updatePlayerChunkUI();
}

function updatePlayerChunkUI() {
  const total = state.chunks.length;
  const cur = total ? state.activeChunkIndex + 1 : 0;
  const chNum = state.book ? `${state.chapterIndex + 1}/${state.book.chapters.length}` : '–';
  $('#player-chunk-label').textContent = t('player.chunkLabel', {
    chapter: chNum,
    current: cur,
    total,
  });
  $('#btn-play-pause').textContent = player?.playing ? t('player.pause') : t('player.play');
  $('#btn-play-pause').classList.toggle('is-playing', Boolean(player?.playing));
}

let cacheBadgeReqSeq = 0;

async function refreshChapterCacheBadge() {
  const seq = ++cacheBadgeReqSeq;
  const badge = $('#player-cache-badge');
  if (!state.book || !state.chunks.length) {
    badge.textContent = '';
    return;
  }
  const profile = getActiveProfile();
  if (!profile) {
    badge.textContent = '';
    return;
  }
  const sig = computeProfileSignature(profile);
  const cachedCount = await countChapterCachedChunks(
    state.book.id,
    state.chapterIndex,
    state.chunks,
    sig
  );
  if (seq !== cacheBadgeReqSeq) return;
  badge.textContent = t('player.cacheBadge', {
    cached: cachedCount,
    total: state.chunks.length,
  });
  badge.classList.toggle('is-complete', cachedCount === state.chunks.length && state.chunks.length > 0);
}

// ------------------------------------------------------------------ Profiles & Dictionary Modal
function populateLanguageSelect() {
  const sel = $('#pf-language');
  sel.innerHTML = '';
  for (const lang of SUPPORTED_UI_LANGUAGES) {
    const opt = document.createElement('option');
    opt.value = lang.code;
    opt.textContent = lang.label;
    sel.appendChild(opt);
  }
}

function populateSpeakerSelect(selectedId = '') {
  const sel = $('#pf-speaker-id');
  const speakers = zonos.speakers.length ? zonos.speakers : BUILTIN_FALLBACK_SPEAKERS;
  sel.innerHTML = '';
  for (const sp of speakers) {
    const opt = document.createElement('option');
    opt.value = sp.id;
    opt.textContent = formatSpeakerOptionLabel(sp);
    sel.appendChild(opt);
  }
  if (selectedId && Array.from(sel.options).some((o) => o.value === selectedId)) {
    sel.value = selectedId;
  }
}

function renderProfileSelectors() {
  const quick = $('#select-profile-quick');
  quick.innerHTML = '';
  for (const p of state.profiles) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    quick.appendChild(opt);
  }
  if (state.activeProfileId) quick.value = state.activeProfileId;

  const ul = $('#modal-profile-list');
  ul.innerHTML = '';
  for (const p of state.profiles) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `profile-chip ${p.id === state.editingProfileId ? 'active' : ''}`;
    btn.textContent = p.name + (p.id === state.activeProfileId ? ' ✓' : '');
    btn.addEventListener('click', () => {
      cancelPendingPrecompute();
      state.editingProfileId = p.id;
      editingProfileDraft = null;
      renderProfileSelectors();
      loadProfileIntoForm(p);
    });
    li.appendChild(btn);
    ul.appendChild(li);
  }
}

function syncConditioningControlsState() {
  const condMode = $('#pf-cond-mode')?.value || 'auto';
  const disableRaw = condMode === 'reference';
  document.querySelectorAll('#pf-controls-grid input[data-ctrl-space="raw"]').forEach((input) => {
    input.disabled = disableRaw;
    input.closest('.ctrl-field')?.classList.toggle('is-disabled', disableRaw);
  });
}

function updateGroupActiveBadge(group) {
  const gridEl = document.getElementById(group.gridId);
  const badgeEl = document.getElementById(group.countId);
  if (!gridEl || !badgeEl) return 0;
  let activeCount = 0;
  gridEl.querySelectorAll('input[data-ctrl-id]').forEach((inp) => {
    if (Math.abs(Number(inp.value)) > 1e-6) activeCount += 1;
  });
  badgeEl.hidden = activeCount === 0;
  badgeEl.textContent = activeCount > 0 ? t('profiles.steeringActiveCount', { count: activeCount }) : '';
  return activeCount;
}

function renderControlSliders(controlsObj = {}) {
  for (const group of STEERING_CONTROL_GROUPS) {
    const grid = document.getElementById(group.gridId);
    const details = document.getElementById(group.detailsId);
    if (!grid) continue;
    grid.innerHTML = '';

    for (const item of group.controls) {
      const val = Number(controlsObj[item.id] ?? 0);
      const minVal = Math.min(item.min, val);
      const maxVal = Math.max(item.max, val);
      const wrap = document.createElement('div');
      wrap.className = 'ctrl-field';

      const label = document.createElement('label');
      const labelSpan = document.createElement('span');
      labelSpan.className = 'ctrl-label';
      labelSpan.textContent = t(`ctrl.${item.id}`);

      const pill = document.createElement('strong');
      pill.className = `ctrl-val${Math.abs(val) > 1e-6 ? ' is-nonzero' : ''}`;
      pill.textContent = val.toFixed(2);
      label.append(labelSpan, pill);

      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(minVal);
      input.max = String(maxVal);
      input.step = String(item.step);
      input.value = String(val);
      input.dataset.ctrlId = item.id;
      input.dataset.ctrlSpace = item.space;
      input.addEventListener('input', () => {
        const cur = Number(input.value);
        pill.textContent = cur.toFixed(2);
        pill.classList.toggle('is-nonzero', Math.abs(cur) > 1e-6);
        updateGroupActiveBadge(group);
      });

      const subhint = document.createElement('div');
      subhint.className = 'ctrl-subhint';
      const hint = t(`ctrlHint.${item.id}`);
      if (hint && hint !== `ctrlHint.${item.id}`) {
        const hintSpan = document.createElement('span');
        hintSpan.textContent = `${hint} · `;
        subhint.appendChild(hintSpan);
      }
      const codeEl = document.createElement('code');
      codeEl.textContent = item.id;
      subhint.appendChild(codeEl);

      wrap.append(label, input, subhint);
      grid.appendChild(wrap);
    }

    const activeCount = updateGroupActiveBadge(group);
    if (details && !group.defaultOpen) {
      details.open = activeCount > 0;
    }
  }

  syncConditioningControlsState();
}

function readNumberInput(selector, fallback, { min = null, max = null, integer = false } = {}) {
  const el = $(selector);
  const raw = String(el?.value ?? '').trim();
  if (raw === '') return fallback;
  let num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  if (integer) num = Math.round(num);
  if (min !== null) num = Math.max(min, num);
  if (max !== null) num = Math.min(max, num);
  return num;
}

function syncLaciGuardUI() {
  const laciOn = Boolean($('#pf-laci')?.checked);
  const cfgInput = $('#pf-speaker-cfg');
  if (cfgInput) {
    cfgInput.disabled = laciOn;
    if (laciOn) cfgInput.value = '1.0';
  }
  const hint = $('#pf-speaker-cfg-laci-hint');
  if (hint) hint.hidden = !laciOn;
}

function syncVoiceCleanupUI() {
  const cleanupOn = Boolean($('#pf-voice-cleanup')?.checked);
  const fieldsBox = $('#pf-voice-cleanup-fields');
  if (fieldsBox) fieldsBox.hidden = !cleanupOn;
  const hpfInput = $('#pf-highpass-hz');
  if (hpfInput) hpfInput.disabled = !cleanupOn;
  const ceilInput = $('#pf-limiter-ceiling');
  if (ceilInput) ceilInput.disabled = !cleanupOn;
}

function updateProfileRefStatusUi(prof) {
  if (!prof) return;
  const caps = state.cloningCaps;
  applyCloningCapabilitiesToUi(caps, prof);
  const hasPrecomputedEmb = Boolean(prof.speaker_embedding_base64);
  const hasPrecomputedRef =
    Array.isArray(prof.speaker_reference_codes) && prof.speaker_reference_codes.length > 0;
  const canClone = Boolean(
    caps.allowEmbedding || caps.allowReference || hasPrecomputedEmb || hasPrecomputedRef
  );

  const refStatus = $('#pf-ref-status');
  if (!refStatus) return;
  const preParts = [];
  if (hasPrecomputedEmb) {
    preParts.push(t('profiles.preStatusEmb'));
  }
  if (hasPrecomputedRef) {
    preParts.push(
      t('profiles.preStatusRef', { frames: prof.speaker_reference_codes.length })
    );
  }
  if (preParts.length) {
    const srcLabel = prof.reference_audio_filename
      ? t('profiles.preStatusSampleSuffix', { filename: prof.reference_audio_filename })
      : '';
    refStatus.textContent = `${preParts.join(' + ')}${srcLabel}`;
  } else if (!canClone) {
    const reason = formatLimitReason(caps.gpuAllowsEmbedding, caps.diskAllowsEmbedding, caps, 256);
    refStatus.textContent = t('profiles.refStatusForbidden', { reason });
  } else if (prof.reference_audio_base64) {
    refStatus.textContent = t('profiles.refStatusUploadedHint', {
      filename: prof.reference_audio_filename || 'reference.wav',
    });
  } else if (prof.speaker_mode === 'clone') {
    refStatus.textContent = t('profiles.refStatusMissingSample', {
      filename: prof.reference_audio_filename || 'WAV',
    });
  } else {
    refStatus.textContent = t('profiles.refStatusOptional');
  }
}

function loadProfileIntoForm(prof) {
  if (!prof) return;
  const caps = state.cloningCaps;
  const hasPrecomputedEmb = Boolean(prof.speaker_embedding_base64);
  const hasPrecomputedRef =
    Array.isArray(prof.speaker_reference_codes) && prof.speaker_reference_codes.length > 0;
  const canClone = Boolean(
    caps.allowEmbedding || caps.allowReference || hasPrecomputedEmb || hasPrecomputedRef
  );

  $('#pf-name').value = prof.name || '';
  const speakerMode =
    prof.speaker_mode === 'clone' && !canClone ? 'builtin' : (prof.speaker_mode || 'builtin');
  $('#pf-speaker-mode').value = speakerMode;
  populateSpeakerSelect(prof.speaker_id || '');
  let condMode = prof.conditioning_mode || 'auto';
  if (condMode === 'reference' && !caps.allowReference && !hasPrecomputedRef) {
    condMode = caps.allowEmbedding || hasPrecomputedEmb ? 'embedding' : 'auto';
  } else if (condMode === 'embedding' && !caps.allowEmbedding && !hasPrecomputedEmb) {
    condMode = 'auto';
  }
  $('#pf-cond-mode').value = condMode;
  $('#pf-language').value = prof.language || 'cs';
  $('#pf-temperature').value = Number(prof.temperature ?? 0.75);
  $('#pf-top-p').value = Number(prof.top_p ?? 0.69);
  $('#pf-topk').value = Number(prof.topk ?? 80);
  $('#pf-rep-penalty').value = Number(prof.repetition_penalty ?? 2.4);
  $('#pf-speaker-cfg').value = Number(prof.speaker_cfg_scale ?? 1.0);
  $('#pf-laci').checked = Boolean(prof.laci);
  $('#pf-min-words').value = Number(prof.min_chunk_words ?? 48);
  $('#pf-max-chars').value = Number(prof.max_chunk_chars ?? 680);
  $('#pf-pause-sentence').value = Number(prof.sentence_pause_ms ?? 250);
  $('#pf-pause-paragraph').value = Number(prof.paragraph_pause_ms ?? 650);
  $('#pf-pause-chapter').value = Number(prof.chapter_pause_ms ?? 1400);
  $('#pf-target-lufs').value = Number(prof.target_lufs ?? -18.0);
  $('#pf-norm-lufs').checked = prof.normalize_chunk_loudness !== false;
  $('#pf-voice-cleanup').checked = Boolean(prof.voice_cleanup_enabled);
  $('#pf-highpass-hz').value = Number(prof.highpass_hz ?? 85);
  $('#pf-limiter-ceiling').value = Number(prof.limiter_ceiling_db ?? -1.5);
  $('#pf-use-textnorm').checked = prof.use_textnorm !== false;
  $('#pf-use-custom-dict').checked = prof.use_custom_dict !== false;
  $('#pf-test-text').value = prof.test_text || t('profiles.defaultTestText');

  updateProfileRefStatusUi(prof);
  renderControlSliders(prof.controls || {});
  syncLaciGuardUI();
  syncVoiceCleanupUI();
}

function collectProfileFromForm(baseProf) {
  const controls = { ...(baseProf?.controls || {}) };
  document.querySelectorAll('#pf-controls-grid input[data-ctrl-id]').forEach((inp) => {
    const key = inp.dataset.ctrlId;
    const val = Number(inp.value);
    if (Math.abs(val) < 1e-6) delete controls[key];
    else controls[key] = Number(val.toFixed(2));
  });

  const caps = state.cloningCaps;
  const hasPrecomputedEmb = Boolean(baseProf?.speaker_embedding_base64);
  const hasPrecomputedRef =
    Array.isArray(baseProf?.speaker_reference_codes) && baseProf.speaker_reference_codes.length > 0;
  const canClone = Boolean(
    caps.allowEmbedding || caps.allowReference || hasPrecomputedEmb || hasPrecomputedRef
  );
  let speakerMode = $('#pf-speaker-mode').value || 'builtin';
  if (speakerMode === 'clone' && !canClone) speakerMode = 'builtin';

  let condMode = $('#pf-cond-mode').value || 'auto';
  if (condMode === 'reference' && !caps.allowReference && !hasPrecomputedRef) {
    condMode = caps.allowEmbedding || hasPrecomputedEmb ? 'embedding' : 'auto';
  } else if (condMode === 'embedding' && !caps.allowEmbedding && !hasPrecomputedEmb) {
    condMode = 'auto';
  }

  const laci = $('#pf-laci').checked;

  return {
    ...baseProf,
    id: baseProf?.id || `prof-${crypto.randomUUID().slice(0, 8)}`,
    name: $('#pf-name').value.trim() || t('profiles.defaultName'),
    speaker_mode: speakerMode,
    speaker_id: $('#pf-speaker-id').value || null,
    conditioning_mode: condMode,
    language: $('#pf-language').value || 'cs',
    temperature: readNumberInput('#pf-temperature', 0.75, { min: 0, max: 2 }),
    top_p: readNumberInput('#pf-top-p', 0.69, { min: 0, max: 1 }),
    topk: readNumberInput('#pf-topk', 80, { min: 0, max: 500, integer: true }),
    repetition_penalty: readNumberInput('#pf-rep-penalty', 2.4, { min: 1.0, max: 5.0 }),
    speaker_cfg_scale: laci
      ? 1.0
      : readNumberInput('#pf-speaker-cfg', 1.0, { min: 0.0, max: 5.0 }),
    laci,
    min_chunk_words: readNumberInput('#pf-min-words', 48, { min: 0, max: 200, integer: true }),
    max_chunk_chars: readNumberInput('#pf-max-chars', 680, { min: 80, max: 1800, integer: true }),
    sentence_pause_ms: readNumberInput('#pf-pause-sentence', 250, { min: 0, max: 3000, integer: true }),
    paragraph_pause_ms: readNumberInput('#pf-pause-paragraph', 650, { min: 0, max: 5000, integer: true }),
    chapter_pause_ms: readNumberInput('#pf-pause-chapter', 1400, { min: 0, max: 8000, integer: true }),
    target_lufs: readNumberInput('#pf-target-lufs', -18.0, { min: -28, max: -12 }),
    normalize_chunk_loudness: $('#pf-norm-lufs').checked,
    voice_cleanup_enabled: $('#pf-voice-cleanup').checked,
    highpass_hz: readNumberInput('#pf-highpass-hz', 85, { min: 40, max: 200, integer: true }),
    limiter_ceiling_db: readNumberInput('#pf-limiter-ceiling', -1.5, { min: -6.0, max: -0.5 }),
    use_textnorm: $('#pf-use-textnorm').checked,
    use_custom_dict: $('#pf-use-custom-dict').checked,
    test_text: $('#pf-test-text').value,
    controls,
  };
}

function getDictionarySyncUrls(loc = location) {
  const ts = Date.now();
  const localUrl = `./presets/dictionary.json?_chk=${ts}`;
  const host = String(loc?.hostname || '').toLowerCase();
  if (!host.endsWith('.github.io')) {
    return [localUrl];
  }
  const owner = host.slice(0, -'.github.io'.length);
  const segs = String(loc?.pathname || '/')
    .split('/')
    .filter(Boolean);
  const firstSeg = segs[0] && !segs[0].endsWith('.html') ? segs[0] : '';
  const repo = firstSeg || `${owner}.github.io`;
  const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/main/presets/dictionary.json?_chk=${ts}`;
  return [rawUrl, localUrl];
}

function renderDictionaryList() {
  const container = $('#dict-list');
  container.innerHTML = '';
  if (!state.dictionary.length) {
    const emptyMsg = document.createElement('p');
    emptyMsg.className = 'muted small';
    emptyMsg.textContent = t('profiles.dictEmpty');
    container.appendChild(emptyMsg);
    return;
  }
  for (const entry of state.dictionary) {
    const row = document.createElement('div');
    row.className = 'dict-row';
    let rowBusy = false;
    let rowDeleted = false;
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = Boolean(entry.enabled);

    const txt = document.createElement('span');
    txt.className = 'dict-text';
    txt.textContent = `${entry.pattern} → "${entry.replacement}" (${entry.match_type})`;

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn-icon-sm';
    del.textContent = '✕';
    del.title = t('profiles.dictDeleteTitle');

    chk.addEventListener('change', async () => {
      const nextEnabled = chk.checked;
      if (rowBusy || rowDeleted) {
        chk.checked = !nextEnabled;
        return;
      }
      rowBusy = true;
      chk.disabled = true;
      del.disabled = true;
      try {
        entry.enabled = nextEnabled;
        await saveDictionaryEntry(entry);
        await applyDictionaryChange();
      } catch (err) {
        entry.enabled = !nextEnabled;
        chk.checked = !nextEnabled;
        toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
      } finally {
        rowBusy = false;
        if (!rowDeleted) {
          chk.disabled = false;
          del.disabled = false;
        }
      }
    });

    del.addEventListener('click', async () => {
      if (rowBusy || rowDeleted) return;
      rowBusy = true;
      chk.disabled = true;
      del.disabled = true;
      try {
        await deleteDictionaryEntry(entry.id);
        rowDeleted = true;
        state.dictionary = await loadDictionaryWithPresets();
        renderDictionaryList();
        await applyDictionaryChange();
      } catch (err) {
        rowBusy = false;
        chk.disabled = false;
        del.disabled = false;
        toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
      }
    });

    row.append(chk, txt, del);
    container.appendChild(row);
  }
}

function updateAudioCacheLimitPill(mb) {
  const pill = $('#audio-cache-limit-pill');
  if (!pill) return;
  const clamped = clampAudioCacheMaxMb(mb);
  pill.textContent = `(${formatBytes(audioCacheMbToBytes(clamped))})`;
}

async function refreshAudioCacheClearButtonLabel() {
  const btn = $('#btn-clear-audio-cache');
  if (!btn) return;
  try {
    const { totalBytes } = await getAudioCacheStats();
    const limitBytes = player?.audioCacheMaxBytes || audioCacheMbToBytes(AUDIO_CACHE_DEFAULT_MB);
    btn.textContent =
      totalBytes > 0
        ? t('library.clearAudioBtnWithSize', {
            size: formatBytes(totalBytes),
            limit: formatBytes(limitBytes),
          })
        : t('library.clearAudioBtn');
  } catch {
    btn.textContent = t('library.clearAudioBtn');
  }
}

// ------------------------------------------------------------------ Saved Books Library Modal
async function exportBookCachedMp3s(bookSummary, btn) {
  if (!bookSummary?.id) return;
  if (state.exporting) {
    toast(t('library.exportMp3Busy'), 'info');
    return;
  }
  const profile = getActiveProfile();
  if (!profile) return;
  const profileSig = computeProfileSignature(profile);

  state.exporting = true;
  if (btn) btn.disabled = true;
  const exportCtrl = typeof AbortController === 'function' ? new AbortController() : null;
  activeExportAbortCtrl = exportCtrl;
  activeExportBookId = bookSummary.id;
  let exportedCount = 0;
  let totalChapters = 0;
  let activeSharingEntries = [];
  let canBatchShareOnIos = false;

  try {
    const chapters = await listBookCachedChaptersByProfile(bookSummary.id, profileSig);
    totalChapters = chapters.length;
    if (exportCtrl?.signal?.aborted) {
      throw new DOMException(t('player.exportMp3Interrupted'), 'AbortError');
    }
    if (!chapters.length) {
      toast(t('library.exportMp3Empty', { profile: profile.name || '' }), 'info');
      return;
    }

    await releaseActiveExport();

    const bookSlug =
      String(bookSummary.title || 'book')
        .replace(/[^\p{L}\p{N}_-]+/gu, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 64)
        .replace(/_+$/g, '') || 'book';
    const maxChapterNum = chapters.reduce((m, c) => Math.max(m, (c.chapterIndex || 0) + 1), 1);
    const chapterPadWidth = Math.max(2, String(maxChapterNum).length);
    canBatchShareOnIos =
      isIOSLike() &&
      typeof navigator?.share === 'function' &&
      typeof navigator?.canShare === 'function' &&
      typeof File === 'function';

    const shareSingleFileOnIos = async ({
      file,
      filename,
      mimeCandidates,
      needsProactivePrompt,
      dialogTitle,
      dialogMsg,
      confirmLabel,
    }) => {
      let shareFile = null;
      for (const mime of mimeCandidates) {
        try {
          const candidate = new File([file], filename, { type: mime });
          if (navigator.canShare({ files: [candidate] })) {
            shareFile = candidate;
            break;
          }
        } catch {
          /* try next mime */
        }
      }
      if (!shareFile) {
        throw new Error(t('library.exportMp3Failed'));
      }

      let sharedViaOs = false;
      let shareNeedsUserGesture = Boolean(needsProactivePrompt);
      let shareError = null;

      if (!shareNeedsUserGesture) {
        try {
          // Omit `title`/`text` so iOS "Save to Files" does not create an extra `text.txt`.
          await navigator.share({ files: [shareFile] });
          sharedViaOs = true;
        } catch (shareErr) {
          if (shareErr?.name === 'AbortError') {
            return 'cancelled';
          }
          if (shareErr?.name === 'NotAllowedError') {
            shareNeedsUserGesture = true;
          } else {
            shareError = shareErr;
          }
        }
      }

      if (!sharedViaOs && shareNeedsUserGesture) {
        const confirmedShare = await confirmAction({
          title: dialogTitle,
          message: dialogMsg,
          confirmLabel,
          danger: false,
        });
        if (exportCtrl?.signal?.aborted) {
          throw new DOMException(t('player.exportMp3Interrupted'), 'AbortError');
        }
        if (!confirmedShare) {
          return 'cancelled';
        }
        try {
          // Omit `title`/`text` so iOS "Save to Files" does not create an extra `text.txt`.
          await navigator.share({ files: [shareFile] });
          sharedViaOs = true;
        } catch (retryErr) {
          if (retryErr?.name === 'AbortError') {
            return 'cancelled';
          }
          shareError = retryErr;
        }
      }

      if (!sharedViaOs) {
        throw shareError || new Error(t('library.exportMp3Failed'));
      }
      return 'shared';
    };

    let cancelledByUser = false;

    if (canBatchShareOnIos && chapters.length === 1) {
      const ch = chapters[0];
      if (btn) {
        btn.textContent = t('library.exportMp3Progress', { current: 1, total: 1 });
      }
      const { file, cleanup } = await exportChapterAsMp3({
        totalChunks: ch.keys.length,
        getChunkAudio: async (chunkPos) => {
          if (exportCtrl?.signal?.aborted) {
            throw new DOMException(t('player.exportMp3Interrupted'), 'AbortError');
          }
          const rec = await getCachedChunkAudio(ch.keys[chunkPos], { touch: false });
          return extractCachedAudio(rec);
        },
      });
      const isEmptyFile = !file || (typeof file.size === 'number' && file.size === 0);
      if (isEmptyFile) {
        if (typeof cleanup === 'function') {
          await cleanup().catch(() => {});
        }
      } else {
        if (typeof cleanup === 'function') {
          activeExportCleanups.push(cleanup);
        }
        activeSharingEntries = [{ cleanup }];
        if (exportCtrl?.signal?.aborted) {
          throw new DOMException(t('player.exportMp3Interrupted'), 'AbortError');
        }
        const chapterNum = ch.chapterIndex + 1;
        const filename = `${String(chapterNum).padStart(chapterPadWidth, '0')}_${bookSlug}.mp3`;
        const outcome = await shareSingleFileOnIos({
          file,
          filename,
          mimeCandidates: ['audio/mpeg'],
          needsProactivePrompt: false,
          dialogTitle: t('player.exportMp3ShareReadyTitle'),
          dialogMsg: t('player.exportMp3ShareReadyMsg', { filename }),
          confirmLabel: t('player.exportMp3ShareBtn'),
        });
        activeSharingEntries = [];
        if (outcome === 'cancelled') {
          await releaseExportEntries([{ cleanup }]);
          cancelledByUser = true;
        } else {
          exportedCount = 1;
        }
      }
    } else if (canBatchShareOnIos) {
      // Unload WebGPU LLM weights (~1 GB unified RAM) before large iOS ZIP sharing if active,
      // while leaving a freshly opened app (model not yet loaded) or remote mode untouched.
      if (
        zonos?.mode === 'webgpu' &&
        (zonos.ready || zonos.loading) &&
        typeof zonos.disposeWebGpu === 'function'
      ) {
        if (player?.playing) player.pause();
        player?.cancelPrebuffer?.();
        zonos.disposeWebGpu();
        const progressWrap = $('#model-progress-wrap');
        if (progressWrap) progressWrap.hidden = true;
        try {
          const cacheInfo = await inspectModelDiskCache();
          updateModelHeaderBadge(Boolean(cacheInfo?.hasCachedShards));
        } catch {
          updateModelHeaderBadge(false);
        }
        if (typeof setTimeout === 'function') {
          await new Promise((r) => setTimeout(r, 200));
        }
      }

      let cursor = 0;
      let partNumber = 0;

      while (cursor < chapters.length) {
        if (exportCtrl?.signal?.aborted) {
          throw new DOMException(t('player.exportMp3Interrupted'), 'AbortError');
        }
        const sliceStart = cursor;
        const chapterDescriptors = chapters.slice(sliceStart).map((ch) => {
          const chapterNum = ch.chapterIndex + 1;
          return {
            chapterNum,
            filename: `${String(chapterNum).padStart(chapterPadWidth, '0')}_${bookSlug}.mp3`,
            totalChunks: ch.keys.length,
            getChunkAudio: async (chunkPos) => {
              if (exportCtrl?.signal?.aborted) {
                throw new DOMException(t('player.exportMp3Interrupted'), 'AbortError');
              }
              const rec = await getCachedChunkAudio(ch.keys[chunkPos], { touch: false });
              return extractCachedAudio(rec);
            },
          };
        });

        const zipRes = await exportChaptersAsZip({
          chapters: chapterDescriptors,
          onChapterStart: ({ index }) => {
            if (btn) {
              btn.textContent = t('library.exportMp3Progress', {
                current: sliceStart + index + 1,
                total: chapters.length,
              });
            }
          },
          shouldStopAfterChapter: ({ writtenBytes }) => writtenBytes >= IOS_MP3_ZIP_MAX_BYTES,
        });

        cursor = sliceStart + Math.max(1, Number(zipRes?.chaptersProcessed) || chapterDescriptors.length);
        const isEmptyZip =
          !zipRes?.file ||
          !zipRes?.entryCount ||
          (typeof zipRes.file.size === 'number' && zipRes.file.size === 0);
        if (isEmptyZip) {
          if (typeof zipRes?.cleanup === 'function') {
            await zipRes.cleanup().catch(() => {});
          }
          continue;
        }
        if (typeof zipRes.cleanup === 'function') {
          activeExportCleanups.push(zipRes.cleanup);
        }
        activeSharingEntries = [{ cleanup: zipRes.cleanup }];
        if (exportCtrl?.signal?.aborted) {
          throw new DOMException(t('player.exportMp3Interrupted'), 'AbortError');
        }

        const hasMoreChapters = cursor < chapters.length;
        const currentPartNum = partNumber + 1;
        const isMultiPart = currentPartNum > 1 || hasMoreChapters;
        const fromCh = zipRes.firstChapterNum ?? chapters[sliceStart].chapterIndex + 1;
        const toCh = zipRes.lastChapterNum ?? chapters[Math.min(cursor - 1, chapters.length - 1)].chapterIndex + 1;
        const zipFilename = isMultiPart
          ? `${bookSlug}_${String(fromCh).padStart(chapterPadWidth, '0')}-${String(toCh).padStart(chapterPadWidth, '0')}.zip`
          : `${bookSlug}.zip`;
        const doneSoFar = exportedCount + zipRes.entryCount;

        const outcome = await shareSingleFileOnIos({
          file: zipRes.file,
          filename: zipFilename,
          mimeCandidates: ['application/zip', 'application/octet-stream'],
          needsProactivePrompt: currentPartNum > 1,
          dialogTitle: isMultiPart
            ? t('library.exportZipPartReadyTitle', { part: currentPartNum })
            : t('library.exportZipReadyTitle'),
          dialogMsg: isMultiPart
            ? t('library.exportZipPartReadyMsg', {
                filename: zipFilename,
                from: fromCh,
                to: toCh,
                done: doneSoFar,
                total: totalChapters,
              })
            : t('library.exportZipReadyMsg', {
                filename: zipFilename,
                count: zipRes.entryCount,
              }),
          confirmLabel: t('library.exportZipShareBtn'),
        });
        activeSharingEntries = [];

        if (outcome === 'cancelled') {
          await releaseExportEntries([{ cleanup: zipRes.cleanup }]);
          cancelledByUser = true;
          break;
        }

        partNumber = currentPartNum;
        exportedCount += zipRes.entryCount;
        if (hasMoreChapters) {
          await releaseExportEntries([{ cleanup: zipRes.cleanup }]);
        }
      }
    } else {
      for (let idx = 0; idx < chapters.length; idx++) {
        if (exportCtrl?.signal?.aborted) {
          throw new DOMException(t('player.exportMp3Interrupted'), 'AbortError');
        }
        if (btn) {
          btn.textContent = t('library.exportMp3Progress', { current: idx + 1, total: chapters.length });
        }
        const ch = chapters[idx];
        const { file, cleanup } = await exportChapterAsMp3({
          totalChunks: ch.keys.length,
          getChunkAudio: async (chunkPos) => {
            if (exportCtrl?.signal?.aborted) {
              throw new DOMException(t('player.exportMp3Interrupted'), 'AbortError');
            }
            const rec = await getCachedChunkAudio(ch.keys[chunkPos], { touch: false });
            return extractCachedAudio(rec);
          },
        });
        const isEmptyFile = !file || (typeof file.size === 'number' && file.size === 0);
        if (isEmptyFile) {
          if (typeof cleanup === 'function') {
            await cleanup().catch(() => {});
          }
          continue;
        }
        if (typeof cleanup === 'function') {
          activeExportCleanups.push(cleanup);
        }
        if (exportCtrl?.signal?.aborted) {
          throw new DOMException(t('player.exportMp3Interrupted'), 'AbortError');
        }
        const chapterNum = ch.chapterIndex + 1;
        const filename = `${String(chapterNum).padStart(chapterPadWidth, '0')}_${bookSlug}.mp3`;
        const url = URL.createObjectURL(file);
        activeExportUrls.push(url);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        exportedCount += 1;
        if (idx + 1 < chapters.length && typeof setTimeout === 'function') {
          await new Promise((r) => setTimeout(r, 180));
        }
      }
    }

    if (cancelledByUser) {
      if (exportedCount > 0) {
        scheduleActiveExportRelease();
        toast(t('library.exportMp3PartialSuccess', { count: exportedCount, total: totalChapters }), 'info');
      } else {
        await releaseActiveExport();
      }
      return;
    }

    if (exportedCount === 0) {
      toast(t('library.exportMp3Empty', { profile: profile.name || '' }), 'info');
      return;
    }

    scheduleActiveExportRelease();
    toast(t('library.exportMp3Success', { count: exportedCount }), 'ok');
  } catch (err) {
    if (canBatchShareOnIos) {
      const unshared = [...activeSharingEntries];
      activeSharingEntries = [];
      if (exportedCount > 0) {
        await releaseExportEntries(unshared).catch(() => {});
        scheduleActiveExportRelease();
      } else {
        await releaseActiveExport().catch(() => {});
      }
    } else if (exportedCount > 0) {
      // Keep already-dispatched desktop downloads alive until browsers finish writing them.
      scheduleActiveExportRelease();
    } else {
      await releaseActiveExport().catch(() => {});
    }
    if (exportCtrl?.signal?.aborted || err?.name === 'AbortError') {
      toast(t('player.exportMp3Interrupted'), 'error');
    } else {
      toast(err?.message || t('library.exportMp3Failed'), 'error');
    }
  } finally {
    if (activeExportAbortCtrl === exportCtrl) {
      activeExportAbortCtrl = null;
      activeExportBookId = null;
    }
    state.exporting = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = t('library.exportMp3Btn');
    }
    syncLibraryExportButtonsIdle();
  }
}

async function renderLibraryModal() {
  await refreshAudioCacheClearButtonLabel();
  const list = $('#library-list');
  const books = await listBookSummaries();
  list.innerHTML = '';
  if (!books.length) {
    const emptyMsg = document.createElement('p');
    emptyMsg.className = 'muted';
    emptyMsg.textContent = t('library.empty');
    list.appendChild(emptyMsg);
    return;
  }

  for (const b of books) {
    const card = document.createElement('div');
    card.className = 'library-card';
    card.innerHTML = `
      <div class="library-info">
        <strong></strong>
        <span class="muted small"></span>
      </div>
      <div class="library-actions">
        <button type="button" class="btn primary btn-sm btn-open"></button>
        <button type="button" class="btn secondary btn-sm btn-export-cached-mp3"></button>
        <button type="button" class="btn ghost btn-sm btn-del"></button>
      </div>
    `;
    card.querySelector('strong').textContent = b.title;
    card.querySelector('span').textContent = t('library.cardMeta', {
      author: b.author || t('book.unknownAuthor'),
      chapter: (b.currentChapter ?? 0) + 1,
      totalChapters: b.chapterCount,
      words: b.totalWords,
    });
    const openBtn = card.querySelector('.btn-open');
    const exportBtn = card.querySelector('.btn-export-cached-mp3');
    const delBtn = card.querySelector('.btn-del');
    openBtn.textContent = t('library.openBtn');
    exportBtn.textContent = t('library.exportMp3Btn');
    exportBtn.title = t('library.exportMp3Title');
    exportBtn.disabled = Boolean(state.exporting);
    delBtn.textContent = t('library.deleteBtn');

    exportBtn.addEventListener('click', () => exportBookCachedMp3s(b, exportBtn));

    openBtn.addEventListener('click', async () => {
      openBtn.disabled = true;
      const openSeqBeforeRead = bookOpenSeq;
      try {
        const rec = await getBookRecord(b.id);
        if (bookOpenSeq !== openSeqBeforeRead) return;
        if (!rec?.epubBytes) {
          toast(t('library.bookMissing'), 'error');
          return;
        }
        const parsed = await parseEpubBuffer(rec.epubBytes, rec.title);
        if (bookOpenSeq !== openSeqBeforeRead) return;
        parsed.id = rec.id;
        $('#dialog-library').close();
        await openParsedBook(parsed, {
          saveToDb: false,
          initialChapter: rec.currentChapter || 0,
          initialChunk: rec.currentChunk || 0,
        });
      } catch (err) {
        console.error(err);
        toast(err?.message || t('epub.loadFailed'), 'error');
      } finally {
        openBtn.disabled = false;
      }
    });

    delBtn.addEventListener('click', async () => {
      const ok = await confirmAction({
        title: t('library.confirmDeleteBookTitle'),
        message: t('library.confirmDeleteBook', { title: b.title }),
        confirmLabel: t('confirm.deleteBtn'),
      });
      if (!ok) return;
      delBtn.disabled = true;
      try {
        const wasOpenBook = state.book?.id === b.id;
        if (wasOpenBook || activeExportBookId === b.id) {
          abortActiveChapterExport();
        }
        if (wasOpenBook) {
          chapterNavSeq += 1;
          pendingChapterNavAutoPlay = false;
          if (player?.playing) player.pause();
          player?.cancelPrebuffer?.();
          player?.setContext?.({
            book: null,
            chapterIndex: 0,
            chunks: [],
            chunkIndex: 0,
            profile: getActiveProfile(),
          });
        }
        await deleteBookRecord(b.id);
        if (wasOpenBook) {
          state.book = null;
          state.chunks = [];
          state.blockToChunk = new Map();
          state.headingBlockIndex = null;
          state.chapterIndex = 0;
          state.activeChunkIndex = 0;
          await setSetting('lastBookId', null).catch(() => {});
          $('#chapter-blocks').textContent = '';
          $('#toc-chapter-list').textContent = '';
          const tocCover = $('#toc-book-cover');
          if (tocCover) {
            tocCover.removeAttribute('src');
            tocCover.hidden = true;
          }
          $('#book-header-title').textContent = t('app.headerTitle');
          $('#empty-reader-state').hidden = false;
          $('#reader-article').hidden = true;
          $('#player-bar').hidden = true;
          await refreshChapterCacheBadge();
        }
        await renderLibraryModal();
        toast(t('library.bookDeleted'));
      } catch (err) {
        console.error(err);
        toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
      } finally {
        delBtn.disabled = false;
      }
    });

    list.appendChild(card);
  }
}

// ------------------------------------------------------------------ Built-in Bilingual Manual Viewer
const manualMarkdownCache = new Map();
let manualOpenSeq = 0;
let manualRenderSeq = 0;

function getManualFilenameForLocale(locale = getUiLocale()) {
  return String(locale || '').toLowerCase().startsWith('en') ? './manual_en.md' : './manual_cz.md';
}

function slugifyManualHeading(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/ /g, '-');
}

function isSafeManualHref(href) {
  const s = String(href || '').trim();
  if (!s) return false;
  if (s.startsWith('#') || s.startsWith('./')) return true;
  if (/^https?:\/\//i.test(s)) return true;
  if (/^[A-Za-z0-9._/-]+(?:#[A-Za-z0-9._%-]+)?$/.test(s)) {
    const colon = s.indexOf(':');
    return colon === -1;
  }
  return false;
}

function parseMarkdownInlineTokens(text, allowLinks = true) {
  const tokens = [];
  const src = String(text || '');
  let i = 0;

  const pushText = (val) => {
    if (!val) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === 'text') prev.value += val;
    else tokens.push({ type: 'text', value: val });
  };

  while (i < src.length) {
    // Escaped punctuation
    if (src[i] === '\\' && i + 1 < src.length) {
      pushText(src[i + 1]);
      i += 2;
      continue;
    }

    // Inline code `...`
    if (src[i] === '`') {
      const end = src.indexOf('`', i + 1);
      if (end > i) {
        tokens.push({ type: 'code', value: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Literal <br> or <br/>
    if (src.slice(i, i + 4).toLowerCase() === '<br>' || src.slice(i, i + 5).toLowerCase() === '<br/>') {
      const len = src[i + 3] === '/' ? 5 : 4;
      tokens.push({ type: 'br' });
      i += len;
      continue;
    }

    // Markdown link [label](href)
    if (allowLinks && src[i] === '[') {
      let bracketDepth = 1;
      let j = i + 1;
      while (j < src.length && bracketDepth > 0) {
        if (src[j] === '\\' && j + 1 < src.length) {
          j += 2;
          continue;
        }
        if (src[j] === '[') bracketDepth += 1;
        else if (src[j] === ']') bracketDepth -= 1;
        j += 1;
      }
      if (bracketDepth === 0 && src[j] === '(') {
        let parenDepth = 1;
        let k = j + 1;
        while (k < src.length && parenDepth > 0) {
          if (src[k] === '\\' && k + 1 < src.length) {
            k += 2;
            continue;
          }
          if (src[k] === '(') parenDepth += 1;
          else if (src[k] === ')') parenDepth -= 1;
          k += 1;
        }
        if (parenDepth === 0) {
          const label = src.slice(i + 1, j - 1);
          const href = src.slice(j + 1, k - 1).trim();
          tokens.push({
            type: 'link',
            href,
            safe: isSafeManualHref(href),
            children: parseMarkdownInlineTokens(label, false),
          });
          i = k;
          continue;
        }
      }
    }

    // Bold **...**
    if (src[i] === '*' && src[i + 1] === '*') {
      const end = src.indexOf('**', i + 2);
      if (end > i + 2) {
        tokens.push({
          type: 'strong',
          children: parseMarkdownInlineTokens(src.slice(i + 2, end), allowLinks),
        });
        i = end + 2;
        continue;
      }
    }

    // Italic *...*
    if (src[i] === '*' && src[i + 1] !== '*' && src[i + 1] && !/\s/.test(src[i + 1])) {
      let end = -1;
      for (let k = i + 1; k < src.length; k++) {
        if (src[k] === '\\' && k + 1 < src.length) {
          k += 1;
          continue;
        }
        if (src[k] === '*' && src[k - 1] !== '*' && src[k + 1] !== '*' && !/\s/.test(src[k - 1])) {
          end = k;
          break;
        }
      }
      if (end > i + 1) {
        tokens.push({
          type: 'em',
          children: parseMarkdownInlineTokens(src.slice(i + 1, end), allowLinks),
        });
        i = end + 1;
        continue;
      }
    }

    pushText(src[i]);
    i += 1;
  }

  return tokens;
}

function splitMarkdownTableRow(line) {
  let trimmed = String(line || '').trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  const cells = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '\\' && i + 1 < trimmed.length) {
      cur += trimmed[i + 1];
      i += 1;
      continue;
    }
    if (ch === '`') inCode = !inCode;
    if (ch === '|' && !inCode) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isMarkdownTableSeparator(line) {
  const trimmed = String(line || '').trim();
  return /^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed);
}

function parseMarkdownDocument(markdown) {
  const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', lang, text: codeLines.join('\n') });
      continue;
    }

    // Heading h1..h4
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const text = hMatch[2].trim();
      blocks.push({
        type: 'heading',
        level: hMatch[1].length,
        text,
        anchor: slugifyManualHeading(text),
      });
      i += 1;
      continue;
    }

    // Blockquote or GitHub callout (> [!NOTE], > [!TIP], > [!IMPORTANT])
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const alertMatch = quoteLines[0]?.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/i);
      if (alertMatch) {
        blocks.push({
          type: 'callout',
          kind: alertMatch[1].toLowerCase(),
          label: alertMatch[1].toUpperCase(),
          lines: quoteLines.slice(1).filter((l) => l !== ''),
        });
      } else {
        blocks.push({
          type: 'blockquote',
          lines: quoteLines.filter((l) => l !== ''),
        });
      }
      continue;
    }

    // Table
    if (trimmed.includes('|') && i + 1 < lines.length && isMarkdownTableSeparator(lines[i + 1])) {
      const headers = splitMarkdownTableRow(lines[i]);
      i += 2;
      const rows = [];
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        rows.push(splitMarkdownTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered or ordered list (with indented child lists)
    const listMatch = line.match(/^(\s*)(\*|-|\d+\.)\s+(.+)$/);
    if (listMatch) {
      const listType = /^\d+\.$/.test(listMatch[2]) ? 'ol' : 'ul';
      const baseIndent = listMatch[1].length;
      const items = [];
      while (i < lines.length) {
        const curLine = lines[i];
        if (!curLine.trim()) {
          i += 1;
          break;
        }
        const m = curLine.match(/^(\s*)(\*|-|\d+\.)\s+(.+)$/);
        if (m) {
          const indent = m[1].length;
          if (indent > baseIndent && items.length > 0) {
            const childOrdered = /^\d+\.$/.test(m[2]) ? 'ol' : 'ul';
            const lastItem = items[items.length - 1];
            if (!lastItem.children || lastItem.childrenType !== childOrdered) {
              lastItem.childrenType = childOrdered;
              lastItem.children = [];
            }
            lastItem.children.push({ text: m[3].trim(), children: null });
            i += 1;
            continue;
          }
          const curOrdered = /^\d+\.$/.test(m[2]) ? 'ol' : 'ul';
          if (indent < baseIndent || curOrdered !== listType) break;
          items.push({ text: m[3].trim(), children: null });
          i += 1;
          continue;
        }
        // Continuation line belonging to the current list item (never swallow fenced code blocks)
        if (curLine.startsWith('  ') && !curLine.trim().startsWith('```') && items.length > 0) {
          items[items.length - 1].text += ` ${curLine.trim()}`;
          i += 1;
          continue;
        }
        break;
      }
      blocks.push({ type: listType, items });
      continue;
    }

    // Paragraph (stop before next block delimiter)
    const pLines = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i];
      const nextTrim = next.trim();
      if (
        !nextTrim ||
        nextTrim.startsWith('```') ||
        nextTrim.startsWith('>') ||
        /^(#{1,4})\s+/.test(nextTrim) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(nextTrim) ||
        /^(\s*)(\*|-|\d+\.)\s+/.test(next)
      ) {
        break;
      }
      pLines.push(nextTrim);
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: pLines.join(' ') });
  }

  return blocks;
}

function appendManualInlineNodes(parentEl, tokens, containerEl) {
  for (const tok of tokens) {
    if (tok.type === 'text') {
      parentEl.appendChild(document.createTextNode(tok.value));
    } else if (tok.type === 'code') {
      const codeEl = document.createElement('code');
      codeEl.textContent = tok.value;
      parentEl.appendChild(codeEl);
    } else if (tok.type === 'br') {
      parentEl.appendChild(document.createElement('br'));
    } else if (tok.type === 'strong') {
      const strongEl = document.createElement('strong');
      appendManualInlineNodes(strongEl, tok.children || [], containerEl);
      parentEl.appendChild(strongEl);
    } else if (tok.type === 'em') {
      const emEl = document.createElement('em');
      appendManualInlineNodes(emEl, tok.children || [], containerEl);
      parentEl.appendChild(emEl);
    } else if (tok.type === 'link') {
      if (!tok.safe) {
        appendManualInlineNodes(parentEl, tok.children || [], containerEl);
        continue;
      }
      const aEl = document.createElement('a');
      aEl.href = tok.href;
      if (tok.href.startsWith('#')) {
        aEl.dataset.manualLinkAnchor = tok.href.slice(1);
      } else {
        aEl.target = '_blank';
        aEl.rel = 'noopener noreferrer';
      }
      appendManualInlineNodes(aEl, tok.children || [], containerEl);
      parentEl.appendChild(aEl);
    }
  }
}

function renderManualListNode(listType, items, containerEl) {
  const listEl = document.createElement(listType);
  for (const item of items) {
    const liEl = document.createElement('li');
    appendManualInlineNodes(liEl, parseMarkdownInlineTokens(item.text), containerEl);
    if (item.children?.length) {
      liEl.appendChild(renderManualListNode(item.childrenType || 'ul', item.children, containerEl));
    }
    listEl.appendChild(liEl);
  }
  return listEl;
}

function renderManualMarkdown(containerEl, markdown) {
  if (!containerEl) return;
  containerEl.textContent = '';
  const blocks = parseMarkdownDocument(markdown);

  for (const block of blocks) {
    if (block.type === 'heading') {
      const tag = `h${Math.max(1, Math.min(4, block.level))}`;
      const el = document.createElement(tag);
      el.dataset.manualAnchor = block.anchor;
      appendManualInlineNodes(el, parseMarkdownInlineTokens(block.text), containerEl);
      containerEl.appendChild(el);
    } else if (block.type === 'hr') {
      containerEl.appendChild(document.createElement('hr'));
    } else if (block.type === 'code') {
      const preEl = document.createElement('pre');
      const codeEl = document.createElement('code');
      codeEl.textContent = block.text;
      preEl.appendChild(codeEl);
      containerEl.appendChild(preEl);
    } else if (block.type === 'blockquote' || block.type === 'callout') {
      const boxEl = document.createElement('div');
      boxEl.className =
        block.type === 'callout' ? `manual-callout manual-callout-${block.kind}` : 'manual-blockquote';
      if (block.type === 'callout') {
        const titleEl = document.createElement('div');
        titleEl.className = 'manual-callout-title';
        titleEl.textContent = block.label;
        boxEl.appendChild(titleEl);
      }
      for (const ln of block.lines) {
        const pEl = document.createElement('p');
        appendManualInlineNodes(pEl, parseMarkdownInlineTokens(ln), containerEl);
        boxEl.appendChild(pEl);
      }
      containerEl.appendChild(boxEl);
    } else if (block.type === 'table') {
      const wrapEl = document.createElement('div');
      wrapEl.className = 'manual-table-wrap';
      const tableEl = document.createElement('table');
      tableEl.className = 'manual-table';
      const theadEl = document.createElement('thead');
      const headRowEl = document.createElement('tr');
      for (const cell of block.headers) {
        const thEl = document.createElement('th');
        appendManualInlineNodes(thEl, parseMarkdownInlineTokens(cell), containerEl);
        headRowEl.appendChild(thEl);
      }
      theadEl.appendChild(headRowEl);
      tableEl.appendChild(theadEl);

      const tbodyEl = document.createElement('tbody');
      for (const row of block.rows) {
        const trEl = document.createElement('tr');
        for (const cell of row) {
          const tdEl = document.createElement('td');
          appendManualInlineNodes(tdEl, parseMarkdownInlineTokens(cell), containerEl);
          trEl.appendChild(tdEl);
        }
        tbodyEl.appendChild(trEl);
      }
      tableEl.appendChild(tbodyEl);
      wrapEl.appendChild(tableEl);
      containerEl.appendChild(wrapEl);
    } else if (block.type === 'ul' || block.type === 'ol') {
      containerEl.appendChild(renderManualListNode(block.type, block.items, containerEl));
    } else if (block.type === 'paragraph') {
      const pEl = document.createElement('p');
      appendManualInlineNodes(pEl, parseMarkdownInlineTokens(block.text), containerEl);
      containerEl.appendChild(pEl);
    }
  }
}

async function renderManualModal(langCode = getUiLocale()) {
  const renderSeq = ++manualRenderSeq;
  const openSeq = manualOpenSeq;
  const locale = String(langCode || '').toLowerCase().startsWith('en') ? 'en' : 'cs';
  const langSelect = $('#manual-lang-select');
  if (langSelect) langSelect.value = locale;

  const container = $('#manual-content');
  if (!container) return;

  const filename = getManualFilenameForLocale(locale);
  if (!manualMarkdownCache.has(filename)) {
    const loadingEl = document.createElement('p');
    loadingEl.className = 'muted';
    loadingEl.textContent = t('manual.loading');
    container.textContent = '';
    container.appendChild(loadingEl);
    try {
      const res = await fetch(filename);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      manualMarkdownCache.set(filename, await res.text());
    } catch (err) {
      if (renderSeq !== manualRenderSeq || openSeq !== manualOpenSeq) return;
      const errEl = document.createElement('p');
      errEl.textContent = `${t('manual.loadFailed')} (${err?.message || filename})`;
      container.textContent = '';
      container.appendChild(errEl);
      return;
    }
  }

  if (renderSeq !== manualRenderSeq || openSeq !== manualOpenSeq) return;
  renderManualMarkdown(container, manualMarkdownCache.get(filename));
  container.scrollTop = 0;
}

// ------------------------------------------------------------------ Event Wiring & Initialization
async function handleEpubFile(file) {
  if (!file) return;
  const openSeqBeforeParse = bookOpenSeq;
  try {
    toast(t('epub.loading', { filename: file.name }));
    const buf = await file.arrayBuffer();
    if (bookOpenSeq !== openSeqBeforeParse) return;
    const hash = await hashArrayBufferHex(buf);
    if (bookOpenSeq !== openSeqBeforeParse) return;
    const parsed = await parseEpubBuffer(buf, file.name);
    if (bookOpenSeq !== openSeqBeforeParse) return;
    parsed.id = `book-${hash}`;

    const existing = await getBookRecord(parsed.id, { includeBlobs: false });
    if (bookOpenSeq !== openSeqBeforeParse) return;
    await openParsedBook(parsed, {
      saveToDb: true,
      epubBuffer: buf,
      initialChapter: existing?.currentChapter || 0,
      initialChunk: existing?.currentChunk || 0,
      addedAt: existing?.addedAt || null,
    });
    toast(t('epub.loaded', { title: parsed.title, chapters: parsed.chapters.length }), 'ok');
  } catch (err) {
    console.error(err);
    toast(err?.message || t('epub.loadFailed'), 'error');
  }
}

function defaultRemoteServerUrl() {
  if (typeof location === 'undefined') return 'http://127.0.0.1:1919';
  if (location.hostname.endsWith('.github.io')) return 'http://127.0.0.1:1919';
  return location.origin;
}

async function applyUiLanguage(langCode, { persist = true, refreshStats = true } = {}) {
  const locale = setUiLocale(langCode);
  applyI18nToDom(document, locale);

  const langSel = $('#select-ui-lang');
  if (langSel) langSel.value = locale;

  const versionBadge = $('#app-version-badge');
  if (versionBadge) {
    versionBadge.textContent = APP_VERSION;
    versionBadge.title = t('app.versionTitle', { version: APP_VERSION });
  }

  if (!state.book) {
    $('#book-header-title').textContent = t('app.headerTitle');
  } else if (isDemoBookId(state.book.id) && getDemoBook(locale).id !== state.book.id) {
    const nextDemo = getDemoBook(locale);
    const nextCh = Math.max(0, Math.min(state.chapterIndex, nextDemo.chapters.length - 1));
    await openParsedBook(nextDemo, { saveToDb: false, initialChapter: nextCh, initialChunk: 0 });
  } else {
    renderToc();
    const chapter = state.book.chapters[state.chapterIndex];
    if (chapter) {
      $('#chapter-kicker').textContent = t('reader.kicker', {
        current: state.chapterIndex + 1,
        total: state.book.chapters.length,
      });
      $('#chapter-meta').textContent = t('reader.meta', {
        words: chapter.wordCount,
        chunks: state.chunks.length,
      });
      document.querySelectorAll('.reader-block').forEach((el) => {
        el.title = t('reader.blockTitle');
      });
    }
    updatePlayerChunkUI();
    await refreshChapterCacheBadge();
  }

  const preBtn = $('#btn-prebuffer-ios');
  if (preBtn && !player?.prebufferingChapter) {
    preBtn.textContent = t('player.prebufferBtn');
  }
  const mp3Btn = $('#btn-export-chapter-mp3');
  if (mp3Btn && !mp3Btn.disabled) {
    mp3Btn.textContent = t('player.exportMp3Btn');
  }

  if (state.profiles.length) {
    loadProfileIntoForm(getFormEditingProfile());
  }
  renderDictionaryList();

  if ($('#dialog-library')?.open) {
    await renderLibraryModal();
  }
  if ($('#dialog-manual')?.open) {
    await renderManualModal(locale);
  }
  if (refreshStats) {
    await refreshModelModalStats();
  }
  updateRemotePrivacyBanner();
  if (persist) {
    await setSetting('uiLang', locale);
  }
}

async function init() {
  if (typeof history !== 'undefined' && typeof history.replaceState === 'function') {
    const cleanUrl = new URL(location.href);
    if (cleanUrl.searchParams.has('_v')) {
      cleanUrl.searchParams.delete('_v');
      history.replaceState(null, '', cleanUrl.toString());
    }
  }
  const versionBadge = $('#app-version-badge');
  if (versionBadge) {
    versionBadge.textContent = APP_VERSION;
    versionBadge.title = t('app.versionTitle', { version: APP_VERSION });
  }
  setupPullToRefresh();
  await registerServiceWorker();
  populateLanguageSelect();

  const savedUiLang = await getSetting('uiLang', DEFAULT_UI_LOCALE);
  await applyUiLanguage(savedUiLang, { persist: false, refreshStats: false });
  cleanupStaleOpfsExports().catch(() => {});

  // Restore user preferences
  const savedTheme = await getSetting('theme', 'sepia');
  applyTheme(savedTheme);
  const savedFont = await getSetting('fontSizePx', 19);
  applyFontSize(savedFont);

  const savedMode = await getSetting('zonosMode', 'webgpu');
  const savedModelsUrl = await getSetting('modelsUrl', DEFAULT_HF_WEB_MODELS_URL);
  const savedRemoteUrl = await getSetting('remoteUrl', defaultRemoteServerUrl());
  zonos.configure({ mode: savedMode, modelsUrl: savedModelsUrl, remoteUrl: savedRemoteUrl });

  $('#model-mode-select').value = savedMode;
  $('#input-models-url').value = savedModelsUrl;
  $('#input-remote-url').value = savedRemoteUrl;
  $('#model-webgpu-panel').hidden = savedMode !== 'webgpu';
  $('#model-remote-panel').hidden = savedMode !== 'remote';
  updateRemotePrivacyBanner();

  // Load profiles & dictionary
  state.profiles = await loadProfilesWithPresets();
  state.dictionary = await loadDictionaryWithPresets();
  const savedProfId = await getSetting('activeProfileId', null);
  state.activeProfileId =
    (savedProfId && state.profiles.some((p) => p.id === savedProfId) && savedProfId) ||
    state.profiles[0]?.id ||
    null;
  state.editingProfileId = state.activeProfileId;

  // Create iOS-aware AudiobookPlayer
  player = new AudiobookPlayer({
    mainAudioEl: $('#tts-main-audio'),
    keepaliveAudioEl: $('#tts-keepalive-audio'),
    zonosEngine: zonos,
    onEvent: async (ev) => {
      switch (ev.type) {
        case 'state':
          updatePlayerChunkUI();
          if (!ev.playing) tryApplyPendingAppUpdate();
          break;
        case 'chunk-active':
          highlightChunkBlocks(ev.chunkIndex, { scroll: true });
          if (state.book && !isDemoBookId(state.book.id)) {
            updateBookProgress(state.book.id, state.chapterIndex, ev.chunkIndex).catch(() => {});
          }
          break;
        case 'synth-start':
          $('#player-synth-badge').hidden = false;
          $('#player-synth-badge').textContent = t('player.synthBadge', {
            current: ev.chunkIndex + 1,
            total: ev.totalChunks,
          });
          break;
        case 'synth-end':
          $('#player-synth-badge').hidden = !player.synthesizing;
          break;
        case 'chunk-cached':
          if (ev.warnings?.length) {
            const wKey = `${state.activeProfileId}:${ev.warnings.join('|')}`;
            if (wKey !== lastShownWarningKey) {
              lastShownWarningKey = wKey;
              toast(ev.warnings.join(' · '), 'info');
            }
          }
          await refreshChapterCacheBadge();
          break;
        case 'chapter-ended':
          await navigateToChapter(ev.nextChapterIndex, { autoPlay: ev.autoPlay !== false });
          break;
        case 'chapter-prev':
          await navigateToChapter(ev.prevChapterIndex, {
            autoPlay: ev.autoPlay !== false,
            startAtLastChunk: true,
          });
          break;
        case 'book-ended':
          toast(t('player.bookEnded'), 'ok');
          break;
        case 'error':
          toast(ev.message, 'error');
          break;
      }
    },
  });

  const savedLookahead = await getSetting('lookaheadCount', 4);
  player.lookaheadCount = Number(savedLookahead);
  $('#input-lookahead').value = String(player.lookaheadCount);

  const savedWakeLock = await getSetting('keepScreenAwake', true);
  player.keepScreenAwake = Boolean(savedWakeLock);
  $('#chk-wake-lock').checked = player.keepScreenAwake;

  const savedCooldownSec = await getSetting('synthCooldownSec', 0);
  const clampedCooldownSec = Math.max(0, Math.min(10, Number(savedCooldownSec) || 0));
  player.synthCooldownMs = Math.round(clampedCooldownSec * 1000);
  $('#input-synth-cooldown').value = String(clampedCooldownSec);

  const savedAudioCacheMb = await getSetting('audioCacheMaxMb', AUDIO_CACHE_DEFAULT_MB);
  const clampedAudioCacheMb = clampAudioCacheMaxMb(savedAudioCacheMb);
  player.audioCacheMaxBytes = audioCacheMbToBytes(clampedAudioCacheMb);
  $('#input-audio-cache-mb').value = String(clampedAudioCacheMb);
  updateAudioCacheLimitPill(clampedAudioCacheMb);

  await refreshModelModalStats();
  renderProfileSelectors();
  loadProfileIntoForm(getEditingProfile());
  renderDictionaryList();

  // Listen to ZONOS3 WebGPU download/cache progress
  let startTime = 0;
  zonos.onProgress((p) => {
    if (!startTime) startTime = performance.now();
    $('#model-progress-wrap').hidden = false;
    const pct = p.total > 0 ? Math.min(100, Math.round((p.loaded / p.total) * 100)) : 0;
    $('#model-progress-bar').style.width = `${pct}%`;
    const fromCacheBytes = Math.max(0, p.loaded - p.fetched);
    const sourceInfo =
      p.fetched > 0
        ? t('model.progressSourceFetch', {
            fetched: formatBytes(p.fetched),
            cached: formatBytes(fromCacheBytes),
          })
        : t('model.progressSourceCache', { cached: formatBytes(fromCacheBytes) });
    $('#model-progress-text').textContent = t('model.progressText', {
      pct,
      loaded: formatBytes(p.loaded),
      total: formatBytes(p.total),
      source: sourceInfo,
    });
    $('#model-status-pill').textContent = t('model.pillLoadingPct', { pct });
  });

  let lastEncoderToastAt = 0;
  zonos.onEncoderProgress((p) => {
    const now = Date.now();
    const pct = p.total > 0 ? Math.round((p.loaded / p.total) * 100) : 0;
    if (pct < 100 && now - lastEncoderToastAt < 1500) return;
    lastEncoderToastAt = now;
    toast(t('model.encoderProgress', { models: p.models.join('+'), pct }));
  });

  zonos.onStateChange(async (st) => {
    try {
      if (st.loading) {
        updateModelHeaderBadge(true);
        return;
      }
      if (st.ready) {
        const selectedSpeaker = $('#pf-speaker-id')?.value || getFormEditingProfile()?.speaker_id || '';
        populateSpeakerSelect(selectedSpeaker);
        if (st.mode !== 'webgpu') {
          const progressWrap = $('#model-progress-wrap');
          if (progressWrap) progressWrap.hidden = true;
        }
        await refreshModelModalStats();
      } else {
        const progressWrap = $('#model-progress-wrap');
        if (progressWrap) progressWrap.hidden = true;
        const cache = await inspectModelDiskCache();
        updateModelHeaderBadge(cache.hasCachedShards);
      }
    } catch (err) {
      console.warn(err);
    }
  });

  // Restore last opened book if available
  const lastBookId = await getSetting('lastBookId', null);
  if (lastBookId && !isDemoBookId(lastBookId)) {
    const rec = await getBookRecord(lastBookId);
    if (rec?.epubBytes) {
      try {
        const parsed = await parseEpubBuffer(rec.epubBytes, rec.title);
        parsed.id = rec.id;
        await openParsedBook(parsed, {
          saveToDb: false,
          initialChapter: rec.currentChapter || 0,
          initialChunk: rec.currentChunk || 0,
        });
      } catch {
        /* ignore corrupt stored book */
      }
    }
  }

  $('#chapter-blocks').addEventListener('click', async (e) => {
    const segEl = e.target?.closest?.('.reader-chunk-seg[data-chunk-index]');
    const el = e.target?.closest?.('.reader-block[data-block-index]');
    if ((!el && !segEl) || !state.book) return;
    let targetChunk;
    const segIdx = segEl ? Number(segEl.dataset?.chunkIndex) : NaN;
    if (segEl && Number.isInteger(segIdx) && segIdx >= 0 && segIdx < state.chunks.length) {
      targetChunk = segIdx;
    } else {
      const bIdx = Number(el.dataset.blockIndex);
      targetChunk = state.blockToChunk?.has(bIdx)
        ? state.blockToChunk.get(bIdx)
        : resolveChunkIndexForBlock(state.chunks, 0, bIdx);
    }
    try {
      await player.play(targetChunk);
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    }
  });

  // ---- Top Bar & Reader Controls ----
  $('#select-ui-lang').addEventListener('change', async (e) => {
    try {
      await applyUiLanguage(e.target.value, { persist: true, refreshStats: true });
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    }
  });
  $('#btn-toggle-toc').addEventListener('click', () => $('#toc-drawer').classList.toggle('open'));
  $('#btn-close-toc').addEventListener('click', () => $('#toc-drawer').classList.remove('open'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#toc-drawer')?.classList?.contains('open')) {
      $('#toc-drawer').classList.remove('open');
    }
  });
  document.addEventListener('click', (e) => {
    const drawer = $('#toc-drawer');
    if (!drawer?.classList?.contains('open')) return;
    if (e.target?.closest?.('#toc-drawer, #btn-toggle-toc')) return;
    drawer.classList.remove('open');
  });

  $('#btn-reader-theme').addEventListener('click', () => {
    const next = state.themes[(state.themeIndex + 1) % state.themes.length];
    applyTheme(next);
  });
  $('#btn-font-dec').addEventListener('click', () => applyFontSize(state.fontSizePx - 1));
  $('#btn-font-inc').addEventListener('click', () => applyFontSize(state.fontSizePx + 1));

  $('#btn-open-epub').addEventListener('click', () => $('#file-epub-input').click());
  $('#btn-empty-upload').addEventListener('click', () => $('#file-epub-input').click());
  $('#file-epub-input').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) handleEpubFile(f);
    e.target.value = '';
  });

  $('#btn-load-demo-book').addEventListener('click', () =>
    openParsedBook(getDemoBook(), { saveToDb: false, initialChapter: 0, initialChunk: 0 })
  );

  // Drag & drop EPUB anywhere on reader
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = Array.from(e.dataTransfer?.files || []).find((file) => /\.epub$/i.test(file.name));
    if (f) handleEpubFile(f);
  });

  $('#btn-prev-chapter').addEventListener('click', async () => {
    if (!state.book || state.chapterIndex <= 0) return;
    try {
      await navigateToChapter(state.chapterIndex - 1);
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    }
  });

  $('#btn-next-chapter').addEventListener('click', async () => {
    if (!state.book || state.chapterIndex >= state.book.chapters.length - 1) return;
    try {
      await navigateToChapter(state.chapterIndex + 1);
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    }
  });

  // ---- Player Bar ----
  $('#btn-play-pause').addEventListener('click', async () => {
    chapterNavSeq += 1;
    pendingChapterNavAutoPlay = false;
    player.unlockAudioFromGesture();
    try {
      if (player.playing) {
        player.pause();
      } else {
        await player.play();
      }
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    }
  });
  $('#btn-prev-chunk').addEventListener('click', () => {
    Promise.resolve(player.prevChunk()).catch((err) =>
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error')
    );
  });
  $('#btn-next-chunk').addEventListener('click', () => {
    Promise.resolve(player.nextChunk()).catch((err) =>
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error')
    );
  });

  $('#select-profile-quick').addEventListener('change', async (e) => {
    try {
      const newId = e.target.value;
      lastShownWarningKey = '';
      cancelPendingPrecompute();
      editingProfileDraft = null;
      state.activeProfileId = newId;
      state.editingProfileId = newId;
      await setSetting('activeProfileId', newId);
      renderProfileSelectors();
      loadProfileIntoForm(getActiveProfile());
      if (state.book) {
        const wasPlaying = player.playing;
        const preserveBlockIndex = getActiveChunkFirstBlockIndex();
        if (wasPlaying) player.pause();
        await renderActiveChapter({ startChunkIndex: state.activeChunkIndex, preserveBlockIndex });
        if (wasPlaying) await player.play(state.activeChunkIndex);
      }
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    }
  });

  $('#select-playback-rate').addEventListener('change', (e) => {
    player.setPlaybackRate(Number(e.target.value));
  });

  let prebufferReadyTimer = null;
  $('#btn-prebuffer-ios').addEventListener('click', async () => {
    const btn = $('#btn-prebuffer-ios');
    if (prebufferReadyTimer !== null) {
      clearTimeout(prebufferReadyTimer);
      prebufferReadyTimer = null;
    }
    if (player.prebufferingChapter) {
      player.cancelPrebuffer();
      btn.textContent = t('player.prebufferBtn');
      return;
    }
    player.unlockAudioFromGesture();
    try {
      await player.prebufferWholeChapter(({ done, total, completed, aborted }) => {
        if (aborted) {
          btn.textContent = t('player.prebufferBtn');
        } else if (completed) {
          btn.textContent = t('player.prebufferReady');
          toast(t('player.prebufferToastReady'), 'ok');
          prebufferReadyTimer = setTimeout(() => {
            prebufferReadyTimer = null;
            if (!player.prebufferingChapter) {
              btn.textContent = t('player.prebufferBtn');
            }
          }, 4000);
        } else {
          btn.textContent = t('player.prebufferProgress', { done, total });
        }
      });
    } catch (err) {
      btn.textContent = t('player.prebufferBtn');
      toast(err?.message || t('player.prebufferFailed'), 'error');
    }
  });

  window.addEventListener('pagehide', () => {
    activeExportAbortCtrl?.abort();
    releaseActiveExport();
  });

  $('#btn-export-chapter-mp3').addEventListener('click', async () => {
    if (!state.book || !state.chunks.length || state.exporting) return;
    const btn = $('#btn-export-chapter-mp3');
    btn.disabled = true;
    state.exporting = true;
    const snapBook = state.book;
    const snapChapterIndex = state.chapterIndex;
    const snapChunksRef = state.chunks;
    const snapProfileSig = computeProfileSignature(getActiveProfile() || {});
    const snapChapterTitle =
      snapBook.chapters[snapChapterIndex]?.title ||
      t('reader.chapterFallback', { num: snapChapterIndex + 1 });
    const exportCtrl = typeof AbortController === 'function' ? new AbortController() : null;
    activeExportAbortCtrl = exportCtrl;
    activeExportBookId = snapBook.id;
    try {
      await releaseActiveExport();

      const { file, cleanup } = await exportChapterAsMp3({
        totalChunks: snapChunksRef.length,
        getChunkAudio: async (i) => {
          const curSig = player.profile ? computeProfileSignature(player.profile) : '';
          if (
            exportCtrl?.signal?.aborted ||
            player.book?.id !== snapBook.id ||
            player.chapterIndex !== snapChapterIndex ||
            player.chunks !== snapChunksRef ||
            curSig !== snapProfileSig
          ) {
            throw new Error(t('player.exportMp3Interrupted'));
          }
          return player.ensureChunkAudio(i, { signal: exportCtrl?.signal || null });
        },
        onProgress: ({ current, total }) => {
          btn.textContent = t('player.exportMp3Progress', { current, total });
        },
      });
      if (typeof cleanup === 'function') {
        activeExportCleanups.push(cleanup);
      }
      if (exportCtrl?.signal?.aborted) {
        throw new DOMException(t('player.exportMp3Interrupted'), 'AbortError');
      }
      const chTitle =
        snapChapterTitle
          .replace(/[^\p{L}\p{N}_-]+/gu, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 64)
          .replace(/_+$/g, '') || 'chapter';
      const downloadFilename = `${String(snapChapterIndex + 1).padStart(2, '0')}_${chTitle}.mp3`;

      let sharedViaOs = false;
      let shareNeedsUserGesture = false;
      if (
        isIOSLike() &&
        typeof navigator?.share === 'function' &&
        typeof navigator?.canShare === 'function' &&
        typeof File === 'function'
      ) {
        try {
          const shareFile = new File([file], downloadFilename, { type: 'audio/mpeg' });
          if (navigator.canShare({ files: [shareFile] })) {
            await navigator.share({ files: [shareFile] });
            sharedViaOs = true;
          }
        } catch (shareErr) {
          if (shareErr?.name === 'AbortError') {
            await releaseActiveExport();
            await refreshChapterCacheBadge();
            return;
          }
          if (shareErr?.name === 'NotAllowedError') {
            shareNeedsUserGesture = true;
          }
        }
      }

      if (!sharedViaOs && shareNeedsUserGesture) {
        const confirmedShare = await confirmAction({
          title: t('player.exportMp3ShareReadyTitle'),
          message: t('player.exportMp3ShareReadyMsg', { filename: downloadFilename }),
          confirmLabel: t('player.exportMp3ShareBtn'),
          danger: false,
        });
        if (exportCtrl?.signal?.aborted) {
          throw new DOMException(t('player.exportMp3Interrupted'), 'AbortError');
        }
        if (!confirmedShare) {
          await releaseActiveExport();
          await refreshChapterCacheBadge();
          return;
        }
        try {
          const shareFile = new File([file], downloadFilename, { type: 'audio/mpeg' });
          if (navigator.canShare({ files: [shareFile] })) {
            await navigator.share({ files: [shareFile] });
            sharedViaOs = true;
          }
        } catch (retryErr) {
          if (retryErr?.name === 'AbortError') {
            await releaseActiveExport();
            await refreshChapterCacheBadge();
            return;
          }
        }
      }

      if (!sharedViaOs) {
        const url = URL.createObjectURL(file);
        activeExportUrls.push(url);
        const a = document.createElement('a');
        a.href = url;
        a.download = downloadFilename;
        a.click();
      }
      // Keep the OPFS temp file alive for 15 minutes across both Share Sheet and <a download> flows
      // so iOS target apps or background downloads finish reading before cleanup.
      scheduleActiveExportRelease();
      await refreshChapterCacheBadge();
      toast(t('player.exportMp3Success'), 'ok');
    } catch (err) {
      await releaseActiveExport().catch(() => {});
      if (exportCtrl?.signal?.aborted || err?.name === 'AbortError') {
        toast(t('player.exportMp3Interrupted'), 'error');
      } else {
        toast(err?.message || t('player.exportMp3Failed'), 'error');
      }
    } finally {
      if (activeExportAbortCtrl === exportCtrl) {
        activeExportAbortCtrl = null;
        activeExportBookId = null;
      }
      state.exporting = false;
      btn.disabled = false;
      btn.textContent = t('player.exportMp3Btn');
      syncLibraryExportButtonsIdle();
    }
  });

  // ---- Modals (light-dismiss <dialog>) ----
  let samplePreviewAbortCtrl = null;

  const bindDialog = (dlg, openBtn, closeBtn, onOpen) => {
    openBtn?.addEventListener('click', async () => {
      try {
        if (onOpen) await onOpen();
      } catch (err) {
        console.error(err);
        toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
      }
      if (!dlg.open) dlg.showModal();
    });
    closeBtn?.addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  };

  bindDialog($('#dialog-model'), $('#btn-open-model'), $('#btn-close-dialog-model'), refreshModelModalStats);
  bindDialog($('#dialog-profiles'), $('#btn-open-profiles'), $('#btn-close-dialog-profiles'), () => {
    cancelPendingPrecompute();
    editingProfileDraft = null;
    renderProfileSelectors();
    loadProfileIntoForm(getEditingProfile());
    renderDictionaryList();
  });
  $('#dialog-profiles').addEventListener('close', () => {
    cancelPendingPrecompute();
    editingProfileDraft = null;
    samplePreviewAbortCtrl?.abort();
    samplePreviewAbortCtrl = null;
    const previewAudio = $('#sample-preview-audio');
    if (previewAudio) {
      try {
        previewAudio.pause();
      } catch {
        /* ignore */
      }
      previewAudio.removeAttribute('src');
      if (typeof previewAudio.load === 'function') {
        try {
          previewAudio.load();
        } catch {
          /* ignore */
        }
      }
      previewAudio.hidden = true;
    }
    if (samplePreviewBlobUrl) {
      URL.revokeObjectURL(samplePreviewBlobUrl);
      samplePreviewBlobUrl = null;
    }
  });
  bindDialog($('#dialog-library'), $('#btn-open-library'), $('#btn-close-dialog-library'), renderLibraryModal);
  bindDialog($('#dialog-manual'), $('#btn-open-manual'), $('#btn-close-dialog-manual'), () =>
    renderManualModal(getUiLocale())
  );
  $('#manual-content').addEventListener('click', (e) => {
    const link = e.target?.closest?.('a[data-manual-link-anchor]');
    if (!link) return;
    e.preventDefault();
    const targetAnchor = link.dataset.manualLinkAnchor;
    const headings = $('#manual-content')?.querySelectorAll('[data-manual-anchor]') || [];
    for (const h of headings) {
      if (h.dataset.manualAnchor === targetAnchor) {
        h.scrollIntoView({ behavior: 'smooth', block: 'start' });
        break;
      }
    }
  });
  $('#dialog-manual').addEventListener('close', () => {
    manualOpenSeq += 1;
    const container = $('#manual-content');
    if (container) container.textContent = '';
  });
  $('#manual-lang-select').addEventListener('change', (e) => {
    renderManualModal(e.target.value);
  });

  // ---- Model Modal Actions ----
  let modelInitClickSeq = 0;

  $('#model-mode-select').addEventListener('change', async (e) => {
    const mode = e.target.value;
    modelInitClickSeq += 1;
    $('#btn-init-model').disabled = false;
    $('#model-webgpu-panel').hidden = mode !== 'webgpu';
    $('#model-remote-panel').hidden = mode !== 'remote';
    if (mode !== 'webgpu') {
      $('#model-progress-wrap').hidden = true;
    }
    updateRemotePrivacyBanner();
    zonos.configure({ mode });
    try {
      await setSetting('zonosMode', mode);
      await refreshModelModalStats();
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    }
  });

  $('#input-remote-url').addEventListener('input', updateRemotePrivacyBanner);
  $('#input-remote-url').addEventListener('change', updateRemotePrivacyBanner);

  $('#btn-init-model').addEventListener('click', async () => {
    const mode = $('#model-mode-select').value;
    const modelsUrl = $('#input-models-url').value.trim() || DEFAULT_HF_WEB_MODELS_URL;
    const remoteUrl = $('#input-remote-url').value.trim() || defaultRemoteServerUrl();
    if (mode !== 'webgpu') {
      $('#model-progress-wrap').hidden = true;
    }
    updateRemotePrivacyBanner();
    zonos.configure({ mode, modelsUrl, remoteUrl });
    const clickSeq = ++modelInitClickSeq;
    const btn = $('#btn-init-model');
    btn.disabled = true;
    startTime = 0;
    try {
      await setSetting('zonosMode', mode).catch(() => {});
      await setSetting('modelsUrl', modelsUrl).catch(() => {});
      await setSetting('remoteUrl', remoteUrl).catch(() => {});
      if (clickSeq !== modelInitClickSeq) return;
      await zonos.init();
      if (clickSeq !== modelInitClickSeq) return;
      invalidateModelDiskCacheMemo();
      toast(t('model.initSuccess'), 'ok');
      await refreshModelModalStats({ forceRefresh: true });
    } catch (err) {
      if (clickSeq !== modelInitClickSeq || err?.superseded) return;
      $('#model-progress-wrap').hidden = true;
      toast(err?.message || t('model.initFailed'), 'error');
    } finally {
      if (clickSeq === modelInitClickSeq) {
        btn.disabled = false;
      }
    }
  });

  const isModelCacheClearBlocked = () =>
    Boolean(
      zonos.loading ||
        player?.playing ||
        player?.synthesizing ||
        player?.prebufferingChapter ||
        state.precomputing ||
        state.exporting
    );

  $('#btn-clear-model-cache').addEventListener('click', async () => {
    if (isModelCacheClearBlocked()) {
      toast(t('model.clearCacheBusy'), 'error');
      return;
    }
    const ok = await confirmAction({
      title: t('model.confirmClearCacheTitle'),
      message: t('model.confirmClearCache'),
      confirmLabel: t('confirm.deleteBtn'),
    });
    if (!ok) return;
    if (isModelCacheClearBlocked()) {
      toast(t('model.clearCacheBusy'), 'error');
      return;
    }
    try {
      if (zonos.mode === 'webgpu' && typeof zonos.disposeWebGpu === 'function') {
        zonos.disposeWebGpu();
      }
      const removed = await clearModelDiskCache();
      await refreshModelModalStats({ forceRefresh: true });
      toast(removed ? t('model.cacheCleared') : t('model.cacheAlreadyEmpty'));
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    }
  });

  $('#input-lookahead').addEventListener('change', async (e) => {
    const val = Math.max(1, Math.min(30, Number(e.target.value) || 4));
    player.lookaheadCount = val;
    await setSetting('lookaheadCount', val).catch(() => {});
  });

  $('#chk-wake-lock').addEventListener('change', async (e) => {
    player.keepScreenAwake = e.target.checked;
    await setSetting('keepScreenAwake', player.keepScreenAwake).catch(() => {});
  });

  $('#input-synth-cooldown').addEventListener('change', async (e) => {
    const raw = Number(e.target.value);
    const sec = Number.isFinite(raw) ? Math.max(0, Math.min(10, raw)) : 0;
    e.target.value = String(sec);
    player.synthCooldownMs = Math.round(sec * 1000);
    await setSetting('synthCooldownSec', sec).catch(() => {});
  });

  $('#input-audio-cache-mb').addEventListener('input', (e) => {
    const num = Number(e.target.value);
    if (Number.isFinite(num) && num >= 200 && num <= 10240) {
      updateAudioCacheLimitPill(num);
    }
  });

  $('#input-audio-cache-mb').addEventListener('change', async (e) => {
    const mb = clampAudioCacheMaxMb(e.target.value);
    e.target.value = String(mb);
    player.audioCacheMaxBytes = audioCacheMbToBytes(mb);
    updateAudioCacheLimitPill(mb);
    try {
      await setSetting('audioCacheMaxMb', mb);
      const pruneRes = await pruneAudioCache({
        maxBytes: player.audioCacheMaxBytes,
        protectBookId: state.book?.id ?? null,
        protectChapterIndex: state.chapterIndex ?? null,
      }).catch(() => ({ freedBytes: 0 }));
      await refreshAudioCacheClearButtonLabel();
      await refreshChapterCacheBadge();
      const limitLabel = formatBytes(player.audioCacheMaxBytes);
      if (pruneRes?.freedBytes > 0) {
        toast(
          t('model.audioCacheLimitPruned', {
            limit: limitLabel,
            freed: formatBytes(pruneRes.freedBytes),
          }),
          'ok'
        );
      } else {
        toast(t('model.audioCacheLimitSaved', { limit: limitLabel }), 'ok');
      }
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    }
  });

  // ---- Profile Modal Actions ----
  async function runVoicePrecompute(prof, kind, { auto = false } = {}) {
    const mergedProf = collectProfileFromForm(prof);
    if (!mergedProf?.reference_audio_base64) {
      toast(t('profiles.precomputeNeedSample'), 'error');
      return;
    }
    cancelPendingPrecompute();
    const seq = ++precomputeSeq;
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    precomputeAbortCtrl = ctrl;
    state.precomputing = true;
    const btnEmb = $('#btn-precompute-embedding');
    const btnRef = $('#btn-precompute-reference');
    const refStatus = $('#pf-ref-status');
    btnEmb.disabled = true;
    btnRef.disabled = true;
    lastShownWarningKey = '';

    const isStale = () =>
      seq !== precomputeSeq ||
      Boolean(ctrl?.signal?.aborted) ||
      !$('#dialog-profiles')?.open ||
      state.editingProfileId !== mergedProf.id;

    const label =
      kind === 'reference' ? t('profiles.precomputeKindRef') : t('profiles.precomputeKindEmb');
    refStatus.textContent = t('profiles.precomputeComputing', { label });

    const onProgress = (p) => {
      if (isStale()) return;
      if (p?.total > 0) {
        const pct = Math.min(100, Math.round((p.loaded / p.total) * 100));
        refStatus.textContent = t('profiles.precomputeLoadingEncoder', {
          model: p.model || kind,
          pct,
        });
      }
    };

    try {
      if (kind === 'reference') {
        const res = await zonos.extractVoiceReferenceCodes(mergedProf.reference_audio_base64, {
          onProgress,
          signal: ctrl?.signal || null,
        });
        if (isStale()) return;
        const latestProf = collectProfileFromForm(getFormEditingProfile() || mergedProf);
        if (mergedProf.reference_audio_base64 && !latestProf.reference_audio_base64) {
          latestProf.reference_audio_base64 = mergedProf.reference_audio_base64;
          latestProf.reference_audio_filename = mergedProf.reference_audio_filename;
        }
        latestProf.speaker_reference_codes = res.referenceCodes;
        latestProf.speaker_reference_frames = res.frames;
        latestProf.speaker_mode = 'clone';
        editingProfileDraft = latestProf;
        const spkModeSel = $('#pf-speaker-mode');
        if (spkModeSel) spkModeSel.value = 'clone';
        updateProfileRefStatusUi(latestProf);
        toast(t('profiles.precomputeRefDone', { frames: res.frames }), 'ok');
      } else {
        const res = await zonos.extractVoiceEmbedding(mergedProf.reference_audio_base64, {
          filename: mergedProf.reference_audio_filename || 'reference.wav',
          onProgress,
          signal: ctrl?.signal || null,
        });
        if (isStale()) return;
        const latestProf = collectProfileFromForm(getFormEditingProfile() || mergedProf);
        if (mergedProf.reference_audio_base64 && !latestProf.reference_audio_base64) {
          latestProf.reference_audio_base64 = mergedProf.reference_audio_base64;
          latestProf.reference_audio_filename = mergedProf.reference_audio_filename;
        }
        latestProf.speaker_embedding_base64 = res.embeddingBase64;
        latestProf.speaker_embedding_name = res.embeddingName;
        latestProf.speaker_mode = 'clone';
        editingProfileDraft = latestProf;
        const spkModeSel = $('#pf-speaker-mode');
        if (spkModeSel) spkModeSel.value = 'clone';
        updateProfileRefStatusUi(latestProf);
        toast(
          t('profiles.precomputeEmbDone', {
            sec: res.seconds ? `${res.seconds.toFixed(1)} s, ` : '',
          }),
          'ok'
        );
      }

      invalidateModelDiskCacheMemo();
      await refreshModelModalStats({ forceRefresh: true });
    } catch (err) {
      if (err?.name === 'AbortError' || isStale()) return;
      const msg = err?.message || String(err);
      const isOom = /out-of-memory|memory|alloc|lost/i.test(msg);
      if (isOom && zonos.ready) {
        const hint = t('profiles.precomputeOomHint');
        toast(hint, 'error');
        refStatus.textContent = hint;
      } else {
        toast(
          auto
            ? t('profiles.precomputeAutoFailed', { msg })
            : t('profiles.precomputeFailed', { msg }),
          'error'
        );
        if (state.editingProfileId === mergedProf.id) {
          updateProfileRefStatusUi(getFormEditingProfile() || mergedProf);
        }
      }
    } finally {
      if (precomputeAbortCtrl === ctrl) precomputeAbortCtrl = null;
      if (seq === precomputeSeq) {
        state.precomputing = false;
        applyCloningCapabilitiesToUi(state.cloningCaps, getFormEditingProfile());
      }
    }
  }

  $('#pf-ref-upload').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_REF_AUDIO_BYTES) {
      toast(t('profiles.refFileTooLarge', { maxMB: Math.round(MAX_REF_AUDIO_BYTES / (1024 * 1024)) }), 'error');
      e.target.value = '';
      return;
    }
    try {
      const baseProf = getFormEditingProfile();
      if (!baseProf) return;
      const rawBuf = await file.arrayBuffer();
      if (!$('#dialog-profiles')?.open) {
        return;
      }
      const latestBase = getFormEditingProfile();
      if (!latestBase) {
        return;
      }
      const prof = collectProfileFromForm(latestBase);
      const b64 = arrayBufferToBase64(rawBuf);
      prof.reference_audio_base64 = b64;
      prof.reference_audio_filename = file.name;
      delete prof.speaker_embedding_base64;
      delete prof.speaker_embedding_name;
      delete prof.speaker_reference_codes;
      delete prof.speaker_reference_frames;
      prof.speaker_mode = 'clone';
      editingProfileDraft = prof;
      lastShownWarningKey = '';
      $('#pf-speaker-mode').value = 'clone';
      if (
        !state.cloningCaps.allowReference &&
        (prof.conditioning_mode === 'reference' || $('#pf-cond-mode').value === 'reference')
      ) {
        prof.conditioning_mode = state.cloningCaps.allowEmbedding ? 'embedding' : 'auto';
        $('#pf-cond-mode').value = prof.conditioning_mode;
      }
      applyCloningCapabilitiesToUi(state.cloningCaps, prof);
      $('#pf-ref-status').textContent = t('profiles.refUploadedShort', { filename: file.name });
      toast(t('profiles.refUploadedToast', { filename: file.name }), 'ok');
      if (state.cloningCaps.allowEmbedding) {
        await runVoicePrecompute(prof, 'embedding', { auto: true });
      }
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    } finally {
      e.target.value = '';
    }
  });

  $('#btn-precompute-embedding').addEventListener('click', async () => {
    await runVoicePrecompute(getFormEditingProfile(), 'embedding', { auto: false });
  });

  $('#btn-precompute-reference').addEventListener('click', async () => {
    await runVoicePrecompute(getFormEditingProfile(), 'reference', { auto: false });
  });

  $('#btn-clear-precomputed').addEventListener('click', () => {
    const baseProf = getFormEditingProfile();
    if (!baseProf) return;
    cancelPendingPrecompute();
    const prof = collectProfileFromForm(baseProf);
    delete prof.speaker_embedding_base64;
    delete prof.speaker_embedding_name;
    delete prof.speaker_reference_codes;
    delete prof.speaker_reference_frames;
    editingProfileDraft = prof;
    loadProfileIntoForm(prof);
    toast(t('profiles.precomputedCleared'));
  });

  $('#pf-cond-mode').addEventListener('change', syncConditioningControlsState);
  $('#pf-laci').addEventListener('change', syncLaciGuardUI);
  $('#pf-voice-cleanup').addEventListener('change', syncVoiceCleanupUI);
  $('#btn-reset-controls').addEventListener('click', () => {
    const cur = collectProfileFromForm(getFormEditingProfile());
    if (cur) {
      cur.controls = {};
      editingProfileDraft = cur;
    }
    renderControlSliders({});
  });

  function stripRedundantRawAudioIfNeeded(prof) {
    if (!prof) return prof;
    const hasPrecomputed = Boolean(
      prof.speaker_embedding_base64 ||
        (Array.isArray(prof.speaker_reference_codes) && prof.speaker_reference_codes.length > 0)
    );
    if (hasPrecomputed && !state.cloningCaps.allowReference && 'reference_audio_base64' in prof) {
      delete prof.reference_audio_base64;
    }
    return prof;
  }

  async function applyActiveProfileChange(profileToLoad = null) {
    chapterNavSeq += 1;
    pendingChapterNavAutoPlay = false;
    const preserveBlockIndex = getActiveChunkFirstBlockIndex();
    if (player?.playing) player.pause();
    renderProfileSelectors();
    if (profileToLoad) {
      loadProfileIntoForm(profileToLoad);
    }
    if (state.book) {
      await renderActiveChapter({ startChunkIndex: state.activeChunkIndex, preserveBlockIndex });
    }
  }

  $('#btn-save-profile').addEventListener('click', async () => {
    if (profileMutationBusy) return;
    profileMutationBusy = true;
    try {
      cancelPendingPrecompute();
      const base = getFormEditingProfile();
      const updated = stripRedundantRawAudioIfNeeded(collectProfileFromForm(base));
      await saveUserProfile(updated);
      editingProfileDraft = null;
      lastShownWarningKey = '';
      state.profiles = await loadProfilesWithPresets();
      state.activeProfileId = updated.id;
      state.editingProfileId = updated.id;
      await setSetting('activeProfileId', updated.id);
      await applyActiveProfileChange();
      const profilesDialog = $('#dialog-profiles');
      if (profilesDialog?.open) {
        profilesDialog.close();
      }
      toast(t('profiles.savedToast', { name: updated.name }), 'ok');
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    } finally {
      profileMutationBusy = false;
    }
  });

  function createDefaultProfile() {
    const firstSpeaker = (zonos.speakers.length ? zonos.speakers : BUILTIN_FALLBACK_SPEAKERS)[0];
    return {
      id: `prof-${crypto.randomUUID().slice(0, 8)}`,
      name: t('profiles.newProfileName', { num: state.profiles.length + 1 }),
      description: '',
      speaker_mode: 'builtin',
      speaker_id: firstSpeaker?.id || null,
      reference_audio_filename: null,
      language: getUiLocale() === 'en' ? 'en_us' : 'cs',
      ...DEFAULT_PROFILE_PARAMS,
      controls: {},
      test_text: t('profiles.defaultTestText'),
    };
  }

  $('#btn-reset-profile-defaults').addEventListener('click', () => {
    const current = collectProfileFromForm(getFormEditingProfile());
    const resetDraft = {
      ...current,
      ...DEFAULT_PROFILE_PARAMS,
      controls: {},
    };
    editingProfileDraft = resetDraft;
    loadProfileIntoForm(resetDraft);
    toast(t('profiles.resetDefaultsToast'), 'info');
  });

  $('#btn-create-profile').addEventListener('click', async () => {
    if (profileMutationBusy) return;
    profileMutationBusy = true;
    try {
      cancelPendingPrecompute();
      const fresh = createDefaultProfile();
      await saveUserProfile(fresh);
      editingProfileDraft = null;
      lastShownWarningKey = '';
      state.profiles = await loadProfilesWithPresets();
      state.editingProfileId = fresh.id;
      state.activeProfileId = fresh.id;
      await setSetting('activeProfileId', fresh.id);
      await applyActiveProfileChange(fresh);
      toast(t('profiles.createdToast'), 'ok');
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    } finally {
      profileMutationBusy = false;
    }
  });

  $('#btn-new-profile').addEventListener('click', async () => {
    if (profileMutationBusy) return;
    profileMutationBusy = true;
    try {
      cancelPendingPrecompute();
      const base = stripRedundantRawAudioIfNeeded(collectProfileFromForm(getFormEditingProfile()));
      base.id = `prof-${crypto.randomUUID().slice(0, 8)}`;
      base.name = `${base.name}${t('profiles.newSuffix')}`;
      await saveUserProfile(base);
      editingProfileDraft = null;
      state.profiles = await loadProfilesWithPresets();
      state.editingProfileId = base.id;
      state.activeProfileId = base.id;
      await setSetting('activeProfileId', base.id);
      await applyActiveProfileChange(base);
      toast(t('profiles.duplicatedToast'), 'ok');
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    } finally {
      profileMutationBusy = false;
    }
  });

  $('#btn-delete-profile').addEventListener('click', async () => {
    if (profileMutationBusy) return;
    if (state.profiles.length <= 1) {
      toast(t('profiles.cannotDeleteLast'), 'error');
      return;
    }
    const target = getEditingProfile();
    profileMutationBusy = true;
    try {
      const ok = await confirmAction({
        title: t('profiles.confirmDeleteTitle'),
        message: t('profiles.confirmDelete', { name: target?.name || '' }),
        confirmLabel: t('confirm.deleteBtn'),
      });
      if (!ok) return;
      if (state.profiles.length <= 1 || !target?.id) return;
      cancelPendingPrecompute();
      await deleteUserProfile(target.id);
      editingProfileDraft = null;
      state.profiles = await loadProfilesWithPresets();
      state.activeProfileId = state.profiles[0]?.id || null;
      state.editingProfileId = state.activeProfileId;
      await setSetting('activeProfileId', state.activeProfileId);
      await applyActiveProfileChange(getEditingProfile());
      toast(t('profiles.deletedToast'));
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    } finally {
      profileMutationBusy = false;
    }
  });

  function makeUniqueProfileCopyName(baseName, existingNamesLower) {
    const cleanBase =
      String(baseName || '')
        .trim()
        .replace(/\s*\((?:kopie|copy)(?:\s+\d+)?\)\s*$/i, '')
        .trim() || t('profiles.defaultName');
    const copyWord = t('profiles.copyWord') || 'kopie';
    let n = 1;
    while (true) {
      const candidate = `${cleanBase} (${copyWord} ${n})`;
      if (!existingNamesLower.has(candidate.toLowerCase())) {
        return candidate;
      }
      n += 1;
    }
  }

  $('#btn-import-profile').addEventListener('click', () => $('#file-profile-json').click());
  $('#file-profile-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_PROFILE_JSON_BYTES) {
        throw new Error(`Soubor profilu je příliš velký (max ${Math.round(MAX_PROFILE_JSON_BYTES / (1024 * 1024))} MB).`);
      }
      const imported = JSON.parse(await file.text());
      const rawItems = Array.isArray(imported) ? imported : [imported];
      const currentProfiles = await loadProfilesWithPresets();
      const existingIds = new Set(currentProfiles.map((p) => p.id).filter(Boolean));
      const existingNamesLower = new Set(
        currentProfiles.map((p) => String(p.name || '').trim().toLowerCase()).filter(Boolean)
      );

      const savedEntries = [];
      for (const rawItem of rawItems) {
        if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
          throw new Error('Neplatný objekt profilu');
        }
        const item = sanitizeImportedProfile(rawItem);
        delete item._deleted;
        delete item._source;
        if (item.speaker_embedding_base64) {
          const emb = decodeFloat32NpyBase64(item.speaker_embedding_base64);
          if (emb.length !== 192 || !emb.every(Number.isFinite)) {
            throw new Error('Neplatný 192D embedding v profilu.');
          }
        }
        const hadCollision = Boolean(item.id && existingIds.has(item.id));
        if (!item.id || hadCollision) {
          let nextId = `prof-${crypto.randomUUID().slice(0, 8)}`;
          while (existingIds.has(nextId)) {
            nextId = `prof-${crypto.randomUUID().slice(0, 8)}`;
          }
          item.id = nextId;
        }
        const baseName = String(item.name || '').trim() || t('profiles.defaultName');
        item.name = hadCollision ? makeUniqueProfileCopyName(baseName, existingNamesLower) : baseName;

        existingIds.add(item.id);
        existingNamesLower.add(item.name.trim().toLowerCase());
        await saveUserProfile(item);
        savedEntries.push({ item, hadCollision });
      }
      if (!savedEntries.length) {
        throw new Error('Soubor neobsahuje žádný profil');
      }
      const first = savedEntries[0].item;
      const firstCollision = savedEntries[0].hadCollision;
      state.profiles = await loadProfilesWithPresets();
      state.activeProfileId = first.id;
      state.editingProfileId = first.id;
      await setSetting('activeProfileId', first.id);
      await applyActiveProfileChange(getEditingProfile());
      const hasPre = Boolean(
        first.speaker_embedding_base64 ||
          (Array.isArray(first.speaker_reference_codes) && first.speaker_reference_codes.length)
      );
      const profName = first.name || first.id;
      toast(
        firstCollision
          ? t('profiles.importedCopyToast', { name: profName })
          : hasPre
            ? t('profiles.importedPortableToast', { name: profName })
            : t('profiles.importedToast', { name: profName }),
        'ok'
      );
    } catch (err) {
      toast(t('profiles.importInvalid', { msg: err?.message || err }), 'error');
    }
    e.target.value = '';
  });

  $('#btn-export-profile').addEventListener('click', async () => {
    const btn = $('#btn-export-profile');
    if (btn?.disabled) return;
    const prof = collectProfileFromForm(getFormEditingProfile());
    const hasPrecomputed = Boolean(
      prof.speaker_embedding_base64 ||
        (Array.isArray(prof.speaker_reference_codes) && prof.speaker_reference_codes.length)
    );
    const exportObj = { ...prof };
    if (hasPrecomputed && exportObj.reference_audio_base64) {
      delete exportObj.reference_audio_base64;
    }
    const safeDlId = String(prof.id || 'profile').replace(/[^A-Za-z0-9._-]+/g, '_');
    const filename = `${safeDlId}.profile.json`;
    const jsonText = JSON.stringify(exportObj, null, 2);
    if (btn) btn.disabled = true;
    try {
      const outcome = await exportJsonFile(jsonText, filename);
      if (outcome !== 'cancelled' && hasPrecomputed) {
        toast(t('profiles.exportedPortableToast'), 'ok');
      }
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('#btn-reset-presets').addEventListener('click', async () => {
    const ok = await confirmAction({
      title: t('profiles.confirmResetPresetsTitle'),
      message: t('profiles.confirmResetPresets'),
      confirmLabel: t('confirm.okBtn'),
    });
    if (!ok) return;
    try {
      cancelPendingPrecompute();
      await resetPresetsToDefaults();
      editingProfileDraft = null;
      state.profiles = await loadProfilesWithPresets();
      state.dictionary = await loadDictionaryWithPresets();
      state.activeProfileId = state.profiles[0]?.id || null;
      state.editingProfileId = state.activeProfileId;
      await setSetting('activeProfileId', state.activeProfileId);
      await applyActiveProfileChange(getEditingProfile());
      renderDictionaryList();
      toast(t('profiles.resetPresetsToast'), 'ok');
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    }
  });

  $('#btn-test-profile').addEventListener('click', async () => {
    const btn = $('#btn-test-profile');
    const previewAudio = $('#sample-preview-audio');
    const draft = collectProfileFromForm(getFormEditingProfile());
    const normalized = normalizeTextForTts(draft.test_text, {
      language: draft.language,
      useTextNorm: draft.use_textnorm !== false,
      useCustomDict: draft.use_custom_dict !== false,
      dictionary: state.dictionary,
    });
    if (!normalized) return;

    if (player?.playing) player.pause();
    try {
      previewAudio.pause();
      previewAudio.currentTime = 0;
    } catch {
      /* ignore */
    }

    samplePreviewAbortCtrl?.abort();
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    samplePreviewAbortCtrl = ctrl;

    btn.disabled = true;
    btn.textContent = t('profiles.testGenerating');
    try {
      const expectedWordCount = normalized.trim().split(/\s+/).filter(Boolean).length;
      const { wavBuffer, warnings } = await zonos.synthesizeWav(normalized, draft, {
        bookLanguage: draft.language,
        signal: ctrl?.signal || null,
        expectedWordCount,
      });
      if (ctrl?.signal?.aborted || !$('#dialog-profiles')?.open) {
        return;
      }
      if (warnings?.length) {
        toast(warnings[0], 'info');
      }
      const { wavBuffer: normWav } = processChunkWav(wavBuffer, {
        normalizeLoudness: draft.normalize_chunk_loudness !== false,
        targetLufs: draft.target_lufs ?? -18.0,
        voiceCleanupEnabled: Boolean(draft.voice_cleanup_enabled),
        highpassHz: Number(draft.highpass_hz ?? 85),
        limiterCeilingDb: Number(draft.limiter_ceiling_db ?? -1.5),
        pauseAfterMs: 150,
      });
      if (ctrl?.signal?.aborted || !$('#dialog-profiles')?.open) {
        return;
      }
      if (samplePreviewBlobUrl) {
        URL.revokeObjectURL(samplePreviewBlobUrl);
      }
      samplePreviewBlobUrl = URL.createObjectURL(new Blob([normWav], { type: 'audio/wav' }));
      previewAudio.src = samplePreviewBlobUrl;
      previewAudio.hidden = false;
      await previewAudio.play();
    } catch (err) {
      if (err?.name !== 'AbortError') {
        toast(err?.message || t('profiles.testFailed'), 'error');
      }
    } finally {
      if (samplePreviewAbortCtrl === ctrl) samplePreviewAbortCtrl = null;
      btn.disabled = false;
      btn.textContent = t('profiles.testBtn');
    }
  });

  $('#btn-export-dict').addEventListener('click', async () => {
    const btn = $('#btn-export-dict');
    if (btn?.disabled) return;
    const exportList = serializeDictionaryForExport(state.dictionary);
    if (!exportList.length) {
      toast(t('profiles.dictExportEmpty'), 'info');
      return;
    }
    const jsonText = JSON.stringify(exportList, null, 2) + '\n';
    if (btn) btn.disabled = true;
    try {
      const outcome = await exportJsonFile(jsonText, 'dictionary.json');
      if (outcome !== 'cancelled') {
        toast(t('profiles.dictExportedToast', { count: exportList.length }), 'ok');
      }
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('#btn-sync-dict').addEventListener('click', async () => {
    const btn = $('#btn-sync-dict');
    btn.disabled = true;
    btn.textContent = t('profiles.dictSyncLoading');
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl && typeof setTimeout === 'function' ? setTimeout(() => ctrl.abort(), 8000) : null;
    try {
      const fetchOpts = { cache: 'no-store' };
      if (ctrl) fetchOpts.signal = ctrl.signal;
      let remoteEntries = null;
      let lastErr = null;
      for (const syncUrl of getDictionarySyncUrls()) {
        try {
          const res = await fetch(syncUrl, fetchOpts);
          if (!res.ok) {
            lastErr = new Error(`HTTP ${res.status}`);
            continue;
          }
          const parsed = parseImportedDictionaryJson(await res.text(), []);
          if (!parsed.length) {
            lastErr = new Error(t('profiles.dictImportEmpty'));
            continue;
          }
          remoteEntries = parsed;
          break;
        } catch (err) {
          lastErr = err;
          if (ctrl?.signal?.aborted) break;
        }
      }
      if (!remoteEntries) {
        throw lastErr || new Error(t('profiles.dictImportEmpty'));
      }
      const plan = mergeDictionaryWithRemote(state.dictionary, remoteEntries);
      await syncDictionaryEntriesFromRemote(plan.entriesToSave, plan.supersededIds);
      state.dictionary = await loadDictionaryWithPresets();
      renderDictionaryList();
      await applyDictionaryChange();
      toast(
        t('profiles.dictSyncedToast', {
          added: plan.added,
          updated: plan.updated,
          kept: plan.kept,
        }),
        'ok'
      );
    } catch (err) {
      toast(t('profiles.dictSyncFailed', { msg: err?.message || err }), 'error');
    } finally {
      if (timer !== null && typeof clearTimeout === 'function') {
        clearTimeout(timer);
      }
      btn.disabled = false;
      btn.textContent = t('profiles.dictSyncBtn');
    }
  });

  $('#btn-import-dict').addEventListener('click', () => $('#file-dict-json').click());
  $('#file-dict-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const mode = $('#dict-import-mode').value === 'replace' ? 'replace' : 'merge';
      const parsed = parseImportedDictionaryJson(text, mode === 'merge' ? state.dictionary : []);
      if (!parsed.length) {
        toast(t('profiles.dictImportEmpty'), 'error');
        return;
      }
      if (mode === 'replace') {
        await replaceDictionaryEntries(parsed);
        state.dictionary = await loadDictionaryWithPresets();
        toast(t('profiles.dictImportedReplaceToast', { count: parsed.length }), 'ok');
      } else {
        const existingIds = new Set(state.dictionary.map((item) => item.id));
        const updated = parsed.filter((item) => existingIds.has(item.id)).length;
        const added = parsed.length - updated;
        await saveDictionaryEntries(parsed);
        state.dictionary = await loadDictionaryWithPresets();
        toast(
          t('profiles.dictImportedMergeToast', {
            count: parsed.length,
            added,
            updated,
          }),
          'ok'
        );
      }
      renderDictionaryList();
      await applyDictionaryChange();
    } catch (err) {
      toast(t('profiles.dictImportInvalid', { msg: err?.message || err }), 'error');
    } finally {
      e.target.value = '';
    }
  });

  $('#btn-add-dict').addEventListener('click', async () => {
    const addBtn = $('#btn-add-dict');
    if (addBtn.disabled) return;
    const pattern = $('#dict-pattern').value.trim();
    const replacement = $('#dict-replacement').value;
    const matchType = $('#dict-match-type').value;
    if (!pattern) return;
    const caseSensitive = matchType === 'regex' ? inferRegexCaseSensitive(pattern) : false;
    if (matchType === 'regex') {
      try {
        validateSafeRegexPattern(pattern, caseSensitive);
      } catch (err) {
        toast(err?.message || String(err), 'error');
        return;
      }
    }
    addBtn.disabled = true;
    try {
      await saveDictionaryEntry({
        pattern,
        replacement,
        match_type: matchType,
        case_sensitive: caseSensitive,
        language: '*',
        stage: 'before_norm',
        enabled: true,
      });
      $('#dict-pattern').value = '';
      $('#dict-replacement').value = '';
      state.dictionary = await loadDictionaryWithPresets();
      renderDictionaryList();
      await applyDictionaryChange();
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    } finally {
      addBtn.disabled = false;
    }
  });

  $('#btn-clear-audio-cache').addEventListener('click', async () => {
    const ok = await confirmAction({
      title: t('library.confirmClearAudioTitle'),
      message: t('library.confirmClearAudio'),
      confirmLabel: t('confirm.deleteBtn'),
    });
    if (!ok) return;
    try {
      abortActiveChapterExport();
      await clearAllAudioCache();
      await refreshChapterCacheBadge();
      await refreshAudioCacheClearButtonLabel();
      toast(t('library.audioCacheCleared'));
    } catch (err) {
      toast(t('app.actionFailed', { msg: err?.message || String(err) }), 'error');
    }
  });

  document.querySelectorAll('dialog').forEach((d) => {
    d.addEventListener('close', () => tryApplyPendingAppUpdate());
  });
}

init().catch((err) => console.error(t('app.startErrorLog'), err));
