# EPUB Čtečka & ZONOS3-Mini WebGPU (`web-app/`)

Samostatná statická webová aplikace (čisté ES moduly bez nutnosti build kroku), kterou lze rovnou publikovat na **GitHub Pages** nebo nainstalovat na plochu **iOS / iPadOS** jako PWA.

## Co umí
- **Lokální čtení `.epub` knih v prohlížeči:** Nativní rozbalení EPUB 2/3 přes `DecompressionStream`, obsah kapitol (TOC), uložení knih i rozečteného místa v `IndexedDB`, kliknutí na libovolný odstavec pro okamžité spuštění čtení a zvýrazňování právě čteného bloku.
- **ZONOS3-Mini přímo ve WebGPU + trvalá disková cache:** Využívá WebGPU engine v `web-engine/` a váhy modelu stahuje přímo z Hugging Face (`Zyphra/ZONOS3-Mini/resolve/main/web/`, cca 1,0 GB pro `backbone` + `zac`). Všechny shardy se ukládají do **Cache Storage (`zonos3-web-models-v6`)** s aktivací `navigator.storage.persist()`, takže při dalším otevření stránky se model načte rovnou z disku během několika sekund bez stahování ze sítě.
- **Sdílené hlasové profily a slovník z tohoto projektu:** Obsahuje exportované profily (`presets/profiles.json`) i uživatelský slovník (`presets/dictionary.json`), českou normalizaci čísel/dat/časů/měn, spojování vět do bloků (48+ slov) a vyrovnání hlasitosti na `-18,0 LUFS`.
- **Nepřetržité přehrávání při zamknuté obrazovce na iOS:**
  - Přehrávání běží přes odemknutý `<audio playsinline>` element v režimu `AVAudioSessionCategoryPlayback` (hraje i při zapnutém tichém přepínači na boku iPhonu a pokračuje po zamknutí obrazovky) s tichým přemosťovacím kanálem mezi bloky a plnou integrací `MediaSession` (ovládání na uzamčené obrazovce i přes AirPods).
  - Tlačítko **📱 Přednačíst kapitolu (iOS zámek)** vyrenderuje celou kapitolu dopředu do `IndexedDB` (se zapnutým `WakeLock`), takže po zamknutí telefonu hraje z lokální paměti bez omezení WebGPU výpočtů na pozadí v iOS.

## Lokální spuštění

```bash
python3 -m http.server -d web-app 8080
```
Poté otevřete `http://127.0.0.1:8080`.

## Testování v lokální Wi-Fi síti (iPhone / iPad)

Pro vyzkoušení na mobilu přes Wi-Fi spusťte přiložený HTTPS server s reverzní proxy na lokální ZONOS3-Mini:

```bash
uv run python scripts/serve_lan.py
```

- Skript vypíše adresu pro vaše zařízení (např. `https://10.0.1.20:8443`). HTTPS je nutné, aby v prohlížeči na síťové IP adrese fungovalo WebGPU i disková cache.
- Při prvním otevření v Safari potvrďte jednorázové upozornění na lokální self-signed certifikát (*Zobrazit podrobnosti → Navštívit tento web*).
- Pokud chcete využít rychlý **ZONOS3-Mini (MLX) server na Macu**, ujistěte se, že běží na `127.0.0.1:1919`, v nastavení modelu v `web-app` přepněte režim na **Připojit ke vzdálenému / LAN serveru ZONOS3-Mini** a ponechte předvyplněnou URL `https://<ip-macu>:8443` (požadavky `/v2/*` se bezpečně přepošlou na `:1919`).

## Aktualizace profilů a slovníku z hlavního projektu

Kdykoli v desktopové aplikaci upravíte profily v `data/profiles/` nebo slovník v `data/dictionary.json`, přeneste je do `web-app/presets/` příkazem:

```bash
uv run python scripts/sync_web_presets.py
```

## Nasazení na GitHub Pages

V repozitáři je připravený workflow [deploy-pages.yml](../.github/workflows/deploy-pages.yml):
1. Pushněte repozitář na GitHub.
2. V nastavení repozitáře (**Settings → Pages → Build and deployment → Source**) vyberte **GitHub Actions**.
3. Workflow automaticky publikuje obsah složky `web-app/` na GitHub Pages (díky 100% relativním cestám funguje i při nasazení do podadresáře).
