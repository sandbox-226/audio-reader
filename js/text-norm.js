// Client-side Czech & multilingual text normalization, custom pronunciation dictionary,
// and smart 48+ word audiobook chunking (matching epub_transformer/text_norm.py).

const ZONOS_LANG_MAP = {
  cs: 'cs',
  cz: 'cs',
  'cs-cz': 'cs',
  cs_cz: 'cs',
  czech: 'cs',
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
  [/\baj\./gi, 'a jiné'],
  [/\btj\./gi, 'to jest'],
  [/\btzn\./gi, 'to znamená'],
  [/\bresp\./gi, 'respektive'],
  [/\bmj\./gi, 'mimo jiné'],
  [/\bpříp\./gi, 'případně'],
  [/\bvč\./gi, 'včetně'],
  [/\bpozn\./gi, 'poznámka'],
  [/\bč\.\s*(?=\d)/gi, 'číslo '],
  [/\bstr\.\s*(?=\d)/gi, 'strana '],
  [/\bkap\.\s*(?=\d)/gi, 'kapitola '],
  [/\bstol\./gi, 'století'],
  [/\bcca\b\.?/gi, 'zhruba'],
];

const CS_ORDINAL_ONES_STEM = ['', '', 'druh', '', 'čtvrt', 'pát', 'šest', 'sedm', 'osm', 'devát'];
const CS_ORDINAL_TEENS_STEM = [
  'desát',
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
const CS_ORDINAL_TENS_STEM = ['', '', 'dvacát', 'třicát', 'čtyřicát', 'padesát', 'šedesát', 'sedmdesát', 'osmdesát', 'devadesát'];

function czechOrdinal(n, gender = 'm') {
  const suffix = gender === 'f' ? 'á' : gender === 'n' ? 'é' : 'ý';
  if (n === 1) return 'první';
  if (n === 3) return 'třetí';
  if (n >= 2 && n <= 9) return `${CS_ORDINAL_ONES_STEM[n]}${suffix}`;
  if (n >= 10 && n <= 19) return `${CS_ORDINAL_TEENS_STEM[n - 10]}${suffix}`;
  if (n >= 20 && n <= 99) {
    const t = Math.floor(n / 10);
    const o = n % 10;
    const head = `${CS_ORDINAL_TENS_STEM[t]}${suffix}`;
    return o > 0 ? `${head} ${czechOrdinal(o, gender)}` : head;
  }
  if (n === 100) return `st${suffix}`;
  return czechNumberToWords(n);
}

const CS_ORDINAL_NOUN_GENDERS = new Map([
  ['století', 'n'],
  ['tisíciletí', 'n'],
  ['místo', 'n'],
  ['patro', 'n'],
  ['číslo', 'n'],
  ['kolo', 'n'],
  ['vydání', 'n'],
  ['kapitola', 'f'],
  ['strana', 'f'],
  ['stránka', 'f'],
  ['část', 'f'],
  ['kniha', 'f'],
  ['třída', 'f'],
  ['řada', 'f'],
  ['díl', 'm'],
  ['ročník', 'm'],
  ['svazek', 'm'],
  ['den', 'm'],
  ['rok', 'm'],
  ['stupeň', 'm'],
]);

function czechDecimalToWords(intStr, fracStr, sign = '') {
  const prefix = sign ? 'mínus ' : '';
  const a = Number(intStr);
  const b = Number(fracStr);
  const intWord =
    a === 1
      ? 'jedna celá'
      : a === 2
        ? 'dvě celé'
        : a >= 3 && a <= 4
          ? `${czechNumberToWords(a)} celé`
          : `${czechNumberToWords(a)} celých`;
  let fracWord;
  if (/^0+$/.test(fracStr)) {
    fracWord = Array(fracStr.length).fill('nula').join(' ');
  } else if (fracStr.startsWith('0')) {
    const leadingZeros = fracStr.match(/^0+/)[0].length;
    const restNum = Number(fracStr.slice(leadingZeros));
    const restWord = restNum === 1 ? 'jedna' : restNum === 2 ? 'dvě' : czechNumberToWords(restNum);
    fracWord = `${Array(leadingZeros).fill('nula').join(' ')} ${restWord}`;
  } else {
    fracWord = b === 1 ? 'jedna' : b === 2 ? 'dvě' : czechNumberToWords(b);
  }
  return `${prefix}${intWord} ${fracWord}`;
}

function formatCzechNumUnit(sign, numStr, forms) {
  const cleanNum = numStr.replace(/[\s\u00a0]/g, '');
  const prefix = sign ? 'mínus ' : '';
  if (cleanNum.includes(',')) {
    const [intStr, fracStr] = cleanNum.split(',');
    const a = Number(intStr);
    const b = Number(fracStr);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a >= 1_000_000 || fracStr.length > 9) {
      return null;
    }
    return `${czechDecimalToWords(intStr, fracStr, sign)} ${forms.genSg}`;
  }
  const n = Number(cleanNum);
  if (!Number.isFinite(n) || n >= 1_000_000_000) return null;
  if (n === 1) {
    const oneWord = forms.gender === 'm' ? 'jeden' : forms.gender === 'n' ? 'jedno' : 'jedna';
    return `${prefix}${oneWord} ${forms.one}`;
  }
  if (n >= 2 && n <= 4) {
    const numWord = n === 2 ? (forms.gender === 'm' ? 'dva' : 'dvě') : czechNumberToWords(n);
    return `${prefix}${numWord} ${forms.few}`;
  }
  return `${prefix}${czechNumberToWords(n)} ${forms.many}`;
}

const CS_UNIT_FORMS = {
  '°c': { one: 'stupeň Celsia', few: 'stupně Celsia', many: 'stupňů Celsia', genSg: 'stupně Celsia', gender: 'm' },
  'km/h': { one: 'kilometr za hodinu', few: 'kilometry za hodinu', many: 'kilometrů za hodinu', genSg: 'kilometru za hodinu', gender: 'm' },
  km: { one: 'kilometr', few: 'kilometry', many: 'kilometrů', genSg: 'kilometru', gender: 'm' },
  cm: { one: 'centimetr', few: 'centimetry', many: 'centimetrů', genSg: 'centimetru', gender: 'm' },
  mm: { one: 'milimetr', few: 'milimetry', many: 'milimetrů', genSg: 'milimetru', gender: 'm' },
  kg: { one: 'kilogram', few: 'kilogramy', many: 'kilogramů', genSg: 'kilogramu', gender: 'm' },
  'hod.': { one: 'hodina', few: 'hodiny', many: 'hodin', genSg: 'hodiny', gender: 'f' },
  'min.': { one: 'minuta', few: 'minuty', many: 'minut', genSg: 'minuty', gender: 'f' },
  'tis.': { one: 'tisíc', few: 'tisíce', many: 'tisíc', genSg: 'tisíce', gender: 'm' },
  'mil.': { one: 'milion', few: 'miliony', many: 'milionů', genSg: 'milionu', gender: 'm' },
  'mld.': { one: 'miliarda', few: 'miliardy', many: 'miliard', genSg: 'miliardy', gender: 'f' },
};

const CS_CURRENCY_CZK = { one: 'koruna česká', few: 'koruny české', many: 'korun českých', genSg: 'koruny české', gender: 'f' };
const CS_CURRENCY_EUR = { one: 'euro', few: 'eura', many: 'eur', genSg: 'eura', gender: 'n' };
const CS_CURRENCY_USD = { one: 'dolar', few: 'dolary', many: 'dolarů', genSg: 'dolaru', gender: 'm' };
const CS_PERCENT = { one: 'procento', few: 'procenta', many: 'procent', genSg: 'procenta', gender: 'n' };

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

  // Ordinals before common Czech nouns: "20. století", "3. kapitola", "1. díl"
  text = text.replace(
    /\b([1-9]\d?)\.\s+(století|tisíciletí|místo|patro|číslo|kolo|vydání|kapitola|strana|stránka|část|kniha|třída|řada|díl|ročník|svazek|den|rok|stupeň)(?![\p{L}\p{N}])/giu,
    (_, numStr, noun) => {
      const gender = CS_ORDINAL_NOUN_GENDERS.get(noun.toLowerCase()) || 'm';
      return `${czechOrdinal(Number(numStr), gender)} ${noun}`;
    }
  );

  // Currencies: Kč, €, EUR, $, USD (suffix and prefix forms)
  text = text.replace(/(?<![\p{L}\p{N}])([-−]?)\s*(\d[\d\s\u00a0]*(?:,\d+)?)\s*Kč(?![\p{L}\p{N}])/gu, (m, sign, numStr) => {
    return formatCzechNumUnit(sign, numStr, CS_CURRENCY_CZK) ?? m;
  });
  text = text.replace(/(?<![\p{L}\p{N}])([-−]?)\s*(\d[\d\s\u00a0]*(?:,\d+)?)\s*(?:€|EUR)(?![\p{L}\p{N}])/giu, (m, sign, numStr) => {
    return formatCzechNumUnit(sign, numStr, CS_CURRENCY_EUR) ?? m;
  });
  text = text.replace(/(?:€|EUR)\s*([-−]?)(\d+(?:,\d+)?)(?![\p{L}\p{N}])/giu, (m, sign, numStr) => {
    return formatCzechNumUnit(sign, numStr, CS_CURRENCY_EUR) ?? m;
  });
  text = text.replace(/(?<![\p{L}\p{N}])([-−]?)\s*(\d[\d\s\u00a0]*(?:,\d+)?)\s*(?:\$|USD)(?![\p{L}\p{N}])/giu, (m, sign, numStr) => {
    return formatCzechNumUnit(sign, numStr, CS_CURRENCY_USD) ?? m;
  });
  text = text.replace(/(?<![\p{L}\p{N}])\$(?:USD)?\s*([-−]?)(\d+(?:,\d+)?)(?![\p{L}\p{N}])/giu, (m, sign, numStr) => {
    return formatCzechNumUnit(sign, numStr, CS_CURRENCY_USD) ?? m;
  });

  // Percentages
  text = text.replace(/(?<![\p{L}\p{N}])([-−]?)\s*(\d[\d\s\u00a0]*(?:,\d+)?)\s*%/gu, (m, sign, numStr) => {
    return formatCzechNumUnit(sign, numStr, CS_PERCENT) ?? m;
  });

  // Temperature & common Czech units: °C, km/h, km, cm, mm, kg, hod., min., tis., mil., mld.
  text = text.replace(
    /(?<![\p{L}\p{N}])([-−]?)(?=\d)(\d[\d\s\u00a0]*(?:,\d+)?)\s*(°\s*C|km\/h|km|cm|mm|kg|hod\.|min\.|tis\.|mil\.|mld\.)(?![\p{L}\p{N}])/giu,
    (m, sign, numStr, rawUnit) => {
      const unitKey = rawUnit.toLowerCase().replace(/\s+/g, '');
      const forms = CS_UNIT_FORMS[unitKey];
      if (!forms) return m;
      return formatCzechNumUnit(sign, numStr, forms) ?? m;
    }
  );

  // Decimal numbers: 3,14 / 3,05 / 0,05 / 1,5
  text = text.replace(/(?<![\p{L}\p{N}])([-−]?)(?=\d)(\d+),(\d+)\b/gu, (m, sign, intPart, fracPart) => {
    const a = Number(intPart);
    const b = Number(fracPart);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a >= 1_000_000 || fracPart.length > 9) return m;
    return czechDecimalToWords(intPart, fracPart, sign);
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

function matchCaseLike(source, target) {
  if (!source || !target) return target;
  if (source.length > 1 && source === source.toUpperCase() && source !== source.toLowerCase()) {
    return target.toUpperCase();
  }
  if (source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase()) {
    return target[0].toUpperCase() + target.slice(1);
  }
  return target;
}

const MAX_REGEX_PATTERN_LENGTH = 500;
const DEFAULT_LINEAR_ALLCAPS_PHRASE_PATTERN =
  '(?<![\\p{L}\\p{N}])\\p{Lu}+(?:[ \\t\\xa0]+\\p{Lu}+){2,}(?![\\p{L}\\p{N}])';
const DEFAULT_LINEAR_ALLCAPS_PATTERN =
  '(?<![\\p{L}\\p{N}])[\\p{Ll}\\p{Lt}\\p{Lm}\\p{Lo}]*(?:\\p{Lu}[\\p{Ll}\\p{Lt}\\p{Lm}\\p{Lo}]*){4,}(?![\\p{L}\\p{N}])';
const LEGACY_ALLCAPS_PATTERNS = new Set([
  '(?<![\\p{L}\\p{N}])\\p{L}*(?:\\p{Lu}\\p{L}*){3,}(?![\\p{L}\\p{N}])',
  '(?<![\\p{L}\\p{N}])\\p{L}*(?:\\p{Lu}\\p{L}*){5,}(?![\\p{L}\\p{N}])',
]);

export function inferRegexCaseSensitive(pattern) {
  return /\\p\{L[ult]\}|\[[^\]]*A-Z/.test(String(pattern || ''));
}

function isDisjointLinearQuantifiedGroup(innerBody, caseSensitive) {
  // Strip optional group header like ?: in (?:...)
  const body = String(innerBody || '').replace(/^\?[a-zA-Z-]*:/, '');
  if (!body) return false;

  // Case-sensitive uppercase prefix followed exclusively by non-uppercase letters (e.g. \p{Lu}[\p{Ll}\p{Lt}\p{Lm}\p{Lo}]*)
  if (caseSensitive) {
    if (
      /^\\p\{Lu\}(?:\\p\{Ll\}|\[(?:\\p\{L[ltmo]\})+\])(?:[*+?]?|\{\d+(?:,\d*)?\})$/.test(body) ||
      /^\[A-Z(?:[ÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]+)?\]\[a-z(?:[áčďéěíňóřšťúůýž]+)?\](?:[*+?]?|\{\d+(?:,\d*)?\})$/.test(body)
    ) {
      return true;
    }
  }

  // Strictly non-empty whitespace (>=1 char) followed by a non-whitespace token (linear O(n))
  const wsMatch = body.match(/^(?:\\s|\[(?:[ \t]|\\[trnvs]|\\xa0|\\u00a0)+\])(?:\+|\{[1-9]\d*(?:,\d*)?\})?/);
  if (wsMatch) {
    const tail = body.slice(wsMatch[0].length);
    if (
      /^(?:\\S|\[\^[^\]]*\\s[^\]]*\]|\\p\{L(?:[ultmo])?\}|\\p\{N\}|\\w|\[(?:\\p\{L(?:[ultmo])?\}|\\p\{N\}|\\w|[A-Za-zÁČĎÉĚÍŇÓŘŠŤÚŮÝŽáčďéěíňóřšťúůýž-])+\])(?:\+|\{[1-9]\d*(?:,\d*)?\})?$/.test(
        tail
      )
    ) {
      return true;
    }
  }

  // Single non-alphanumeric delimiter followed by negated character class excluding that delimiter
  const delimMatch = body.match(/^(?:\\([^\w\s])|([^\\()[\]{}|^$.*+?a-zA-Z0-9\s]))\[\^([^\]]+)\](?:[*+?]?|\{\d+(?:,\d*)?\})$/);
  if (delimMatch) {
    const delim = delimMatch[1] || delimMatch[2];
    const negContent = delimMatch[3];
    if (negContent.includes(delim)) {
      return true;
    }
  }

  return false;
}

function isEnTextNormLocale() {
  if (typeof document === 'undefined') return false;
  return String(document.documentElement?.lang || 'cs').trim().toLowerCase().startsWith('en');
}

function tnMsg(cs, en) {
  return isEnTextNormLocale() ? en : cs;
}

function splitTopLevelAlternation(body) {
  const branches = [];
  let start = 0;
  let depth = 0;
  let inClass = false;
  let hasTopPipe = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '\\' && i + 1 < body.length) {
      i += 1;
      continue;
    }
    if (ch === '[' && !inClass) {
      inClass = true;
    } else if (ch === ']' && inClass) {
      inClass = false;
    } else if (!inClass) {
      if (ch === '(') depth += 1;
      else if (ch === ')' && depth > 0) depth -= 1;
      else if (ch === '|' && depth === 0) {
        hasTopPipe = true;
        branches.push(body.slice(start, i));
        start = i + 1;
      }
    }
  }
  if (!hasTopPipe) return null;
  branches.push(body.slice(start));
  return branches;
}

function isDisjointLiteralAlternation(branches, caseSensitive) {
  const firstChars = new Set();
  for (const br of branches) {
    if (!br) return false;
    let firstChar = null;
    for (let i = 0; i < br.length; i++) {
      const ch = br[i];
      if (ch === '\\') {
        if (i + 1 >= br.length) return false;
        const next = br[i + 1];
        // Reject character class, hex/unicode/control, and backreference escapes like \w, \d, \s, \p{...}, \x.., \u...., \b, \1..9
        if ('wWdDsSpPbB0123456789kxXuUc'.includes(next)) return false;
        if (firstChar === null) firstChar = next;
        i += 1;
        continue;
      }
      if ('+*?{.[()|^$'.includes(ch)) return false;
      if (firstChar === null) firstChar = ch;
    }
    if (firstChar === null) return false;
    const key = caseSensitive ? firstChar : firstChar.toLowerCase();
    if (firstChars.has(key)) return false;
    firstChars.add(key);
  }
  return true;
}

function hasOverlappingAlternation(body, caseSensitive) {
  const topBranches = splitTopLevelAlternation(body);
  if (topBranches && !isDisjointLiteralAlternation(topBranches, caseSensitive)) {
    return true;
  }
  const subStack = [];
  let inCls = false;
  for (let k = 0; k < body.length; k++) {
    const ch = body[k];
    if (ch === '\\' && k + 1 < body.length) {
      k += 1;
      continue;
    }
    if (ch === '[' && !inCls) {
      inCls = true;
    } else if (ch === ']' && inCls) {
      inCls = false;
    } else if (!inCls) {
      if (ch === '(') {
        subStack.push(k);
      } else if (ch === ')' && subStack.length) {
        const subStart = subStack.pop();
        const rawSub = body.slice(subStart + 1, k);
        if (/^\?(?:<?[=!])/.test(rawSub)) continue;
        const subInner = rawSub.replace(/^\?(?:<[A-Za-z0-9_]+>|[a-zA-Z-]*:)/, '');
        const subBranches = splitTopLevelAlternation(subInner);
        if (subBranches && !isDisjointLiteralAlternation(subBranches, caseSensitive)) {
          return true;
        }
      }
    }
  }
  return false;
}

export function validateSafeRegexPattern(pattern, caseSensitive = false) {
  const src = String(pattern || '');
  if (!src.trim()) {
    throw new Error(
      tnMsg('Regulární výraz nesmí být prázdný.', 'Regular expression cannot be empty.')
    );
  }
  if (src.length > MAX_REGEX_PATTERN_LENGTH) {
    throw new Error(
      tnMsg(
        `Regulární výraz je příliš dlouhý (max ${MAX_REGEX_PATTERN_LENGTH} znaků).`,
        `Regular expression is too long (max ${MAX_REGEX_PATTERN_LENGTH} characters).`
      )
    );
  }
  new RegExp(src, caseSensitive ? 'gu' : 'giu');
  if (/(?<!\\)(?:[+*]|\{\d+,\d*\})\s*(?:[+*]|\{\d+,)/.test(src)) {
    throw new Error(
      tnMsg(
        `Regulární výraz "${src}" obsahuje nebezpečné vnořené kvantifikátory.`,
        `Regular expression "${src}" contains unsafe nested quantifiers.`
      )
    );
  }
  const stack = [];
  let inClass = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\' && i + 1 < src.length) {
      i += 1;
      continue;
    }
    if (ch === '[' && !inClass) {
      inClass = true;
    } else if (ch === ']' && inClass) {
      inClass = false;
    } else if (!inClass) {
      if (ch === '(') {
        stack.push(i);
      } else if (ch === ')' && stack.length) {
        const start = stack.pop();
        const rest = src.slice(i + 1);
        if (/^(?:[+*]|\{\d+,)/.test(rest)) {
          const inner = src.slice(start + 1, i).replace(/^\?(?:<[A-Za-z0-9_]+>|[a-zA-Z-]*:)/, '');
          if (hasOverlappingAlternation(inner, caseSensitive)) {
            throw new Error(
              tnMsg(
                `Regulární výraz "${src}" obsahuje překrývající se alternaci pod kvantifikátorem (riziko ReDoS).`,
                `Regular expression "${src}" contains overlapping alternation under a quantifier (ReDoS risk).`
              )
            );
          }
          let hasInnerQuant = false;
          let innerCls = false;
          let prevOpenParen = false;
          for (let j = 0; j < inner.length; j++) {
            const c2 = inner[j];
            if (c2 === '\\' && j + 1 < inner.length) {
              prevOpenParen = false;
              j += 1;
              continue;
            }
            if (c2 === '[' && !innerCls) {
              innerCls = true;
              prevOpenParen = false;
            } else if (c2 === ']' && innerCls) {
              innerCls = false;
              prevOpenParen = false;
            } else if (!innerCls) {
              if (c2 === '(') {
                prevOpenParen = true;
                continue;
              }
              const isQuestionQuant = c2 === '?' && !prevOpenParen;
              prevOpenParen = false;
              if (
                c2 === '+' ||
                c2 === '*' ||
                isQuestionQuant ||
                (c2 === '{' && /^\{\d+,/.test(inner.slice(j)))
              ) {
                hasInnerQuant = true;
                break;
              }
            } else {
              prevOpenParen = false;
            }
          }
          if (hasInnerQuant && !isDisjointLinearQuantifiedGroup(inner, caseSensitive)) {
            throw new Error(
              tnMsg(
                `Regulární výraz "${src}" obsahuje vnořené kvantifikátory (riziko ReDoS).`,
                `Regular expression "${src}" contains nested quantifiers (ReDoS risk).`
              )
            );
          }
        }
      }
    }
  }
  return src;
}

const _compiledDictRegexCache = new Map();
const MAX_DICT_REGEX_CACHE = 1000;

function getCompiledDictionaryRegex(entry) {
  const matchType = entry.match_type || 'word';
  const caseSensitive = Boolean(entry.case_sensitive);
  const pat =
    matchType === 'regex' &&
    entry.id === 'dict-default-allcaps-lower' &&
    LEGACY_ALLCAPS_PATTERNS.has(entry.pattern)
      ? DEFAULT_LINEAR_ALLCAPS_PATTERN
      : entry.pattern;
  const cacheKey = `${matchType}\0${caseSensitive ? 1 : 0}\0${pat}`;
  const cached = _compiledDictRegexCache.get(cacheKey);
  if (cached) {
    cached.lastIndex = 0;
    return cached;
  }
  const flags = caseSensitive ? 'gu' : 'giu';
  let rx;
  if (matchType === 'regex') {
    validateSafeRegexPattern(pat, caseSensitive);
    rx = new RegExp(pat, flags);
  } else if (matchType === 'phrase') {
    rx = new RegExp(escapeRegExp(pat), flags);
  } else if (matchType === 'prefix') {
    const escaped = escapeRegExp(pat);
    const prefixBoundary = /^[\p{L}\p{N}_]/u.test(pat) ? '(?<![\\p{L}\\p{N}_])' : '';
    rx = new RegExp(`${prefixBoundary}${escaped}`, flags);
  } else {
    // Unicode word boundary (letters/digits)
    const escaped = escapeRegExp(pat);
    rx = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, flags);
  }
  if (_compiledDictRegexCache.size >= MAX_DICT_REGEX_CACHE) {
    _compiledDictRegexCache.clear();
  }
  _compiledDictRegexCache.set(cacheKey, rx);
  return rx;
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

    try {
      const rx = getCompiledDictionaryRegex(entry);
      rx.lastIndex = 0;
      const rawRepl = entry.replacement ?? '';
      const preserveCase = entry.match_type === 'prefix' && !entry.case_sensitive;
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
      } else if (preserveCase) {
        out = out.replace(rx, (fullMatch) => matchCaseLike(fullMatch, rawRepl));
      } else if (entry.match_type === 'regex') {
        out = out.replace(rx, rawRepl);
      } else {
        out = out.replace(rx, () => rawRepl);
      }
    } catch (err) {
      console.warn('Neplatné pravidlo ve slovníku:', entry.pattern, err);
    }
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

const VALID_DICT_MATCH_TYPES = new Set(['word', 'prefix', 'phrase', 'regex']);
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
        validateSafeRegexPattern(pattern, caseSensitive);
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

export function mergeDictionaryWithRemote(localEntries, remoteEntries) {
  const localById = new Map();
  const localBySig = new Map();
  if (Array.isArray(localEntries)) {
    for (const ex of localEntries) {
      if (!ex || ex._deleted || typeof ex.pattern !== 'string' || !ex.pattern.trim().length) continue;
      if (ex.id) {
        localById.set(ex.id, ex);
        localBySig.set(dictEntrySignature(ex), ex);
      }
    }
  }

  const matchedLocalIds = new Set();
  const supersededIds = [];
  let added = 0;
  let updated = 0;
  const list = Array.isArray(remoteEntries) ? remoteEntries : [];

  for (const remote of list) {
    if (!remote || typeof remote !== 'object') continue;
    if (remote.id && localById.has(remote.id)) {
      matchedLocalIds.add(remote.id);
      updated += 1;
    } else {
      const sigMatch = localBySig.get(dictEntrySignature(remote));
      if (sigMatch) {
        matchedLocalIds.add(sigMatch.id);
        if (sigMatch.id !== remote.id) {
          supersededIds.push(sigMatch.id);
        }
        updated += 1;
      } else {
        added += 1;
      }
    }
  }

  let kept = 0;
  for (const id of localById.keys()) {
    if (!matchedLocalIds.has(id)) {
      kept += 1;
    }
  }

  return {
    entriesToSave: list,
    supersededIds,
    added,
    updated,
    kept,
    totalRemote: list.length,
  };
}

export function normalizeTextForTts(text, { language = 'cs', useTextNorm = true, useCustomDict = true, dictionary = [] } = {}) {
  let out = String(text || '')
    .replace(/\u00ad/g, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .replace(/\u00a0/g, ' ')
    .trim();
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
function cleanSourceText(text) {
  return String(text || '')
    .replace(/\u00ad/g, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanSourceTextWithMap(text) {
  const orig = String(text || '');
  const chars = [];
  const origStarts = [];
  const origEnds = [];
  let inSpace = true; // skip leading whitespace
  let spaceStart = -1;
  let spaceEnd = -1;

  for (let i = 0; i < orig.length; i++) {
    const ch = orig[i];
    const code = ch.charCodeAt(0);
    if (
      code === 0x00ad ||
      (code >= 0x00 && code <= 0x08) ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f) ||
      code === 0x7f
    ) {
      continue;
    }
    if (code === 0x00a0 || /\s/.test(ch)) {
      if (!inSpace) {
        inSpace = true;
        spaceStart = i;
        spaceEnd = i + 1;
      } else if (spaceStart >= 0) {
        spaceEnd = i + 1;
      }
      continue;
    }
    if (inSpace && chars.length > 0) {
      chars.push(' ');
      origStarts.push(spaceStart);
      origEnds.push(spaceEnd);
    }
    inSpace = false;
    spaceStart = -1;
    spaceEnd = -1;
    chars.push(ch);
    origStarts.push(i);
    origEnds.push(i + 1);
  }

  return {
    clean: chars.join(''),
    orig,
    origStarts,
    origEnds,
  };
}

function mergeBlockSegments(segListA, segListB) {
  const out = [];
  const appendSeg = (seg) => {
    if (!seg) return;
    const prev = out[out.length - 1];
    if (prev && prev.blockIndex === seg.blockIndex && seg.start >= prev.start) {
      prev.start = Math.min(prev.start, seg.start);
      prev.end = Math.max(prev.end, seg.end);
    } else {
      out.push({ blockIndex: seg.blockIndex, start: seg.start, end: seg.end });
    }
  };
  for (const s of segListA || []) appendSeg(s);
  for (const s of segListB || []) appendSeg(s);
  return out;
}

export function countWords(s) {
  return s ? String(s).trim().split(/\s+/).filter(Boolean).length : 0;
}

function ensureTerminalPunct(s) {
  const trimmed = s.trim();
  if (!trimmed) return '';
  if (/[.!?…:;–—)"'»«”“`‘\]]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

export function splitSentences(paragraphText) {
  const cleaned = paragraphText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  // Split after sentence-ending punctuation followed by whitespace and an uppercase/quote opener,
  // avoiding splits after single-letter initials or common Czech abbreviations.
  const parts = cleaned.split(/(?<=[.!?…]["'”“`‘»«)\]]?)\s+(?=[„"«'‘(\[]?[\p{Lu}\d])/u);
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
 * Verifies that every selected non-empty block and every raw source word is preserved 1:1
 * across the generated TTS chunks without dropping sentences or words.
 */
export function verifyChapterChunkWordIntegrity(blocks, chunks) {
  const blockList = Array.isArray(blocks) ? blocks : [];
  const chunkList = Array.isArray(chunks) ? chunks : [];
  let selectedWords = 0;
  const nonEmptyBlockIndices = [];
  blockList.forEach((b, idx) => {
    const cleaned = cleanSourceText(b?.text);
    const wc = countWords(cleaned);
    if (wc > 0 || cleaned) {
      nonEmptyBlockIndices.push(idx);
    }
    selectedWords += wc;
  });

  const coveredBlocks = new Set();
  let chunkRawWords = 0;
  let chunkNormalizedWords = 0;
  for (const ck of chunkList) {
    chunkRawWords += countWords(cleanSourceText(ck?.rawText));
    chunkNormalizedWords += countWords(ck?.normalizedText);
    for (const bIdx of ck?.blockIndices || []) {
      coveredBlocks.add(bIdx);
    }
  }

  const missingBlockIndices = nonEmptyBlockIndices.filter((idx) => !coveredBlocks.has(idx));
  const ok = chunkRawWords === selectedWords && missingBlockIndices.length === 0;
  return {
    ok,
    selectedWords,
    chunkRawWords,
    chunkNormalizedWords,
    missingBlockIndices,
  };
}

function splitUnitForNormalizedLimit(piece, maxChars, normOpts) {
  const norm = normalizeTextForTts(piece, normOpts);
  if (norm.length <= maxChars || countWords(piece) <= 1) {
    return [piece];
  }
  const ratio = piece.length / Math.max(1, norm.length);
  const targetRawMax = Math.max(60, Math.floor(maxChars * ratio * 0.9));
  const subPieces = splitLongPiece(piece, targetRawMax);
  if (subPieces.length > 1) {
    const refined = [];
    for (const sp of subPieces) {
      if (normalizeTextForTts(sp, normOpts).length > maxChars && countWords(sp) > 1) {
        const words = sp.split(/\s+/);
        const mid = Math.ceil(words.length / 2);
        refined.push(words.slice(0, mid).join(' '), words.slice(mid).join(' '));
      } else {
        refined.push(sp);
      }
    }
    return refined.filter(Boolean);
  }
  const words = piece.split(/\s+/);
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')].filter(Boolean);
}

/**
 * Splits chapter blocks into natural 48+ word TTS chunks while keeping an exact bidirectional map
 * between reader DOM block indices (`blockIndices`) and chunk indices!
 */
export function buildChapterChunks(blocks, profile, dictionary = [], bookLanguage = 'cs') {
  const minWords = Math.max(0, Number(profile?.min_chunk_words ?? 48));
  const maxChars = Math.max(80, Number(profile?.max_chunk_chars ?? 680));
  const lang = profile?.language || bookLanguage || 'cs';
  const normOpts = {
    language: lang,
    useTextNorm: profile?.use_textnorm !== false,
    useCustomDict: profile?.use_custom_dict !== false,
    dictionary,
  };

  // Break each block into atomic sentence units tagged with blockIndex and exact source range
  const units = [];
  (Array.isArray(blocks) ? blocks : []).forEach((block, blockIndex) => {
    const mapped = cleanSourceTextWithMap(block?.text);
    const rawBlock = mapped.clean;
    if (!rawBlock) return;

    let cleanCursor = 0;
    const resolveOrigRange = (sourcePiece, isFirstPiece, isLastPiece) => {
      let pos = -1;
      if (sourcePiece && mapped.clean.startsWith(sourcePiece, cleanCursor)) {
        pos = cleanCursor;
      } else if (sourcePiece) {
        pos = mapped.clean.indexOf(sourcePiece, cleanCursor);
      }
      if (pos >= 0 && sourcePiece.length > 0) {
        const endPos = pos + sourcePiece.length;
        cleanCursor = endPos + (mapped.clean[endPos] === ' ' ? 1 : 0);
        const start = isFirstPiece ? 0 : mapped.origStarts[pos];
        const end = isLastPiece ? mapped.orig.length : mapped.origEnds[endPos - 1];
        return { start, end };
      }
      return { start: 0, end: mapped.orig.length };
    };

    if (block.type === 'heading') {
      const headingPieces = splitUnitForNormalizedLimit(rawBlock, maxChars, normOpts);
      headingPieces.forEach((hp, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === headingPieces.length - 1;
        const { start, end } = resolveOrigRange(hp, isFirst, isLast);
        units.push({
          text: isLast ? ensureTerminalPunct(hp) : hp,
          blockIndex,
          start,
          end,
          endsBlock: isLast,
          isHeading: true,
        });
      });
      return;
    }
    const sentences = splitSentences(rawBlock);
    const expanded = [];
    for (const s of sentences) {
      for (const piece of splitLongPiece(s, maxChars)) {
        for (const bounded of splitUnitForNormalizedLimit(piece, maxChars, normOpts)) {
          expanded.push(bounded);
        }
      }
    }
    expanded.forEach((piece, idx) => {
      const isFirst = idx === 0;
      const isLast = idx === expanded.length - 1;
      const { start, end } = resolveOrigRange(piece, isFirst, isLast);
      units.push({
        text: isLast ? ensureTerminalPunct(piece) : piece,
        blockIndex,
        start,
        end,
        endsBlock: isLast,
        isHeading: false,
      });
    });
  });

  // Merge adjacent units until minWords is reached (without exceeding maxChars on raw OR normalized text)
  const rawChunks = [];
  let bufTexts = [];
  let bufBlocks = new Set();
  let bufSegments = [];
  let bufEndsBlock = false;

  const flush = () => {
    if (!bufTexts.length) return;
    const rawText = bufTexts.join(' ').replace(/\s+/g, ' ').trim();
    if (rawText) {
      const normalized = normalizeTextForTts(rawText, normOpts);
      // Never silently drop a non-empty chunk if normalization/dictionary stripped all characters
      const normalizedText = normalized || rawText;
      rawChunks.push({
        index: rawChunks.length,
        rawText,
        rawWordCount: countWords(rawText),
        normalizedText,
        wordCount: countWords(normalizedText),
        blockIndices: Array.from(bufBlocks),
        blockSegments: bufSegments,
        endsParagraph: bufEndsBlock,
      });
    }
    bufTexts = [];
    bufBlocks = new Set();
    bufSegments = [];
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
    } else if (bufTexts.length > 0 && normalizeTextForTts(candidate, normOpts).length > maxChars) {
      flush();
    }

    bufTexts.push(u.text);
    bufBlocks.add(u.blockIndex);
    const prevSeg = bufSegments[bufSegments.length - 1];
    if (prevSeg && prevSeg.blockIndex === u.blockIndex && u.start >= prevSeg.start) {
      prevSeg.end = Math.max(prevSeg.end, u.end);
    } else {
      bufSegments.push({ blockIndex: u.blockIndex, start: u.start, end: u.end });
    }
    bufEndsBlock = u.endsBlock;
  }
  flush();

  // Merge trailing tiny chunk if it fits into previous chunk without exceeding normalized limits
  if (rawChunks.length >= 2) {
    const last = rawChunks[rawChunks.length - 1];
    const prev = rawChunks[rawChunks.length - 2];
    const mergedRaw = `${prev.rawText} ${last.rawText}`;
    const maxMergedChars = maxChars + (maxChars <= 1080 ? 120 : 0);
    if (last.wordCount < Math.floor(minWords * 0.5) && mergedRaw.length <= maxMergedChars) {
      const mergedNorm = normalizeTextForTts(mergedRaw, normOpts) || mergedRaw;
      if (mergedNorm.length <= maxMergedChars) {
        prev.rawText = mergedRaw;
        prev.rawWordCount = countWords(mergedRaw);
        prev.normalizedText = mergedNorm;
        prev.wordCount = countWords(mergedNorm);
        prev.blockIndices = Array.from(new Set([...prev.blockIndices, ...last.blockIndices]));
        prev.blockSegments = mergeBlockSegments(prev.blockSegments, last.blockSegments);
        prev.endsParagraph = true;
        rawChunks.pop();
      }
    }
  }

  // Defensive lossless fallback if any word or non-empty block was ever lost
  const integrity = verifyChapterChunkWordIntegrity(blocks, rawChunks);
  if (!integrity.ok) {
    const fallbackChunks = [];
    (Array.isArray(blocks) ? blocks : []).forEach((block, blockIndex) => {
      const mapped = cleanSourceTextWithMap(block?.text);
      const rawBlock = mapped.clean;
      if (!rawBlock) return;
      let cleanCursor = 0;
      const pieces = splitLongPiece(rawBlock, maxChars);
      pieces.forEach((piece, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === pieces.length - 1;
        let pos = mapped.clean.startsWith(piece, cleanCursor)
          ? cleanCursor
          : mapped.clean.indexOf(piece, cleanCursor);
        let start = 0;
        let end = mapped.orig.length;
        if (pos >= 0 && piece.length > 0) {
          const endPos = pos + piece.length;
          cleanCursor = endPos + (mapped.clean[endPos] === ' ' ? 1 : 0);
          start = isFirst ? 0 : mapped.origStarts[pos];
          end = isLast ? mapped.orig.length : mapped.origEnds[endPos - 1];
        }
        const chunkText = isLast ? ensureTerminalPunct(piece) : piece;
        const norm = normalizeTextForTts(chunkText, normOpts) || chunkText;
        fallbackChunks.push({
          index: fallbackChunks.length,
          rawText: chunkText,
          rawWordCount: countWords(chunkText),
          normalizedText: norm,
          wordCount: countWords(norm),
          blockIndices: [blockIndex],
          blockSegments: [{ blockIndex, start, end }],
          endsParagraph: isLast,
        });
      });
    });
    return fallbackChunks;
  }

  return rawChunks;
}
