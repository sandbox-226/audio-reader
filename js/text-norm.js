// Client-side Czech & multilingual text normalization, custom pronunciation dictionary,
// and smart 48+ word audiobook chunking (matching epub_transformer/text_norm.py).

const ZONOS_LANG_MAP = {
  cs: 'cs',
  ces: 'cs',
  cze: 'cs',
  sk: 'sk',
  slk: 'sk',
  en: 'en_us',
  'en-us': 'en_us',
  en_us: 'en_us',
  'en-gb': 'en_gb',
  en_gb: 'en_gb',
  de: 'de',
  deu: 'de',
  fr: 'fr_fr',
  fra: 'fr_fr',
  fr_fr: 'fr_fr',
  es: 'es',
  it: 'it',
  pl: 'pl',
  pt: 'pt_br',
  pt_br: 'pt_br',
  uk: 'uk',
  ru: 'ru',
  ja: 'ja',
  ko: 'ko',
  zh: 'cmn',
  cmn: 'cmn',
};

export const SUPPORTED_UI_LANGUAGES = [
  { code: 'cs', label: 'Čeština (cs)' },
  { code: 'sk', label: 'Slovenština (sk)' },
  { code: 'en_us', label: 'Angličtina – US (en_us)' },
  { code: 'en_gb', label: 'Angličtina – UK (en_gb)' },
  { code: 'de', label: 'Němčina (de)' },
  { code: 'pl', label: 'Polština (pl)' },
  { code: 'fr_fr', label: 'Francouzština (fr_fr)' },
  { code: 'es', label: 'Španělština (es)' },
  { code: 'it', label: 'Italština (it)' },
  { code: 'pt_br', label: 'Portugalština (pt_br)' },
  { code: 'uk', label: 'Ukrajinština (uk)' },
  { code: 'ja', label: 'Japonština (ja)' },
  { code: 'ko', label: 'Korejština (ko)' },
  { code: 'cmn', label: 'Čínština (cmn)' },
];

export function resolveZonosLanguage(tag) {
  if (!tag) return 'cs';
  const norm = String(tag).trim().toLowerCase().replace(/_/g, '-');
  if (ZONOS_LANG_MAP[norm]) return ZONOS_LANG_MAP[norm];
  const underscored = norm.replace(/-/g, '_');
  if (ZONOS_LANG_MAP[underscored]) return ZONOS_LANG_MAP[underscored];
  const primary = norm.split('-')[0];
  return ZONOS_LANG_MAP[primary] || 'cs';
}

// ------------------------------------------------------------------ Czech Number & Date Normalizer
const CS_ONES = [
  'nula',
  'jedna',
  'dva',
  'tři',
  'čtyři',
  'pět',
  'šest',
  'sedm',
  'osm',
  'devět',
  'deset',
  'jedenáct',
  'dvanáct',
  'třináct',
  'čtrnáct',
  'patnáct',
  'šestnáct',
  'sedmnáct',
  'osmnáct',
  'devatenáct',
];
const CS_TENS = ['', '', 'dvacet', 'třicet', 'čtyřicet', 'padesát', 'šedesát', 'sedmdesát', 'osmdesát', 'devadesát'];
const CS_HUNDREDS = [
  '',
  'sto',
  'dvě stě',
  'tři sta',
  'čtyři sta',
  'pět set',
  'šest set',
  'sedm set',
  'osm set',
  'devět set',
];

const CS_ORDINAL_DAYS_GEN = {
  1: 'prvního',
  2: 'druhého',
  3: 'třetího',
  4: 'čtvrtého',
  5: 'pátého',
  6: 'šestého',
  7: 'sedmého',
  8: 'osmého',
  9: 'devátého',
  10: 'desátého',
  11: 'jedenáctého',
  12: 'dvanáctého',
  13: 'třináctého',
  14: 'čtrnáctého',
  15: 'patnáctého',
  16: 'šestnáctého',
  17: 'sedmnáctého',
  18: 'osmnáctého',
  19: 'devatenáctého',
  20: 'dvacátého',
  21: 'dvacátého prvního',
  22: 'dvacátého druhého',
  23: 'dvacátého třetího',
  24: 'dvacátého čtvrtého',
  25: 'dvacátého pátého',
  26: 'dvacátého šestého',
  27: 'dvacátého sedmého',
  28: 'dvacátého osmého',
  29: 'dvacátého devátého',
  30: 'třicátého',
  31: 'třicátého prvního',
};

const CS_MONTHS_GEN = {
  1: 'ledna',
  2: 'února',
  3: 'března',
  4: 'dubna',
  5: 'května',
  6: 'června',
  7: 'července',
  8: 'srpna',
  9: 'září',
  10: 'října',
  11: 'listopadu',
  12: 'prosince',
};

function csUnderThousand(n, feminine = false, masculineAnimInanim = false) {
  if (n === 0) return '';
  const parts = [];
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h > 0) parts.push(CS_HUNDREDS[h]);
  if (rem > 0) {
    if (rem < 20) {
      if (rem === 1 && masculineAnimInanim) parts.push('jeden');
      else if (rem === 2 && feminine) parts.push('dvě');
      else parts.push(CS_ONES[rem]);
    } else {
      const t = Math.floor(rem / 10);
      const o = rem % 10;
      parts.push(CS_TENS[t]);
      if (o > 0) {
        if (o === 1 && masculineAnimInanim) parts.push('jedna');
        else if (o === 2 && feminine) parts.push('dvě');
        else parts.push(CS_ONES[o]);
      }
    }
  }
  return parts.join(' ');
}

export function czechNumberToWords(num) {
  if (!Number.isFinite(num)) return String(num);
  if (num < 0) return 'mínus ' + czechNumberToWords(-num);
  const n = Math.trunc(num);
  if (n === 0) return 'nula';
  if (n >= 1_000_000_000) return String(n);

  const parts = [];
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;

  if (millions > 0) {
    if (millions === 1) parts.push('jeden milion');
    else if (millions >= 2 && millions <= 4) parts.push(`${csUnderThousand(millions, false, true)} miliony`);
    else parts.push(`${csUnderThousand(millions, false, true)} milionů`);
  }
  if (thousands > 0) {
    if (thousands === 1) parts.push('tisíc');
    else if (thousands >= 2 && thousands <= 4) parts.push(`${csUnderThousand(thousands, false, true)} tisíce`);
    else parts.push(`${csUnderThousand(thousands, false, true)} tisíc`);
  }
  if (rest > 0) {
    parts.push(csUnderThousand(rest));
  }
  return parts.join(' ');
}

const CS_ABBREVS = [
  [/\btzv\./gi, 'takzvaný'],
  [/\bnapř\./gi, 'například'],
  [/\batd\./gi, 'a tak dále'],
  [/\bapod\./gi, 'a podobně'],
  [/\btj\./gi, 'to jest'],
  [/\btzn\./gi, 'to znamená'],
  [/\bresp\./gi, 'respektive'],
  [/\bmj\./gi, 'mimo jiné'],
  [/\bč\.\s*(?=\d)/gi, 'číslo '],
  [/\bstr\.\s*(?=\d)/gi, 'strana '],
  [/\bkap\.\s*(?=\d)/gi, 'kapitola '],
  [/\bstol\./gi, 'století'],
  [/\bcca\b\.?/gi, 'zhruba'],
];

function normalizeCzechText(input) {
  let text = input;

  // Normalize typographic quotes & dashes cleanly for TTS prosody
  text = text.replace(/[„“”«»]/g, '"').replace(/[–—]/g, ' – ');

  for (const [rx, rep] of CS_ABBREVS) {
    text = text.replace(rx, rep);
  }

  // Day + Czech month name + optional year: "15. března 2026"
  text = text.replace(
    /\b([1-9]|[12]\d|3[01])\.\s*(ledna|února|března|dubna|května|června|července|srpna|září|října|listopadu|prosince)(?:\s+([12]\d{3}))?(?![\p{L}\p{N}])/giu,
    (_, dStr, month, yr) => {
      const dayWord = CS_ORDINAL_DAYS_GEN[Number(dStr)] || czechNumberToWords(Number(dStr));
      const yearPart = yr ? ` ${czechNumberToWords(Number(yr))}` : '';
      return `${dayWord} ${month.toLowerCase()}${yearPart}`;
    }
  );

  // Numeric date: "15. 3. 2026" or "15.3.2026"
  text = text.replace(/\b([1-9]|[12]\d|3[01])\.\s*([1-9]|1[0-2])\.\s*([12]\d{3})\b/g, (_, d, m, y) => {
    const dayWord = CS_ORDINAL_DAYS_GEN[Number(d)] || czechNumberToWords(Number(d));
    const monthWord = CS_MONTHS_GEN[Number(m)] || czechNumberToWords(Number(m));
    return `${dayWord} ${monthWord} ${czechNumberToWords(Number(y))}`;
  });

  // Time HH:MM
  text = text.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_, hStr, mStr) => {
    const h = Number(hStr);
    const m = Number(mStr);
    const hWord = h === 1 ? 'jedna' : h === 2 ? 'dvě' : czechNumberToWords(h);
    if (m === 0) return `${hWord} hodin`;
    const mWord = m < 10 ? `nula ${m === 2 ? 'dvě' : czechNumberToWords(m)}` : czechNumberToWords(m);
    return `${hWord} ${mWord}`;
  });

  // Currencies: Kč, €, $
  text = text.replace(/\b(\d[\d\s\u00a0]*)\s*Kč(?![\p{L}\p{N}])/gu, (_, rawNum) => {
    const n = Number(rawNum.replace(/[\s\u00a0]/g, ''));
    if (!Number.isFinite(n) || n >= 1_000_000_000) return _;
    const unit = n === 1 ? 'koruna česká' : n >= 2 && n <= 4 ? 'koruny české' : 'korun českých';
    const numWord = n === 1 ? 'jedna' : n === 2 ? 'dvě' : czechNumberToWords(n);
    return `${numWord} ${unit}`;
  });

  text = text.replace(/\b(\d[\d\s\u00a0]*)\s*%/g, (_, rawNum) => {
    const n = Number(rawNum.replace(/[\s\u00a0]/g, ''));
    if (!Number.isFinite(n) || n >= 1_000_000_000) return _;
    const unit = n === 1 ? 'procento' : n >= 2 && n <= 4 ? 'procenta' : 'procent';
    return `${czechNumberToWords(n)} ${unit}`;
  });

  // Decimal numbers: 3,14 / 3,05 / 0,05 / 1,5
  text = text.replace(/\b(\d+),(\d+)\b/g, (_, intPart, fracPart) => {
    const a = Number(intPart);
    const b = Number(fracPart);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a >= 1_000_000 || fracPart.length > 9) return _;
    const intWord =
      a === 1
        ? 'jedna celá'
        : a === 2
          ? 'dvě celé'
          : a >= 3 && a <= 4
            ? `${czechNumberToWords(a)} celé`
            : `${czechNumberToWords(a)} celých`;
    let fracWord;
    if (/^0+$/.test(fracPart)) {
      fracWord = Array(fracPart.length).fill('nula').join(' ');
    } else if (fracPart.startsWith('0')) {
      const leadingZeros = fracPart.match(/^0+/)[0].length;
      const restNum = Number(fracPart.slice(leadingZeros));
      const restWord = restNum === 1 ? 'jedna' : restNum === 2 ? 'dvě' : czechNumberToWords(restNum);
      fracWord = `${Array(leadingZeros).fill('nula').join(' ')} ${restWord}`;
    } else {
      fracWord = b === 1 ? 'jedna' : b === 2 ? 'dvě' : czechNumberToWords(b);
    }
    return `${intWord} ${fracWord}`;
  });

  // Remaining standalone integers (up to 9 digits, including space-grouped like 12 500)
  text = text.replace(/\b\d{1,3}(?:[\u00a0 ]\d{3})+\b|\b\d{1,9}\b/g, (match) => {
    const n = Number(match.replace(/[\s\u00a0]/g, ''));
    if (!Number.isFinite(n)) return match;
    return czechNumberToWords(n);
  });

  return text.replace(/\s+/g, ' ').trim();
}

// ------------------------------------------------------------------ Custom Dictionary Application
function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function applyCustomDictionary(text, entries, language, stage) {
  if (!text || !Array.isArray(entries) || !entries.length) return text;
  const normLang = resolveZonosLanguage(language);
  let out = text;

  for (const entry of entries) {
    if (!entry || !entry.enabled || !entry.pattern) continue;
    if ((entry.stage || 'before_norm') !== stage) continue;
    const entryLang = (entry.language || '*').trim();
    if (entryLang !== '*' && resolveZonosLanguage(entryLang) !== normLang) continue;

    const flags = entry.case_sensitive ? 'gu' : 'giu';
    try {
      let rx;
      if (entry.match_type === 'regex') {
        rx = new RegExp(entry.pattern, flags);
      } else if (entry.match_type === 'phrase') {
        rx = new RegExp(escapeRegExp(entry.pattern), flags);
      } else {
        // Unicode word boundary (letters/digits)
        const escaped = escapeRegExp(entry.pattern);
        rx = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, flags);
      }
      const rawRepl = entry.replacement ?? '';
      if (rawRepl.includes('{{') || rawRepl.includes('\\L')) {
        out = out.replace(rx, (fullMatch, ...args) => {
          let rendered = rawRepl
            .replace(/\{\{(lower|upper|capitalize)(?::(\d+))?\}\}/g, (_, op, grpStr) => {
              const grp = grpStr !== undefined ? Number(grpStr) : 0;
              const val = grp === 0 ? fullMatch : typeof args[grp - 1] === 'string' ? args[grp - 1] : '';
              if (op === 'lower') return val.toLowerCase();
              if (op === 'upper') return val.toUpperCase();
              return val ? val[0].toUpperCase() + val.slice(1).toLowerCase() : '';
            })
            .replaceAll('\\L\\g<0>', fullMatch.toLowerCase())
            .replaceAll('\\L\\0', fullMatch.toLowerCase())
            .replaceAll('\\L$0', fullMatch.toLowerCase());
          return rendered;
        });
      } else {
        out = out.replace(rx, rawRepl);
      }
    } catch (err) {
      console.warn('Neplatné pravidlo ve slovníku:', entry.pattern, err);
    }
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

const VALID_DICT_MATCH_TYPES = new Set(['word', 'phrase', 'regex']);
const VALID_DICT_STAGES = new Set(['before_norm', 'after_norm']);

function generateDictEntryId() {
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(16).slice(2, 10).padEnd(8, '0').slice(0, 8);
  return `dict-${suffix}`;
}

function dictEntrySignature(entry) {
  const lang = typeof entry?.language === 'string' && entry.language.trim() ? entry.language.trim() : '*';
  return `${entry?.pattern}\0${entry?.match_type || 'word'}\0${Boolean(entry?.case_sensitive)}\0${lang}\0${entry?.stage || 'before_norm'}`;
}

export function serializeDictionaryForExport(entries) {
  if (!Array.isArray(entries)) return [];
  const out = [];
  for (const e of entries) {
    if (!e || e._deleted) continue;
    if (typeof e.pattern !== 'string' || !e.pattern.trim().length) continue;
    const matchType = VALID_DICT_MATCH_TYPES.has(e.match_type) ? e.match_type : 'word';
    const stage = VALID_DICT_STAGES.has(e.stage) ? e.stage : 'before_norm';
    const language = typeof e.language === 'string' && e.language.trim() ? e.language.trim() : '*';
    out.push({
      id: typeof e.id === 'string' && e.id.trim() ? e.id.trim() : generateDictEntryId(),
      pattern: e.pattern,
      replacement: typeof e.replacement === 'string' ? e.replacement : '',
      match_type: matchType,
      case_sensitive: Boolean(e.case_sensitive),
      language,
      stage,
      enabled: e.enabled === undefined ? true : Boolean(e.enabled),
      note: typeof e.note === 'string' ? e.note : '',
    });
  }
  return out;
}

export function parseImportedDictionaryJson(rawInput, existingEntries = []) {
  let data = rawInput;
  if (typeof rawInput === 'string') {
    const clean = rawInput.replace(/^\uFEFF/, '');
    data = JSON.parse(clean);
  }

  let rawList;
  if (Array.isArray(data)) {
    rawList = data;
  } else if (data && typeof data === 'object') {
    if (Array.isArray(data.entries)) {
      rawList = data.entries;
    } else if (Array.isArray(data.dictionary)) {
      rawList = data.dictionary;
    } else if (typeof data.pattern === 'string') {
      rawList = [data];
    } else {
      throw new Error('Expected a JSON array of rules (or an object with "entries")');
    }
  } else {
    throw new Error('Expected a JSON array of rules (or an object with "entries")');
  }

  const sigToId = new Map();
  if (Array.isArray(existingEntries)) {
    for (const ex of existingEntries) {
      if (ex && !ex._deleted && typeof ex.pattern === 'string' && ex.id) {
        sigToId.set(dictEntrySignature(ex), ex.id);
      }
    }
  }

  const byId = new Map();
  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Rule #${i + 1} must be an object`);
    }
    if (typeof item.pattern !== 'string' || !item.pattern.trim().length) {
      throw new Error(`Rule #${i + 1} is missing a non-empty "pattern"`);
    }
    const pattern = item.pattern;

    let replacement = '';
    if (item.replacement !== undefined && item.replacement !== null) {
      if (typeof item.replacement !== 'string') {
        throw new Error(`Rule #${i + 1} has non-string "replacement"`);
      }
      replacement = item.replacement;
    }

    const matchType = item.match_type === undefined ? 'word' : item.match_type;
    if (typeof matchType !== 'string' || !VALID_DICT_MATCH_TYPES.has(matchType)) {
      throw new Error(`Rule #${i + 1} has invalid "match_type": ${String(matchType)}`);
    }

    const stage = item.stage === undefined ? 'before_norm' : item.stage;
    if (typeof stage !== 'string' || !VALID_DICT_STAGES.has(stage)) {
      throw new Error(`Rule #${i + 1} has invalid "stage": ${String(stage)}`);
    }

    const caseSensitive = Boolean(item.case_sensitive);
    const language =
      typeof item.language === 'string' && item.language.trim() ? item.language.trim() : '*';
    const enabled = item.enabled === undefined ? true : Boolean(item.enabled);
    const note = typeof item.note === 'string' ? item.note : '';

    if (matchType === 'regex') {
      try {
        new RegExp(pattern, caseSensitive ? 'gu' : 'giu');
      } catch (err) {
        throw new Error(`Rule #${i + 1} has invalid regex "${pattern}": ${err?.message || err}`);
      }
    }

    const normalized = {
      id: '',
      pattern,
      replacement,
      match_type: matchType,
      case_sensitive: caseSensitive,
      language,
      stage,
      enabled,
      note,
    };

    const rawId = typeof item.id === 'string' ? item.id.trim() : '';
    if (rawId) {
      normalized.id = rawId;
    } else {
      const matchedId = sigToId.get(dictEntrySignature(normalized));
      normalized.id = matchedId || generateDictEntryId();
    }

    if (byId.has(normalized.id)) {
      byId.delete(normalized.id);
    }
    byId.set(normalized.id, normalized);
  }

  return Array.from(byId.values());
}

export function normalizeTextForTts(text, { language = 'cs', useTextNorm = true, useCustomDict = true, dictionary = [] } = {}) {
  let out = String(text || '').replace(/\u00a0/g, ' ').trim();
  if (!out) return '';

  const zonosLang = resolveZonosLanguage(language);
  if (useCustomDict) {
    out = applyCustomDictionary(out, dictionary, zonosLang, 'before_norm');
  }
  if (useTextNorm) {
    if (zonosLang === 'cs' || zonosLang === 'sk') {
      out = normalizeCzechText(out);
    } else {
      out = out.replace(/[„“”«»]/g, '"').replace(/\s+/g, ' ').trim();
    }
  }
  if (useCustomDict) {
    out = applyCustomDictionary(out, dictionary, zonosLang, 'after_norm');
  }
  return out;
}

// ------------------------------------------------------------------ Smart Audiobook Chunking
function countWords(s) {
  return s ? s.trim().split(/\s+/).filter(Boolean).length : 0;
}

function ensureTerminalPunct(s) {
  const trimmed = s.trim();
  if (!trimmed) return '';
  if (/[.!?…:;)"'»“]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

function splitSentences(paragraphText) {
  const cleaned = paragraphText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  // Split after sentence-ending punctuation followed by whitespace and an uppercase/quote opener,
  // avoiding splits after single-letter initials or common Czech abbreviations.
  const parts = cleaned.split(/(?<=[.!?…]["'”»)]?)\s+(?=[„"«'(\[]?[\p{Lu}\d])/u);
  const merged = [];
  for (const part of parts) {
    const p = part.trim();
    if (!p) continue;
    const prev = merged[merged.length - 1];
    if (
      prev &&
      /\b(?:tzv|např|atd|apod|tj|č|str|kap|dr|ing|mgr|bc|mudr|judr|sv|p|st)\.$|\b\p{Lu}\.$/iu.test(prev)
    ) {
      merged[merged.length - 1] = `${prev} ${p}`;
    } else {
      merged.push(p);
    }
  }
  return merged;
}

function splitLongPiece(text, maxChars) {
  if (text.length <= maxChars) return [text];
  const clauses = text.split(/(?<=[,;–—:])\s+/);
  const out = [];
  let cur = '';
  for (const cl of clauses) {
    if (!cur) {
      cur = cl;
    } else if (cur.length + 1 + cl.length <= maxChars) {
      cur = `${cur} ${cl}`;
    } else {
      out.push(cur);
      cur = cl;
    }
  }
  if (cur) out.push(cur);

  // Hard word split if a single clause still exceeds maxChars
  const finalPieces = [];
  for (const piece of out) {
    if (piece.length <= maxChars) {
      finalPieces.push(piece);
      continue;
    }
    const words = piece.split(/\s+/);
    let wcur = '';
    for (const w of words) {
      if (!wcur) wcur = w;
      else if (wcur.length + 1 + w.length <= maxChars) wcur = `${wcur} ${w}`;
      else {
        finalPieces.push(wcur);
        wcur = w;
      }
    }
    if (wcur) finalPieces.push(wcur);
  }
  return finalPieces;
}

/**
 * Splits chapter blocks into natural 48+ word TTS chunks while keeping an exact bidirectional map
 * between reader DOM block indices (`blockIndices`) and chunk indices!
 */
export function buildChapterChunks(blocks, profile, dictionary = [], bookLanguage = 'cs') {
  const minWords = Math.max(0, Number(profile?.min_chunk_words ?? 48));
  const maxChars = Math.max(120, Number(profile?.max_chunk_chars ?? 680));
  const lang = profile?.language || bookLanguage || 'cs';
  const normOpts = {
    language: lang,
    useTextNorm: profile?.use_textnorm !== false,
    useCustomDict: profile?.use_custom_dict !== false,
    dictionary,
  };

  // Break each block into atomic sentence units tagged with blockIndex
  const units = [];
  blocks.forEach((block, blockIndex) => {
    const rawBlock = String(block.text || '').trim();
    if (!rawBlock) return;
    if (block.type === 'heading') {
      units.push({
        text: ensureTerminalPunct(rawBlock),
        blockIndex,
        endsBlock: true,
        isHeading: true,
      });
      return;
    }
    const sentences = splitSentences(rawBlock);
    const expanded = [];
    for (const s of sentences) {
      for (const piece of splitLongPiece(s, maxChars)) {
        expanded.push(piece);
      }
    }
    expanded.forEach((piece, idx) => {
      units.push({
        text: idx === expanded.length - 1 ? ensureTerminalPunct(piece) : piece,
        blockIndex,
        endsBlock: idx === expanded.length - 1,
        isHeading: false,
      });
    });
  });

  // Merge adjacent units until minWords is reached (without exceeding maxChars)
  const rawChunks = [];
  let bufTexts = [];
  let bufBlocks = new Set();
  let bufEndsBlock = false;

  const flush = () => {
    if (!bufTexts.length) return;
    const rawText = bufTexts.join(' ').replace(/\s+/g, ' ').trim();
    const normalizedText = normalizeTextForTts(rawText, normOpts);
    if (normalizedText) {
      rawChunks.push({
        index: rawChunks.length,
        rawText,
        normalizedText,
        wordCount: countWords(normalizedText),
        blockIndices: Array.from(bufBlocks),
        endsParagraph: bufEndsBlock,
      });
    }
    bufTexts = [];
    bufBlocks = new Set();
    bufEndsBlock = false;
  };

  for (const u of units) {
    const candidate = bufTexts.length ? `${bufTexts.join(' ')} ${u.text}` : u.text;
    const curWords = countWords(bufTexts.join(' '));

    if (bufTexts.length > 0 && candidate.length > maxChars) {
      flush();
    } else if (bufTexts.length > 0 && curWords >= minWords && bufEndsBlock) {
      flush();
    } else if (bufTexts.length > 0 && curWords >= minWords && !bufEndsBlock && candidate.length > maxChars * 0.85) {
      flush();
    }

    bufTexts.push(u.text);
    bufBlocks.add(u.blockIndex);
    bufEndsBlock = u.endsBlock;
  }
  flush();

  // Merge trailing tiny chunk if it fits into previous chunk
  if (rawChunks.length >= 2) {
    const last = rawChunks[rawChunks.length - 1];
    const prev = rawChunks[rawChunks.length - 2];
    if (last.wordCount < Math.floor(minWords * 0.5) && prev.rawText.length + 1 + last.rawText.length <= maxChars + 120) {
      const mergedRaw = `${prev.rawText} ${last.rawText}`;
      prev.rawText = mergedRaw;
      prev.normalizedText = normalizeTextForTts(mergedRaw, normOpts);
      prev.wordCount = countWords(prev.normalizedText);
      prev.blockIndices = Array.from(new Set([...prev.blockIndices, ...last.blockIndices]));
      prev.endsParagraph = true;
      rawChunks.pop();
    }
  }

  return rawChunks;
}
