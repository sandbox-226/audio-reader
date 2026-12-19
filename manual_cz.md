# Manuál k webové čtečce EPUB & ZONOS3-Mini WebGPU

> Kompletní uživatelský i přehledový průvodce webovou čtečkou [`index.html`](index.html) pro převod a předčítání knih `.epub` přímo v prohlížeči. Pokud vám některý odborný pojem nebude hned jasný, najdete na konci srozumitelný [Slovníček pojmů pro laiky](#11-slovníček-pojmů-pro-laiky).

---

## Obsah

1. [100% lokální běh, soukromí a offline režim](#1-100-lokální-běh-soukromí-a-offline-režim)
2. [Kde se data ukládají v prohlížeči](#2-kde-se-data-ukládají-v-prohlížeči)
3. [Rozhraní čtečky, knihovna a vzhled](#3-rozhraní-čtečky-knihovna-a-vzhled)
4. [Přehrávač, poslech se zamknutou obrazovkou a export do MP3](#4-přehrávač-poslech-se-zamknutou-obrazovkou-a-export-do-mp3)
5. [Nastavení WebGPU modelu a výkonu](#5-nastavení-webgpu-modelu-a-výkonu)
6. [Profily hlasu — kompletní popis všech nastavení](#6-profily-hlasu--kompletní-popis-všech-nastavení)
   - [Správa profilů a výchozí presety](#61-správa-profilů-a-výchozí-presety)
   - [Identita, zdroj hlasu a jazyk](#62-identita-zdroj-hlasu-a-jazyk)
   - [Klonování hlasu, předpočítání a limity VRAM](#63-klonování-hlasu-předpočítání-a-limity-vram)
   - [Parametry generování řeči (sampling)](#64-parametry-generování-řeči-sampling)
   - [Zarovnání, hlasitost (LUFS) a předzpracování textu](#65-zarovnání-hlasitost-lufs-a-předzpracování-textu)
   - [Dělení textu na úseky (chunking) a pauzy](#66-dělení-textu-na-úseky-chunking-a-pauzy)
   - [Emoce a styl projevu (Steering — 36 směrů)](#67-emoce-a-styl-projevu-steering--36-směrů)
   - [Testovací úryvek profilu](#68-testovací-úryvek-profilu)
7. [Uživatelský slovník výslovnosti](#7-uživatelský-slovník-výslovnosti)
8. [Jak se aplikace chová při úpravách za běhu přehrávání](#8-jak-se-aplikace-chová-při-úpravách-za-běhu-přehrávání)
9. [Jak vše funguje pod kapotou (pipeline a cache klíče)](#9-jak-vše-funguje-pod-kapotou-pipeline-a-cache-klíče)
10. [Doporučení pro mobil (iOS / Android) a řešení potíží](#10-doporučení-pro-mobil-ios--android-a-řešení-potíží)
11. [Slovníček pojmů pro laiky](#11-slovníček-pojmů-pro-laiky)

---

## 1. 100% lokální běh, soukromí a offline režim

Webová čtečka je navržena jako **čistě klientská webová aplikace (statický web / PWA)**. Všechny operace probíhají **100 % lokálně přímo ve vašem prohlížeči na vašem zařízení**:

* **Rozbalení a parsování `.epub`** — ZIP archiv i kapitoly knihy se čtou přímo v paměti prohlížeče (`js/epub.js`), kniha se nikam nenahrává.
* **Normalizace textu a slovník výslovnosti** — převod čísel, dat, měn, jednotek, řadových číslovek a náhrad ze slovníku probíhá lokálně v prohlížeči (`js/text-norm.js`).
* **Neuronová syntéza řeči (ZONOS3-Mini)** — ve výchozím režimu **WebGPU** běží samotný hlasový model i zvukový kodek přímo na grafickém čipu (GPU) vašeho počítače nebo telefonu v samostatném pracovním vlákně (`web-engine/worker.js`, `web-engine/codec-worker.js`).
* **Úprava audia (LUFS + pauzy + MP3)** — srovnání hlasitosti (ITU-R BS.1770), volitelný filtr proti dunění a dynamický limiter, vložení ticha na konci vět/odstavců/kapitol i převod na 128 kbps mono MP3 (`vendor/lamejs.js`) běží lokálně (`js/audio-norm.js`).
* **Export kapitoly a ukládání knih** — zůstávají výhradně v úložišti vašeho prohlížeče (IndexedDB / OPFS).

### Kdy aplikace používá síťové připojení?
1. **Načtení aplikace a aktualizací (PWA shell)** — stažení samotné webové stránky z adresy, kde je vystavena.
2. **Jednorázové stažení vah modelu ZONOS3-Mini** — při prvním spuštění v režimu WebGPU stáhne prohlížeč soubory hlasového modelu (`backbone` + `zac`, cca **1,0 GB**) z adresy nastavené v poli **Zdroj vah WebGPU modelu** (výchozí Hugging Face; stránka používá `meta name="referrer" content="no-referrer"`, aby CDN neodmítalo požadavky). Po stažení zůstanou data natrvalo v diskové Cache Storage prohlížeče (`zonos3-web-models-v6`) a **aplikace pak funguje plně offline**.
3. **Volitelný režim Vzdálený / LAN server** — pokud máte starší telefon bez podpory WebGPU, můžete se v nastavení modelu přepnout na vlastní **vzdálený / LAN server**. Teprve v tomto režimu se text úseků a nastavení profilu posílají na vámi zadanou adresu serveru (typicky váš vlastní počítač v domácí síti nebo přes Tailscale).

> [!NOTE]
> Soubory `.epub`, nahrané referenční hlasy, předpočítané hlasy, uživatelské profily ani pravidla slovníku se v režimu WebGPU nikam na internet neodesílají.

---

## 2. Kde se data ukládají v prohlížeči

Prohlížeč používá tři oddělená lokální úložiště (`js/storage.js`):

| Úložiště | Název / Identifikátor | Co obsahuje | Poznámka |
|---|---|---|---|
| **IndexedDB** (`epub-zonos-reader-v1`) | `books` | Metadata nahraných `.epub` knih (ID, název, autor, jazyk, počet kapitol a slov) | Uloženo trvale, dokud knihu nesmažete v Knihovně; surová binární data i obálka jsou odděleně v `book_blobs`. |
| **IndexedDB** | `book_blobs` | Surová binární data (`.epub`) a obrázek obálky (`coverDataUrl`) ke každé uložené knize | Načítá se až při potřebě, takže otevření Knihovny i aktualizace metadat jsou okamžité. |
| **IndexedDB** | `book_progress` | Rozečtená kapitola a blok (`chapterIndex`, `chunkIndex`) pro každou knihu | Odděleno od samotné knihy, aby se při čtení nekopíroval celý EPUB. |
| **IndexedDB** | `profiles` | Všechny uložené i upravené hlasové profily | Výchozí profily se načtou při prvním spuštění z [`presets/profiles.json`](presets/profiles.json). |
| **IndexedDB** | `dictionary` | Pravidla uživatelského slovníku výslovnosti | Výchozí pravidla se načtou z [`presets/dictionary.json`](presets/dictionary.json). |
| **IndexedDB** | `audio_cache` | Vygenerované a znormalizované MP3 bloky | Automatické **LRU mazání nad konfigurovatelný limit** (`200 MB – 10 GB`, výchozí **1 GB**; aktuální kapitola je při promazávání chráněná). |
| **IndexedDB** | `audio_cache_meta` | Lehká metadata k `audio_cache` (velikost, čas posledního přístupu pro LRU, ID knihy/kapitoly) | Při přehrání se obnoví čas přístupu, což umožňuje přesné LRU vyřazování bez čtení MP3 blobů. |
| **IndexedDB** | `settings` | Aktivní profil, jazyk rozhraní (`uiLang`), velikost písma, motiv, režim modelu, URL, lookahead, cooldown, limit MP3 cache, Wake Lock | Drobná nastavení rozhraní. |
| **Cache Storage** | `epub-zonos-shell-1.23` | Soubory aplikace (HTML, CSS, JS, ikony, presety, WebGPU engine) | Spravuje Service Worker (`sw.js`). Při aktualizaci verze se stará cache aplikace smaže. |
| **Cache Storage** | `zonos3-web-models-v6` | Stažené soubory WebGPU modelu (~1,0 GB + případný enkodér) | **Nikdy se nemaže** automaticky při aktualizaci aplikace ani při čištění cache aplikace. |
| **OPFS** | dočasný soubor exportu | Sekvenčně zapisovaný MP3 soubor při exportu celé kapitoly | Minimalizuje spotřebu operační paměti (RAM); při přerušení se smaže hned, po dokončení nejpozději do 15 min nebo při dalším exportu (dost času pro sdílení na iOS). |
| **sessionStorage** | `epub_reader_auto_updated_to` | Verze posledního automatického reloadu po aktualizaci SW | Pojistka proti smyčce obnovování během jedné relace. |

### Kde a jak co smazat (přehled na jednom místě)

| Co chcete smazat / obnovit | Kde kliknout | Co přesně se smaže | Co zůstane zachováno |
|---|---|---|---|
| **Vygenerovanou audio cache všech knih** | **`📚 Knihovna`** → `🧹 Vyčistit vygenerovanou audio cache bloků` | Všechny uložené MP3 úseky v `audio_cache` (uvolní veškeré uložené bloky dle limitu `200 MB – 10 GB`) | Nahrané knihy `.epub`, rozečtená pozice, profily, slovník i stažený WebGPU model (~1 GB) |
| **Jednu konkrétní knihu** | **`📚 Knihovna`** → `Smazat` u dané knihy | Soubor knihy, její rozečtená pozice i její vygenerované MP3 bloky | Ostatní knihy, profily, slovník i WebGPU model |
| **Stažený WebGPU model (~1 GB)** | **`WebGPU: ...`** → `🗑 Vymazat model z diskové cache` | Váhy modelu i enkodéry v Cache Storage (`zonos3-web-models-*`) | Nahrané knihy, pozice, profily, slovník i MP3 audio cache |
| **Starou verzi aplikace (shell cache)** | **Pull-to-Refresh** (potáhnutí prstem dolů na horním okraji) | Dočasná cache souborů aplikace (`epub-zonos-shell-*`) a obnoví se nejnovější verze | Stažený model (~1 GB), knihy, profily, slovník i MP3 audio cache |
| **Předpočítaný hlas v jednom profilu** | **`🎙 Hlasy`** → `✕ Smazat předpočítaný hlas` | Uložený 192D embedding a referenční kódy v daném profilu | Ostatní nastavení profilu i celý zbytek dat |
| **Obnovit profily a slovník na výchozí stav** | **`🎙 Hlasy`** → `↺ Obnovit výchozí z projektu` | Smaže vaše úpravy profilů i slovníku a obnoví výchozí presety | Nahrané knihy, rozečtené pozice i stažený WebGPU model |
| **Úplně všechno (tovární reset)** | Nastavení prohlížeče (*Vymazat data webu*) | Veškerá data webu (IndexedDB, Cache Storage, OPFS, sessionStorage) | — |

---

## 3. Rozhraní čtečky, knihovna a vzhled

### Horní lišta (Topbar)
* **`☰ Kapitoly`** — otevře nebo zavře boční panel s obsahem kapitol, názvem, autorem a obálkou knihy.
* **`📂 Otevřít EPUB`** — vybere soubor `.epub` z počítače nebo mobilu (soubor `.epub` lze také přetáhnout myší kamkoli do okna čtečky). Kniha se uloží do prohlížeče a ihned otevře.
* **`📚 Knihovna`** — otevře seznam uložených knih s autorem, rozečtenou kapitolou a počtem slov. Umožňuje knihu znovu **Otevřít**, tlačítkem **`💾 MP3`** rovnou stáhnout všechny dosud uložené MP3 kapitoly z cache pro aktuálně zvolený hlas (1 MP3 na kapitolu, bez dogenerování a bez kontroly kompletnosti), **Smazat** (smaže knihu, pozici i její audio mezipaměť) nebo tlačítkem **`🧹 Vyčistit vygenerovanou audio cache bloků`** uvolnit místo po vygenerovaných MP3 blocích bez smazání knih či profilů.
* **`🎙 Hlasy`** — otevře okno **Profily hlasu & Uživatelský slovník**.
* **Tlačítko stavu modelu (`WebGPU: ...`)** — ukazuje aktuální stav modelu (např. *Nenačteno*, *Připraven v cache*, *Načteno*, *Režim LAN server*) a otevírá okno **Model ZONOS3-Mini**.
* **`A−` / `A+`** — zmenší nebo zvětší písmo v textu čtečky (uloží se automaticky).
* **`◐`** — cyklicky přepíná barevný motiv čtečky: **Sépie → Světlý → Tmavý**.
* **`🇨🇿 CZ / 🇬🇧 EN`** — přepne jazyk celého uživatelského rozhraní. Pokud je zrovna otevřená ukázková kapitola, přepne se i její jazyková verze.

### Čtení a interakce v textu
* **Klepnutí / kliknutí na libovolný odstavec** v otevřené kapitole okamžitě spustí předčítání od úseku, ve kterém se tento odstavec nachází.
* Aktuálně čtené odstavce se automaticky zvýrazňují a čtečka na ně plynule odroluje.
* Na úvodní obrazovce (když ještě není otevřená žádná kniha) můžete přes **`📖 Otevřít ukázkovou kapitolu`** vyzkoušet předčítání rovnou na vestavěné ukázce bez nahrávání souboru EPUB.

### Aktualizace verze (Pull-to-Refresh & Service Worker)
* Na mobilu nebo v nainstalované aplikaci stačí **táhnout prstem dolů** na horním okraji stránky (`Potáhněte dolů pro aktualizaci → Pusťte pro načtení aktuální verze`).
* Aplikace smaže svou aplikační mezipaměť `epub-zonos-shell-*` (**stažený ~1 GB model `zonos3-web-models-*` zůstane zachován**), vyžádá nejnovější verzi aplikace a znovu načte stránku.
* Pokud nová verze dorazí na pozadí během aktivního přehrávání, přednačítání kapitoly, MP3 exportu, předpočítávání hlasu nebo při otevřeném dialogu, **stránka se sama nerestartuje**, aby vám nepřerušila poslech ani rozdělanou práci — aktualizace se projeví při dalším obnovení.

---

## 4. Přehrávač, poslech se zamknutou obrazovkou a export do MP3

Spodní lišta přehrávače se zobrazí po otevření knihy (nebo ukázkové kapitoly):

* **`⏮` / `▶ Přehrát` (`⏸ Pozastavit`) / `⏭`** — skok o blok zpět, spuštění/pauza, skok o blok vpřed. Na začátku / konci kapitoly umí plynule přepnout na předchozí či navazující kapitolu.
* **Stavová oblast** — zobrazuje `Kap. X/Y · Blok A/B`, počet úseků aktuální kapitoly uložených v mezipaměti (`V cache: N/M`) a indikátor `Syntéza…` během generování zvuku.
* **Rychlý výběr hlasu (rozbalovací seznam)** — okamžitě přepne aktivní hlasový profil; pokud přehrávání běží, krátce pauzne, přepočítá kapitolu na stejný odstavec a **hned plynule pokračuje novým hlasem**.
* **Rychlost přehrávání (`0,85×` až `1,5×`)** — zrychlí nebo zpomalí řeč při zachování přirozené výšky hlasu (není nutné bloky znovu generovat).

### `📱 Přednačíst kapitolu`
* Projde celou aktuální kapitolu od prvního bloku po poslední a vše uloží jako MP3 do mezipaměti prohlížeče (`audio_cache`).
* Během přednačítání drží zapnutý **Wake Lock** (aby se nezhasl displej před dokončením) a dodržuje případnou nastavenou **pauzu mezi generováním bloků (cooldown)**.
* **Proč je to klíčové na mobilu (iPhone / iPad / Android):** Telefony po zamknutí obrazovky omezují grafický čip na pozadí, takže „živé“ generování hlasu by se po pár vteřinách zastavilo. Když kapitolu předem přednačtete při odemčeném displeji, přehrávač pak po zamknutí čte už jen hotové MP3 z paměti telefonu, udržuje aktivní zvukovou relaci pomocí tichého pomocného zvuku (`keepalive`) a podporuje ovládání ze zamčené obrazovky i ze sluchátek (Play/Pause, další/předchozí blok, skok o ±10 s).
* Opětovným klepnutím na tlačítko můžete přednačítání kdykoli přerušit.

### `⬇ MP3 kapitola`
* Vygeneruje všechny dosud neuložené úseky aktuální kapitoly, pospojuje jejich **128 kbps CBR MP3** snímky za sebou a stáhne (nebo na iOS otevře přes systémový Share Sheet) jeden souvislý soubor `<nazev-kapitoly>.mp3`.
* Na podporovaných prohlížečích zapisuje průběžně přímo na disk přes OPFS (`js/opfs-writer-worker.js`), takže nezatěžuje operační paměť (RAM) ani u dlouhých kapitol; pokud to prohlížeč nepodporuje, použije automaticky bezpečné spojení v paměti.

### `💾 MP3` v Knihovně (hromadný export uložených kapitol)
* V okně **`📚 Knihovna`** má každá uložená kniha tlačítko **`💾 MP3`**, které slouží k rychlému hromadnému stažení všeho, co už máte pro tuto knihu vygenerováno v mezipaměti prohlížeče.
* **Jak funguje:** Rychle projde index v IndexedDB (`audio_cache_meta` / `audio_cache`) pro danou knihu a **aktuálně vybraný hlasový profil** — **bez načítání `.epub` souboru, bez dogenerování chybějících částí a bez kontroly kompletnosti či metadat** (při více verzích téhož úseku po úpravě slovníku automaticky použije nejnovější verzi).
* **Výstup:** Z uložených bloků pospojuje **1 MP3 soubor na každou nalezenou kapitolu** (`01_<nazev-knihy>.mp3`, `02_<nazev-knihy>.mp3`, …). Na počítači se soubory stáhnou postupně za sebou; na iOS se při více kapitolách zabalí streamovaně přes OPFS do **jednoho nekomprimovaného `.zip` archivu** (`<nazev-knihy>.zip` — uložení na jedno klepnutí, v aplikaci Soubory stačí 1× klepnout pro rozbalení). Pokud je zrovna v RAM načtený WebGPU model, aplikace ho před hromadným ZIP exportem na iOS dočasně uvolní z paměti (stažená disková cache zůstane zachována), takže se do jednoho archivu vejde až **~450 MB** (~7,5 hod. audia) a teprve u větších knih se rozdělí na méně ZIP částí. Pokud pro zvolený hlas není v cache žádný úsek, zobrazí se jen informační hlášení a syntéza se nespouští.

> **Poznámka k destrukčním akcím:** Smazání knihy, promazání audio nebo modelové cache, smazání hlasového profilu i obnovení výchozích presetů vždy vyžadují potvrzení v dialogu. Mazání modelu z cache navíc není povoleno během aktivního přehrávání, exportu nebo načítání modelu.

---

## 5. Nastavení WebGPU modelu a výkonu

Otevřete kliknutím na pilulku **`WebGPU: ...`** v horní liště.

| Položka | Možnosti / Rozsah | Výchozí hodnota | Popis funkce |
|---|---|---|---|
| **Režim syntézy řeči** | `webgpu` / `remote` | `webgpu` | **WebGPU:** 100 % lokálně v prohlížeči.<br>**Vzdálený / LAN server:** posílá požadavky na vlastní spuštěný server ZONOS3-Mini (pro starší telefony bez WebGPU). |
| **Zdroj vah WebGPU modelu** | URL (HTTPS) | `https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/main/web/` | Adresa, ze které se při prvním spuštění stáhnou soubory modelu do diskové mezipaměti. Zobrazuje se v režimu WebGPU. |
| **Adresa běžícího ZONOS3-Mini serveru** | URL (`http://` nebo `https://`) | `http://127.0.0.1:1919` | Adresa vašeho lokálního / LAN / Tailscale serveru (zobrazuje se jen v režimu `remote`). Při použití přes HTTPS na vzdálený `http://` server aplikace zobrazí upozornění na soukromí i Mixed Content blokování. |
| **Počet bloků generovaných dopředu (lookahead)** | `1` – `30` | `4` | Kolik následujících úseků se má během poslechu generovat dopředu na pozadí do mezipaměti. Vyšší hodnota dává větší rezervu proti zásekům, ale déle zatěžuje čip zařízení. |
| **Pauza mezi generováním bloků do cache (s)** | `0` – `10` (krok `0,5`) | `0` | Krátký odpočinek (*cooldown*) mezi dokončením jednoho bloku na pozadí a zahájením dalšího. Hodnota **`2–6 s`** na mobilu výrazně snižuje zahřívání telefonu a šetří baterii. Právě přehrávaný úsek se generuje hned bez čekání. |
| **Limit diskové MP3 audio cache (MB)** | `200` – `10240` (`200 MB – 10 GB`) | `1024` (`1 GB`) | Maximální velikost uložených vygenerovaných MP3 úseků v IndexedDB (`audio_cache`). Při překročení se nejstarší bloky mimo aktuální kapitolu automaticky mažou (LRU). |
| **Nevypínat automaticky obrazovku během generování (Wake Lock)** | Zapnuto / Vypnuto | Zapnuto | Požádá prohlížeč, aby nezhasínal displej během přehrávání nebo přednačítání kapitoly. |

### Diagnostika a tlačítka v okně modelu
* **Informační pruhy** ukazují, zda váš prohlížeč podporuje WebGPU, jaký má limit paměti grafického čipu, kolik je volného místa na disku pro prohlížeč a zda už je model uložený v mezipaměti.
* **`⚡ Načíst / Připravit model ZONOS3-Mini`** — stáhne (nebo načte z mezipaměti) a připraví model v paměti GPU. Během prvního stahování ukazuje procenta průběhu.
* **`🗑 Vymazat model z diskové cache`** — odstraní uložené soubory modelu (`zonos3-web-models-*`) z prohlížeče (uvolní cca 1 GB místa, např. před čistým novým stažením).

---

## 6. Profily hlasu — kompletní popis všech nastavení

Otevřete tlačítkem **`🎙 Hlasy`**. Každý profil sdružuje volbu hlasu, kvalitu syntézy, úpravy barvy/emoce hlasu i pravidla pro dělení textu a délky pauz.

### 6.1 Správa profilů a výchozí presety
* **Seznam profilů (čipy nahoře)** — klepnutím vyberete profil k úpravě/použití.
* **`+ Nový`** — vytvoří nový profil s výchozími parametry.
* **`Duplikovat`** — zkopíruje upravovaný profil pod novým názvem (hodí se pro testování úprav bez přepsání původního profilu).
* **`📥 Import JSON` / `📤 Export JSON`** — načtení nebo uložení profilu jako souboru `.json`. Pokud profil obsahuje předpočítaný hlas (embedding nebo referenční kódy), exportuje se jako **přenosný profil bez velkého WAV souboru**, který pak na mobilu nepotřebuje téměř žádnou GPU paměť navíc.
* **`↺ Obnovit výchozí z projektu`** — obnoví výchozí profily i slovník z presetů aplikace ([`presets/profiles.json`](presets/profiles.json) a [`presets/dictionary.json`](presets/dictionary.json)).
* **`↺ Výchozí parametry`** — vrátí posuvníky a čísla aktuálního profilu na výchozí hodnoty (název a zdroj hlasu zůstanou; trvale se uloží až po kliknutí na **Uložit**).
* **`💾 Uložit a použít tento profil`** — uloží změny do prohlížeče, aktivuje profil, přepočítá aktuální kapitolu (běžící přehrávání se čistě pozastaví) a zavře okno **Hlasy**.
* **`Smazat profil`** — odstraní vybraný profil (poslední zbývající profil smazat nelze).

**Výchozí presety v aplikaci:**
* **`Custom M1 - hluboký`** — hlubší mužský baryton (`Rupert`), čeština, zapnuté LACI, teplota `0,55`, hloubka hlasu `2,55`, autorita `1,2`, čistota studia `1,5`, nižší výška `-0,45` a o něco delší úseky (`52` slov / `720` znaků).
* **`Custom F1`** — vyvážený ženský hlas (`Ananya`), čeština, zapnuté LACI, teplota `0,3`, seed `1`, výraznější přednes (`expressive: 4.15`).

### 6.2 Identita, zdroj hlasu a jazyk
* **Název profilu** — libovolné jméno zobrazované v přepínači přehrávače.
* **Zdroj hlasu (`speaker_mode`)**:
  * `Vestavěný hlas ZONOS3` (`builtin`) — vybere jeden ze **30 vestavěných hlasů** (britské, americké, irské, německé, francouzské, italské, španělské, portugalské, hindské, korejské, čínské a telugské hlasy — všechny umí číst libovolným vybraným jazykem profilu).
  * `Klonování hlasu z nahrávky` (`clone`) — napodobí hlas z nahraného audio vzorku (`.wav`, `.mp3`, `.m4a`, `.ogg`) nebo z předpočítaných dat.
* **Vestavěný hlas (nebo záloha) (`speaker_id`)** — výběr vestavěného hlasu. V režimu klonování slouží jako záloha, pokud zatím není nahraný vzorek ani předpočítaný hlas.
* **Jazyk předčítání (`language`)** — podporuje **14 jazyků**: čeština (`cs`), slovenština (`sk`), angličtina US (`en_us`), angličtina UK (`en_gb`), němčina (`de`), polština (`pl`), francouzština (`fr_fr`), španělština (`es`), italština (`it`), portugalština (`pt_br`), ukrajinština (`uk`), japonština (`ja`), korejština (`ko`), čínština (`cmn`). Ovlivňuje výslovnost modelu i použití pravidel normalizace textu a slovníku.

### 6.3 Klonování hlasu, předpočítání a limity VRAM
Aplikace automaticky zjistí možnosti grafického čipu (`maxBufferBytes`) i volné místo na disku a podle toho povoluje nebo omezuje režimy přenosu hlasu:

* **Režim přenosu hlasu (`conditioning_mode`)**:
  * `Automaticky` (`auto`) — doporučená volba. Pokud u profilu neupravujete barvu/výšku hlasu (skupina *raw*), vybere u klonování nejvěrnější dostupný režim podle hardwaru; jakmile upravíte jakýkoli posuvník ze skupiny *Barva, výška a charakter hlasu*, automaticky přepne na `embedding`, aby úpravy fungovaly.
  * `Speaker embedding (192D)` (`embedding`) — shrne barvu hlasu do drobného **otisku hlasu (~1 KB)**. Potřebuje jen ~45 MB pomocný enkodér a funguje i na mobilech / GPU od **256 MB** bufferu (na zařízeních do 1024 MB probíhá výpočet odděleně a paměť se ihned uvolní). Podporuje všechny úpravy barvy i emocí hlasu.
  * `Referenční prefix (~2,8 GB)` (`reference`) — nejvěrnější napodobení konkrétní nahrávky (~15 KB referenčních kódů). Vyžaduje silné GPU s limitem **> 2048 MB** a cca **2,75 GiB** volného místa + rezervy paměti pro samotný převod z WAVu. **Tip:** po předpočítání referenčních kódů na počítači lze výsledný profil vyexportovat jako JSON a přehrávat i na mobilu bez nutnosti stahovat 2,8 GB enkodér.

* **Nástroje u nahrávky hlasu:**
  * **Nahrát audio (`.wav / .mp3 / .m4a / .ogg`)** — po nahrání nahrávky se na podporovaných zařízeních automaticky předpočítá 192D embedding.
  * **`⚡ Předpočítat embedding`** — jednorázově vytvoří ~1 KB otisk hlasu (z prvních až 15 sekund nahrávky) a uloží jej do profilu.
  * **`🎯 Předpočítat referenci`** — jednorázově vytvoří ~15 KB referenčních kódů na výkonnějším počítači a ihned uvolní GPU paměť.
  * **`✕ Smazat předpočítaný hlas`** — odstraní uložený předpočítaný embedding i referenční kódy z profilu.

> [!TIP]
> Pokud se při předpočítání objeví chyba nedostatku GPU paměti (*WebGPU OOM*) v době, kdy už je v paměti načtený hlavní hlasový model: **obnovte stránku** a předpočítejte hlas ještě **před načtením** hlavního modelu ZONOS3-Mini.

### 6.4 Parametry generování řeči (sampling)

| Parametr | Rozsah | Výchozí | Doporučení | Vliv na výstup |
|---|---|---|---|---|
| **Teplota** (`temperature`) | `0` – `1,5` (krok `0,05`) | `0,75` | `0,55–0,85` | Řídí živost a proměnlivost řeči. Nižší hodnota = klidnější, stabilnější přednes s minimem přeřeknutí; vyšší = živější intonace, ale větší riziko chyb. |
| **Top-p** (`top_p`) | `0,1` – `1,0` (krok `0,02`) | `0,69` | `0,60–0,85` | Omezí výběr dalších zvukových kroků jen na ty nejpravděpodobnější varianty, jejichž součet pravděpodobností nepřekročí `p`. |
| **Top-k** (`topk`) | `0` – `500` (krok `1`) | `80` | `40–100` (`0` = vypnuto) | Povolí v každém kroku maximálně `k` nejlepších kandidátů — omezuje náhodné pazvuky. |
| **Potlačení opakování** (`repetition_penalty`) | `1,0` – `5,0` (krok `0,1`) | `2,4` | `2,0–2,8` (`1,0` = vypnuto) | Brání zacyklení nebo koktání stejných slabik (sleduje posledních `96` kroků). |
| **Věrnost hlasu (CFG)** (`speaker_cfg_scale`) | `0,0` – `5,0` (krok `0,1`) | `1,0` | `1,0` (vyp.), u klonu `1,0–1,5` | Jak silně se model drží barvy cílového hlasu. Vyšší hodnota hlas více přitáhne ke vzorku, ale může zhoršit přirozenost. **Při zapnutém LACI je automaticky uzamčeno na `1,0`.** |

### 6.5 Zarovnání, hlasitost (LUFS) a předzpracování textu

* **`LACI zarovnání (proti přeskakování slov)` (`laci`)** *(výchozí: zapnuto u presetů i nových profilů)*
  Pomáhá modelu hlídat, aby při dlouhém čtení nepřeskakoval slova, nevypouštěl konce vět ani se předčasně nezastavoval. Z technických důvodů vyžaduje `CFG = 1,0` (formulář hodnotu CFG automaticky nastaví a uzamkne). Aplikace navíc ověřuje shodu počtu slov posílaných do modelu a při podezřele zkrácené nahrávce blok automaticky zopakuje nebo rozdělí po větách.
* **`Srovnávat hlasitost bloků (LUFS)` (`normalize_chunk_loudness`)** *(výchozí: zapnuto)*
  Automaticky změří vnímanou hlasitost řeči v každém úseku (s ignorováním ticha) a srovná všechny bloky na jednotnou úroveň bez přebuzení.
* **`Cílová hlasitost (LUFS)` (`target_lufs`)** *(rozsah `-26` až `-13`, krok `0,5`, výchozí `-18,0`)*
  Výsledná hlasitost při zapnutém LUFS srovnávání. Pro mluvené slovo a audioknihy je nejvhodnější rozmezí `-20` až `-16 LUFS` (standard `-18,0 LUFS`).
* **`Čištění zvuku pro reproduktor (filtr proti dunění + dynamický limiter)` (`voice_cleanup_enabled`)** *(výchozí: vypnuto)*
  Po zapnutí odkryje dvě přesná nastavení proti chraptění a dunění malých mobilních reproduktorů (iPhone apod.):
  * **`Filtr proti dunění — horní propust (Hz)` (`highpass_hz`)** *(rozsah `40–200 Hz`, krok `5 Hz`, výchozí `85 Hz`)* — Butterworthova horní propust 2. řádu, která ještě před měřením LUFS potlačí sub-basové dunění pod nastaveným prahem (malé reproduktory hluboké basy pod ~100 Hz nezahrají, pouze je zkreslují).
    * *Nižší hodnota (`40–70 Hz`):* zachová více hlubokých basů a „těla“ hlasu — působí plněji na sluchátkách, ale u hlubších hlasů může v malém reproduktoru telefonu dál dunět nebo spouštět jeho interní omezovač.
    * *Vyšší hodnota (`110–200 Hz`):* výrazněji čistí zahuhlanost a dunění a nejvíc odlehčuje mobilnímu reproduktoru; nad ~`130–150 Hz` už ale začíná hlas znít tenčeji až „telefonicky“ (zvlášť u hlubokých mužských hlasů).
    * *Doporučení:* `80–100 Hz` pro běžný hlas, případně `105–120 Hz` pro velmi basový hlas poslouchaný z reproduktoru mobilu.
  * **`Strop dynamického limiteru (dBFS)` (`limiter_ceiling_db`)** *(rozsah `-6,0` až `-0,5 dBFS`, krok `0,5 dBFS`, výchozí `-1,5 dBFS`)* — plynulý lookahead obálkový limiter (~6 ms předvýhled, ~60 ms doznění), který nahrazuje ostrý tvarovač špiček (`tanh`) a plynule snižuje zisk na hlasitých přechodech bez vnášení chraptivého zkreslení do vyšších frekvencí.
    * *Nižší (zápornější) hodnota (`-6,0` až `-3,0 dBFS`):* nechává velkou rezervu pod `0 dBFS`, takže spolehlivě eliminuje i případné MP3 překmity a šetří reproduktor telefonu; výsledný zvuk je ale celkově tišší a při vyšším `target_lufs` výrazněji srovnává špičky (menší dynamika).
    * *Vyšší hodnota (blíže k `0 dBFS`, tj. `-1,0` až `-0,5 dBFS`):* umožňuje hlasitější špičky a zachovává živější dynamiku na sluchátkách, ale nechává jen minimální rezervu pro MP3 enkódování a při vysoké hlasitosti na mobilu (nebo vyšším `target_lufs`) může snáze rozehrát chraplavý omezovač v telefonu.
    * *Doporučení:* `-2,0` až `-1,5 dBFS` (v kombinaci s cílovou hlasitostí `-18` až `-16 LUFS`).
* **`Normalizace textu` (`use_textnorm`)** *(výchozí: zapnuto)*
  Před čtením převede psané značky na mluvená slova:
  * odstranění neviditelných rozdělovníků slov (`\u00ad`),
  * desetinná čísla (`3,05` → *tři celé nula pět*, `1,5` → *jedna celá pět* se správným českým tvarem *celá / celé / celých*),
  * data (`15. 3. 2026` → *patnáctého března dva tisíce dvacet šest*) a časy (`6:05` → *šest nula pět*),
  * měny a procenta (`249 Kč` → *dvě stě čtyřicet devět korun českých*, `50 €`, `$24,90`, `12 %` → *dvanáct procent*),
  * teploty a jednotky (`-5 °C`, `120 km/h`, `50 km`, `5 hod. 30 min.`, `10 tis.`, `2 mil.`),
  * řadové číslovky (`20. století`, `3. kapitola`, `1. díl`).
* **`Uživatelský slovník výslovnosti a textových náhrad` (`use_custom_dict`)** *(výchozí: zapnuto)*
  Zapíná nebo vypíná pravidla z uživatelského slovníku pro tento profil.

### 6.6 Dělení textu na úseky (chunking) a pauzy

Kapitola se před čtením rozdělí na kratší hlasové úseky: příliš krátké kousky působí trhaně, příliš dlouhé texty zpomalují náběh a hrozí u nich ztráta návaznosti.

| Parametr | Rozsah | Výchozí | Doporučení | Popis |
|---|---|---|---|---|
| **Min. slov na úsek** (`min_chunk_words`) | `0` – `200` (krok `2`) | `48` | `35–60` | Krátké sousední odstavce se spojí do jednoho úseku, dokud nedosáhnou alespoň tohoto počtu slov (a nepřekročí max. znaků). |
| **Max. znaků na úsek** (`max_chunk_chars`) | `80` – `1800` (krok `20`) | `680` | `500–800` | Nejvyšší délka jednoho hlasového bloku po normalizaci. Delší odstavce se dělí čistě na koncích vět. |
| **Pauza mezi větami (ms)** (`sentence_pause_ms`) | `0` – `3000` (krok `50`) | `250` | `200–400` | Ticho přidané na konec běžného úseku uvnitř odstavce (`1000 ms = 1 sekunda`). |
| **Pauza mezi odstavci (ms)** (`paragraph_pause_ms`) | `0` – `5000` (krok `50`) | `650` | `550–900` | Delší pomlka na konci odstavce. |
| **Pauza mezi kapitolami (ms)** (`chapter_pause_ms`) | `0` – `8000` (krok `100`) | `1400` | `1000–2000` | Pauza za posledním úsekem kapitoly. |

> [!IMPORTANT]
> Změnou **Min. slov**, **Max. znaků** nebo jakékoli **Pauzy** se přepočítají úseky kapitoly a pro změněné úseky se vytvoří nová zvuková mezipaměť se správnou délkou ticha.

### 6.7 Emoce a styl projevu (Steering — 36 směrů)

Posuvníky stylu mění projev hlasu bez nutnosti shánět novou nahrávku. Tlačítko **`Vynulovat směry`** vrátí všech 36 posuvníků na `0`.

#### Skupina 1: Barva, výška a charakter hlasu (`raw` — 11 směrů)
> Upravují samotnou barvu hlasu (*speaker embedding*). V režimu **Automaticky** jakákoli nenulová hodnota přepne klonování na `embedding` (v ručním režimu `Referenční prefix` jsou tyto posuvníky zamčené).

| ID parametru | Popis v UI | Rozsah | Krok | Směr působení |
|---|---|---|---|---|
| `pitch.pitch` | Výška hlasu | `-3,0` .. `+3,0` | `0,05` | hlubší (−) ↔ vyšší (+) |
| `pitch.pitch_range` | Rozsah intonace | `-3,0` .. `+3,0` | `0,05` | monotónní (−) ↔ melodický (+) |
| `identity.age` | Věk hlasu | `-3,0` .. `+3,0` | `0,05` | mladší (−) ↔ starší (+) |
| `identity.gender` | Pohlaví hlasu | `-3,0` .. `+3,0` | `0,05` | mužský (−) ↔ ženský (+) |
| `texture.deep` | Hloubka a sytost | `0,0` .. `+6,0` | `0,05` | 0 ↔ + hlubší hrudní rezonance |
| `texture.husky` | Zastřený / sametový hlas | `0,0` .. `+6,0` | `0,05` | 0 ↔ + lehce zastřený, teplý tón |
| `texture.soft` | Jemnost a měkkost | `0,0` .. `+6,0` | `0,05` | 0 ↔ + intimní, měkký přednes |
| `texture.authoritative` | Autorita a charisma | `0,0` .. `+6,0` | `0,05` | 0 ↔ + pevný, přesvědčivý hlas |
| `texture.shrill` | Jasnost / ostrost výšek | `0,0` .. `+6,0` | `0,05` | 0 ↔ + ostřejší, pronikavější tón |
| `texture.raspy` | Chraplavost hlasu | `0,0` .. `+6,0` | `0,05` | 0 ↔ + drsnější, hrubší zabarvení |
| `room.clean` | Studiová čistota | `-4,0` .. `+6,0` | `0,05` | telefonní (−) ↔ čisté studio (+) |

#### Skupina 2: Herecký přednes, tempo a srozumitelnost (`attnres_source` — 15 směrů)
> Ovlivňují způsob přednesu uvnitř modelu — **fungují v každém režimu přenosu hlasu** (i s referenčním prefixem).

| ID parametru | Popis v UI | Rozsah | Krok | Směr působení |
|---|---|---|---|---|
| `expressive.expressive` | Herecký výraz a živost | `-16,0` .. `+16,0` | `0,05` | ploché čtení (−) ↔ živý přednes (+) |
| `delivery.tempo` | Tempo řeči | `-3,0` .. `+3,0` | `0,05` | pomalejší (−) ↔ rychlejší (+) |
| `delivery.conversational` | Hovorovost přednesu | `-5,0` .. `+5,0` | `0,05` | knižní čtení (−) ↔ hovorový (+) |
| `disfluency.disfluent` | Neplynulost / zaváhání | `-8,0` .. `+20,0` | `0,05` | plynulé (−) ↔ váhavé s pauzami (+) |
| `mood.clarity` | Zřetelnost výslovnosti | `-2,0` .. `+2,0` | `0,05` | uvolněnější (−) ↔ velmi čistá (+) |
| `mood.articulation` | Artikulace souhlásek | `-2,0` .. `+2,0` | `0,05` | měkčí (−) ↔ pečlivá artikulace (+) |
| `delivery.loud` | Hlasitá projekce | `-3,0` .. `+4,0` | `0,05` | 0 ↔ + důrazný, hlasitější projev |
| `delivery.whisper` | Šepot | `-3,0` .. `+4,0` | `0,05` | 0 ↔ + tichý šeptaný přednes |
| `delivery.pitch` | Výška tónu v přednesu | `-2,0` .. `+2,0` | `0,05` | nižší poloha (−) ↔ vyšší (+) |
| `emphasis_nv_nodur.emphasis` | Důraz na slova | `0,0` .. `+6,0` | `0,05` | 0 ↔ + silnější slovní přízvuky |
| `mood.valence` | Celkové ladění nálady | `-6,0` .. `+6,0` | `0,05` | vážné / negativní (−) ↔ pozitivní (+) |
| `mood.arousal` | Energie a intenzita | `-6,0` .. `+6,0` | `0,05` | klidné (−) ↔ nabuzené (+) |
| `mood.dominance` | Suverenita projevu | `-2,0` .. `+2,0` | `0,05` | submisivní (−) ↔ dominantní (+) |
| `mood.tempo` | Emoční spád tempa | `-2,0` .. `+2,0` | `0,05` | rozvážné (−) ↔ svižné (+) |
| `mood.loudness` | Hlasitost projevu (nálada) | `-2,0` .. `+2,0` | `0,05` | tišší (−) ↔ hlasitější (+) |

#### Skupina 3: Nálady a konkrétní emoce (`attnres_source` — 10 směrů)
> Ve výchozím stavu sbalená sekce pro dramatické pasáže nebo specifický charakter hlasu.

| ID parametru | Popis v UI | Rozsah | Krok | Směr působení |
|---|---|---|---|---|
| `emotions.cute` | Milý / anime nádech | `0,0` .. `+3,0` | `0,05` | 0 ↔ + roztomilý, mladší výraz |
| `emotions.serene` | Klid a pohoda | `0,0` .. `+8,0` | `0,05` | 0 ↔ + klidný, vyrovnaný tón |
| `emotions.happy` | Radost | `0,0` .. `+6,0` | `0,05` | 0 ↔ + veselý, usměvavý hlas |
| `emotions.sad` | Smutek | `0,0` .. `+8,0` | `0,05` | 0 ↔ + melancholický, smutný tón |
| `emotions.angry` | Hněv | `0,0` .. `+6,0` | `0,05` | 0 ↔ + rozzlobený, ostrý tón |
| `emotions.surprised` | Překvapení | `0,0` .. `+3,0` | `0,05` | 0 ↔ + udivený přednes |
| `emotions.fearful` | Obava a strach | `0,0` .. `+3,0` | `0,05` | 0 ↔ + bázlivý, nejistý projev |
| `emotions.scared` | Vyděšení | `0,0` .. `+14,0` | `0,05` | 0 ↔ + vyděšený, roztřesený tón |
| `emotions.disgusted` | Znechucení | `0,0` .. `+3,0` | `0,05` | 0 ↔ + odmítavý, pohrdavý tón |
| `emotions.confused` | Zmatení / pochybnost | `0,0` .. `+4,0` | `0,05` | 0 ↔ + nejistý, tázavý tón |

### 6.8 Testovací úryvek profilu
* Pole **Testovací úryvek profilu** + tlačítko **`▶ Přehrát testovací vzorek`** vygeneruje a přehraje krátký test **z aktuálně naklikaných hodnot ve formuláři** ještě předtím, než profil uložíte (používá aktivní slovník výslovnosti, normalizaci textu i LUFS).
* Pokud během toho hrála audiokniha, automaticky se pozastaví, aby se dva hlasy nepřekryly a ukázka nemusela čekat ve frontě.

---

## 7. Uživatelský slovník výslovnosti

Nachází se ve spodní části okna **`🎙 Hlasy`**. Slouží k opravě zkratek, cizích jmen, anglicismů nebo slov s obtížnou koncovkou dříve, než se pošlou do hlasového modelu.

### Proč je slovník důležitý hlavně v češtině (a jak funguje v modelu)
Model **ZONOS3-Mini** nepoužívá externí český fonetický slovník (nečte slova podle hláskové abecedy jako klasické hlasové syntezátory), ale **vícejazyčný 8 192-tokenový BPE tokenizér**, ve kterém převažuje angličtina. Z toho v češtině vznikají čtyři typické situace, které slovník přímo řeší:

1. **Anglické tokeny schované v českých slovech (`Celé slovo`):** Slova jako `major`, `sever`, `moment` nebo `program` existují v tokenizéru modelu jako jeden anglický kousek — model je pak může přečíst anglicky (*„mejdžr“*, *„moument“*). Přepis s pomlčkou (např. `major → maj-or`) rozbije anglický token na dvě české slabiky a model je hned přečte správně česky.
2. **Přejatá slova se skloňováním (`Kořen slova (pády)` / `prefix`):** V češtině nestačí nahradit jen základní tvar slovem `Celé slovo`, protože se mění pádové koncovky (*laser, lasery, laseru, laserem, laserový, laserovým…*). Pravidlo typu **`Kořen slova (pády)` (`prefix`)** hledá **pouze na začátku slova** (nikoli uprostřed), přepíše samotný kmen a **ponechá původní českou koncovku**:
   * Příklad: `laser → lejzr` (`prefix`) přepíše `laser → lejzr`, `lasery → lejzry`, `laserovým → lejzrovým`, ale slovo `blaser` (kde je `laser` až uprostřed) zůstane beze změny.
   * Stejně funguje např. `phaser → fejzr` (`phaserem → fejzrem`) nebo libovolná cizí jména a zkratky s českými příponami.
3. **Spodoba znělosti, rozkazovací tvary a kolize SuperBPE (`Regex` + `prefix`):** Čeština ztrácí znělost na konci slova (`hvězd` se čte *hvěst*, `příjezd` jako *příjest*). Protože model zná z tréninku kombinaci písmen `z + d` téměř vždy jen s následující samohláskou (*hvězda, hvězdě, hvězdách, hvězdech*), občas na holém konci slova koncovku sám „domyslí“ (*„hvězdech“*). Výchozí zapnutá pravidla pokrývají jak koncovou spodobu (`-zd → -st`, `-žd → -št`, `-zb/-sb → -ssb`, `-žb → -šp`), tak i slabikotvorné koncovky a rozkazovací či předponové spoje ze slovníku SuperBPE (`-bl → -bbl`, `-pl → -ppl`, `-br → -bbr`, `-gr → -ggr`, počáteční `sh- → s h` mimo anglicismy, `-ťte → -ť te` a kořen `protivn → proti vn`), aniž by měnily skloňované tvary (*hvězda, prosba, ušklíbla*) nebo krátké zkratky (`CZD`, `USB`, `OBL`).
4. **Dlouhá slova a víceslovné úseky psané velkými písmeny (`{{lower}}`):** Model má sklon dlouhá slova nebo celé věty velkými písmeny hláskovat. Výchozí dvojice pravidel převádí **jak více než 2 po sobě jdoucí slova velkými písmeny včetně krátkých předložek a slabik** (`V SRDCI BOUŘE → v srdci bouře`, `POZOR NA TO → pozor na to`), tak i **samostatná slova od 4 velkých písmen** (`STANICE → stanice`), zatímco krátké zkratky (`USA`, `V USA`, `CZD`) zůstanou nedotčené.

> [!TIP]
> **Doporučení pro anglické profily (`en_us` / `en_gb`):** Pro čistou angličtinu je potřeba oprav výslovnosti zanedbatelná a samotná **Normalizace textu** v angličtině jen čistí uvozovky a mezery. Důležité je, že **každé pravidlo přidané ručně přes `+ Přidat` v aplikaci platí pro všechny jazyky (`*`)**. Pokud máte ve slovníku české fonetické přepisy (např. `Wi-Fi → wajfaj` nebo počeštěné čtení jmen), u anglického profilu přepínač **`Uživatelský slovník výslovnosti`** raději **vypněte**, aby vám české náhrady nekazily anglickou výslovnost (nechte jej zapnutý jen tehdy, když opravdu potřebujete vlastní výslovnost smyšlených jmen v anglické knize).

### Typy shody při přidávání pravidla (`+ Přidat`)
* **`Celé slovo` (`word`)** — nahradí pouze samostatně stojící slovo (např. `Wi-Fi` → `wajfaj`), nezmění tvar s jinou koncovkou ani podřetězec uvnitř slova.
* **`Kořen slova (pády)` (`prefix`)** — nahradí začátek každého slova začínajícího daným kmenem a zachová původní českou koncovku (ideální pro cizí podstatná a přídavná jména).
* **`Fráze` (`phrase`)** — nahradí přesnou víceslovnou frázi nebo libovolný úsek textu.
* **`Regex` (`regex`)** — pokročilé vzorové pravidlo (regulární výraz). Každý vzor před uložením projde **bezpečnostní kontrolou proti ReDoS**, aby nevhodný výraz nezpůsobil zaseknutí prohlížeče.

### Správa pravidel, aktualizace z GitHubu, import a export slovníku
* V náhradě lze použít značku **`{{lower}}`** pro převod shody na malá písmena; každé pravidlo lze kdykoli **zaškrtávátkem zapnout/vypnout** nebo tlačítkem **`✕`** smazat.
* **`🔄 Z GitHubu`** — stáhne nejnovější `presets/dictionary.json` přímo ze sítě (mimo cache): **přepíše** odpovídající existující pravidla, **doplní** nová (včetně případně dříve smazaných výchozích pravidel) a **všechna vaše vlastní pravidla navíc ponechá beze změny**.
* **`📤 Export JSON`** — stáhne celý slovník jako soubor `dictionary.json` (záloha nebo sdílení mezi zařízeními).
* **`📥 Import JSON`** — podle volby vedle tlačítka:
  * **`Import: Sloučit`** — přidá nová pravidla a existující se stejným ID nebo stejným vzorem aktualizuje.
  * **`Import: Nahradit vše`** — smaže stávající slovník a nahradí jej obsahem souboru.

---

## 8. Jak se aplikace chová při úpravách za běhu přehrávání

| Akce během běžícího přehrávání | Zastaví přehrávání? | Co se stane se zvukem, generováním dopředu a mezipamětí? |
|---|---|---|
| **Otevření okna `🎙 Hlasy` a posouvání jezdců** | Ne | Kniha hraje dál bez přerušení; změny ve formuláři se uplatní až po uložení profilu (nebo v Testu hlasu). |
| **`▶ Přehrát testovací vzorek`** | **Ano** | Kniha se pozastaví, rozpracované generování dalších bloků se zruší a ukázka hlasu se ihned vygeneruje a přehraje. |
| **`💾 Uložit a použít tento profil`** (nebo nový/duplikace/import/obnovení) | **Ano** | Přehrávání se čistě pozastaví, případné přednačítání kapitoly se zruší, úseky se přepočítají se zachováním aktuálního odstavce a přehrávač zůstane pauznutý. Po stisknutí **Play** začne aktuální blok od začátku novým hlasem. |
| **Rychlý výběr hlasu v liště přehrávače** | Krátce pauzne a **hned pokračuje** | Zastaví starý hlas, přepočítá úseky na stejný odstavec a ihned pokračuje novým hlasem. |
| **Přidání / zapnutí / smazání / import pravidla slovníku** | **Ne** | Právě čtený blok plynule dohraje do konce. Okamžitě se ale přepočítají texty úseků, pozice zůstane na stejném odstavci, rozpracované generování dopředu se přeruší a znovu spustí s **novou výslovností** (a případné přednačítání kapitoly se zruší). |
| **Export kapitoly do MP3 při současné změně hlasu/slovníku** | — | Export detekuje změnu úseků a bezpečně se ukončí upozorněním, aby nevznikla nesourodá nahrávka. |

---

## 9. Jak vše funguje pod kapotou (pipeline a cache klíče)

Přeměna textu na zvuk v prohlížeči probíhá v těchto pěti krocích:

1. **Čtečka EPUB (`js/epub.js`)**: přečte obsah archivu EPUB (`container.xml` a `.opf`), seřadí kapitoly, vytáhne obálku a rozdělí text na nadpisy, citace a odstavce.
2. **Úseky a normalizace (`js/text-norm.js`)**: kapitola se podle profilu a slovníku rozdělí na úseky a převede do mluvené podoby. Každý úsek si pamatuje, ke kterým odstavcům patří.
3. **Chytrý klíč mezipaměti (`js/storage.js` + `js/ios-player.js`)**: každý uložený MP3 úsek dostane unikátní identifikační klíč:
   ```text
   <ID knihy> :: ch:<kapitola> :: ck:<úsek> :: sig:<podpis profilu> :: th:<hash textu>
   ```
   * `<podpis profilu>` v sobě zahrnuje hlas, nastavení kvality, emoce/steering, LACI, LUFS i délky pauz a úseků.
   * `<hash textu>` je otisk výsledného normalizovaného textu po průchodu slovníkem.
   * **Výsledek:** Jakákoli změna hlasu, pauzy, emocí **nebo jediného písmena ze slovníku** vytvoří nový klíč. Nikdy tedy nezazní zastaralý blok se starou výslovností.
4. **Fronta WebGPU (`js/zonos-engine.js`)**: požadavky na grafický čip jdou vždy postupně za sebou, aby se nepřetížil. Zrušené úlohy se okamžitě přeruší přes `AbortController`.
5. **Úprava zvuku (`js/audio-norm.js`)**: vygenerovaný zvuk projde volitelným filtrem proti dunění (HPF) a srovnáním hlasitosti (LUFS) s dynamickým nebo měkkým omezením špiček, přidá se ticho podle konce věty/odstavce/kapitoly a výsledek se zkomprimuje do 128 kbps mono MP3.

---

## 10. Doporučení pro mobil (iOS / Android) a řešení potíží

### Instalace jako aplikace (PWA)
* **iPhone / iPad (Safari):** *Sdílet → Přidat na plochu*.
* **Android (Chrome):** *Nabídka ⋮ → Nainstalovat aplikaci / Přidat na plochu*.
* Spouštěním z plochy získáte režim na celou obrazovku a stabilnější trvalé úložiště.

### Tipy pro plynulý poslech a šetření baterie
1. **Před zamknutím obrazovky** klepněte v přehrávači na **`📱 Přednačíst kapitolu`** a počkejte, až se celá kapitola uloží do mezipaměti.
2. Pokud se telefon při delším generování zahřívá, otevřete **Model ZONOS3-Mini** a nastavte **Pauza mezi generováním bloků do cache** na **`2` až `6 s`**.
3. Pro **klonování vlastního hlasu na mobilu** připravte profil na počítači (`⚡ Předpočítat embedding` nebo `🎯 Předpočítat referenci`), vyexportujte jej (`📤 Export JSON`) a v mobilu pouze naimportujte (`📥 Import JSON`).

### Časté situace
* **Model nechce začít stahovat / chyba sítě:** Zkontrolujte volné místo v zařízení (prohlížeč potřebuje cca 1 GB na model + rezervu pro systém). Případně klepněte na `🗑 Vymazat model z diskové cache` a načtěte model znovu.
* **Chyba nedostatku GPU paměti (WebGPU OOM) při předpočítání hlasu:** Obnovte stránku a předpočítejte hlas v okně `🎙 Hlasy` ještě předtím, než načtete hlavní model ZONOS3-Mini.
* **Aplikace ukazuje starou verzi po vydání aktualizace:** Na horním okraji stránky potáhněte prstem dolů (**Pull-to-Refresh**) nebo stránku obnovte ve chvíli, kdy nic nehraje.

---

## 11. Slovníček pojmů pro laiky

| Pojem | Co znamená lidsky |
|---|---|
| **EPUB** | Nejrozšířenější formát elektronických knih (`.epub`). V podstatě jde o ZIP balíček s textem kapitol, obsahem a obálkou. |
| **TTS (Text-to-Speech)** | Převod psaného textu na mluvené slovo pomocí umělé inteligence. |
| **BPE tokenizér** | Způsob, jakým model rozděluje slova na krátké kousky (slabiky nebo části slov). Protože je trénovaný hlavně na angličtině, méně obvyklá česká slova někdy rozseká nevhodně — a právě tomu pomáhá uživatelský slovník. |
| **WebGPU / GPU / VRAM** | **GPU** je grafický čip v počítači nebo mobilu (stejný, který kreslí hry). **VRAM** je jeho vlastní rychlá paměť. **WebGPU** umožňuje webové stránce tento čip bezpečně využít přímo z prohlížeče, takže hlas vzniká u vás doma a ne na cizím serveru. |
| **WebGPU OOM (Out of Memory)** | „Došla paměť grafického čipu.“ Stává se hlavně u slabších zařízení, když se snažíte najednou držet v paměti velký hlasový model a ještě převádět novou hlasovou nahrávku. |
| **PWA (Progressive Web App)** | Webová stránka, kterou si můžete na mobilu nebo počítači „přidat na plochu“, pak vypadá i chová se jako běžná nainstalovaná aplikace a po prvním stažení dat funguje i bez internetu. |
| **Service Worker (`sw.js`)** | Neviditelný pomocník prohlížeče na pozadí, který zajišťuje offline běh aplikace a hlídá stahování jejích aktualizací. |
| **IndexedDB** | Místní databáze přímo uvnitř vašeho prohlížeče. Ukládají se do ní vaše knihy, záložky, profily hlasů, slovník i předgenerované MP3 bloky. |
| **Cache Storage** | Druhé úložiště v prohlížeči určené pro velké soubory — zde hlavně pro samotný hlasový model (~1 GB), aby se nemusel stahovat pokaždé znovu. |
| **OPFS (Origin Private File System)** | Soukromý „mini disk“ prohlížeče, kam aplikace při exportu kapitoly do MP3 postupně zapisuje výsledný soubor přímo na úložiště, aniž by musela celou nahrávku držet v operační paměti (RAM). |
| **LRU mazání (Least Recently Used)** | „Nejdéle nepoužité pryč.“ Jakmile uložené MP3 bloky v prohlížeči přesáhnou 1 GiB, aplikace automaticky smaže ty nejstarší nepoužívané úseky z jiných kapitol, aby nezahltila disk. |
| **Úsek / Chunk** | Kousek textu (pár vět nebo kratší odstavec, zhruba 500–700 znaků), na který aplikace rozseká kapitolu, aby ji model dokázal přečíst plynule a bez chyb. |
| **Lookahead** | „Čtení dopředu.“ Zatímco posloucháte aktuální odstavec, počítač či mobil už potichu chystá několik dalších úseků dopředu, abyste mezi větami neslyšeli čekání. |
| **Cooldown (pauza mezi bloky)** | Krátký odpočinek (např. 2–6 sekund) mezi výrobou dalších bloků na pozadí. Pomáhá mobilu chladnout a šetří baterii. |
| **Wake Lock** | Zámek proti zhasnutí obrazovky — po dobu generování nebo přehrávání řekne mobilu, aby sám nezamkl displej a nepřerušil práci. |
| **Přednačtení kapitoly (prebuffer)** | Tlačítko `📱 Přednačíst kapitolu` nechá telefon vygenerovat celou kapitolu do zásoby předem. Pak můžete mobil zamknout, dát do kapsy a poslouchat jako běžnou MP3 audioknihu. |
| **Keepalive & MediaSession** | Techniky, díky kterým prohlížeč na iPhonu a Androidu nevypne přehrávání po zamknutí displeje a zobrazí tlačítka Play/Pause a název kapitoly přímo na zamykací obrazovce i na sluchátkách. |
| **Klonování hlasu** | Schopnost modelu číst knihu hlasem podobným krátké zvukové nahrávce (např. vašemu vlastnímu hlasu nebo ukázce herce). |
| **Speaker embedding (192D) vs Referenční prefix** | Dva způsoby, jak si model „zapamatuje“ naklonovaný hlas. **Embedding** je maličký 1 KB otisk charakteru hlasu (jde snadno upravovat posuvníky a šetří paměť, ideální na mobil). **Referenční prefix** je mnohem detailnější zápis z nahrávky (nejvěrnější, ale náročný na výpočet z WAVu na silném počítači). |
| **Teplota, Top-p, Top-k, Potlačení opakování** | Parametry tvořivosti a stability AI modelu. Nižší *Teplota* dělá klidnější a jistější čtení bez přeřeknutí; *Top-p/k* oříznou divné náhodné zvuky; *Potlačení opakování* brání koktání. |
| **CFG (Věrnost hlasu)** | Číslo určující, jak přísně se má model držet barvy cílového hlasu. Vyšší hodnota hlas víc připoutá ke vzorku, ale při přehánění může znít uměleji. |
| **LACI zarovnání** | Pojistka hlídající soulad mezi textem a vygenerovanou řečí, aby model u delších vět nepřeskakoval slova nebo předčasně neutnul větu. |
| **LUFS & Limiter** | **LUFS** je jednotka toho, jak hlasitě zvuk vnímá lidské ucho. Aplikace srovná tiché i hlasité úseky na stejnou úroveň (např. `-18 LUFS`) a **limiter** jemně ztlumí případné špičky, aby zvuk nikdy nepraskal. |
| **Steering (`raw` vs `attnres_source`)** | Posuvníky pro ladění stylu hlasu bez nové nahrávky. Skupina **`raw`** mění fyzickou povahu hlasu (hloubku, věk, výšku, pohlaví); skupina **`attnres_source`** mění herecký projev, tempo a emoce (radost, šepot, důraz). |
| **Normalizace textu** | Automatický převod zápisů jako `3,5 kg`, `15. 3. 2026` nebo `249 Kč` na slova (*tři celé pět kilogramu*, *patnáctého března…*), aby je umělá inteligence přečetla správně česky. |
| **Regex & ReDoS** | **Regex** (regulární výraz) je chytrý vzorec pro hledání vzorů v textu (třeba všech slov končících na `-zd`). **ReDoS** je chyba špatně napsaného vzorce, který by dokázal zaseknout prohlížeč — aplikace proto takové vzorce předem zablokuje. |
| **Podpis profilu & hash textu** | Krátké kontrolní otisky nastavení profilu a výsledného textu úseku. Jakmile změníte hlas nebo slovník, otisk se změní a aplikace pozná, že stará nahrávka už neplatí a musí vzniknout nová. |
| **LAN / Tailscale server** | Možnost spustit hlasový model doma na výkonném počítači a na starším telefonu v téže Wi-Fi síti (LAN) nebo přes soukromou VPN (Tailscale) jej jen pohodlně přehrávat. |
