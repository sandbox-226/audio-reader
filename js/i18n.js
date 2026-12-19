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
    'app.actionFailed': 'Operace selhala: {msg}',

    // Topbar
    'topbar.toc': '☰ Kapitoly',
    'topbar.tocTitle': 'Obsah kapitol',
    'topbar.openEpub': '📂 Otevřít EPUB',
    'topbar.library': '📚 Knihovna',
    'topbar.libraryTitle': 'Uložené knihy v prohlížeči',
    'topbar.profiles': '🎙 Hlasy',
    'topbar.profilesTitle': 'Profily hlasu a slovník',
    'topbar.manual': '📖 Man',
    'topbar.manualTitle': 'Podrobný manuál a slovníček pojmů',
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
    'empty.iosTipTitle': 'Tip pro mobil (iPhone / iPad / Android — přehrávání při zamknuté obrazovce):',
    'empty.iosTip1Html':
      'Přidejte si stránku na plochu (iOS: <em>Sdílet → Přidat na plochu</em>, Android Chrome: <em>Nabídka ⋮ → Nainstalovat aplikaci</em>) pro plnohodnotný režim aplikace.',
    'empty.iosTip2Html':
      'Před zamknutím obrazovky klepněte na liště přehrávače na <strong>📱 Přednačíst kapitolu</strong> — celá kapitola se uloží dopředu jako MP3 do paměti, takže po zamknutí telefonu hraje plynule i s ovládáním na uzamčené obrazovce a přes sluchátka.',

    // Reader Chapter
    'reader.kickerDefault': 'Kapitola 1',
    'reader.kicker': 'Kapitola {current} z {total}',
    'reader.chapterFallback': 'Kapitola {num}',
    'reader.headingDefault': 'Název kapitoly',
    'reader.metaDefault': '0 slov',
    'reader.meta': '{words} slov · {chunks} hlasových bloků',
    'reader.blockTitle': 'Kliknutím spustíte čtení od tohoto odstavce',
    'reader.prevChapter': '← Předchozí kapitola',
    'reader.nextChapter': 'Další kapitola →',
    'reader.wordIntegrityWarn':
      'Pozor: počet slov v blocích ({sent}) neodpovídá vybranému textu ({selected}).',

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
    'player.prebufferBtn': '📱 Přednačíst kapitolu',
    'player.prebufferTitle':
      'Vygeneruje celou kapitolu dopředu jako MP3 do IndexedDB pro nerušený poslech se zamknutou obrazovkou (iOS i Android)',
    'player.prebufferProgress': '⏹ Zastavit přednačítání ({done}/{total})',
    'player.prebufferReady': '✓ Kapitola připravena pro uzamčenou obrazovku',
    'player.prebufferToastReady':
      'Celá kapitola je v cache — můžete zamknout obrazovku telefonu a nerušeně poslouchat!',
    'player.prebufferFailed': 'Přednačtení kapitoly selhalo.',
    'player.exportMp3Btn': '⬇ MP3 kapitola',
    'player.exportMp3Title': 'Vygeneruje a stáhne aktuální kapitolu jako MP3 soubor (nízká spotřeba RAM přes OPFS)',
    'player.exportMp3Progress': 'Exportuji MP3 {current}/{total}…',
    'player.exportMp3Success': 'Kapitola uložena jako MP3.',
    'player.exportMp3Failed': 'Export kapitoly do MP3 selhal.',
    'player.exportMp3Interrupted': 'Export byl přerušen změnou kapitoly, profilu nebo knihy.',
    'player.exportMp3ShareReadyTitle': 'MP3 kapitoly je připraveno',
    'player.exportMp3ShareReadyMsg':
      'Soubor „{filename}“ je hotový. Klepnutím otevřete systémovou nabídku sdílení pro uložení.',
    'player.exportMp3ShareBtn': '📤 Sdílet / Uložit MP3',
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
    'model.remotePrivacyNotice':
      'Poznámka k soukromí: V režimu vzdáleného serveru se text knihy, nastavení i případný vzorek hlasu odesílají na zadanou adresu serveru.',
    'model.remoteMixedContentWarn':
      'Pozor: Stránka běží přes HTTPS a zadaná adresa používá nezabezpečené HTTP mimo localhost — prohlížeč může spojení zablokovat (Mixed Content). Použijte HTTPS (např. Tailscale HTTPS proxy) nebo 127.0.0.1.',
    'model.progressPreparing': 'Připravuji stahování…',
    'model.progressSourceFetch': 'stahování ze sítě: {fetched}, z diskové cache: {cached}',
    'model.progressSourceCache': 'načítání přímo z diskové cache prohlížeče ({cached})',
    'model.progressText': '{pct} % ({loaded} / {total}) — {source}',
    'model.lookaheadLabel': 'Počet bloků generovaných dopředu (lookahead)',
    'model.synthCooldownLabel': 'Pauza mezi generováním bloků do cache (s)',
    'model.synthCooldownHint': '0 = bez pauzy; 2–6 s proti zahřívání telefonu',
    'model.audioCacheMaxLabel': 'Limit diskové MP3 audio cache (MB)',
    'model.audioCacheMaxHint': '200 MB – 10 GB (10240 MB); výchozí 1024 MB (1 GB). Starší uložené bloky mimo aktuální kapitolu se automaticky mažou (LRU).',
    'model.audioCacheLimitSaved': 'Limit MP3 audio cache nastaven na {limit}.',
    'model.audioCacheLimitPruned': 'Limit MP3 audio cache nastaven na {limit} (uvolněno {freed}).',
    'model.wakeLockLabel': 'Nevypínat automaticky obrazovku během generování (Wake Lock)',
    'model.initBtn': '⚡ Načíst / Připravit model ZONOS3-Mini',
    'model.clearCacheBtn': '🗑 Vymazat model z diskové cache',
    'model.clearCacheBusy': 'Nelze vymazat cache modelu během probíhajícího načítání, přehrávání nebo syntézy.',
    'model.confirmClearCacheTitle': 'Vymazat cache modelu (~1 GB)?',
    'model.confirmClearCache':
      'Opravdu chcete vymazat stažené váhy WebGPU modelu (~1 GB) z diskové cache prohlížeče? Při příštím použití bude nutné je znovu stáhnout.',
    'model.initSuccess': 'Model ZONOS3-Mini je připraven k syntéze!',
    'model.initFailed': 'Načtení modelu selhalo.',
    'model.cacheCleared': 'Disková cache modelu v prohlížeči byla vymazána.',
    'model.cacheAlreadyEmpty': 'Cache modelu už byla prázdná.',
    'model.pillReadyRemote': 'ZONOS3: Server připojen',
    'model.pillReadyWebgpu': 'WebGPU: OK',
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
    'profiles.newBtn': '+ Nový',
    'profiles.duplicateBtn': 'Duplikovat',
    'profiles.importBtn': '📥 Import JSON',
    'profiles.exportBtn': '📤 Export JSON',
    'profiles.resetBtn': '↺ Obnovit výchozí z projektu',
    'profiles.nameLabel': 'Název profilu',
    'profiles.defaultName': 'Vlastní profil',
    'profiles.newProfileName': 'Nový profil {num}',
    'profiles.newSuffix': ' (kopie)',
    'profiles.copyWord': 'kopie',
    'profiles.speakerModeLabel': 'Zdroj hlasu',
    'profiles.speakerModeBuiltin': 'Vestavěný hlas ZONOS3',
    'profiles.speakerModeClone': 'Klonování hlasu z nahrávky',
    'profiles.speakerModeClonePrecomputed': 'Klonování (předpočítaný hlas)',
    'profiles.speakerModeCloneDisabled': 'Klonování hlasu z nahrávky ({reason})',
    'profiles.speakerIdLabel': 'Vestavěný hlas (nebo záloha)',
    'profiles.condModeLabel': 'Režim přenosu hlasu',
    'profiles.condModeAuto': 'Automaticky (přepne na embedding při úpravě barvy/výšky hlasu)',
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
      'Jednorázově spočítá referenční kódy (~15 kB) pro přenos na mobil (iOS/Android) bez 2,8 GB enkodéru',
    'profiles.clearPreBtn': '✕ Smazat předpočítaný hlas',
    'profiles.clearPreTitle': 'Odstraní uložený předpočítaný embedding a referenční kódy',
    'profiles.temperatureLabel': 'Teplota',
    'profiles.temperatureHint': 'Doporučeno: 0.55–0.85 (výchozí 0.75)',
    'profiles.topPLabel': 'Top-p',
    'profiles.topPHint': 'Doporučeno: 0.60–0.85 (výchozí 0.69)',
    'profiles.topkLabel': 'Top-k',
    'profiles.topkHint': 'Doporučeno: 40–100 (výchozí 80; 0 = vyp.)',
    'profiles.repPenaltyLabel': 'Potlačení opakování',
    'profiles.repPenaltyHint': 'Doporučeno: 2.0–2.8 (výchozí 2.4; 1.0 = vyp.)',
    'profiles.speakerCfgLabel': 'Věrnost hlasu (CFG)',
    'profiles.speakerCfgHint': 'Doporučeno: 1.0 (vyp.); klon 1.0–1.5',
    'profiles.speakerCfgLaciHint': 'Při zapnutém LACI musí být 1.0',
    'profiles.chunkingTitle': 'Dělení textu a pauzy při čtení',
    'profiles.minWordsLabel': 'Min. slov na úsek',
    'profiles.minWordsHint': 'Doporučeno: 35–60 (výchozí 48)',
    'profiles.maxCharsLabel': 'Max. znaků na úsek',
    'profiles.maxCharsHint': 'Doporučeno: 500–800 (výchozí 680)',
    'profiles.pauseSentenceLabel': 'Pauza mezi větami (ms)',
    'profiles.pauseSentenceHint': 'Doporučeno: 200–400 ms (výchozí 250)',
    'profiles.pauseParagraphLabel': 'Pauza mezi odstavci (ms)',
    'profiles.pauseParagraphHint': 'Doporučeno: 550–900 ms (výchozí 650)',
    'profiles.pauseChapterLabel': 'Pauza mezi kapitolami (ms)',
    'profiles.pauseChapterHint': 'Doporučeno: 1000–2000 ms (výchozí 1400)',
    'profiles.laciLabel': 'LACI zarovnání (proti přeskakování slov)',
    'profiles.normLufsLabel': 'Srovnávat hlasitost bloků (LUFS)',
    'profiles.targetLufsLabel': 'Cílová hlasitost (LUFS)',
    'profiles.targetLufsHint': 'Doporučeno: -20 až -16 LUFS (audioknihy -18)',
    'profiles.voiceCleanupLabel': 'Čištění zvuku pro reproduktor (filtr proti dunění + dynamický limiter)',
    'profiles.highpassHzLabel': 'Filtr proti dunění — horní propust (Hz)',
    'profiles.highpassHzHint': 'Ořezává hluboké basy pod prahem; doporučeno 80–100 Hz (výchozí 85)',
    'profiles.limiterCeilingLabel': 'Strop dynamického limiteru (dBFS)',
    'profiles.limiterCeilingHint': 'Plynule krotí špičky bez zkreslení; doporučeno -2.0 až -1.5 dBFS',
    'profiles.useTextnormLabel': 'Normalizace textu (čísla, data, měny a zkratky)',
    'profiles.useCustomDictLabel': 'Uživatelský slovník výslovnosti a textových náhrad',
    'profiles.steeringSummary': 'Emoce a styl projevu',
    'profiles.steeringActiveCount': '{count} aktivní',
    'profiles.resetControlsBtn': 'Vynulovat směry',
    'profiles.steeringGroupVoiceTitle': 'Barva, výška a charakter hlasu',
    'profiles.steeringGroupVoiceDesc':
      'Úpravy speaker embeddingu (raw) — v režimu Automaticky přepnou syntézu na speaker_mode=embedding.',
    'profiles.steeringGroupDeliveryTitle': 'Herecký přednes, tempo a srozumitelnost',
    'profiles.steeringGroupDeliveryDesc':
      'Skryté vrstvy modelu (attnres_source) — fungují v každém režimu přenosu hlasu.',
    'profiles.steeringGroupEmotionsTitle': 'Nálady a konkrétní emoce',
    'profiles.steeringGroupEmotionsDesc':
      'Volitelné emoční zabarvení pro dramatické pasáže nebo specifický charakter vyprávění.',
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
    'profiles.dictMatchPrefix': 'Kořen slova (pády)',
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
    'profiles.dictSyncBtn': '🔄 Z GitHubu',
    'profiles.dictSyncTitle':
      'Aktualizovat slovník z GitHubu (přepíše existující pravidla, doplní nová a vaše vlastní navíc zachová)',
    'profiles.dictSyncLoading': '⏳ Aktualizuji…',
    'profiles.dictSyncedToast':
      'Slovník aktualizován z GitHubu: {added} nových, {updated} přepsáno, {kept} vlastních zachováno.',
    'profiles.dictSyncFailed': 'Aktualizace slovníku z GitHubu selhala: {msg}',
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
    'profiles.refFileTooLarge': 'Soubor referenčního audia je příliš velký (max {maxMB} MB).',
    'profiles.precomputedCleared': 'Předpočítaný hlas byl odstraněn.',
    'profiles.savedToast': 'Profil „{name}“ uložen a aktivován.',
    'profiles.createdToast': 'Vytvořen nový profil hlasu.',
    'profiles.duplicatedToast': 'Profil duplikován.',
    'profiles.resetDefaultsBtn': '↺ Výchozí parametry',
    'profiles.resetDefaultsTitle': 'Nastaví parametry formuláře na výchozí hodnoty nového profilu (název a zdroj hlasu zůstanou zachovány)',
    'profiles.resetDefaultsToast': 'Výchozí parametry modelu nastaveny (pro trvalé uložení klikněte na Uložit).',
    'profiles.cannotDeleteLast': 'Nelze smazat poslední profil.',
    'profiles.deletedToast': 'Profil odstraněn.',
    'profiles.importedPortableToast':
      'Importován přenosný profil „{name}“ (předpočítaný hlas, 0 MB VRAM navíc).',
    'profiles.importedCopyToast':
      'Profil se stejným ID už existoval — importován jako „{name}“.',
    'profiles.importedToast': 'Importován profil „{name}“.',
    'profiles.importInvalid': 'Neplatný JSON profilu: {msg}',
    'profiles.exportedPortableToast':
      'Exportován přenosný profil s předpočítaným hlasem (bez velkého WAV).',
    'profiles.resetPresetsToast': 'Profily i slovník obnoveny na výchozí hodnoty z projektu.',
    'profiles.confirmResetPresetsTitle': 'Obnovit výchozí profily a slovník?',
    'profiles.confirmResetPresets':
      'Tato akce nevratně smaže všechny vaše vlastní a naklonované hlasové profily i vlastní pravidla slovníku a obnoví výchozí presety z projektu. (Předem si je můžete zálohovat přes Export JSON.)',
    'profiles.confirmDeleteTitle': 'Smazat profil hlasu?',
    'profiles.confirmDelete': 'Opravdu chcete trvale smazat hlasový profil „{name}“?',

    // Steering controls — Barva, výška a charakter hlasu
    'ctrl.pitch.pitch': 'Výška hlasu',
    'ctrlHint.pitch.pitch': 'hlubší (−) ↔ vyšší (+)',
    'ctrl.pitch.pitch_range': 'Rozsah intonace',
    'ctrlHint.pitch.pitch_range': 'monotónní (−) ↔ melodický (+)',
    'ctrl.identity.age': 'Věk hlasu',
    'ctrlHint.identity.age': 'mladší (−) ↔ starší (+)',
    'ctrl.identity.gender': 'Pohlaví hlasu',
    'ctrlHint.identity.gender': 'mužský (−) ↔ ženský (+)',
    'ctrl.texture.deep': 'Hloubka a sytost',
    'ctrlHint.texture.deep': '0 ↔ + hlubší hrudní rezonance',
    'ctrl.texture.husky': 'Zastřený / sametový hlas',
    'ctrlHint.texture.husky': '0 ↔ + lehce zastřený, teplý tón',
    'ctrl.texture.soft': 'Jemnost a měkkost',
    'ctrlHint.texture.soft': '0 ↔ + intimní, měkký přednes',
    'ctrl.texture.authoritative': 'Autorita a charisma',
    'ctrlHint.texture.authoritative': '0 ↔ + pevný, přesvědčivý hlas',
    'ctrl.texture.shrill': 'Jasnost / ostrost výšek',
    'ctrlHint.texture.shrill': '0 ↔ + ostřejší, pronikavější tón',
    'ctrl.texture.raspy': 'Chraplavost hlasu',
    'ctrlHint.texture.raspy': '0 ↔ + drsnější, hrubší zabarvení',
    'ctrl.room.clean': 'Studiová čistota',
    'ctrlHint.room.clean': 'telefonní (−) ↔ čisté studio (+)',

    // Steering controls — Herecký přednes, tempo a srozumitelnost
    'ctrl.expressive.expressive': 'Herecký výraz a živost',
    'ctrlHint.expressive.expressive': 'ploché čtení (−) ↔ živý přednes (+)',
    'ctrl.delivery.tempo': 'Tempo řeči',
    'ctrlHint.delivery.tempo': 'pomalejší (−) ↔ rychlejší (+)',
    'ctrl.delivery.conversational': 'Hovorovost přednesu',
    'ctrlHint.delivery.conversational': 'knižní čtení (−) ↔ hovorový (+)',
    'ctrl.disfluency.disfluent': 'Neplynulost / zaváhání',
    'ctrlHint.disfluency.disfluent': 'plynulé (−) ↔ váhavé s pauzami (+)',
    'ctrl.mood.clarity': 'Zřetelnost výslovnosti',
    'ctrlHint.mood.clarity': 'uvolněnější (−) ↔ velmi čistá (+)',
    'ctrl.mood.articulation': 'Artikulace souhlásek',
    'ctrlHint.mood.articulation': 'měkčí (−) ↔ pečlivá artikulace (+)',
    'ctrl.delivery.loud': 'Hlasitá projekce',
    'ctrlHint.delivery.loud': '0 ↔ + důrazný, hlasitější projev',
    'ctrl.delivery.whisper': 'Šepot',
    'ctrlHint.delivery.whisper': '0 ↔ + tichý šeptaný přednes',
    'ctrl.delivery.pitch': 'Výška tónu v přednesu',
    'ctrlHint.delivery.pitch': 'nižší poloha (−) ↔ vyšší (+)',
    'ctrl.emphasis_nv_nodur.emphasis': 'Důraz na slova',
    'ctrlHint.emphasis_nv_nodur.emphasis': '0 ↔ + silnější slovní přízvuky',
    'ctrl.mood.valence': 'Celkové ladění nálady',
    'ctrlHint.mood.valence': 'vážné / negativní (−) ↔ pozitivní (+)',
    'ctrl.mood.arousal': 'Energie a intenzita',
    'ctrlHint.mood.arousal': 'klidné (−) ↔ nabuzené (+)',
    'ctrl.mood.dominance': 'Suverenita projevu',
    'ctrlHint.mood.dominance': 'submisivní (−) ↔ dominantní (+)',
    'ctrl.mood.tempo': 'Emoční spád tempa',
    'ctrlHint.mood.tempo': 'rozvážné (−) ↔ svižné (+)',
    'ctrl.mood.loudness': 'Hlasitost projevu (nálada)',
    'ctrlHint.mood.loudness': 'tišší (−) ↔ hlasitější (+)',

    // Steering controls — Nálady a konkrétní emoce
    'ctrl.emotions.cute': 'Milý / anime nádech',
    'ctrlHint.emotions.cute': '0 ↔ + roztomilý, mladší výraz',
    'ctrl.emotions.serene': 'Klid a pohoda',
    'ctrlHint.emotions.serene': '0 ↔ + klidný, vyrovnaný tón',
    'ctrl.emotions.happy': 'Radost',
    'ctrlHint.emotions.happy': '0 ↔ + veselý, usměvavý hlas',
    'ctrl.emotions.sad': 'Smutek',
    'ctrlHint.emotions.sad': '0 ↔ + melancholický, smutný tón',
    'ctrl.emotions.angry': 'Hněv',
    'ctrlHint.emotions.angry': '0 ↔ + rozzlobený, ostrý tón',
    'ctrl.emotions.surprised': 'Překvapení',
    'ctrlHint.emotions.surprised': '0 ↔ + udivený přednes',
    'ctrl.emotions.fearful': 'Obava a strach',
    'ctrlHint.emotions.fearful': '0 ↔ + bázlivý, nejistý projev',
    'ctrl.emotions.scared': 'Vyděšení',
    'ctrlHint.emotions.scared': '0 ↔ + vyděšený, roztřesený tón',
    'ctrl.emotions.disgusted': 'Znechucení',
    'ctrlHint.emotions.disgusted': '0 ↔ + odmítavý, pohrdavý tón',
    'ctrl.emotions.confused': 'Zmatení / pochybnost',
    'ctrlHint.emotions.confused': '0 ↔ + nejistý, tázavý tón',

    // Library Dialog & File Loading
    'book.unknownAuthor': 'Neznámý autor',
    'library.title': 'Uložené EPUB knihy v prohlížeči',
    'library.desc':
      'Nahrané knihy i rozečtená pozice zůstávají uloženy lokálně v IndexedDB vašeho prohlížeče.',
    'library.clearAudioBtn': '🧹 Vyčistit vygenerovanou audio cache bloků',
    'library.clearAudioBtnWithSize': '🧹 Vyčistit vygenerovanou audio cache bloků ({size} / {limit})',
    'library.empty': 'V prohlížeči zatím nejsou uloženy žádné nahrané EPUB knihy.',
    'library.openBtn': 'Otevřít',
    'library.exportMp3Btn': '💾 MP3',
    'library.exportMp3Title':
      'Stáhnout všechny uložené MP3 kapitoly z cache pro aktuálně zvolený hlas (1 MP3 na kapitolu)',
    'library.exportMp3Progress': 'MP3 {current}/{total}…',
    'library.exportMp3Empty':
      'Pro tuto knihu a aktuální hlas („{profile}“) nejsou v cache žádné uložené MP3 úseky.',
    'library.exportMp3Success': 'Staženo {count} MP3 kapitol z cache.',
    'library.exportMp3Failed': 'Export uložených MP3 z cache selhal.',
    'library.exportMp3Busy': 'Právě probíhá jiný MP3 export, počkejte prosím na jeho dokončení.',
    'library.exportMp3ShareReadyTitle': 'MP3 kapitoly připraveny',
    'library.exportMp3ShareReadyMsg':
      'Připraveno {count} MP3 souborů ({book}). Klepněte na Sdílet / Uložit pro uložení na zařízení.',
    'library.exportMp3PartialSuccess': 'Export ukončen — uloženo {count} z {total} MP3 kapitol.',
    'library.exportZipReadyTitle': 'ZIP archiv připraven',
    'library.exportZipReadyMsg':
      'Archiv „{filename}“ ({count} MP3 kapitol) je připravený. Klepněte na Sdílet / Uložit pro uložení na zařízení.',
    'library.exportZipPartReadyTitle': 'ZIP část {part} připravena',
    'library.exportZipPartReadyMsg':
      'Archiv „{filename}“ (kapitoly {from}–{to}, celkem {done}/{total}) je připravený. Klepněte na Sdílet / Uložit pro uložení.',
    'library.exportZipShareBtn': '📤 Sdílet / Uložit ZIP',
    'library.deleteBtn': 'Smazat',
    'library.cardMeta': '{author} · Kapitola {chapter}/{totalChapters} · {words} slov',
    'library.bookMissing': 'Soubor knihy nebyl v databázi nalezen.',
    'library.bookDeleted': 'Kniha i její audio mezipaměť byly odstraněny.',
    'library.audioCacheCleared': 'Audio mezipaměť bloků byla vyčištěna.',
    'library.confirmDeleteBookTitle': 'Smazat knihu z knihovny?',
    'library.confirmDeleteBook':
      'Opravdu chcete odstranit knihu „{title}“, její rozečtenou pozici i veškerou vygenerovanou MP3 audio cache této knihy?',
    'library.confirmClearAudioTitle': 'Vyčistit audio cache?',
    'library.confirmClearAudio':
      'Opravdu chcete smazat všechny vygenerované MP3 bloky z mezipaměti prohlížeče? Knihy a profily zůstanou zachovány.',
    'epub.loading': 'Načítám knihu {filename}…',
    'epub.loaded': 'Kniha „{title}“ načtena ({chapters} kapitol).',
    'epub.loadFailed': 'Nepodařilo se načíst EPUB soubor.',
    'epub.saveWarning': 'Kniha byla otevřena, ale nepodařilo se ji uložit do knihovny prohlížeče ({msg}).',
    'sw.newVersion': 'Byla stažena nová verze aplikace — projeví se po obnovení stránky.',
    'ptr.pull': 'Potáhněte dolů pro aktualizaci',
    'ptr.release': 'Pusťte pro načtení aktuální verze',
    'ptr.refreshing': 'Načítám aktuální verzi…',
    'ptr.offlineError': 'Nepodařilo se načíst novou verzi — zkontrolujte připojení.',

    // Manual Dialog
    'manual.title': 'Manuál k webové čtečce',
    'manual.langAria': 'Jazyk manuálu',
    'manual.loading': 'Načítám manuál…',
    'manual.loadFailed': 'Nepodařilo se načíst soubor manuálu.',
    'dialog.closeAria': 'Zavřít okno',
    'confirm.defaultTitle': 'Potvrdit akci',
    'confirm.cancelBtn': 'Zrušit',
    'confirm.okBtn': 'Potvrdit',
    'confirm.deleteBtn': 'Smazat',
  },

  en: {
    'app.pageTitle': 'EPUB Reader & ZONOS3-Mini WebGPU',
    'app.headerTitle': 'EPUB Reader & ZONOS3 WebGPU',
    'app.versionTitle': 'Web app version ({version})',
    'app.startErrorLog': 'Error starting web-app:',
    'app.actionFailed': 'Action failed: {msg}',

    // Topbar
    'topbar.toc': '☰ Chapters',
    'topbar.tocTitle': 'Table of contents',
    'topbar.openEpub': '📂 Open EPUB',
    'topbar.library': '📚 Library',
    'topbar.libraryTitle': 'Books saved in browser',
    'topbar.profiles': '🎙 Voices',
    'topbar.profilesTitle': 'Voice profiles & pronunciation dictionary',
    'topbar.manual': '📖 Man',
    'topbar.manualTitle': 'Detailed user manual & glossary',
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
    'empty.iosTipTitle': 'Mobile tip (iPhone / iPad / Android — locked-screen playback):',
    'empty.iosTip1Html':
      'Install to your Home Screen (iOS: <em>Share → Add to Home Screen</em>, Android Chrome: <em>Menu ⋮ → Install app</em>) for a full-screen app experience.',
    'empty.iosTip2Html':
      'Before locking the screen, tap <strong>📱 Prebuffer chapter</strong> on the player bar — the entire chapter is cached ahead as MP3 so locked-screen and headphone playback continues smoothly.',

    // Reader Chapter
    'reader.kickerDefault': 'Chapter 1',
    'reader.kicker': 'Chapter {current} of {total}',
    'reader.chapterFallback': 'Chapter {num}',
    'reader.headingDefault': 'Chapter title',
    'reader.metaDefault': '0 words',
    'reader.meta': '{words} words · {chunks} voice chunks',
    'reader.blockTitle': 'Click to start reading from this paragraph',
    'reader.prevChapter': '← Previous chapter',
    'reader.nextChapter': 'Next chapter →',
    'reader.wordIntegrityWarn':
      'Warning: chunked word count ({sent}) does not match selected text ({selected}).',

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
    'player.prebufferBtn': '📱 Prebuffer chapter',
    'player.prebufferTitle':
      'Renders the entire chapter ahead as MP3 into IndexedDB for uninterrupted locked-screen listening (iOS & Android)',
    'player.prebufferProgress': '⏹ Stop prebuffering ({done}/{total})',
    'player.prebufferReady': '✓ Chapter ready for lock screen',
    'player.prebufferToastReady':
      'Entire chapter is cached — you can lock your phone screen and listen uninterrupted!',
    'player.prebufferFailed': 'Chapter prebuffering failed.',
    'player.exportMp3Btn': '⬇ Chapter MP3',
    'player.exportMp3Title': 'Generates and downloads the current chapter as an MP3 file (low-RAM OPFS streaming)',
    'player.exportMp3Progress': 'Exporting MP3 {current}/{total}…',
    'player.exportMp3Success': 'Chapter saved as MP3.',
    'player.exportMp3Failed': 'Chapter MP3 export failed.',
    'player.exportMp3Interrupted': 'Export was interrupted because the chapter, profile, or book changed.',
    'player.exportMp3ShareReadyTitle': 'Chapter MP3 is ready',
    'player.exportMp3ShareReadyMsg':
      '“{filename}” is ready. Tap below to open the system Share Sheet and save it.',
    'player.exportMp3ShareBtn': '📤 Share / Save MP3',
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
    'model.remotePrivacyNotice':
      'Privacy note: In remote server mode, book text, profile settings, and any voice sample are sent to the configured server URL.',
    'model.remoteMixedContentWarn':
      'Warning: This page is served over HTTPS and the URL uses plain HTTP on a non-localhost host — browsers may block the connection (Mixed Content). Use HTTPS (e.g. Tailscale HTTPS proxy) or 127.0.0.1.',
    'model.progressPreparing': 'Preparing download…',
    'model.progressSourceFetch': 'downloading from network: {fetched}, from disk cache: {cached}',
    'model.progressSourceCache': 'loading directly from browser disk cache ({cached})',
    'model.progressText': '{pct} % ({loaded} / {total}) — {source}',
    'model.lookaheadLabel': 'Chunks generated ahead (lookahead)',
    'model.synthCooldownLabel': 'Pause between cached chunk syntheses (s)',
    'model.synthCooldownHint': '0 = no pause; 2–6 s to reduce phone heat',
    'model.audioCacheMaxLabel': 'MP3 audio disk cache limit (MB)',
    'model.audioCacheMaxHint': '200 MB – 10 GB (10240 MB); default 1024 MB (1 GB). Older cached chunks outside the active chapter are automatically evicted (LRU).',
    'model.audioCacheLimitSaved': 'MP3 audio cache limit set to {limit}.',
    'model.audioCacheLimitPruned': 'MP3 audio cache limit set to {limit} (freed {freed}).',
    'model.wakeLockLabel': 'Keep screen awake while generating (Wake Lock)',
    'model.initBtn': '⚡ Load / Prepare ZONOS3-Mini Model',
    'model.clearCacheBtn': '🗑 Clear model from disk cache',
    'model.clearCacheBusy': 'Cannot clear model cache while loading, playback, or synthesis is active.',
    'model.confirmClearCacheTitle': 'Clear model cache (~1 GB)?',
    'model.confirmClearCache':
      'Are you sure you want to delete the downloaded WebGPU model weights (~1 GB) from browser disk cache? They will need to be downloaded again before next use.',
    'model.initSuccess': 'ZONOS3-Mini model is ready for synthesis!',
    'model.initFailed': 'Failed to load model.',
    'model.cacheCleared': 'Model disk cache in browser has been cleared.',
    'model.cacheAlreadyEmpty': 'Model cache was already empty.',
    'model.pillReadyRemote': 'ZONOS3: Server connected',
    'model.pillReadyWebgpu': 'WebGPU: OK',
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
    'profiles.newBtn': '+ New',
    'profiles.duplicateBtn': 'Duplicate',
    'profiles.importBtn': '📥 Import JSON',
    'profiles.exportBtn': '📤 Export JSON',
    'profiles.resetBtn': '↺ Restore project defaults',
    'profiles.nameLabel': 'Profile name',
    'profiles.defaultName': 'Custom profile',
    'profiles.newProfileName': 'New profile {num}',
    'profiles.newSuffix': ' (copy)',
    'profiles.copyWord': 'copy',
    'profiles.speakerModeLabel': 'Voice source',
    'profiles.speakerModeBuiltin': 'Built-in ZONOS3 voice',
    'profiles.speakerModeClone': 'Clone from reference audio',
    'profiles.speakerModeClonePrecomputed': 'Clone (precomputed voice)',
    'profiles.speakerModeCloneDisabled': 'Clone from reference audio ({reason})',
    'profiles.speakerIdLabel': 'Built-in voice (or fallback)',
    'profiles.condModeLabel': 'Voice conditioning mode',
    'profiles.condModeAuto': 'Auto (switches to embedding when adjusting voice timbre/pitch)',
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
      'Computes reference codes (~15 KB) once for transfer to mobile (iOS/Android) without the 2.8 GB encoder',
    'profiles.clearPreBtn': '✕ Clear precomputed voice',
    'profiles.clearPreTitle': 'Removes saved precomputed embedding and reference codes',
    'profiles.temperatureLabel': 'Temperature',
    'profiles.temperatureHint': 'Recommended: 0.55–0.85 (default 0.75)',
    'profiles.topPLabel': 'Top-p',
    'profiles.topPHint': 'Recommended: 0.60–0.85 (default 0.69)',
    'profiles.topkLabel': 'Top-k',
    'profiles.topkHint': 'Recommended: 40–100 (default 80; 0 = off)',
    'profiles.repPenaltyLabel': 'Repetition penalty',
    'profiles.repPenaltyHint': 'Recommended: 2.0–2.8 (default 2.4; 1.0 = off)',
    'profiles.speakerCfgLabel': 'Voice fidelity (CFG)',
    'profiles.speakerCfgHint': 'Recommended: 1.0 (off); clone 1.0–1.5',
    'profiles.speakerCfgLaciHint': 'Must be 1.0 when LACI is enabled',
    'profiles.chunkingTitle': 'Text chunking & reading pauses',
    'profiles.minWordsLabel': 'Min words per chunk',
    'profiles.minWordsHint': 'Recommended: 35–60 (default 48)',
    'profiles.maxCharsLabel': 'Max chars per chunk',
    'profiles.maxCharsHint': 'Recommended: 500–800 (default 680)',
    'profiles.pauseSentenceLabel': 'Pause between sentences (ms)',
    'profiles.pauseSentenceHint': 'Recommended: 200–400 ms (default 250)',
    'profiles.pauseParagraphLabel': 'Pause between paragraphs (ms)',
    'profiles.pauseParagraphHint': 'Recommended: 550–900 ms (default 650)',
    'profiles.pauseChapterLabel': 'Pause between chapters (ms)',
    'profiles.pauseChapterHint': 'Recommended: 1000–2000 ms (default 1400)',
    'profiles.laciLabel': 'LACI alignment (prevents skipped words)',
    'profiles.normLufsLabel': 'Normalize chunk loudness (LUFS)',
    'profiles.targetLufsLabel': 'Target loudness (LUFS)',
    'profiles.targetLufsHint': 'Recommended: -20 to -16 LUFS (audiobooks -18)',
    'profiles.voiceCleanupLabel': 'Speaker audio cleanup (anti-rumble filter + dynamic limiter)',
    'profiles.highpassHzLabel': 'Anti-rumble high-pass cutoff (Hz)',
    'profiles.highpassHzHint': 'Attenuates sub-bass rumble below cutoff; recommended 80–100 Hz (default 85)',
    'profiles.limiterCeilingLabel': 'Dynamic limiter ceiling (dBFS)',
    'profiles.limiterCeilingHint': 'Smoothly caps peaks without clipping fuzz; recommended -2.0 to -1.5 dBFS',
    'profiles.useTextnormLabel': 'Text normalization (numbers, dates, currencies & abbreviations)',
    'profiles.useCustomDictLabel': 'Custom pronunciation & replacement dictionary',
    'profiles.steeringSummary': 'Voice style & expression',
    'profiles.steeringActiveCount': '{count} active',
    'profiles.resetControlsBtn': 'Reset controls',
    'profiles.steeringGroupVoiceTitle': 'Voice timbre, pitch & character',
    'profiles.steeringGroupVoiceDesc':
      'Speaker embedding adjustments (raw) — in Auto mode they switch synthesis to speaker_mode=embedding.',
    'profiles.steeringGroupDeliveryTitle': 'Acting delivery, tempo & clarity',
    'profiles.steeringGroupDeliveryDesc':
      'Hidden model layers (attnres_source) — work in every voice conditioning mode.',
    'profiles.steeringGroupEmotionsTitle': 'Moods & specific emotions',
    'profiles.steeringGroupEmotionsDesc':
      'Optional emotional coloring for dramatic passages or specific narration character.',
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
    'profiles.dictMatchPrefix': 'Word stem (inflections)',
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
    'profiles.dictSyncBtn': '🔄 Sync GitHub',
    'profiles.dictSyncTitle':
      'Update dictionary from GitHub (overwrites existing rules, adds new ones, keeps your extra local rules)',
    'profiles.dictSyncLoading': '⏳ Syncing…',
    'profiles.dictSyncedToast':
      'Dictionary synced from GitHub: {added} added, {updated} overwritten, {kept} local kept.',
    'profiles.dictSyncFailed': 'GitHub dictionary update failed: {msg}',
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
    'profiles.refFileTooLarge': 'Reference audio file is too large (max {maxMB} MB).',
    'profiles.precomputedCleared': 'Precomputed voice removed.',
    'profiles.savedToast': 'Profile “{name}” saved and activated.',
    'profiles.createdToast': 'New voice profile created.',
    'profiles.duplicatedToast': 'Profile duplicated.',
    'profiles.resetDefaultsBtn': '↺ Reset to defaults',
    'profiles.resetDefaultsTitle': 'Resets form parameters to new-profile defaults (keeps profile name and voice source)',
    'profiles.resetDefaultsToast': 'Default model parameters applied (click Save to keep changes).',
    'profiles.cannotDeleteLast': 'Cannot delete the last profile.',
    'profiles.deletedToast': 'Profile deleted.',
    'profiles.importedPortableToast':
      'Imported portable profile “{name}” (precomputed voice, 0 MB extra VRAM).',
    'profiles.importedCopyToast':
      'A profile with the same ID already existed — imported as “{name}”.',
    'profiles.importedToast': 'Imported profile “{name}”.',
    'profiles.importInvalid': 'Invalid profile JSON: {msg}',
    'profiles.exportedPortableToast':
      'Exported portable profile with precomputed voice (without large WAV).',
    'profiles.resetPresetsToast': 'Profiles and dictionary restored to project defaults.',
    'profiles.confirmResetPresetsTitle': 'Restore default profiles and dictionary?',
    'profiles.confirmResetPresets':
      'This will permanently delete all your custom and cloned voice profiles as well as custom dictionary rules, restoring project defaults. (You can back them up first via Export JSON.)',
    'profiles.confirmDeleteTitle': 'Delete voice profile?',
    'profiles.confirmDelete': 'Are you sure you want to permanently delete voice profile “{name}”?',

    // Steering controls — Voice timbre, pitch & character
    'ctrl.pitch.pitch': 'Voice pitch',
    'ctrlHint.pitch.pitch': 'deeper (−) ↔ higher (+)',
    'ctrl.pitch.pitch_range': 'Intonation range',
    'ctrlHint.pitch.pitch_range': 'monotone (−) ↔ melodic (+)',
    'ctrl.identity.age': 'Voice age',
    'ctrlHint.identity.age': 'younger (−) ↔ older (+)',
    'ctrl.identity.gender': 'Voice gender',
    'ctrlHint.identity.gender': 'male (−) ↔ female (+)',
    'ctrl.texture.deep': 'Depth & richness',
    'ctrlHint.texture.deep': '0 ↔ + deeper chest resonance',
    'ctrl.texture.husky': 'Husky / velvety voice',
    'ctrlHint.texture.husky': '0 ↔ + slightly husky, warm tone',
    'ctrl.texture.soft': 'Softness & gentleness',
    'ctrlHint.texture.soft': '0 ↔ + intimate, soft delivery',
    'ctrl.texture.authoritative': 'Authority & charisma',
    'ctrlHint.texture.authoritative': '0 ↔ + firm, commanding voice',
    'ctrl.texture.shrill': 'Brightness / sharpness',
    'ctrlHint.texture.shrill': '0 ↔ + sharper, brighter tone',
    'ctrl.texture.raspy': 'Raspiness',
    'ctrlHint.texture.raspy': '0 ↔ + rougher, grittier timbre',
    'ctrl.room.clean': 'Studio cleanliness',
    'ctrlHint.room.clean': 'telephone (−) ↔ clean studio (+)',

    // Steering controls — Acting delivery, tempo & clarity
    'ctrl.expressive.expressive': 'Acting expressiveness',
    'ctrlHint.expressive.expressive': 'flat reading (−) ↔ lively delivery (+)',
    'ctrl.delivery.tempo': 'Speaking tempo',
    'ctrlHint.delivery.tempo': 'slower (−) ↔ faster (+)',
    'ctrl.delivery.conversational': 'Conversational tone',
    'ctrlHint.delivery.conversational': 'book reading (−) ↔ conversational (+)',
    'ctrl.disfluency.disfluent': 'Disfluency / hesitation',
    'ctrlHint.disfluency.disfluent': 'fluent (−) ↔ hesitant with pauses (+)',
    'ctrl.mood.clarity': 'Pronunciation clarity',
    'ctrlHint.mood.clarity': 'relaxed (−) ↔ very crisp (+)',
    'ctrl.mood.articulation': 'Consonant articulation',
    'ctrlHint.mood.articulation': 'softer (−) ↔ crisp articulation (+)',
    'ctrl.delivery.loud': 'Loud projection',
    'ctrlHint.delivery.loud': '0 ↔ + emphatic, louder delivery',
    'ctrl.delivery.whisper': 'Whisper',
    'ctrlHint.delivery.whisper': '0 ↔ + quiet whispered delivery',
    'ctrl.delivery.pitch': 'Delivery pitch',
    'ctrlHint.delivery.pitch': 'lower register (−) ↔ higher (+)',
    'ctrl.emphasis_nv_nodur.emphasis': 'Word emphasis',
    'ctrlHint.emphasis_nv_nodur.emphasis': '0 ↔ + stronger word stress',
    'ctrl.mood.valence': 'Overall mood valence',
    'ctrlHint.mood.valence': 'serious / negative (−) ↔ positive (+)',
    'ctrl.mood.arousal': 'Energy & arousal',
    'ctrlHint.mood.arousal': 'calm (−) ↔ excited (+)',
    'ctrl.mood.dominance': 'Delivery dominance',
    'ctrlHint.mood.dominance': 'submissive (−) ↔ dominant (+)',
    'ctrl.mood.tempo': 'Emotional pace',
    'ctrlHint.mood.tempo': 'measured (−) ↔ brisk (+)',
    'ctrl.mood.loudness': 'Emotional loudness',
    'ctrlHint.mood.loudness': 'quieter (−) ↔ louder (+)',

    // Steering controls — Moods & specific emotions
    'ctrl.emotions.cute': 'Cute / anime nuance',
    'ctrlHint.emotions.cute': '0 ↔ + cute, younger expression',
    'ctrl.emotions.serene': 'Calm & serene',
    'ctrlHint.emotions.serene': '0 ↔ + calm, composed tone',
    'ctrl.emotions.happy': 'Happiness',
    'ctrlHint.emotions.happy': '0 ↔ + cheerful, smiling voice',
    'ctrl.emotions.sad': 'Sadness',
    'ctrlHint.emotions.sad': '0 ↔ + melancholic, sad tone',
    'ctrl.emotions.angry': 'Anger',
    'ctrlHint.emotions.angry': '0 ↔ + angry, sharp tone',
    'ctrl.emotions.surprised': 'Surprise',
    'ctrlHint.emotions.surprised': '0 ↔ + astonished delivery',
    'ctrl.emotions.fearful': 'Fear & apprehension',
    'ctrlHint.emotions.fearful': '0 ↔ + fearful, hesitant delivery',
    'ctrl.emotions.scared': 'Scared',
    'ctrlHint.emotions.scared': '0 ↔ + frightened, trembling tone',
    'ctrl.emotions.disgusted': 'Disgust',
    'ctrlHint.emotions.disgusted': '0 ↔ + dismissive, disgusted tone',
    'ctrl.emotions.confused': 'Confusion / doubt',
    'ctrlHint.emotions.confused': '0 ↔ + uncertain, questioning tone',

    // Library Dialog & File Loading
    'book.unknownAuthor': 'Unknown author',
    'library.title': 'Saved EPUB Books in Browser',
    'library.desc':
      'Uploaded books and reading positions stay stored locally in your browser IndexedDB.',
    'library.clearAudioBtn': '🧹 Clear generated chunk audio cache',
    'library.clearAudioBtnWithSize': '🧹 Clear generated chunk audio cache ({size} / {limit})',
    'library.empty': 'No uploaded EPUB books are saved in this browser yet.',
    'library.openBtn': 'Open',
    'library.exportMp3Btn': '💾 MP3',
    'library.exportMp3Title':
      'Download all cached chapter MP3s for the active voice profile (1 MP3 per chapter)',
    'library.exportMp3Progress': 'MP3 {current}/{total}…',
    'library.exportMp3Empty':
      'No cached MP3 chunks were found for this book and the active voice (“{profile}”).',
    'library.exportMp3Success': 'Exported {count} cached chapter MP3 file(s).',
    'library.exportMp3Failed': 'Failed to export cached MP3 files.',
    'library.exportMp3Busy': 'Another MP3 export is already in progress. Please wait for it to finish.',
    'library.exportMp3ShareReadyTitle': 'Chapter MP3s ready',
    'library.exportMp3ShareReadyMsg':
      '{count} MP3 files ready ({book}). Tap Share / Save to save them to your device.',
    'library.exportMp3PartialSuccess': 'Export stopped — saved {count} of {total} MP3 chapters.',
    'library.exportZipReadyTitle': 'ZIP archive ready',
    'library.exportZipReadyMsg':
      '“{filename}” ({count} MP3 chapters) is ready. Tap Share / Save to save it to your device.',
    'library.exportZipPartReadyTitle': 'ZIP part {part} ready',
    'library.exportZipPartReadyMsg':
      '“{filename}” (chapters {from}–{to}, {done}/{total} total) is ready. Tap Share / Save to save it.',
    'library.exportZipShareBtn': '📤 Share / Save ZIP',
    'library.deleteBtn': 'Delete',
    'library.cardMeta': '{author} · Chapter {chapter}/{totalChapters} · {words} words',
    'library.bookMissing': 'Book file was not found in the database.',
    'library.bookDeleted': 'Book and its audio cache were removed.',
    'library.audioCacheCleared': 'Chunk audio cache has been cleared.',
    'library.confirmDeleteBookTitle': 'Delete book from library?',
    'library.confirmDeleteBook':
      'Are you sure you want to remove “{title}”, its reading bookmark, and all cached MP3 audio for this book?',
    'library.confirmClearAudioTitle': 'Clear audio cache?',
    'library.confirmClearAudio':
      'Are you sure you want to delete all generated MP3 chunks from browser cache? Books and voice profiles will be preserved.',
    'epub.loading': 'Loading book {filename}…',
    'epub.loaded': 'Book “{title}” loaded ({chapters} chapters).',
    'epub.loadFailed': 'Failed to load EPUB file.',
    'epub.saveWarning': 'Book opened, but could not be saved to browser library ({msg}).',
    'sw.newVersion': 'A new version of the app was downloaded — reload the page to apply it.',
    'ptr.pull': 'Pull down to refresh',
    'ptr.release': 'Release to load latest version',
    'ptr.refreshing': 'Loading latest version…',
    'ptr.offlineError': 'Could not load the latest version — check your connection.',

    // Manual Dialog
    'manual.title': 'Web Reader User Manual',
    'manual.langAria': 'Manual language',
    'manual.loading': 'Loading manual…',
    'manual.loadFailed': 'Could not load the manual file.',
    'dialog.closeAria': 'Close dialog',
    'confirm.defaultTitle': 'Confirm action',
    'confirm.cancelBtn': 'Cancel',
    'confirm.okBtn': 'Confirm',
    'confirm.deleteBtn': 'Delete',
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
