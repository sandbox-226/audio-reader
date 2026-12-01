// Extensible UI localization module (Czech default 'cs' + English 'en').

export const DEFAULT_UI_LOCALE = 'cs';

export const SUPPORTED_UI_LOCALES = [
  { code: 'cs', shortLabel: 'CZ', label: '🇨🇿 CZ', name: 'Čeština' },
  { code: 'en', shortLabel: 'EN', label: '🇬🇧 EN', name: 'English' },
];

export const TRANSLATIONS = {
  cs: {
    'app.pageTitle': 'EPUB Čtečka & ZONOS3-Mini WebGPU',
    'app.headerTitle': 'EPUB Čtečka & ZONOS3 WebGPU',
    'app.versionTitle': 'Verze webové aplikace ({version})',
    'app.startErrorLog': 'Chyba při startu web-app:',

    // Topbar
    'topbar.toc': '☰ Kapitoly',
    'topbar.tocTitle': 'Obsah kapitol',
    'topbar.openEpub': '📂 Otevřít EPUB',
    'topbar.library': '📚 Knihovna',
    'topbar.libraryTitle': 'Uložené knihy v prohlížeči',
    'topbar.profiles': '🎙 Hlasy',
    'topbar.profilesTitle': 'Profily hlasu a slovník',
    'topbar.modelTitle': 'Nastavení WebGPU modelu a diskové cache',
    'topbar.typoAria': 'Vzhled čtečky',
    'topbar.fontDecTitle': 'Zmenšit písmo',
    'topbar.fontIncTitle': 'Zvětšit písmo',
    'topbar.themeTitle': 'Přepnout motiv (Sépie / Světlý / Tmavý)',
    'topbar.langSelectAria': 'Jazyk rozhraní',
    'topbar.langSelectTitle': 'Jazyk rozhraní',

    // TOC Drawer
    'toc.aria': 'Kapitoly knihy',
    'toc.coverAlt': 'Obálka knihy',
    'toc.noBook': 'Žádná kniha',
    'toc.loadHint': 'Načtěte soubor .epub',
    'toc.closeAria': 'Zavřít obsah',
    'toc.authorMeta': '{author} · {count} kapitol',
    'toc.wordCount': '{count} slov',

    // Empty / Welcome State
    'empty.title': 'Webová EPUB čtečka se ZONOS3-Mini WebGPU',
    'empty.descHtml':
      'Otevřete libovolnou knihu <code>.epub</code> přímo v prohlížeči (100% lokálně, připraveno pro GitHub Pages). Model <strong>ZONOS3-Mini</strong> se při prvním načtení uloží do diskové cache prohlížeče a používá hlasové profily i slovník z vašeho projektu.',
    'empty.uploadBtn': '📂 Vybrat soubor .epub',
    'empty.demoBtn': '📖 Otevřít ukázkovou kapitolu',
    'empty.iosTipTitle': 'Tip pro iPhone / iPad (přehrávání při zamknuté obrazovce):',
    'empty.iosTip1Html':
      'Přidejte si stránku přes <em>Sdílet → Přidat na plochu</em> pro plnohodnotný režim aplikace.',
    'empty.iosTip2Html':
      'Před zamknutím obrazovky můžete na liště přehrávače klepnout na <strong>📱 Přednačíst kapitolu</strong> — celá kapitola se vyrenderuje na WebGPU dopředu do paměti, takže po zamknutí telefonu hraje plynule i s přepínači na uzamčené obrazovce a AirPodech.',

    // Reader Chapter
    'reader.kickerDefault': 'Kapitola 1',
    'reader.kicker': 'Kapitola {current} z {total}',
    'reader.headingDefault': 'Název kapitoly',
    'reader.metaDefault': '0 slov',
    'reader.meta': '{words} slov · {chunks} hlasových bloků',
    'reader.blockTitle': 'Kliknutím spustíte čtení od tohoto odstavce',
    'reader.prevChapter': '← Předchozí kapitola',
    'reader.nextChapter': 'Další kapitola →',

    // Player Bar
    'player.aria': 'Přehrávač předčítání',
    'player.prevChunkTitle': 'Předchozí blok',
    'player.nextChunkTitle': 'Další blok',
    'player.play': '▶ Přehrát',
    'player.pause': '⏸ Pozastavit',
    'player.chunkLabel': 'Kap. {chapter} · Blok {current}/{total}',
    'player.cacheBadge': 'V cache: {cached}/{total}',
    'player.synthBadgeDefault': 'Syntéza…',
    'player.synthBadge': 'Syntéza bloku {current}/{total}…',
    'player.profileAria': 'Hlasový profil',
    'player.rateAria': 'Rychlost přehrávání',
    'player.prebufferBtn': '📱 Přednačíst kapitolu (iOS zámek)',
    'player.prebufferTitle':
      'Vygeneruje celou kapitolu dopředu do IndexedDB pro nerušený poslech se zamknutou obrazovkou na iOS',
    'player.prebufferProgress': '⏹ Zastavit přednačítání ({done}/{total})',
    'player.prebufferReady': '✓ Kapitola připravena pro uzamčenou obrazovku',
    'player.prebufferToastReady':
      'Celá kapitola je v cache — můžete zamknout obrazovku iPhonu/iPadu a nerušeně poslouchat!',
    'player.prebufferFailed': 'Přednačtení kapitoly selhalo.',
    'player.exportWavBtn': '⬇ WAV kapitola',
    'player.exportWavTitle': 'Vygeneruje a stáhne aktuální kapitolu jako WAV soubor',
    'player.exportWavProgress': 'Generuji {current}/{total}…',
    'player.exportWavSuccess': 'Kapitola uložena jako WAV.',
    'player.exportWavFailed': 'Export kapitoly selhal.',
    'player.bookEnded': 'Dočtena poslední kapitola knihy.',

    // Model & Disk Cache Dialog
    'model.title': 'Model ZONOS3-Mini (WebGPU & Disková cache)',
    'model.modeLabel': 'Režim syntézy řeči',
    'model.modeWebgpu': 'Lokálně v prohlížeči přes WebGPU (bez serveru – vhodné pro GitHub Pages)',
    'model.modeRemote': 'Připojit ke vzdálenému / LAN serveru ZONOS3-Mini (pro starší telefony bez WebGPU)',
    'model.probeChecking': 'Kontroluji podporu WebGPU…',
    'model.cacheChecking': 'Kontroluji diskovou cache prohlížeče…',
    'model.modelsUrlLabel': 'Zdroj vah WebGPU modelu (`zonos3-web-v1`)',
    'model.modelsUrlHint':
      'Při prvním načtení se stáhne ~1,0 GB (`backbone` + `zac`) přímo do trvalé diskové Cache Storage prohlížeče (`zonos3-web-models-v6`).',
    'model.remoteUrlLabel': 'Adresa běžícího ZONOS3-Mini serveru (např. Mac v LAN / Tailscale)',
    'model.progressPreparing': 'Připravuji stahování…',
    'model.progressSourceFetch': 'stahování ze sítě: {fetched}, z diskové cache: {cached}',
    'model.progressSourceCache': 'načítání přímo z diskové cache prohlížeče ({cached})',
    'model.progressText': '{pct} % ({loaded} / {total}) — {source}',
    'model.lookaheadLabel': 'Počet bloků generovaných dopředu (lookahead)',
    'model.wakeLockLabel': 'Nevypínat automaticky obrazovku během generování (Wake Lock)',
    'model.initBtn': '⚡ Načíst / Připravit model ZONOS3-Mini',
    'model.clearCacheBtn': '🗑 Vymazat model z diskové cache',
    'model.initSuccess': 'Model ZONOS3-Mini je připraven k syntéze!',
    'model.initFailed': 'Načtení modelu selhalo.',
    'model.cacheCleared': 'Disková cache modelu v prohlížeči byla vymazána.',
    'model.cacheAlreadyEmpty': 'Cache modelu už byla prázdná.',
    'model.pillReadyRemote': 'ZONOS3: Server připojen',
    'model.pillReadyWebgpu': 'WebGPU: Připraveno',
    'model.pillLoading': 'WebGPU: Načítám…',
    'model.pillLoadingPct': 'WebGPU: {pct} %',
    'model.pillCached': 'WebGPU: V cache (klikněte)',
    'model.pillIdle': 'WebGPU: Nenačteno',
    'model.gpuNoteSmall':
      ' — stačí pro základní model a izolovaný Speaker embedding (≤ 15 s) i přenosné předpočítané profily',
    'model.gpuNoteHeadroom': ', rezerva nad váhami základu cca {bytes}',
    'model.gpuReady': 'WebGPU připraveno: {desc} (max buffer {bufMB} MB{note}).',
    'model.gpuUnsupported':
      '{reason} Můžete případně přepnout níže na vzdálený server ZONOS3-Mini v lokální síti.',
    'model.persistActive': 'trvalé úložiště aktivní',
    'model.persistStandard': 'standardní kvóta prohlížeče',
    'model.quotaFree': ' · volná kvóta cca {bytes}',
    'model.cloneFull': ' · klonování: plné (vzdálený server)',
    'model.cloneBoth': ' · klonování: embedding i reference dostupné',
    'model.cloneIsolated': ' · klonování: izolovaný Speaker embedding (≤ 15 s, uvolní VRAM)',
    'model.cloneEmbOnly': ' · klonování: jen Speaker embedding (~45 MB)',
    'model.clonePrecomputedOnly': ' · klonování: pouze předpočítané profily ({reason})',
    'model.cachePresent':
      'Model je uložen v diskové cache prohlížeče ({bytes}, {count} souborů, {persist}{quota}{clone}). Při dalším spuštění se nestahuje ze sítě!',
    'model.cacheMissing':
      'Model zatím není v diskové cache prohlížeče (~1,0 GB při prvním stažení z Hugging Face, poté zůstane uložen na disku; {persist}{quota}{clone}).',
    'model.limitGpu': 'limit WebGPU {curMB} MB — vyžaduje ≥ {minGpuMB} MB',
    'model.limitDisk': 'úložiště volno {bytes}',
    'model.limitGeneric': 'nedostatek paměti',
    'model.encoderProgress': 'Načítám enkodér hlasu ({models}): {pct} %',

    // Profiles & Dictionary Dialog
    'profiles.title': 'Profily hlasu & Uživatelský slovník',
    'profiles.duplicateBtn': '+ Duplikovat',
    'profiles.importBtn': '📥 Import JSON',
    'profiles.exportBtn': '📤 Export JSON',
    'profiles.resetBtn': '↺ Obnovit výchozí z projektu',
    'profiles.nameLabel': 'Název profilu',
    'profiles.defaultName': 'Vlastní profil',
    'profiles.newSuffix': ' (nový)',
    'profiles.speakerModeLabel': 'Zdroj hlasu',
    'profiles.speakerModeBuiltin': 'Vestavěný hlas ZONOS3',
    'profiles.speakerModeClone': 'Klonování z referenční nahrávky',
    'profiles.speakerModeClonePrecomputed': 'Klonování (předpočítaný hlas)',
    'profiles.speakerModeCloneDisabled': 'Klonování z referenční nahrávky ({reason})',
    'profiles.speakerIdLabel': 'Vestavěný hlas (nebo záloha)',
    'profiles.condModeLabel': 'Režim přenosu hlasu',
    'profiles.condModeAuto': 'Automaticky (embedding při úpravě barvy)',
    'profiles.condModeEmb': 'Speaker embedding (192D)',
    'profiles.condModeEmbDisabled': 'Speaker embedding (192D — {reason})',
    'profiles.condModeRef': 'Referenční prefix (~2,8 GB)',
    'profiles.condModeRefDisabled': 'Referenční prefix (potřeba ~2,9 GB — {reason})',
    'profiles.languageLabel': 'Jazyk předčítání',
    'profiles.refUploadLabel': 'Referenční audio pro klonování (.wav / .mp3 / .m4a)',
    'profiles.precomputeEmbBtn': '⚡ Předpočítat embedding',
    'profiles.precomputeEmbTitle':
      'Jednorázově spočítá 192D hlasový embedding (~1 kB) v izolovaném GPU kontextu a hned uvolní VRAM',
    'profiles.precomputeRefBtn': '🎯 Předpočítat referenci',
    'profiles.precomputeRefTitle':
      'Jednorázově spočítá referenční kódy (~15 kB) pro přenos na iPhone bez 2,8 GB enkodéru',
    'profiles.clearPreBtn': '✕ Smazat předpočítaný hlas',
    'profiles.clearPreTitle': 'Odstraní uložený předpočítaný embedding a referenční kódy',
    'profiles.temperatureLabel': 'Temperature',
    'profiles.topPLabel': 'Top-P',
    'profiles.minWordsLabel': 'Min. slov v bloku',
    'profiles.maxCharsLabel': 'Max. znaků v bloku',
    'profiles.laciLabel': 'LACI zarovnání (proti přeskakování slov)',
    'profiles.normLufsLabel': 'Srovnávat hlasitost bloků (LUFS)',
    'profiles.targetLufsLabel': 'Cílová hlasitost (LUFS)',
    'profiles.steeringSummary': 'Posuvníky barvy hlasu a hereckého přednesu (`controls`)',
    'profiles.testTextLabel': 'Testovací úryvek profilu',
    'profiles.defaultTestText':
      'Dne 15. března 2026 v 6:14 vyšlo slunce a kniha stála přesně 249 Kč. Toto je zkouška hlasového profilu ve WebGPU.',
    'profiles.testBtn': '▶ Přehrát testovací vzorek',
    'profiles.testGenerating': 'Generuji ukázku…',
    'profiles.testFailed': 'Syntéza ukázky selhala.',
    'profiles.saveBtn': '💾 Uložit a použít tento profil',
    'profiles.deleteBtn': 'Smazat profil',
    'profiles.dictTitle': 'Uživatelský slovník výslovnosti',
    'profiles.dictPatternPlaceholder': 'Hledaný výraz (např. Wi-Fi)',
    'profiles.dictReplacementPlaceholder': 'Jak vyslovit (např. wajfaj)',
    'profiles.dictMatchWord': 'Celé slovo',
    'profiles.dictMatchPhrase': 'Fráze',
    'profiles.dictMatchRegex': 'Regex',
    'profiles.dictAddBtn': '+ Přidat',
    'profiles.dictEmpty': 'Žádná pravidla ve slovníku.',
    'profiles.dictDeleteTitle': 'Smazat pravidlo',
    'profiles.dictImportBtn': '📥 Import JSON',
    'profiles.dictImportTitle':
      'Importovat pravidla slovníku ze souboru JSON (kompatibilní s data/dictionary.json)',
    'profiles.dictExportBtn': '📤 Export JSON',
    'profiles.dictExportTitle': 'Exportovat aktuální slovník výslovnosti jako soubor JSON',
    'profiles.dictImportModeAria': 'Režim importu slovníku',
    'profiles.dictImportMerge': 'Import: Sloučit',
    'profiles.dictImportReplace': 'Import: Nahradit vše',
    'profiles.dictExportedToast': 'Exportován slovník ({count} pravidel).',
    'profiles.dictExportEmpty': 'Slovník je prázdný, není co exportovat.',
    'profiles.dictImportedMergeToast':
      'Importován slovník: {count} pravidel (nových: {added}, aktualizovaných: {updated}).',
    'profiles.dictImportedReplaceToast': 'Slovník nahrazen: načteno {count} pravidel.',
    'profiles.dictImportEmpty': 'Soubor neobsahuje žádná pravidla slovníku.',
    'profiles.dictImportInvalid': 'Neplatný JSON slovníku: {msg}',
    'profiles.preStatusEmb': 'Předpočítaný embedding (192D · ~1 kB, 0 MB VRAM navíc)',
    'profiles.preStatusRef': 'Předpočítaná reference ({frames} framů, 0 MB VRAM navíc)',
    'profiles.preStatusSampleSuffix': ' · vzorek: {filename}',
    'profiles.refStatusForbidden':
      'Klonování je v tomto prohlížeči zakázáno ({reason}) — použije se vestavěný hlas nebo importovaný předpočítaný profil.',
    'profiles.refStatusUploadedHint': 'Nahrán vzorek: {filename} (doporučeno předpočítat)',
    'profiles.refStatusMissingSample':
      'Vzorek ({filename}) zatím není nahrán v prohlížeči — nahrajte soubor níže.',
    'profiles.refStatusOptional': 'Volitelné (pouze pro režim Klonování z nahrávky).',
    'profiles.precomputeNeedSample': 'Nejprve nahrajte referenční audio vzorek.',
    'profiles.precomputeKindEmb': '192D embedding',
    'profiles.precomputeKindRef': 'referenční kódy',
    'profiles.precomputeComputing': 'Počítám {label} v izolovaném WebGPU kontextu…',
    'profiles.precomputeLoadingEncoder': 'Načítám enkodér ({model}): {pct} %…',
    'profiles.precomputeRefDone': 'Referenční kódy předpočítány ({frames} framů) a VRAM uvolněna.',
    'profiles.precomputeEmbDone': '192D embedding předpočítán ({sec}0 MB VRAM navíc).',
    'profiles.precomputeOomHint':
      'Nedostatek GPU paměti při načteném modelu (WebGPU OOM). Obnovte stránku a předpočítejte hlas ještě před načtením hlavního modelu.',
    'profiles.precomputeAutoFailed': 'Automatický výpočet embeddingu selhal: {msg}',
    'profiles.precomputeFailed': 'Předpočítání hlasu selhalo: {msg}',
    'profiles.refUploadedShort': 'Nahrán vzorek: {filename}',
    'profiles.refUploadedToast': 'Referenční nahrávka {filename} připojena.',
    'profiles.precomputedCleared': 'Předpočítaný hlas byl odstraněn.',
    'profiles.savedToast': 'Profil „{name}“ uložen a aktivován.',
    'profiles.createdToast': 'Vytvořen nový profil hlasu.',
    'profiles.cannotDeleteLast': 'Nelze smazat poslední profil.',
    'profiles.deletedToast': 'Profil odstraněn.',
    'profiles.importedPortableToast':
      'Importován přenosný profil „{name}“ (předpočítaný hlas, 0 MB VRAM navíc).',
    'profiles.importedToast': 'Importován profil „{name}“.',
    'profiles.importInvalid': 'Neplatný JSON profilu: {msg}',
    'profiles.exportedPortableToast':
      'Exportován přenosný profil s předpočítaným hlasem (bez velkého WAV).',
    'profiles.resetPresetsToast': 'Profily i slovník obnoveny na výchozí hodnoty z projektu.',

    // Steering controls
    'ctrl.pitch.pitch': 'Výška hlasu (pitch)',
    'ctrl.pitch.pitch_range': 'Rozsah intonace (range)',
    'ctrl.identity.age': 'Věk hlasu (mladší ↔ starší)',
    'ctrl.identity.gender': 'Pohlaví (mužský ↔ ženský)',
    'ctrl.texture.deep': 'Hloubka (texture.deep)',
    'ctrl.texture.husky': 'Zastřený / sexy (husky)',
    'ctrl.texture.soft': 'Jemnost (texture.soft)',
    'ctrl.texture.authoritative': 'Autorita / charisma',
    'ctrl.room.clean': 'Studiová čistota (room)',
    'ctrl.expressive.expressive': 'Herecký výraz (expressive)',
    'ctrl.delivery.tempo': 'Tempo čtení (delivery.tempo)',
    'ctrl.delivery.conversational': 'Čtený ↔ hovorový projev',
    'ctrl.disfluency.disfluent': 'Plynulost (− = bez záseků)',
    'ctrl.mood.clarity': 'Zřetelnost (mood.clarity)',
    'ctrl.mood.articulation': 'Artikulace (mood.articulation)',
    'ctrl.emotions.cute': 'Anime / roztomilost (cute)',

    // Library Dialog & File Loading
    'library.title': 'Uložené EPUB knihy v prohlížeči',
    'library.desc':
      'Nahrané knihy i rozečtená pozice zůstávají uloženy lokálně v IndexedDB vašeho prohlížeče.',
    'library.clearAudioBtn': '🧹 Vyčistit vygenerovanou audio cache bloků',
    'library.empty': 'V prohlížeči zatím nejsou uloženy žádné nahrané EPUB knihy.',
    'library.openBtn': 'Otevřít',
    'library.deleteBtn': 'Smazat',
    'library.cardMeta': '{author} · Kapitola {chapter}/{totalChapters} · {words} slov',
    'library.bookMissing': 'Soubor knihy nebyl v databázi nalezen.',
    'library.bookDeleted': 'Kniha i její audio mezipaměť byly odstraněny.',
    'library.audioCacheCleared': 'Audio mezipaměť bloků byla vyčištěna.',
    'epub.loading': 'Načítám knihu {filename}…',
    'epub.loaded': 'Kniha „{title}“ načtena ({chapters} kapitol).',
    'epub.loadFailed': 'Nepodařilo se načíst EPUB soubor.',
    'sw.newVersion': 'Byla stažena nová verze aplikace — projeví se po obnovení stránky.',
    'ptr.pull': 'Potáhněte dolů pro aktualizaci',
    'ptr.release': 'Pusťte pro načtení aktuální verze',
    'ptr.refreshing': 'Načítám aktuální verzi…',
    'ptr.offlineError': 'Nepodařilo se načíst novou verzi — zkontrolujte připojení.',
  },

  en: {
    'app.pageTitle': 'EPUB Reader & ZONOS3-Mini WebGPU',
    'app.headerTitle': 'EPUB Reader & ZONOS3 WebGPU',
    'app.versionTitle': 'Web app version ({version})',
    'app.startErrorLog': 'Error starting web-app:',

    // Topbar
    'topbar.toc': '☰ Chapters',
    'topbar.tocTitle': 'Table of contents',
    'topbar.openEpub': '📂 Open EPUB',
    'topbar.library': '📚 Library',
    'topbar.libraryTitle': 'Books saved in browser',
    'topbar.profiles': '🎙 Voices',
    'topbar.profilesTitle': 'Voice profiles & pronunciation dictionary',
    'topbar.modelTitle': 'WebGPU model & disk cache settings',
    'topbar.typoAria': 'Reader appearance',
    'topbar.fontDecTitle': 'Decrease font size',
    'topbar.fontIncTitle': 'Increase font size',
    'topbar.themeTitle': 'Switch theme (Sepia / Light / Dark)',
    'topbar.langSelectAria': 'Interface language',
    'topbar.langSelectTitle': 'Interface language',

    // TOC Drawer
    'toc.aria': 'Book chapters',
    'toc.coverAlt': 'Book cover',
    'toc.noBook': 'No book',
    'toc.loadHint': 'Load an .epub file',
    'toc.closeAria': 'Close table of contents',
    'toc.authorMeta': '{author} · {count} chapters',
    'toc.wordCount': '{count} words',

    // Empty / Welcome State
    'empty.title': 'Web EPUB Reader with ZONOS3-Mini WebGPU',
    'empty.descHtml':
      'Open any <code>.epub</code> book directly in your browser (100% locally, ready for GitHub Pages). The <strong>ZONOS3-Mini</strong> model is stored in your browser disk cache on first load and uses the voice profiles and dictionary from your project.',
    'empty.uploadBtn': '📂 Choose .epub file',
    'empty.demoBtn': '📖 Open sample chapter',
    'empty.iosTipTitle': 'Tip for iPhone / iPad (locked-screen playback):',
    'empty.iosTip1Html':
      'Add this page via <em>Share → Add to Home Screen</em> for a full standalone app experience.',
    'empty.iosTip2Html':
      'Before locking your screen, tap <strong>📱 Prebuffer chapter</strong> on the player bar — the entire chapter is rendered on WebGPU into memory ahead of time so playback continues smoothly with Lock Screen and AirPods controls.',

    // Reader Chapter
    'reader.kickerDefault': 'Chapter 1',
    'reader.kicker': 'Chapter {current} of {total}',
    'reader.headingDefault': 'Chapter title',
    'reader.metaDefault': '0 words',
    'reader.meta': '{words} words · {chunks} voice chunks',
    'reader.blockTitle': 'Click to start reading from this paragraph',
    'reader.prevChapter': '← Previous chapter',
    'reader.nextChapter': 'Next chapter →',

    // Player Bar
    'player.aria': 'Audiobook player',
    'player.prevChunkTitle': 'Previous chunk',
    'player.nextChunkTitle': 'Next chunk',
    'player.play': '▶ Play',
    'player.pause': '⏸ Pause',
    'player.chunkLabel': 'Ch. {chapter} · Chunk {current}/{total}',
    'player.cacheBadge': 'Cached: {cached}/{total}',
    'player.synthBadgeDefault': 'Synthesizing…',
    'player.synthBadge': 'Synthesizing chunk {current}/{total}…',
    'player.profileAria': 'Voice profile',
    'player.rateAria': 'Playback speed',
    'player.prebufferBtn': '📱 Prebuffer chapter (iOS lock)',
    'player.prebufferTitle':
      'Renders the entire chapter ahead into IndexedDB for uninterrupted iOS locked-screen listening',
    'player.prebufferProgress': '⏹ Stop prebuffering ({done}/{total})',
    'player.prebufferReady': '✓ Chapter ready for lock screen',
    'player.prebufferToastReady':
      'Entire chapter is cached — you can lock your iPhone/iPad screen and listen uninterrupted!',
    'player.prebufferFailed': 'Chapter prebuffering failed.',
    'player.exportWavBtn': '⬇ Chapter WAV',
    'player.exportWavTitle': 'Generates and downloads the current chapter as a WAV file',
    'player.exportWavProgress': 'Generating {current}/{total}…',
    'player.exportWavSuccess': 'Chapter saved as WAV.',
    'player.exportWavFailed': 'Chapter export failed.',
    'player.bookEnded': 'Finished the last chapter of the book.',

    // Model & Disk Cache Dialog
    'model.title': 'ZONOS3-Mini Model (WebGPU & Disk Cache)',
    'model.modeLabel': 'Speech synthesis mode',
    'model.modeWebgpu': 'Locally in browser via WebGPU (serverless – ideal for GitHub Pages)',
    'model.modeRemote': 'Connect to remote / LAN ZONOS3-Mini server (for older phones without WebGPU)',
    'model.probeChecking': 'Checking WebGPU support…',
    'model.cacheChecking': 'Checking browser disk cache…',
    'model.modelsUrlLabel': 'WebGPU model weights source (`zonos3-web-v1`)',
    'model.modelsUrlHint':
      'On first load, ~1.0 GB (`backbone` + `zac`) is downloaded directly into persistent browser Cache Storage (`zonos3-web-models-v6`).',
    'model.remoteUrlLabel': 'Running ZONOS3-Mini server URL (e.g. Mac on LAN / Tailscale)',
    'model.progressPreparing': 'Preparing download…',
    'model.progressSourceFetch': 'downloading from network: {fetched}, from disk cache: {cached}',
    'model.progressSourceCache': 'loading directly from browser disk cache ({cached})',
    'model.progressText': '{pct} % ({loaded} / {total}) — {source}',
    'model.lookaheadLabel': 'Chunks generated ahead (lookahead)',
    'model.wakeLockLabel': 'Keep screen awake while generating (Wake Lock)',
    'model.initBtn': '⚡ Load / Prepare ZONOS3-Mini Model',
    'model.clearCacheBtn': '🗑 Clear model from disk cache',
    'model.initSuccess': 'ZONOS3-Mini model is ready for synthesis!',
    'model.initFailed': 'Failed to load model.',
    'model.cacheCleared': 'Model disk cache in browser has been cleared.',
    'model.cacheAlreadyEmpty': 'Model cache was already empty.',
    'model.pillReadyRemote': 'ZONOS3: Server connected',
    'model.pillReadyWebgpu': 'WebGPU: Ready',
    'model.pillLoading': 'WebGPU: Loading…',
    'model.pillLoadingPct': 'WebGPU: {pct} %',
    'model.pillCached': 'WebGPU: Cached (click)',
    'model.pillIdle': 'WebGPU: Not loaded',
    'model.gpuNoteSmall':
      ' — enough for base model, isolated Speaker embedding (≤ 15 s), and portable precomputed profiles',
    'model.gpuNoteHeadroom': ', ~{bytes} headroom above base weights',
    'model.gpuReady': 'WebGPU ready: {desc} (max buffer {bufMB} MB{note}).',
    'model.gpuUnsupported':
      '{reason} You can switch below to a remote ZONOS3-Mini server on your local network.',
    'model.persistActive': 'persistent storage active',
    'model.persistStandard': 'standard browser quota',
    'model.quotaFree': ' · ~{bytes} free quota',
    'model.cloneFull': ' · cloning: full (remote server)',
    'model.cloneBoth': ' · cloning: embedding & reference available',
    'model.cloneIsolated': ' · cloning: isolated Speaker embedding (≤ 15 s, frees VRAM)',
    'model.cloneEmbOnly': ' · cloning: Speaker embedding only (~45 MB)',
    'model.clonePrecomputedOnly': ' · cloning: precomputed profiles only ({reason})',
    'model.cachePresent':
      'Model is stored in browser disk cache ({bytes}, {count} files, {persist}{quota}{clone}). Next launch loads offline without network download!',
    'model.cacheMissing':
      'Model is not yet in browser disk cache (~1.0 GB first download from Hugging Face, then persisted on disk; {persist}{quota}{clone}).',
    'model.limitGpu': 'WebGPU limit {curMB} MB — requires ≥ {minGpuMB} MB',
    'model.limitDisk': 'free storage {bytes}',
    'model.limitGeneric': 'insufficient memory',
    'model.encoderProgress': 'Loading voice encoder ({models}): {pct} %',

    // Profiles & Dictionary Dialog
    'profiles.title': 'Voice Profiles & Pronunciation Dictionary',
    'profiles.duplicateBtn': '+ Duplicate',
    'profiles.importBtn': '📥 Import JSON',
    'profiles.exportBtn': '📤 Export JSON',
    'profiles.resetBtn': '↺ Restore project defaults',
    'profiles.nameLabel': 'Profile name',
    'profiles.defaultName': 'Custom profile',
    'profiles.newSuffix': ' (new)',
    'profiles.speakerModeLabel': 'Voice source',
    'profiles.speakerModeBuiltin': 'Built-in ZONOS3 voice',
    'profiles.speakerModeClone': 'Clone from reference audio',
    'profiles.speakerModeClonePrecomputed': 'Clone (precomputed voice)',
    'profiles.speakerModeCloneDisabled': 'Clone from reference audio ({reason})',
    'profiles.speakerIdLabel': 'Built-in voice (or fallback)',
    'profiles.condModeLabel': 'Voice conditioning mode',
    'profiles.condModeAuto': 'Auto (embedding when steering tone)',
    'profiles.condModeEmb': 'Speaker embedding (192D)',
    'profiles.condModeEmbDisabled': 'Speaker embedding (192D — {reason})',
    'profiles.condModeRef': 'Reference prefix (~2.8 GB)',
    'profiles.condModeRefDisabled': 'Reference prefix (needs ~2.9 GB — {reason})',
    'profiles.languageLabel': 'Reading language',
    'profiles.refUploadLabel': 'Reference audio for cloning (.wav / .mp3 / .m4a)',
    'profiles.precomputeEmbBtn': '⚡ Precompute embedding',
    'profiles.precomputeEmbTitle':
      'Computes a 192D speaker embedding (~1 KB) once in an isolated GPU context and immediately frees VRAM',
    'profiles.precomputeRefBtn': '🎯 Precompute reference',
    'profiles.precomputeRefTitle':
      'Computes reference codes (~15 KB) once for transfer to iPhone without the 2.8 GB encoder',
    'profiles.clearPreBtn': '✕ Clear precomputed voice',
    'profiles.clearPreTitle': 'Removes saved precomputed embedding and reference codes',
    'profiles.temperatureLabel': 'Temperature',
    'profiles.topPLabel': 'Top-P',
    'profiles.minWordsLabel': 'Min words per chunk',
    'profiles.maxCharsLabel': 'Max chars per chunk',
    'profiles.laciLabel': 'LACI alignment (prevents skipped words)',
    'profiles.normLufsLabel': 'Normalize chunk loudness (LUFS)',
    'profiles.targetLufsLabel': 'Target loudness (LUFS)',
    'profiles.steeringSummary': 'Voice timbre & acting style sliders (`controls`)',
    'profiles.testTextLabel': 'Profile test passage',
    'profiles.defaultTestText':
      'On March 15, 2026 at 6:14 AM the sun rose and the book cost exactly $24.90. This is a WebGPU voice profile test.',
    'profiles.testBtn': '▶ Play test sample',
    'profiles.testGenerating': 'Generating sample…',
    'profiles.testFailed': 'Sample synthesis failed.',
    'profiles.saveBtn': '💾 Save and activate profile',
    'profiles.deleteBtn': 'Delete profile',
    'profiles.dictTitle': 'Custom Pronunciation Dictionary',
    'profiles.dictPatternPlaceholder': 'Search term (e.g. Wi-Fi)',
    'profiles.dictReplacementPlaceholder': 'Pronunciation (e.g. why-fy)',
    'profiles.dictMatchWord': 'Whole word',
    'profiles.dictMatchPhrase': 'Phrase',
    'profiles.dictMatchRegex': 'Regex',
    'profiles.dictAddBtn': '+ Add',
    'profiles.dictEmpty': 'No dictionary rules yet.',
    'profiles.dictDeleteTitle': 'Delete rule',
    'profiles.dictImportBtn': '📥 Import JSON',
    'profiles.dictImportTitle':
      'Import dictionary rules from a JSON file (compatible with data/dictionary.json)',
    'profiles.dictExportBtn': '📤 Export JSON',
    'profiles.dictExportTitle': 'Export current pronunciation dictionary as a JSON file',
    'profiles.dictImportModeAria': 'Dictionary import mode',
    'profiles.dictImportMerge': 'Import: Merge',
    'profiles.dictImportReplace': 'Import: Replace all',
    'profiles.dictExportedToast': 'Exported dictionary ({count} rules).',
    'profiles.dictExportEmpty': 'Dictionary is empty, nothing to export.',
    'profiles.dictImportedMergeToast':
      'Imported dictionary: {count} rules (added: {added}, updated: {updated}).',
    'profiles.dictImportedReplaceToast': 'Dictionary replaced: loaded {count} rules.',
    'profiles.dictImportEmpty': 'File contains no dictionary rules.',
    'profiles.dictImportInvalid': 'Invalid dictionary JSON: {msg}',
    'profiles.preStatusEmb': 'Precomputed embedding (192D · ~1 KB, 0 MB extra VRAM)',
    'profiles.preStatusRef': 'Precomputed reference ({frames} frames, 0 MB extra VRAM)',
    'profiles.preStatusSampleSuffix': ' · sample: {filename}',
    'profiles.refStatusForbidden':
      'Cloning is disabled in this browser ({reason}) — built-in voice or an imported precomputed profile will be used.',
    'profiles.refStatusUploadedHint': 'Uploaded sample: {filename} (precomputing recommended)',
    'profiles.refStatusMissingSample':
      'Sample ({filename}) is not yet uploaded in this browser — upload a file below.',
    'profiles.refStatusOptional': 'Optional (only for Reference Audio Cloning mode).',
    'profiles.precomputeNeedSample': 'Upload a reference audio sample first.',
    'profiles.precomputeKindEmb': '192D embedding',
    'profiles.precomputeKindRef': 'reference codes',
    'profiles.precomputeComputing': 'Computing {label} in isolated WebGPU context…',
    'profiles.precomputeLoadingEncoder': 'Loading encoder ({model}): {pct} %…',
    'profiles.precomputeRefDone': 'Reference codes precomputed ({frames} frames) and VRAM freed.',
    'profiles.precomputeEmbDone': '192D embedding precomputed ({sec}0 MB extra VRAM).',
    'profiles.precomputeOomHint':
      'Insufficient GPU memory while the main model is loaded (WebGPU OOM). Reload the page and precompute the voice before loading the main model.',
    'profiles.precomputeAutoFailed': 'Automatic embedding extraction failed: {msg}',
    'profiles.precomputeFailed': 'Voice precomputation failed: {msg}',
    'profiles.refUploadedShort': 'Uploaded sample: {filename}',
    'profiles.refUploadedToast': 'Reference recording {filename} attached.',
    'profiles.precomputedCleared': 'Precomputed voice removed.',
    'profiles.savedToast': 'Profile “{name}” saved and activated.',
    'profiles.createdToast': 'New voice profile created.',
    'profiles.cannotDeleteLast': 'Cannot delete the last profile.',
    'profiles.deletedToast': 'Profile deleted.',
    'profiles.importedPortableToast':
      'Imported portable profile “{name}” (precomputed voice, 0 MB extra VRAM).',
    'profiles.importedToast': 'Imported profile “{name}”.',
    'profiles.importInvalid': 'Invalid profile JSON: {msg}',
    'profiles.exportedPortableToast':
      'Exported portable profile with precomputed voice (without large WAV).',
    'profiles.resetPresetsToast': 'Profiles and dictionary restored to project defaults.',

    // Steering controls
    'ctrl.pitch.pitch': 'Voice pitch (pitch)',
    'ctrl.pitch.pitch_range': 'Intonation range (range)',
    'ctrl.identity.age': 'Voice age (younger ↔ older)',
    'ctrl.identity.gender': 'Gender (male ↔ female)',
    'ctrl.texture.deep': 'Depth (texture.deep)',
    'ctrl.texture.husky': 'Husky / breathy (husky)',
    'ctrl.texture.soft': 'Softness (texture.soft)',
    'ctrl.texture.authoritative': 'Authority / charisma',
    'ctrl.room.clean': 'Studio cleanliness (room)',
    'ctrl.expressive.expressive': 'Acting expressiveness (expressive)',
    'ctrl.delivery.tempo': 'Reading tempo (delivery.tempo)',
    'ctrl.delivery.conversational': 'Read ↔ conversational style',
    'ctrl.disfluency.disfluent': 'Fluency (− = fewer disfluencies)',
    'ctrl.mood.clarity': 'Clarity (mood.clarity)',
    'ctrl.mood.articulation': 'Articulation (mood.articulation)',
    'ctrl.emotions.cute': 'Anime / cuteness (cute)',

    // Library Dialog & File Loading
    'library.title': 'Saved EPUB Books in Browser',
    'library.desc':
      'Uploaded books and reading positions stay stored locally in your browser IndexedDB.',
    'library.clearAudioBtn': '🧹 Clear generated chunk audio cache',
    'library.empty': 'No uploaded EPUB books are saved in this browser yet.',
    'library.openBtn': 'Open',
    'library.deleteBtn': 'Delete',
    'library.cardMeta': '{author} · Chapter {chapter}/{totalChapters} · {words} words',
    'library.bookMissing': 'Book file was not found in the database.',
    'library.bookDeleted': 'Book and its audio cache were removed.',
    'library.audioCacheCleared': 'Chunk audio cache has been cleared.',
    'epub.loading': 'Loading book {filename}…',
    'epub.loaded': 'Book “{title}” loaded ({chapters} chapters).',
    'epub.loadFailed': 'Failed to load EPUB file.',
    'sw.newVersion': 'A new version of the app was downloaded — reload the page to apply it.',
    'ptr.pull': 'Pull down to refresh',
    'ptr.release': 'Release to load latest version',
    'ptr.refreshing': 'Loading latest version…',
    'ptr.offlineError': 'Could not load the latest version — check your connection.',
  },
};

let currentLocale = DEFAULT_UI_LOCALE;

export function normalizeUiLocale(code) {
  const raw = String(code || '').trim().toLowerCase();
  if (raw === 'en' || raw.startsWith('en-') || raw.startsWith('en_')) return 'en';
  if (raw === 'cs' || raw === 'cz' || raw.startsWith('cs-') || raw.startsWith('cs_')) return 'cs';
  return DEFAULT_UI_LOCALE;
}

export function getUiLocale() {
  return currentLocale;
}

export function setUiLocale(code) {
  currentLocale = normalizeUiLocale(code);
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = currentLocale;
  }
  return currentLocale;
}

export function t(key, vars = {}, lang = currentLocale) {
  const locale = normalizeUiLocale(lang);
  const dict = TRANSLATIONS[locale] || TRANSLATIONS[DEFAULT_UI_LOCALE];
  const fallbackDict = TRANSLATIONS[DEFAULT_UI_LOCALE];
  let str = Object.prototype.hasOwnProperty.call(dict, key)
    ? dict[key]
    : Object.prototype.hasOwnProperty.call(fallbackDict, key)
      ? fallbackDict[key]
      : key;

  if (vars && typeof vars === 'object') {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, v === undefined || v === null ? '' : String(v));
    }
  }
  return str;
}

export function applyI18nToDom(root = typeof document !== 'undefined' ? document : null, lang = currentLocale) {
  const locale = normalizeUiLocale(lang);
  if (!root) return locale;

  if (typeof document !== 'undefined') {
    if (document.documentElement) document.documentElement.lang = locale;
    document.title = t('app.pageTitle', {}, locale);
  }

  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key, {}, locale);
  });
  root.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const key = el.getAttribute('data-i18n-html');
    if (key) el.innerHTML = t(key, {}, locale);
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key, {}, locale));
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key, {}, locale));
  });
  root.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria-label');
    if (key) el.setAttribute('aria-label', t(key, {}, locale));
  });

  return locale;
}
