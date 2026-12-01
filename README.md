# EPUB Čtečka & ZONOS3-Mini WebGPU (web-app)

Samostatná statická webová aplikace (čisté ES moduly bez nutnosti build kroku)

## Co umí
- **Lokální čtení `.epub` knih v prohlížeči:** Nativní rozbalení EPUB 2/3 přes `DecompressionStream`, obsah kapitol (TOC), uložení knih i rozečteného místa v `IndexedDB`, kliknutí na libovolný odstavec pro okamžité spuštění čtení a zvýrazňování právě čteného bloku.
- **ZONOS3-Mini přímo ve WebGPU + trvalá disková cache:** Využívá WebGPU engine v `web-engine/` a váhy modelu stahuje přímo z Hugging Face (`Zyphra/ZONOS3-Mini/resolve/main/web/`, cca 1,0 GB pro `backbone` + `zac`). Všechny shardy se ukládají do **Cache Storage (`zonos3-web-models-v6`)** s aktivací `navigator.storage.persist()`, takže při dalším otevření stránky se model načte rovnou z disku během několika sekund bez stahování ze sítě.
- **Chytré omezení klonování hlasu podle WebGPU bufferu i volného úložiště:** Aplikace kontroluje jak limit WebGPU bufferu (`maxBufferSize` / `maxStorageBufferBindingSize`, např. 1024 MB na iPhonu vs. 4096 MB v desktopovém Chrome), tak volnou diskovou kvótu prohlížeče (`navigator.storage.estimate()`) a podle zbývající rezervy po základním modelu (~1 GB) automaticky povoluje nebo zakazuje modely klonování:
  - **Desktop / dostatek GPU bufferu i úložiště (≥ 2,75 GiB volné rezervy) nebo vzdálený server:** povoleno jak **Speaker embedding (`spk`, ~45 MB)**, tak **Referenční prefix (`encoder+teacher`, ~2,8 GB)**.
  - **Střední rezerva (≥ 60 MiB GPU bufferu i úložiště):** povoleno klonování přes **Speaker embedding (~45 MB)**, referenční prefix je zakázán.
  - **iPhone / nízký limit (< 60 MiB volné rezervy WebGPU bufferu nebo úložiště):** klonování i upload referenčního audia jsou automaticky zakázány a aplikace použije záložní vestavěný hlas (bez dalšího stahování).
- **Sdílené hlasové profily a slovník z tohoto projektu:** Obsahuje exportované profily (`presets/profiles.json`) i uživatelský slovník (`presets/dictionary.json`), českou normalizaci čísel/dat/časů/měn, spojování vět do bloků (48+ slov) a vyrovnání hlasitosti na `-18,0 LUFS`.
- **Nepřetržité přehrávání při zamknuté obrazovce na iOS:**
  - Přehrávání běží přes odemknutý `<audio playsinline>` element v režimu `AVAudioSessionCategoryPlayback` (hraje i při zapnutém tichém přepínači na boku iPhonu a pokračuje po zamknutí obrazovky) s tichým přemosťovacím kanálem mezi bloky a plnou integrací `MediaSession` (ovládání na uzamčené obrazovce i přes AirPods).
  - Tlačítko **📱 Přednačíst kapitolu (iOS zámek)** vyrenderuje celou kapitolu dopředu do `IndexedDB` (se zapnutým `WakeLock`), takže po zamknutí telefonu hraje z lokální paměti bez omezení WebGPU výpočtů na pozadí v iOS.

## spuštění
https://sandbox-226.github.io/audio-reader/
