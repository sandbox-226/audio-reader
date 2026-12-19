# EPUB Reader & ZONOS3-Mini WebGPU — User Manual

> Complete user and reference guide for the browser-based EPUB reader [`index.html`](index.html) that converts and reads `.epub` books aloud directly in your browser. If any technical term feels unfamiliar, check the [Plain-English Glossary for Beginners](#11-plain-english-glossary-for-beginners) at the end.

---

## Table of Contents

1. [100% Local Processing, Privacy & Offline Mode](#1-100-local-processing-privacy--offline-mode)
2. [Where Data Is Stored in Your Browser](#2-where-data-is-stored-in-your-browser)
3. [Reader Interface, Library & Appearance](#3-reader-interface-library--appearance)
4. [Audiobook Player, Lock-Screen Listening & Chapter MP3 Export](#4-audiobook-player-lock-screen-listening--chapter-mp3-export)
5. [WebGPU Model & Performance Settings](#5-webgpu-model--performance-settings)
6. [Voice Profiles — Complete Guide to All Settings](#6-voice-profiles--complete-guide-to-all-settings)
   - [Profile Management & Default Presets](#61-profile-management--default-presets)
   - [Identity, Voice Source & Language](#62-identity-voice-source--language)
   - [Voice Cloning, Precomputing & VRAM Limits](#63-voice-cloning-precomputing--vram-limits)
   - [Speech Generation Parameters (Sampling)](#64-speech-generation-parameters-sampling)
   - [Alignment, Loudness (LUFS) & Text Preprocessing](#65-alignment-loudness-lufs--text-preprocessing)
   - [Text Chunking & Reading Pauses](#66-text-chunking--reading-pauses)
   - [Voice Style & Expression (Steering — 36 Controls)](#67-voice-style--expression-steering--36-controls)
   - [Profile Test Passage](#68-profile-test-passage)
7. [Custom Pronunciation Dictionary](#7-custom-pronunciation-dictionary)
8. [Behavior When Editing During Active Playback](#8-behavior-when-editing-during-active-playback)
9. [How It Works Under the Hood (Pipeline & Cache Keys)](#9-how-it-works-under-the-hood-pipeline--cache-keys)
10. [Mobile Tips (iOS / Android) & Troubleshooting](#10-mobile-tips-ios--android--troubleshooting)
11. [Plain-English Glossary for Beginners](#11-plain-english-glossary-for-beginners)

---

## 1. 100% Local Processing, Privacy & Offline Mode

This web reader is built as a **pure client-side Progressive Web App (PWA)**. Everything runs **100% locally inside your browser on your own device**:

* **EPUB unpacking & parsing** — the ZIP archive and chapter XHTML files are parsed directly in browser memory (`js/epub.js`); your books are never uploaded anywhere.
* **Text normalization & pronunciation dictionary** — converting numbers, dates, currencies, units, ordinals, and custom dictionary replacements happens locally in JavaScript (`js/text-norm.js`).
* **Neural speech synthesis (ZONOS3-Mini)** — in the default **WebGPU** mode, both the speech model and audio codec run directly on your computer's or phone's GPU inside background Web Workers (`web-engine/worker.js`, `web-engine/codec-worker.js`).
* **Audio post-processing (LUFS + pauses + MP3)** — loudness leveling (ITU-R BS.1770), optional anti-rumble filter & dynamic envelope limiter, inserting sentence/paragraph/chapter silences, and compressing into 128 kbps mono MP3 (`vendor/lamejs.js`) all run locally (`js/audio-norm.js`).
* **Chapter export & saved library** — stay strictly inside your browser's local storage (IndexedDB / OPFS).

### When does the app use the network?
1. **Loading the app shell & updates** — downloading the static web app files from the page URL you opened.
2. **One-time download of ZONOS3-Mini weights** — on first launch in WebGPU mode, your browser downloads the neural model files (`backbone` + `zac`, ~**1.0 GB**) from the URL configured in **WebGPU model weights source** (Hugging Face by default; the page sends `meta name="referrer" content="no-referrer"` so CDN requests succeed cleanly). Once downloaded, the weights stay persisted in your browser's Cache Storage (`zonos3-web-models-v6`) and **the app works fully offline afterwards**.
3. **Optional Remote / LAN Server mode** — if you are on an older phone without WebGPU support, you can explicitly switch to your own **remote / LAN server**. Only in this mode are text chunks and profile settings sent to the server URL you enter (such as your own computer on local Wi-Fi or Tailscale).

> [!NOTE]
> In WebGPU mode, your `.epub` books, uploaded voice samples, precomputed voices, profiles, and dictionary rules are never sent to any external server.

---

## 2. Where Data Is Stored in Your Browser

The browser keeps app state across three separate local storage mechanisms (`js/storage.js`):

| Storage | Name / Store | What it holds | Notes |
|---|---|---|---|
| **IndexedDB** (`epub-zonos-reader-v1`) | `books` | Uploaded `.epub` metadata (ID, title, author, language, chapter & word counts) | Stored permanently until you delete the book in **Library**; raw binary bytes and cover image live separately in `book_blobs`. |
| **IndexedDB** | `book_blobs` | Raw binary `.epub` file bytes and cover image (`coverDataUrl`) per stored book | Loaded only when needed so opening **Library** and updating metadata stay instant. |
| **IndexedDB** | `book_progress` | Saved reading position (`chapterIndex`, `chunkIndex`) per book | Stored separately so updating progress never rewrites the whole EPUB file. |
| **IndexedDB** | `profiles` | All saved and edited voice profiles | Initial presets are loaded on first launch from [`presets/profiles.json`](presets/profiles.json). |
| **IndexedDB** | `dictionary` | Custom pronunciation & replacement rules | Initial rules are loaded from [`presets/dictionary.json`](presets/dictionary.json). |
| **IndexedDB** | `audio_cache` | Generated & normalized MP3 chunks | Automatic **LRU eviction above configurable limit** (`200 MB – 10 GB`, default **1 GB**; the active chapter is protected during cleanup). |
| **IndexedDB** | `audio_cache_meta` | Lightweight metadata for `audio_cache` (byte size, last access timestamp for LRU, book/chapter IDs) | Refreshed on cache hits so true LRU eviction and instant stats run without reading MP3 blobs. |
| **IndexedDB** | `settings` | Active profile, interface language (`uiLang`), font size, theme, model mode, URLs, lookahead, cooldown, MP3 cache limit, Wake Lock | Lightweight UI preferences. |
| **Cache Storage** | `epub-zonos-shell-1.23` | App files (HTML, CSS, JS, icons, presets, WebGPU engine) | Managed by Service Worker (`sw.js`). Old shell caches are removed automatically on updates. |
| **Cache Storage** | `zonos3-web-models-v6` | Downloaded WebGPU model weights (~1.0 GB + optional encoders) | **Never deleted** automatically during app updates or shell cache resets. |
| **OPFS** | temporary export file | Sequentially streamed MP3 file during chapter export | Minimizes RAM usage; cleaned immediately on abort or within 15 minutes / next export after download (leaving time for the iOS Share Sheet). |
| **sessionStorage** | `epub_reader_auto_updated_to` | Version targeted by the last automatic SW update reload | Reload loop guard within the current browser session. |

### Where and How to Clear Cache & Stored Data

| What you want to clear / reset | Where to click | What gets removed | What stays untouched |
|---|---|---|---|
| **All cached chunk MP3 audio** | **`📚 Library`** → `🧹 Clear generated chunk audio cache` | All cached MP3 chunks in `audio_cache` (frees space up to your `200 MB – 10 GB` limit) | Uploaded `.epub` books, reading positions, profiles, dictionary, and the ~1 GB WebGPU model |
| **One specific book** | **`📚 Library`** → `Delete` on that book | Book `.epub` file, its reading bookmark, and its cached MP3 chunks | Other books, voice profiles, dictionary, and the WebGPU model |
| **Downloaded WebGPU model (~1 GB)** | **`WebGPU: ...`** → `🗑 Clear model from disk cache` | Model weights & encoders in Cache Storage (`zonos3-web-models-*`) | Books, bookmarks, voice profiles, dictionary, and chunk MP3 audio cache |
| **Old app version (shell cache only)** | **Pull-to-Refresh** (pull down at top of page) | Temporary app shell files (`epub-zonos-shell-*`) and loads latest version | Downloaded ~1 GB model, books, profiles, dictionary, and chunk MP3 cache |
| **Precomputed voice inside a profile** | **`🎙 Voices`** → `✕ Clear precomputed voice` | Saved 192D embedding and reference codes in that profile | All other profile settings and everything else |
| **Reset profiles & dictionary to defaults** | **`🎙 Voices`** → `↺ Restore project defaults` | Clears custom edits to profiles & dictionary and restores project presets | Uploaded books, bookmarks, and the WebGPU model |
| **Complete factory reset** | Browser settings (*Clear site data*) | Everything stored for this site (IndexedDB, Cache Storage, OPFS, sessionStorage) | — |

---

## 3. Reader Interface, Library & Appearance

### Top Bar
* **`☰ Chapters`** — opens/closes the side drawer showing the book's table of contents, title, author, and cover image.
* **`📂 Open EPUB`** — picks an `.epub` file from your computer or phone (you can also drag & drop an `.epub` file anywhere onto the reader window). The book is saved locally in IndexedDB and opens immediately.
* **`📚 Library`** — lists saved books with author, current chapter, and word count. Lets you **Open** a book, click **`💾 MP3`** to immediately download all cached chapter MP3s from the index for the currently selected voice profile (1 MP3 per chapter, no synthesis or completeness check), **Delete** it (removes book, progress, and its cached chunks), or click **`🧹 Clear generated chunk audio cache`** to free space without deleting your books or profiles.
* **`🎙 Voices`** — opens the **Voice Profiles & Pronunciation Dictionary** dialog.
* **Model status pill (`WebGPU: ...`)** — shows live status (e.g., *Not loaded*, *Cached (click)*, *Ready*, *Server connected*) and opens **ZONOS3-Mini Model (WebGPU & Disk Cache)**.
* **`A−` / `A+`** — decreases or increases reader text size (saved automatically).
* **`◐`** — cycles the reader color theme: **Sepia → Light → Dark**.
* **`🇨🇿 CZ / 🇬🇧 EN`** — switches the interface language. If the built-in sample book is currently open, it switches to the matching Czech/English demo chapter as well.

### Reading & Text Interaction
* **Tap or click any paragraph** in an open chapter to start reading aloud immediately from the chunk containing that paragraph.
* Currently spoken paragraphs highlight automatically and scroll smoothly into view.
* On the welcome screen (before opening an `.epub`), tap **`📖 Open sample chapter`** to test TTS right away on the built-in demo chapter.

### App Updates (Pull-to-Refresh & Service Worker)
* On mobile or in an installed PWA window, **pull down** at the top of the screen (*Pull down to refresh → Release to load latest version*).
* The app clears only its shell cache `epub-zonos-shell-*` (**keeping the ~1 GB downloaded model `zonos3-web-models-*` intact**), activates the newest version, and reloads.
* If a background update arrives while you are actively listening, prebuffering a chapter, exporting an MP3, precomputing a voice, or editing inside an open dialog, **the page will not auto-reload**, avoiding any interruption.

---

## 4. Audiobook Player, Lock-Screen Listening & Chapter MP3 Export

The bottom player bar appears once a book (or sample chapter) is open:

* **`⏮` / `▶ Play` (`⏸ Pause`) / `⏭`** — jump to previous chunk, play/pause, or jump to next chunk. At the start or end of a chapter, smoothly navigates to the previous or next chapter.
* **Status display** — shows `Ch. X/Y · Chunk A/B`, cached count (`Cached: N/M`), and `Synthesizing…` progress during synthesis.
* **Quick voice selector** — switches the active voice profile immediately; if playback is running, it briefly pauses, rebuilds the chapter around the same paragraph, and **automatically resumes with the new voice**.
* **Playback speed (`0.85×` to `1.5×`)** — adjusts playback rate in the browser while preserving natural vocal pitch (`preservesPitch = true`), without regenerating cached chunks.

### `📱 Prebuffer chapter`
* Pre-renders every chunk in the current chapter from start to finish and saves all of them as MP3 into IndexedDB (`audio_cache`).
* Keeps **Wake Lock** active while prebuffering and honors your configured **pause between cached chunk syntheses (cooldown)**.
* **Why this matters on iPhone / iPad / Android:** Mobile operating systems throttle background GPU/WebGPU computation as soon as the screen locks. Prebuffering the chapter while the phone is unlocked ensures locked-screen playback reads purely from pre-rendered MP3s, keeps the media session alive via a silent `keepalive` audio loop, and supports Lock Screen & headphone controls (Play/Pause, Next/Previous chunk, ±10 s seek via MediaSession API).
* Tap the button again any time (`⏹ Stop prebuffering`) to cancel prebuffering early.

### `⬇ Chapter MP3`
* Synthesizes any remaining uncached chunks in the current chapter, stitches their **128 kbps CBR MP3** frames together, and downloads `<chapter-title>.mp3` (or opens the native Share Sheet on iOS).
* Uses OPFS streaming (`js/opfs-writer-worker.js`) when available so long chapters consume very little RAM, and automatically falls back to safe in-memory assembly otherwise.

### `💾 MP3` in Library (Bulk export of cached chapters)
* In the **`📚 Library`** modal, each saved book has a **`💾 MP3`** button for fast batch downloading of everything already cached in browser storage for that book.
* **How it works:** Scans only the IndexedDB cache index (`audio_cache_meta` / `audio_cache`) for that book and the **currently selected voice profile** — **without parsing the `.epub`, synthesizing missing parts, or checking chapter completeness or metadata** (if a chunk has multiple versions after dictionary edits, the newest cached version is kept automatically).
* **Output:** Produces **1 MP3 file per cached chapter** (`01_<book-title>.mp3`, `02_<book-title>.mp3`, …). On desktop, files download sequentially; on iOS, multiple chapters are streamed via OPFS into **one uncompressed `.zip` archive** (`<book-title>.zip` — save once, tap once in Files to unzip). If the WebGPU model is currently loaded in RAM, the app temporarily unloads it before bulk iOS ZIP export (keeping the disk cache intact) so each archive can hold up to **~450 MB** (~7.5 h of audio) before splitting into additional ZIP parts. If nothing is cached yet for the active voice, an info toast is shown without running synthesis.

> **Confirmation & safety guards:** Deleting books, clearing audio or model caches, deleting a voice profile, and resetting defaults all ask for confirmation first. Clearing the cached WebGPU model is also blocked while playback, model loading, or export is active.

---

## 5. WebGPU Model & Performance Settings

Click the **`WebGPU: ...`** status pill in the top bar to open **ZONOS3-Mini Model (WebGPU & Disk Cache)**.

| Setting | Options / Range | Default | What it does |
|---|---|---|---|
| **Speech synthesis mode** | `webgpu` / `remote` | `webgpu` | **WebGPU:** 100% local in browser.<br>**Remote / LAN:** sends synthesis requests to a ZONOS3-Mini server you run elsewhere (ideal for older phones without WebGPU). |
| **WebGPU model weights source** | HTTPS URL | `https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/main/web/` | Base URL used once to download `zonos3-web-v1` shards into Cache Storage. Shown in WebGPU mode. |
| **Running ZONOS3-Mini server URL** | URL (`http://` or `https://`) | `http://127.0.0.1:1919` | Address of your local / LAN / Tailscale server (shown in `remote` mode). Displays a privacy notice and warns if an HTTPS page points to a plain `http://` LAN address (Mixed Content). |
| **Chunks generated ahead (lookahead)** | `1` – `30` | `4` | How many upcoming chunks are synthesized in the background while you listen. Higher values add buffer against pauses at the cost of sustained GPU load. |
| **Pause between cached chunk syntheses (s)** | `0` – `10` (step `0.5`) | `0` | Background *cooldown* wait between finishing one prebuffered/lookahead chunk and starting the next. Setting **`2–6 s`** on mobile significantly reduces heat and battery drain. The currently playing chunk starts immediately without cooldown. |
| **MP3 audio disk cache limit (MB)** | `200` – `10240` (`200 MB – 10 GB`) | `1024` (`1 GB`) | Maximum size of pre-rendered MP3 chunks stored in IndexedDB (`audio_cache`). When exceeded, the oldest chunks outside the active chapter are automatically evicted (LRU). |
| **Keep screen awake while generating (Wake Lock)** | On / Off | On | Prevents the phone from auto-locking mid-generation while playing or prebuffering. |

### Diagnostics & Actions
* **Status banners** display WebGPU adapter detection, max GPU buffer size, remaining browser storage quota, and whether the base model weights are already cached on disk.
* **`⚡ Load / Prepare ZONOS3-Mini Model`** — downloads (or loads from disk cache) and initializes the model on your GPU with live percentage progress.
* **`🗑 Clear model from disk cache`** — deletes `zonos3-web-models-*` from Cache Storage (frees ~1 GB, e.g., before re-downloading).

---

## 6. Voice Profiles — Complete Guide to All Settings

Open via **`🎙 Voices`**. Each profile stores voice selection, synthesis tuning, timbre/emotion sliders, chunk splitting rules, and reading pauses.

### 6.1 Profile Management & Default Presets
* **Profile chips (top bar)** — click any chip to select and edit that profile.
* **`+ New`** — creates a clean new profile with default parameters.
* **`Duplicate`** — copies the current profile so you can experiment without overwriting the original.
* **`📥 Import JSON` / `📤 Export JSON`** — import or export a profile `.json` file. When a profile has a precomputed embedding or reference codes, export creates a **portable JSON profile without a bulky WAV file**, requiring **0 MB extra VRAM** on mobile.
* **`↺ Restore project defaults`** — resets profiles and dictionary back to [`presets/profiles.json`](presets/profiles.json) and [`presets/dictionary.json`](presets/dictionary.json).
* **`↺ Reset to defaults`** — resets form parameters for the edited profile to new-profile defaults while keeping its name and voice source (saved permanently only when you click Save).
* **`💾 Save and activate profile`** — saves edits to IndexedDB, activates the profile, rebuilds the current chapter (cleanly pauses active playback if running), and closes the **Voices** dialog.
* **`Delete profile`** — removes the selected profile (cannot delete the last remaining profile).

**Built-in default presets:**
* **`Custom M1 - hluboký`** — deep male baritone (`Rupert`), Czech, LACI enabled, temperature `0.55`, depth (`texture.deep: 2.55`), authority (`1.2`), studio cleanliness (`1.5`), lower pitch (`-0.45`), and slightly longer chunks (`52` words / `720` chars).
* **`Custom F1`** — balanced female narration (`Ananya`), Czech, LACI enabled, temperature `0.3`, seed `1`, expressive delivery (`4.15`).

### 6.2 Identity, Voice Source & Language
* **Profile name** — display name shown in the player bar dropdown and profile editor.
* **Voice source (`speaker_mode`)**:
  * `Built-in ZONOS3 voice` (`builtin`) — chooses among **30 built-in voices** across British, American, Irish, German, French, Italian, Spanish, Portuguese, Hindi, Korean, Chinese, and Telugu speakers (all can speak whichever reading language you pick).
  * `Clone from reference audio` (`clone`) — clones a voice from an uploaded audio clip (`.wav`, `.mp3`, `.m4a`, `.ogg`) or precomputed voice data.
* **Built-in voice (or fallback) (`speaker_id`)** — picks the built-in voice; in clone mode, acts as fallback if no sample or precomputed data is attached.
* **Reading language (`language`)** — supports **14 languages**: Czech (`cs`), Slovak (`sk`), English US (`en_us`), English UK (`en_gb`), German (`de`), Polish (`pl`), French (`fr_fr`), Spanish (`es`), Italian (`it`), Portuguese (`pt_br`), Ukrainian (`uk`), Japanese (`ja`), Korean (`ko`), Chinese (`cmn`). Controls both model pronunciation and text/dictionary rules.

### 6.3 Voice Cloning, Precomputing & VRAM Limits
The app inspects your GPU buffer limit (`maxBufferBytes`) and free browser storage quota and enables cloning tiers accordingly:

* **Voice conditioning mode (`conditioning_mode`)**:
  * `Auto` (`auto`) — recommended default. Uses the highest-fidelity compatible cloning tier for your device, and automatically switches to `embedding` whenever you adjust any slider in *Voice timbre, pitch & character* (`raw`).
  * `Speaker embedding (192D)` (`embedding`) — captures vocal identity into a tiny **192-dimensional vector (~1 KB)**. Needs only a ~45 MB encoder and works down to **256 MB** GPU buffer limits (running in an isolated GPU device and freeing VRAM immediately afterwards on `≤ 1024 MB` devices). Supports all timbre and emotion controls.
  * `Reference prefix (~2.8 GB)` (`reference`) — highest clone fidelity using full reference codes (~15 KB). Computing codes directly from a WAV file in the browser requires a **`> 2048 MB`** GPU limit and **`~2.75 GiB`** of headroom + storage. **Tip:** you can precompute reference codes on a desktop computer, export the portable JSON profile, and play it on an iPhone/Android with **0 MB extra VRAM** and without downloading the 2.8 GB encoder!

* **Precomputing controls:**
  * **Reference audio upload (`.wav / .mp3 / .m4a / .ogg`)** — attaches your sample and automatically extracts a 192D embedding where supported.
  * **`⚡ Precompute embedding`** — computes the ~1 KB 192D vector once (up to 15 s of audio in an isolated GPU context) and embeds it in the profile.
  * **`🎯 Precompute reference`** — computes ~15 KB reference codes once on a capable GPU and frees VRAM right away.
  * **`✕ Clear precomputed voice`** — removes saved precomputed embedding and reference codes from the profile.

> [!TIP]
> If precomputing hits a GPU out-of-memory error (**WebGPU OOM**) while the main ZONOS3 model is already loaded, **reload the page** and precompute your voice **before** loading the main model.

### 6.4 Speech Generation Parameters (Sampling)

| Parameter | Range | Default | Recommended | Effect on speech |
|---|---|---|---|---|
| **Temperature** (`temperature`) | `0` – `1.5` (step `0.05`) | `0.75` | `0.55–0.85` | Controls expressiveness vs predictability. Lower = calmer, steadier reading with fewer slips; higher = livelier intonation, higher chance of mispronunciation. |
| **Top-p** (`top_p`) | `0.1` – `1.0` (step `0.02`) | `0.69` | `0.60–0.85` | Nucleus sampling — keeps only the most likely audio tokens whose probabilities sum to `p`. |
| **Top-k** (`topk`) | `0` – `500` (step `1`) | `80` | `40–100` (`0` = off) | Restricts each step to the top `k` candidates, filtering out stray noise artifacts. |
| **Repetition penalty** (`repetition_penalty`) | `1.0` – `5.0` (step `0.1`) | `2.4` | `2.0–2.8` (`1.0` = off) | Discourages stuttering or looping syllables across a 96-step window. |
| **Voice fidelity (CFG)** (`speaker_cfg_scale`) | `0.0` – `5.0` (step `0.1`) | `1.0` | `1.0` (off), clone `1.0–1.5` | Classifier-Free Guidance strength toward the target voice. Higher values hold timbre tighter but can sound strained. **Automatically locked to `1.0` when LACI is enabled.** |

### 6.5 Alignment, Loudness (LUFS) & Text Preprocessing

* **`LACI alignment (prevents skipped words)` (`laci`)** *(on by default for presets and new profiles)*
  Helps keep speech aligned on longer passages so words or sentence endings are not skipped. Requires `CFG = 1.0` (automatically enforced in the form). The app also verifies LLM word-count parity and automatically retries or splits truncated takes by sentence.
* **`Normalize chunk loudness (LUFS)` (`normalize_chunk_loudness`)** *(on by default)*
  Measures active speech loudness per chunk (with ITU-R BS.1770 silence gating) and levels every chunk cleanly through a soft peak limiter so volume stays consistent throughout the book.
* **`Target loudness (LUFS)` (`target_lufs`)** *(range `-26` to `-13`, step `0.5`, default `-18.0`)*
  Target loudness when normalization is on (`-20` to `-16 LUFS` recommended; `-18.0` is the audiobook standard).
* **`Speaker audio cleanup (anti-rumble filter + dynamic limiter)` (`voice_cleanup_enabled`)** *(off by default)*
  When checked, reveals two tunable controls tailored against muddiness and rasp on small mobile speakers (such as iPhone):
  * **`Anti-rumble high-pass cutoff (Hz)` (`highpass_hz`)** *(range `40–200 Hz`, step `5 Hz`, default `85 Hz`)* — 2nd-order Butterworth high-pass filter applied before LUFS measurement to attenuate deep sub-bass energy below the threshold (tiny phone speakers cannot reproduce sub-100 Hz bass and distort when trying).
    * *Lower value (`40–70 Hz`):* preserves more low bass and vocal body — sounds fuller on headphones, though deep voices may still boom or trigger the phone speaker's built-in limiter.
    * *Higher value (`110–200 Hz`):* aggressively clears muddiness and takes load off tiny speakers; above ~`130–150 Hz`, voices start sounding noticeably thinner or "telephone-like" (especially deep male voices).
    * *Recommended:* `80–100 Hz` for general narration, or `105–120 Hz` for very bass-heavy voices on a mobile speaker.
  * **`Dynamic limiter ceiling (dBFS)` (`limiter_ceiling_db`)** *(range `-6.0` to `-0.5 dBFS`, step `0.5 dBFS`, default `-1.5 dBFS`)* — smooth lookahead envelope limiter (~6 ms lookahead, ~60 ms release) that replaces `tanh` peak waveshaping and lowers gain cleanly across loud transients without adding upper-mid harmonic rasp.
    * *Lower (more negative) value (`-6.0` to `-3.0 dBFS`):* leaves generous headroom below `0 dBFS`, preventing MP3 inter-sample overshoots and keeping phone speakers clean, though overall output is quieter and loud `target_lufs` values get compressed more noticeably (less dynamic range).
    * *Higher value (closer to `0 dBFS`, i.e. `-1.0` to `-0.5 dBFS`):* allows louder peaks and preserves livelier dynamics on headphones, but leaves minimal headroom for MP3 encoding and can still trigger rasp on a mobile speaker at high volume or high `target_lufs`.
    * *Recommended:* `-2.0` to `-1.5 dBFS` (paired with `-18` to `-16 LUFS`).
* **`Text normalization` (`use_textnorm`)** *(on by default)*
  Expands written symbols into spoken forms before synthesis (tuned especially for Czech and common international formats):
  * strips soft hyphens (`\u00ad`),
  * decimals (`3,05` → *tři celé nula pět*, `1,5` → *jedna celá pět*),
  * dates (`15. 3. 2026`) & times (`6:05`),
  * currencies & percentages (`249 Kč`, `50 €`, `$24,90`, `12 %`),
  * temperatures & units (`-5 °C`, `120 km/h`, `50 km`, `5 hod. 30 min.`, `10 tis.`, `2 mil.`),
  * ordinals (`20. století`, `3. kapitola`).
* **`Custom pronunciation & replacement dictionary` (`use_custom_dict`)** *(on by default)*
  Enables or disables rules from your custom dictionary for this profile.

### 6.6 Text Chunking & Reading Pauses

Chapters are split into balanced chunks: overly tiny chunks sound choppy, while huge chunks take longer to start and risk alignment drift.

| Setting | Range | Default | Recommended | Description |
|---|---|---|---|---|
| **Min words per chunk** (`min_chunk_words`) | `0` – `200` (step `2`) | `48` | `35–60` | Short adjacent paragraphs are merged into one voice chunk until reaching at least this word count (without exceeding max chars). |
| **Max chars per chunk** (`max_chunk_chars`) | `80` – `1800` (step `20`) | `680` | `500–800` | Maximum normalized character length per chunk. Longer paragraphs split cleanly at sentence boundaries. |
| **Pause between sentences (ms)** (`sentence_pause_ms`) | `0` – `3000` (step `50`) | `250` | `200–400` | Silence appended after mid-paragraph chunks (`1000 ms = 1 second`). |
| **Pause between paragraphs (ms)** (`paragraph_pause_ms`) | `0` – `5000` (step `50`) | `650` | `550–900` | Longer pause appended at the end of a paragraph. |
| **Pause between chapters (ms)** (`chapter_pause_ms`) | `0` – `8000` (step `100`) | `1400` | `1000–2000` | Pause appended after the final chunk of a chapter. |

> [!IMPORTANT]
> Changing **Min words**, **Max chars**, or any **Pause** updates the profile signature, re-chunks the chapter, and synthesizes fresh audio with the updated timing.

### 6.7 Voice Style & Expression (Steering — 36 Controls)

Steering sliders shape vocal traits and performance without needing another voice recording. **`Reset controls`** returns all 36 sliders to `0`.

#### Group 1: Voice timbre, pitch & character (`raw` — 11 controls)
> Modifies the speaker embedding directly. In **Auto** conditioning mode, any non-zero slider here switches synthesis to `embedding` (locked in manual `Reference prefix` mode).

| Control ID | UI Label | Range | Step | Direction |
|---|---|---|---|---|
| `pitch.pitch` | Voice pitch | `-3.0` .. `+3.0` | `0.05` | deeper (−) ↔ higher (+) |
| `pitch.pitch_range` | Intonation range | `-3.0` .. `+3.0` | `0.05` | monotone (−) ↔ melodic (+) |
| `identity.age` | Voice age | `-3.0` .. `+3.0` | `0.05` | younger (−) ↔ older (+) |
| `identity.gender` | Voice gender | `-3.0` .. `+3.0` | `0.05` | male (−) ↔ female (+) |
| `texture.deep` | Depth & richness | `0.0` .. `+6.0` | `0.05` | 0 ↔ + deeper chest resonance |
| `texture.husky` | Husky / velvety voice | `0.0` .. `+6.0` | `0.05` | 0 ↔ + slightly husky, warm tone |
| `texture.soft` | Softness & gentleness | `0.0` .. `+6.0` | `0.05` | 0 ↔ + intimate, soft delivery |
| `texture.authoritative` | Authority & charisma | `0.0` .. `+6.0` | `0.05` | 0 ↔ + firm, commanding voice |
| `texture.shrill` | Brightness / sharpness | `0.0` .. `+6.0` | `0.05` | 0 ↔ + sharper, brighter tone |
| `texture.raspy` | Raspiness | `0.0` .. `+6.0` | `0.05` | 0 ↔ + rougher, grittier timbre |
| `room.clean` | Studio cleanliness | `-4.0` .. `+6.0` | `0.05` | telephone (−) ↔ clean studio (+) |

#### Group 2: Acting delivery, tempo & clarity (`attnres_source` — 15 controls)
> Operates on hidden model layers — **works in every voice conditioning mode** (including Reference prefix).

| Control ID | UI Label | Range | Step | Direction |
|---|---|---|---|---|
| `expressive.expressive` | Acting expressiveness | `-16.0` .. `+16.0` | `0.05` | flat reading (−) ↔ lively delivery (+) |
| `delivery.tempo` | Speaking tempo | `-3.0` .. `+3.0` | `0.05` | slower (−) ↔ faster (+) |
| `delivery.conversational` | Conversational tone | `-5.0` .. `+5.0` | `0.05` | book reading (−) ↔ conversational (+) |
| `disfluency.disfluent` | Disfluency / hesitation | `-8.0` .. `+20.0` | `0.05` | fluent (−) ↔ hesitant with pauses (+) |
| `mood.clarity` | Pronunciation clarity | `-2.0` .. `+2.0` | `0.05` | relaxed (−) ↔ very crisp (+) |
| `mood.articulation` | Consonant articulation | `-2.0` .. `+2.0` | `0.05` | softer (−) ↔ crisp articulation (+) |
| `delivery.loud` | Loud projection | `-3.0` .. `+4.0` | `0.05` | 0 ↔ + emphatic, louder delivery |
| `delivery.whisper` | Whisper | `-3.0` .. `+4.0` | `0.05` | 0 ↔ + quiet whispered delivery |
| `delivery.pitch` | Delivery pitch | `-2.0` .. `+2.0` | `0.05` | lower register (−) ↔ higher (+) |
| `emphasis_nv_nodur.emphasis` | Word emphasis | `0.0` .. `+6.0` | `0.05` | 0 ↔ + stronger word stress |
| `mood.valence` | Overall mood valence | `-6.0` .. `+6.0` | `0.05` | serious / negative (−) ↔ positive (+) |
| `mood.arousal` | Energy & arousal | `-6.0` .. `+6.0` | `0.05` | calm (−) ↔ excited (+) |
| `mood.dominance` | Delivery dominance | `-2.0` .. `+2.0` | `0.05` | submissive (−) ↔ dominant (+) |
| `mood.tempo` | Emotional pace | `-2.0` .. `+2.0` | `0.05` | measured (−) ↔ brisk (+) |
| `mood.loudness` | Emotional loudness | `-2.0` .. `+2.0` | `0.05` | quieter (−) ↔ louder (+) |

#### Group 3: Moods & specific emotions (`attnres_source` — 10 controls)
> Collapsed by default; expand for dramatic scenes or emotional character narration.

| Control ID | UI Label | Range | Step | Direction |
|---|---|---|---|---|
| `emotions.cute` | Cute / anime nuance | `0.0` .. `+3.0` | `0.05` | 0 ↔ + cute, younger expression |
| `emotions.serene` | Calm & serene | `0.0` .. `+8.0` | `0.05` | 0 ↔ + calm, composed tone |
| `emotions.happy` | Happiness | `0.0` .. `+6.0` | `0.05` | 0 ↔ + cheerful, smiling voice |
| `emotions.sad` | Sadness | `0.0` .. `+8.0` | `0.05` | 0 ↔ + melancholic, sad tone |
| `emotions.angry` | Anger | `0.0` .. `+6.0` | `0.05` | 0 ↔ + angry, sharp tone |
| `emotions.surprised` | Surprise | `0.0` .. `+3.0` | `0.05` | 0 ↔ + astonished delivery |
| `emotions.fearful` | Fear & apprehension | `0.0` .. `+3.0` | `0.05` | 0 ↔ + fearful, hesitant delivery |
| `emotions.scared` | Scared | `0.0` .. `+14.0` | `0.05` | 0 ↔ + frightened, trembling tone |
| `emotions.disgusted` | Disgust | `0.0` .. `+3.0` | `0.05` | 0 ↔ + dismissive, disgusted tone |
| `emotions.confused` | Confusion / doubt | `0.0` .. `+4.0` | `0.05` | 0 ↔ + uncertain, questioning tone |

### 6.8 Profile Test Passage
* **Profile test passage** + **`▶ Play test sample`** renders and plays a short preview using **your unsaved form tweaks right away** (with active dictionary, text normalization, and LUFS).
* If an audiobook is currently playing, clicking **`▶ Play test sample`** automatically pauses playback so the two audio streams never overlap and the sample doesn't wait behind lookahead tasks.

---

## 7. Custom Pronunciation Dictionary

Located at the bottom of the **`🎙 Voices`** dialog. Fixes abbreviations, foreign names, loanwords, or tricky endings before sending text to the neural model.

### Why the Dictionary Matters Mainly for Czech (and How It Affects the Model)
**ZONOS3-Mini** does not rely on an external Czech phonetic dictionary — instead, it feeds text through a **multilingual 8,192-token BPE tokenizer** dominated by English subwords. While English needs very few fixes, Czech words trigger four common issues that the dictionary solves directly:

1. **English BPE tokens inside Czech words (`Whole word`):** Words such as `major`, `sever`, `moment`, or `program` match English tokens, tempting the model to pronounce them with English phonetics. Splitting them (e.g., `major → maj-or`) forces Czech syllable-by-syllable reading.
2. **Inflected loanwords (`Word stem (inflections)` / `prefix`):** Unlike English, Czech attaches case endings (*laser, lasery, laseru, laserem, laserový…*), so `Whole word` alone would miss inflected forms. A **`prefix`** rule matches **only at the start of a word**, rewrites the stem, and **preserves the Czech ending**:
   * Example: `laser → lejzr` (`prefix`) turns `laser → lejzr`, `lasery → lejzry`, and `laserovým → lejzrovým`, while leaving `blaser` (where `laser` is not at the start) untouched.
   * Built-in `phaser → fejzr` works the same way (`phaserem → fejzrem`).
3. **Czech word-final devoicing, imperatives, and SuperBPE cluster fixes (`Regex` + `prefix`):** Bare Czech words ending in `-zd` (like `hvězd`, spoken *hvěst*) or `-žd` (`vražd`, spoken *vrašt*) almost always appear in training data with a vowel ending (*hvězda, hvězdách, hvězdech*). On bare final `-zd`, the model sometimes hallucinates a trailing vowel suffix (*"hvězdech"*). The built-in enabled Czech rules handle both final clusters (`-zd → -st`, `-žd → -št`, `-zb/-sb → -ssb`, `-žb → -šp`) and tricky SuperBPE consonant/prefix splits (`-bl → -bbl`, `-pl → -ppl`, `-br → -bbr`, `-gr → -ggr`, initial `sh- → s h` outside loanwords like `show`/`shop`, imperative `-ťte → -ť te`, and stem `protivn → proti vn`) while leaving inflected forms (*hvězda, prosba, ušklíbla*) and short acronyms (`CZD`, `USB`, `OBL`) untouched.
4. **Long ALLCAPS words and multi-word uppercase sequences (`{{lower}}`):** Prevents shouting words or full uppercase lines from being spelled out letter-by-letter. Two built-in rules convert **3+ consecutive uppercase words including 1–2 letter prepositions/syllables** (`V SRDCI BOUŘE → v srdci bouře`, `BACK TO BASE → back to base`) as well as **single words with 4+ uppercase letters** (`STANICE → stanice`), while leaving short acronyms (`USA`, `V USA`, `CZD`) intact.

> [!TIP]
> **Recommendation for English (`en_us` / `en_gb`) profiles:** Because ZONOS3-Mini's tokenizer is primarily trained on English, pronunciation errors in English are rare (and **Text normalization** for English only cleans quotes and whitespace). Note that while built-in Czech presets are scoped to `cs`, **any rule added manually via `+ Add` in the UI applies to all languages (`*`)**. If you added Czech phonetic rules (such as `Wi-Fi → wajfaj` or phonetic spellings of English names), it is best to **turn OFF `Custom pronunciation & replacement dictionary`** inside your English voice profiles so Czech rewrites don't distort English narration (keep it on only if you intentionally customize English fantasy/sci-fi names).

### Match Types (`+ Add`)
* **`Whole word` (`word`)** — replaces standalone occurrences respecting word boundaries (e.g., `Wi-Fi` → `why-fy`), leaving inflected forms and substrings untouched.
* **`Word stem (inflections)` (`prefix`)** — replaces the matching prefix at the start of a word while keeping any trailing inflection/suffix intact (ideal for inflected Czech words and foreign stems).
* **`Phrase` (`phrase`)** — replaces exact multi-word phrases or arbitrary substrings.
* **`Regex` (`regex`)** — advanced Unicode regular expression. Every pattern is validated by a **ReDoS safety guard** before saving so unsafe nested quantifiers cannot freeze the browser.

### Managing Rules, GitHub Sync, Import & Export
* You can use **`{{lower}}`** in the replacement field to lowercase matched words; every rule can be **toggled immediately with its checkbox** or deleted via **`✕`**.
* **`🔄 Sync GitHub`** — fetches the latest `presets/dictionary.json` directly from the network (bypassing cache): **overwrites** matching existing rules, **adds** new rules (including re-adding previously deleted defaults), and **keeps all your extra local custom rules untouched**.
* **`📤 Export JSON`** — downloads your dictionary as `dictionary.json` for backup or sharing between devices.
* **`📥 Import JSON`** — controlled by the selector next to it:
  * **`Import: Merge`** — adds new entries and updates matching existing IDs/patterns.
  * **`Import: Replace all`** — replaces the entire dictionary with the imported file.

---

## 8. Behavior When Editing During Active Playback

| Action while audio is playing | Pauses playback? | What happens to audio, lookahead & cache? |
|---|---|---|
| **Opening `🎙 Voices` and dragging sliders** | No | Playback continues normally; form edits take effect only when you click Save (or Test sample). |
| **`▶ Play test sample`** | **Yes** | Active book playback pauses, background lookahead cancels, and the test sample synthesizes and plays cleanly. |
| **`💾 Save and activate profile`** (or New/Duplicate/Import/Reset) | **Yes** | Playback pauses cleanly, any running chapter prebuffer cancels, chunks rebuild around your exact paragraph (`blockIndex`), and playback stays paused until you tap Play (starting the current chunk fresh in the new voice). |
| **Quick voice dropdown in player bar** | Brief pause, **auto-resumes** | Pauses old voice, rebuilds chunks on the same paragraph, and resumes immediately with the new voice. |
| **Adding / toggling / deleting / importing a dictionary rule** | **No** | The currently playing chunk finishes cleanly. Chunks rebuild immediately around your same paragraph, any in-flight background lookahead aborts and restarts with the **new pronunciation**, and active chapter prebuffering cancels. |
| **Editing voice/dictionary during MP3 export** | — | Running export detects the changed chunk list and stops safely with a notice so mixed chapters are never exported. |

---

## 9. How It Works Under the Hood (Pipeline & Cache Keys)

Text becomes audio in your browser across five stages:

1. **EPUB Parser (`js/epub.js`)**: reads `container.xml` and `.opf`, orders chapters, extracts metadata and cover art, and parses headings, quotes, and paragraphs.
2. **Chunking & Normalization (`js/text-norm.js`)**: groups paragraphs into balanced chunks and applies text normalization and dictionary rules, storing each chunk's mapped paragraph indices.
3. **Content-Addressed Cache Keys (`js/storage.js` + `js/ios-player.js`)**: every cached MP3 chunk uses a composite key:
   ```text
   <bookId> :: ch:<chapterIndex> :: ck:<chunkIndex> :: sig:<profileSignature> :: th:<textHash>
   ```
   * `<profileSignature>` hashes the voice, precomputed embeddings/codes, sampling settings, LACI, LUFS, pauses, and chunk sizes.
   * `<textHash>` is a fast 32-bit FNV-1a hash of the post-dictionary normalized text.
   * **Result:** Changing any voice parameter, pause, or even one letter in the dictionary changes the cache key — stale audio is never played by mistake.
4. **WebGPU Synthesis Queue (`js/zonos-engine.js`)**: requests serialize cleanly into the WebGPU worker queue (`_queue`); canceled lookahead jobs abort immediately via `AbortController`.
5. **Audio Post-Processing (`js/audio-norm.js`)**: raw PCM output passes optional high-pass anti-rumble filtering, ITU-R BS.1770 LUFS normalization + dynamic envelope or soft-knee peak limiting, appends sentence/paragraph/chapter silence, and encodes to 128 kbps mono MP3.

---

## 10. Mobile Tips (iOS / Android) & Troubleshooting

### Installing as an App (PWA)
* **iPhone / iPad (Safari):** *Share → Add to Home Screen*.
* **Android (Chrome):** *Menu ⋮ → Install app / Add to Home screen*.
* Launching from your Home Screen gives full-screen mode and more reliable persistent storage.

### Tips for Smooth Listening & Battery Life
1. **Before locking your phone screen**, tap **`📱 Prebuffer chapter`** on the player bar and wait until the chapter finishes caching.
2. If your phone gets warm during long generation, open **ZONOS3-Mini Model** and set **Pause between cached chunk syntheses** to **`2–6 s`**.
3. For **voice cloning on mobile**, precompute the voice on a desktop (`⚡ Precompute embedding` or `🎯 Precompute reference`), click **`📤 Export JSON`**, and import that lightweight portable file on your phone (`📥 Import JSON`).

### Common Situations
* **Model fails to download / network error:** Check free device storage (~1 GB needed for weights plus OS headroom). If needed, click `🗑 Clear model from disk cache` and try loading again.
* **WebGPU OOM while precomputing a voice:** Reload the page and precompute the voice inside `🎙 Voices` **before** loading the main ZONOS3-Mini model into VRAM.
* **App still shows an older version after an update:** Pull down from the top (**Pull-to-Refresh**) or refresh the tab while playback is paused.

---

## 11. Plain-English Glossary for Beginners

| Term | Plain-English Meaning |
|---|---|
| **EPUB** | The standard e-book format (`.epub`). Under the hood it is a ZIP package containing chapters, table of contents, and cover art. |
| **TTS (Text-to-Speech)** | AI technology that converts written text into spoken audio. |
| **BPE tokenizer** | How the AI splits words into small subword pieces. Because its vocabulary is largely English-biased, less common Czech words can split awkwardly — which the custom pronunciation dictionary fixes. |
| **WebGPU / GPU / VRAM** | Your device's graphics chip (**GPU**) and its high-speed memory (**VRAM**). **WebGPU** lets the browser run the speech AI directly on your own chip instead of sending data to a cloud server. |
| **WebGPU OOM (Out of Memory)** | Your graphics memory ran full — usually when trying to load the main model and compute a brand-new voice recording at the exact same time on a tight-memory device. |
| **PWA (Progressive Web App)** | A website you can "Add to Home Screen" so it launches like a native app and works offline once cached. |
| **Service Worker (`sw.js`)** | A background browser helper that enables offline mode and delivers app updates cleanly. |
| **IndexedDB** | A local database built right into your web browser. It stores your uploaded books, bookmarks, voice profiles, dictionary rules, and cached MP3 chunks. |
| **Cache Storage** | Browser disk cache for larger static files — especially the ~1 GB AI model weights so they only download once. |
| **OPFS (Origin Private File System)** | A private browser mini-disk that writes large exported chapter MP3 files directly to storage chunk by chunk without filling up RAM. |
| **LRU Eviction (Least Recently Used)** | Automatic cleanup: once cached MP3 chunks exceed **1 GiB**, the oldest unused chunks from other chapters are removed automatically while keeping your active chapter safe. |
| **Chunk** | A small slice of text (a few sentences or a short paragraph, ~500–700 characters) that the AI reads in one smooth pass. |
| **Lookahead** | "Reading ahead." While you listen to the current paragraph, your device quietly prepares the next few chunks in the background so playback never stutters. |
| **Cooldown** | A short pause (e.g., 2–6 seconds) between background chunk generations to keep mobile phones cool and save battery. |
| **Wake Lock** | Keeps your screen from auto-locking while prebuffering or playing so generation finishes uninterrupted. |
| **Prebuffer chapter** | The `📱 Prebuffer chapter` button pre-renders an entire chapter into local MP3s so you can lock your phone, put it in your pocket, and listen smoothly. |
| **Keepalive & MediaSession** | Browser audio features that keep playback alive when the screen locks and display chapter info + Play/Pause controls on your Lock Screen and headphones. |
| **Voice Cloning** | Teaching the AI to speak in a voice matching a short audio sample (`.wav`, `.mp3`, `.m4a`). |
| **Speaker embedding (192D) vs Reference prefix** | Two ways of saving a cloned voice. **Embedding** is a tiny ~1 KB voiceprint (editable with timbre sliders, mobile-friendly). **Reference prefix** is a richer capture (~15 KB codes, highest fidelity, heavy to extract from WAV so best precomputed on a desktop). |
| **Temperature, Top-p, Top-k, Repetition penalty** | Controls balancing creativity vs stability. Lower *Temperature* yields steadier narration; *Top-p/k* filter out odd vocal glitches; *Repetition penalty* prevents syllable stuttering. |
| **CFG (Voice fidelity)** | How tightly the AI clings to the cloned voice's timbre. Higher holds closer to the sample but can sound less natural if pushed too far. |
| **LACI alignment** | A safeguard keeping speech synchronized with text so long sentences don't drop words or stop early. |
| **LUFS & Limiter** | **LUFS** measures how loud audio sounds to human ears. The app levels quiet and loud chunks to the same volume (e.g., `-18 LUFS`), and the **limiter** prevents clipping distortion. |
| **Steering (`raw` vs `attnres_source`)** | Style sliders that tune a voice without recording a new clip. **`raw`** alters physical voice traits (pitch, depth, age); **`attnres_source`** alters acting delivery, tempo, and emotion. |
| **Text normalization** | Automatically turning written notations like `3.5 kg`, `$24.90`, or `March 15` into spoken words before TTS reads them. |
| **Regex & ReDoS** | **Regex** (regular expression) is a smart pattern-matching rule (e.g., all words ending in `-zd`). **ReDoS** is a pattern bug that can freeze a browser; the built-in validator blocks unsafe patterns before saving. |
| **Profile signature & text hash** | Compact fingerprints of your voice settings and normalized text so changing any setting or dictionary rule automatically triggers fresh audio instead of stale cache. |
| **LAN / Tailscale server** | Option to run synthesis on your own home computer over local Wi-Fi (LAN) or private VPN (Tailscale) for older phones without WebGPU. |
