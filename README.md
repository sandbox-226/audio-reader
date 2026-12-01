# EPUB Čtečka & ZONOS3-Mini WebGPU (web-app)

Samostatná statická webová aplikace (čisté ES moduly bez nutnosti build kroku)

## Co umí
- **Lokální čtení `.epub` knih v prohlížeči:** Nativní rozbalení EPUB 2/3 přes `DecompressionStream`, obsah kapitol (TOC), uložení knih i rozečteného místa v `IndexedDB`, kliknutí na libovolný odstavec pro okamžité spuštění čtení a zvýrazňování právě čteného bloku.
- **ZONOS3-Mini přímo ve WebGPU + trvalá disková cache:** Využívá WebGPU engine v `web-engine/` a váhy modelu stahuje přímo z Hugging Face (`Zyphra/ZONOS3-Mini/resolve/main/web/`, cca 1,0 GB pro `backbone` + `zac`). Všechny shardy se ukládají do **Cache Storage (`zonos3-web-models-v6`)** s aktivací `navigator.storage.persist()`, takže při dalším otevření stránky se model načte rovnou z disku během několika sekund bez stahování ze sítě.
- **Chytré omezení klonování hlasu podle WebGPU bufferu i volného úložiště:** Aplikace kontroluje jak limit WebGPU bufferu (`maxBufferSize` / `maxStorageBufferBindingSize`, např. 1024 MB na iPhonu vs. 4096 MB v desktopovém Chrome), tak volnou diskovou kvótu prohlížeče (`navigator.storage.estimate()`):
  - **4096 MB WebGPU buffer (desktop Chrome) + ≥ 2,75 GiB úložiště (nebo vzdálený server):** povoleno jak **Speaker embedding (`spk`, ~45 MB)**, tak **Referenční prefix (`encoder+teacher`, ~2,8 GB)**.
  - **2048 MB WebGPU buffer + ≥ 65 MiB úložiště:** povoleno klonování přes **Speaker embedding (~45 MB)**, referenční prefix je zakázán.
  - **≤ 1024 MB WebGPU buffer (iPhone / iPad) nebo < 65 MiB úložiště:** zakázáno obojí (kvůli KV-cache a aktivačním bufferům enkodéru MECT-B2 by jinak iOS shodil záložku prohlížeče) — klonování i upload referenčního audia jsou vypnuté a automaticky se použije záložní vestavěný hlas.
- **Nepřetržité přehrávání při zamknuté obrazovce na iOS:**
  - Přehrávání běží přes odemknutý `<audio playsinline>` element v režimu `AVAudioSessionCategoryPlayback` (hraje i při zapnutém tichém přepínači na boku iPhonu a pokračuje po zamknutí obrazovky) s tichým přemosťovacím kanálem mezi bloky a plnou integrací `MediaSession` (ovládání na uzamčené obrazovce i přes AirPods).
  - Tlačítko **📱 Přednačíst kapitolu (iOS zámek)** vyrenderuje celou kapitolu dopředu do `IndexedDB` (se zapnutým `WakeLock`), takže po zamknutí telefonu hraje z lokální paměti bez omezení WebGPU výpočtů na pozadí v iOS.

## spuštění
https://sandbox-226.github.io/audio-reader/
