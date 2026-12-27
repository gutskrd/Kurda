import { foldDiacritics } from '@kurda/shared';

/**
 * Profanity and slur filter, pure and evasion-resistant: text is folded (accents, look-alike letters from other alphabets,
 * Arabic letter variants and vowel marks, leetspeak, separators, repeated letters) before matching, so "f.u.c.k", "shıt",
 * "fuuuck" and a vowelled or Persian-keyboard spelling of an Arabic-script word all match. Matches are masked on delivery
 * and flagged messages feed repeat-offender escalation. The lists are a small seed in Latin and Arabic script.
 */

/** Plain swearing: masked, and only counted against its writer. */
const SWEARING: Record<string, string[]> = {
  en: ['fuck', 'shit', 'bitch', 'asshole', 'bastard'],
  ku: ['qûn', 'gû'],
  ckb: ['قوون', 'گوو'],
  sv: ['jävla', 'skitstövel', 'horunge'],
  tr: ['piç', 'amk'],
  ar: ['عرص'],
  fa: ['حرامزاده', 'حرومزاده', 'بی‌ناموس', 'پدرسگ', 'دیوث'],
};

/** Sexual words: in a private message or letter these, or a flag on something sent to a minor, go before a moderator. */
const SEXUAL: Record<string, string[]> = {
  en: ['cunt', 'dick'],
  ku: ['kîr', 'quz'],
  ckb: ['قەحبە'],
  sv: ['fitta', 'knulla'],
  tr: ['sik', 'orospu'],
  ar: ['sharmuta', 'ayr', 'شرموطة', 'قحبة', 'منيوك', 'كس', 'زب'],
  fa: ['جنده', 'مادرجنده', 'کیر', 'کسکش'],
};

/**
 * Slurs against a people, a faith or who someone loves. Since a slur puts its writer before a moderator, these match
 * whole words only (never across words or inside an ordinary word), except the long stems below, which no ordinary
 * word contains, so their plurals and endings match too.
 */
const HATE_WORDS = [
  ...['kike', 'kikes', 'gook', 'gooks', 'tranny', 'trannies'],
  ...['neger', 'nikker', 'nikkers', 'pédé', 'pédés', 'bicot', 'bicots'],
  ...['ibne', 'ibneler', 'kıro', 'kırolar'],
  ...['svartskalle', 'svartskallar'],
];
const HATE_STEMS = [
  'nigger',
  'nigga',
  'faggot',
  'wetback',
  'raghead',
  'towelhead',
  'kanake',
  'schwuchtel',
  'judensau',
  'untermensch',
  'kümmeltürke',
  'kankerjood',
  'bougnoule',
  'youpin',
  'tarlouze',
  'sudaca',
  'maricón',
];
/** Slurs written as more than one word, matched as that run of whole words. */
const HATE_PHRASES = ['sieg heil', 'heil hitler', 'gas the jews', 'ermeni dölü', 'pis kürt'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };

/**
 * Letters that pass for others: Cyrillic and Greek look-alikes, Latin letters with no decomposition, and the Arabic,
 * Persian and Sorani keyboards' different codes for one letter (ي ى ی, ك ک, ة ه ە ھ, ٱ ا).
 */
const LOOKALIKE: Record<string, string> = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', һ: 'h', ԁ: 'd', ԛ: 'q', ԝ: 'w',
  α: 'a', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x',
  ı: 'i', ß: 'ss', ø: 'o', æ: 'ae', œ: 'oe', đ: 'd', ł: 'l', ħ: 'h',
  ي: 'ی', ى: 'ی', ك: 'ک', ة: 'ه', ە: 'ه', ھ: 'ه', ٱ: 'ا',
};

/** Fold to a comparable form: accents and vowel marks, case, look-alikes and leetspeak; anything not a letter or digit goes. */
export function normalize(input: string): string {
  const folded = foldDiacritics(input).normalize('NFKD').replace(/\p{Mn}/gu, '').toLowerCase();
  let out = '';
  for (const ch of folded) out += LEET[ch] ?? LOOKALIKE[ch] ?? ch;
  // Latin letters, digits and Arabic-script letters; the tatweel stretch and Arabic punctuation are separators too.
  return out.replace(/[^a-z0-9\u0621-\u063a\u0641-\u064a\u066e\u066f\u0671-\u06d3\u06d5\u06ee\u06ef\u06fa-\u06fc\u06ff]/g, '');
}

/** Collapse any run of a repeated char to one ("fuuuck" → "fuck"). */
function collapse(s: string): string {
  return s.replace(/(.)\1+/g, '$1');
}

const folded = (words: readonly string[]) => words.map(normalize).filter((w) => w.length > 0);
const SWEAR_WORDS = folded(Object.values(SWEARING).flat());
const SEXUAL_WORDS = folded(Object.values(SEXUAL).flat());
const HATE_EXACT = folded(HATE_WORDS);
const HATE_INSIDE = folded(HATE_STEMS);
const HATE_RUNS = HATE_PHRASES.map((p) => folded(p.split(' ')));

/**
 * Everyday words that fold to a listed one, by the spelling that tells them apart: the Kurdish verb "kir", the Turkish
 * "sık" (often), the English "pic", the French "qu'un", and the Persian کس (someone; الکس is the name Alex).
 */
const EVERYDAY = new Map<string, RegExp>([
  [normalize('kîr'), /^[^îÎ]*$/],
  [normalize('sik'), /[ıI]/],
  [normalize('piç'), /^[^çÇ]*$/],
  [normalize('qûn'), /qu['’]un/i],
  [normalize('كس'), /ک/],
]);
/** The German adjective "dick" (thick) after the words it follows in a sentence. */
const GERMAN_THICK = /(?:^|\s)(?:sehr|zu|nicht|ganz|ziemlich|richtig|ist|bin|bist|sind|war|wird)\s+$/i;

/** Every listed word or stem, as the list folds it. */
const LISTED = new Set([...SWEAR_WORDS, ...SEXUAL_WORDS, ...HATE_EXACT, ...HATE_INSIDE]);
const SERIOUS_OF = new Map<string, 'sexual' | 'hate'>([
  ...SEXUAL_WORDS.map((w) => [w, 'sexual'] as const),
  ...[...HATE_EXACT, ...HATE_INSIDE, ...HATE_RUNS.map((r) => r.join(' '))].map((w) => [w, 'hate'] as const),
]);
/** Listed words no ordinary word contains, so they are also found run together with others ("fuckyou"), for flagging. */
const INSIDE_WORDS = ['fuck', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'orospu', 'sharmuta'];

/** A folded Arabic-script word with "و" (and) and "ال" (the) taken off its front, as those join the word they go with. */
function withoutPrefixes(n: string): string[] {
  if (!/^[\u0621-\u06ff]/.test(n)) return [n];
  const forms = [n];
  for (const prefix of ['وال', 'ال', 'و']) {
    if (n.startsWith(prefix) && n.length - prefix.length >= 2) forms.push(n.slice(prefix.length));
  }
  return forms;
}

/** The listed word a written token is, as the list folds it, or null. */
function listedWord(written: string): string | null {
  const n = normalize(written);
  if (!n) return null;
  for (const form of withoutPrefixes(n)) {
    for (const word of [form, collapse(form)]) if (LISTED.has(word)) return EVERYDAY.get(word)?.test(written) ? null : word;
  }
  for (const stem of HATE_INSIDE) if (n.includes(stem) || collapse(n).includes(stem)) return stem;
  return null;
}

export interface FilterResult {
  masked: string;
  flagged: boolean;
  /** the listed words that matched, as the list folds them: never the writer's own spelling or anything else they wrote */
  hits: string[];
}

/** Mask profanity in `text`; report whether anything was flagged and which words. */
export function filterText(text: string): FilterResult {
  const hits: string[] = [];
  const hit = (word: string) => {
    if (!hits.includes(word)) hits.push(word);
  };
  const masked = text.replace(/\S+/g, (token, at: number) => {
    const word = listedWord(token);
    if (!word || (word === 'dick' && GERMAN_THICK.test(text.slice(0, at)))) return token;
    hit(word);
    return '*'.repeat(Math.max(3, token.length));
  });

  const written = text.split(/\s+/).filter((w) => normalize(w).length > 0);
  const words = written.map(normalize);
  // a slur spread over words, and any listed word spelled out a letter at a time ("k i k e")
  for (const run of HATE_RUNS) {
    for (let i = 0; i + run.length <= words.length; i++) {
      if (run.every((w, j) => words[i + j] === w)) hit(run.join(' '));
    }
  }
  for (let i = 0; i < words.length; ) {
    let j = i;
    while (j < words.length && Array.from(words[j]!).length === 1) j++;
    if (j - i >= 3) {
      const word = listedWord(written.slice(i, j).join(''));
      if (word) hit(word);
    }
    i = Math.max(j, i + 1);
  }

  // looked for within each word: across spaces, "finish it" and "a bit cheaper" would match
  if (hits.length === 0) {
    const found = INSIDE_WORDS.find((inside) => words.some((w) => w.includes(inside) || collapse(w).includes(collapse(inside))));
    if (found) hit(found);
  }
  return { masked, flagged: hits.length > 0, hits };
}

/** The most serious category among matched listed words (`hits`): hate before sexual, and null for plain swearing. */
export function seriousCategory(hits: readonly string[]): 'sexual' | 'hate' | null {
  const found = hits.map((h) => SERIOUS_OF.get(h)).filter((c): c is 'sexual' | 'hate' => c !== undefined);
  if (found.includes('hate')) return 'hate';
  return found.includes('sexual') ? 'sexual' : null;
}
