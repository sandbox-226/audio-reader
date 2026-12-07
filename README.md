# EPUB Čtečka & ZONOS3-Mini WebGPU (`web-app`) / EPUB Reader & ZONOS3-Mini WebGPU

[🇨🇿 Česky](#-česky) · [🇬🇧 English](#-english)

---

## 🇨🇿 Česky

Samostatná statická webová aplikace (čisté ES moduly bez nutnosti build kroku).

### Co umí
- **Lokální čtení `.epub` knih v prohlížeči:** Nativní rozbalení EPUB 2/3 přes `DecompressionStream`, obsah kapitol (TOC), uložení knih i rozečteného místa v `IndexedDB`, kliknutí na libovolný odstavec pro okamžité spuštění čtení a zvýrazňování právě čteného bloku.
- **Vícejazyčné rozhraní (`CZ` / `EN`):** Přepínač jazyka v pravém horním rohu lišty (výchozí čeština `CZ`, volitelně angličtina `EN`, uložené v `IndexedDB`).
- **ZONOS3-Mini přímo ve WebGPU + trvalá disková cache:** Využívá WebGPU engine v `web-engine/` a váhy modelu stahuje přímo z Hugging Face (`Zyphra/ZONOS3-Mini/resolve/main/web/`, cca 1,0 GB pro `backbone` + `zac`). Všechny shardy se ukládají do **Cache Storage (`zonos3-web-models-v6`)** s aktivací `navigator.storage.persist()`, takže při dalším otevření stránky se model načte rovnou z disku během několika sekund bez stahování ze sítě.
- **Chytré omezení klonování hlasu podle WebGPU bufferu i volného úložiště:** Aplikace kontroluje jak limit WebGPU bufferu (`maxBufferSize` / `maxStorageBufferBindingSize`, např. 1024 MB na iPhonu vs. 4096 MB v desktopovém Chrome), tak volnou diskovou kvótu prohlížeče (`navigator.storage.estimate()`):
  - **4096 MB WebGPU buffer (desktop Chrome) + ≥ 2,75 GiB úložiště (nebo vzdálený server):** povoleno jak **Speaker embedding (`spk`, ~45 MB)**, tak **Referenční prefix (`encoder+teacher`, ~2,8 GB)**.
  - **≥ 256 MB WebGPU buffer (včetně iPhonu 1024 MB) + ≥ 65 MiB úložiště:** povoleno klonování přes **Speaker embedding (192D, ~45 MB)** v izolovaném jednorázovém WebGPU kontextu s oříznutím vzorku na ≤ 15 s, hlídáním `pushErrorScope('out-of-memory')` a okamžitým uvolněním VRAM (`buffer.destroy()` / `device.destroy()`); výsledný 192D `.npy` embedding (~1,2 kB) se uloží přímo k profilu.
  - **Přenosné předpočítané profily (0 MB VRAM navíc):** při exportu profilu z desktopu nebo po výpočtu na zařízení se do JSON profilu uloží předpočítaný `speaker_embedding_base64` nebo `speaker_reference_codes` (pár kB). Po importu na iPhonu nebo zařízení s malou kvótou hraje klonovaný hlas okamžitě bez načítání enkodérů.
  - **Nedostatek volného úložiště (< 65 MiB) nebo chybějící předpočítaná data:** automaticky se použije záložní vestavěný hlas.
- **Export a import uživatelského slovníku výslovnosti (`JSON`):** Pravidla výslovnosti lze jedním kliknutím exportovat jako `dictionary.json` nebo naimportovat v režimu sloučení či nahrazení všeho (kompatibilní s `data/dictionary.json` ze studia).
- **Aktualizace potažením dolů (Pull-to-Refresh):** V režimu aplikace na ploše (iOS PWA) stačí na začátku stránky potáhnout prstem shora dolů — vymaže se cache aplikačního shellu, obnoví se Service Worker a načte nejnovější verze aplikace ze sítě (stažené váhy modelu i knihy zůstanou zachovány).
- **Nepřetržité přehrávání při zamknuté obrazovce na iOS + úsporná MP3 cache & export:**
  - Přehrávání běží přes odemknutý `<audio playsinline>` element v režimu `AVAudioSessionCategoryPlayback` (hraje i při zapnutém tichém přepínači na boku iPhonu a pokračuje po zamknutí obrazovky) s tichým přemosťovacím kanálem mezi bloky a plnou integrací `MediaSession` (ovládání na uzamčené obrazovce i přes AirPods).
  - Syntetizované bloky se po normalizaci rovnou komprimují do **128 kbps mono MP3** a ukládají do `IndexedDB` (~5× menší spotřeba úložiště oproti WAV) s automatickým LRU promazáváním nad 1 GiB (aktivní kapitola je vždy chráněná).
  - Tlačítko **📱 Přednačíst kapitolu (iOS zámek)** vyrenderuje celou kapitolu dopředu do `IndexedDB` (se zapnutým `WakeLock`), takže po zamknutí telefonu hraje z lokální paměti bez omezení WebGPU výpočtů na pozadí v iOS.
  - Tlačítko **⬇ MP3 kapitola** zapisuje kapitolu po jednom bloku rovnou na disk přes **OPFS** (Origin Private File System), takže špička v RAM zůstává v jednotkách MB i u hodinových kapitol.

### Manuál
- [📖 Podrobný manuál (CZ)](./manual_cz.md) · [English manual (EN)](./manual_en.md) — popis všech nastavení, 100% lokálního zpracování, klonování hlasu, slovníku i slovníčku pojmů pro laiky.

### Spuštění
https://sandbox-226.github.io/audio-reader/

---

## 🇬🇧 English

Standalone static web application (pure ES modules, zero build step required).

### Features
- **Local in-browser `.epub` reader:** Native EPUB 2/3 unpacking via `DecompressionStream`, chapter table of contents (TOC), persistent book library and reading progress in `IndexedDB`, click any paragraph to start reading immediately with live chunk highlighting.
- **Multi-language UI (`CZ` / `EN`):** Language selector in the top-right corner of the toolbar (defaults to Czech `CZ`, switchable to English `EN` at any time and persisted in `IndexedDB`).
- **ZONOS3-Mini directly in WebGPU + persistent disk cache:** Uses the WebGPU engine in `web-engine/` and downloads weights directly from Hugging Face (`Zyphra/ZONOS3-Mini/resolve/main/web/`, ~1.0 GB for `backbone` + `zac`). All shards are cached in **Cache Storage (`zonos3-web-models-v6`)** with `navigator.storage.persist()`, so subsequent launches load directly from disk in seconds without re-downloading.
- **Smart voice cloning limits by WebGPU buffer & storage quota:** Inspects both WebGPU buffer limits (`maxBufferSize` / `maxStorageBufferBindingSize`, e.g., 1024 MB on iPhone vs. 4096 MB on desktop Chrome) and available browser storage quota (`navigator.storage.estimate()`):
  - **4096 MB WebGPU buffer (desktop Chrome) + ≥ 2.75 GiB free quota (or remote server):** enables both **Speaker embedding (`spk`, ~45 MB)** and **Reference prefix (`encoder+teacher`, ~2.8 GB)**.
  - **≥ 256 MB WebGPU buffer (including 1024 MB iPhone) + ≥ 65 MiB free quota:** enables **Speaker embedding (192D, ~45 MB)** in an isolated one-shot WebGPU context with ≤ 15 s audio trimming, `pushErrorScope('out-of-memory')` protection, and immediate VRAM release (`buffer.destroy()` / `device.destroy()`); the resulting 192D `.npy` vector (~1.2 KB) is saved right inside the profile.
  - **Portable precomputed profiles (0 MB extra VRAM):** exporting a profile from desktop or precomputing on-device stores `speaker_embedding_base64` or `speaker_reference_codes` (a few KB) in the profile JSON. Importing it on iPhone or a low-quota device plays the cloned voice immediately without loading any encoder models.
  - **Low storage (< 65 MiB) without precomputed voice data:** automatically falls back to a built-in speaker.
- **Custom pronunciation dictionary export & import (`JSON`):** Export your pronunciation rules to `dictionary.json` or import them in merge or replace-all mode (compatible with studio `data/dictionary.json`).
- **Pull-to-Refresh app update:** When launched from the Home Screen (iOS PWA), pull down from the top of the page to clear the app-shell cache, refresh the Service Worker, and reload the latest version from the network (cached model weights and books remain intact).
- **Continuous iOS locked-screen playback + compact MP3 cache & export:**
  - Playback runs through an unlocked `<audio playsinline>` element in `AVAudioSessionCategoryPlayback` mode (continues through hardware mute and locked screen) with a silent keep-alive bridge between chunks and full `MediaSession` Lock Screen / AirPods controls.
  - Synthesized chunks are compressed to **128 kbps mono MP3** before caching in `IndexedDB` (~5× smaller footprint than WAV) with automatic LRU eviction above 1 GiB (the active chapter is protected).
  - **📱 Prebuffer chapter (iOS lock)** pre-renders the entire chapter into `IndexedDB` (with `WakeLock` enabled) so locked-screen playback runs from local memory without iOS background WebGPU throttling.
  - **⬇ Chapter MP3** streams chunks one by one directly to disk via **OPFS** (Origin Private File System), keeping peak browser RAM around ~1–2 MB even for hour-long chapters.

### User Manual
- [📖 Detailed User Manual (EN)](./manual_en.md) · [Czech manual (CZ)](./manual_cz.md) — complete guide to all settings, 100% local processing, voice cloning, pronunciation dictionary, and plain-English glossary.

### Live Demo
https://sandbox-226.github.io/audio-reader/
