/**
 * Looking for posts by their words. The server compares the words without accents or marks (`search_key`, migration
 * `search-in-posts`); what counts as a word, and when enough is typed to look, is the same for the phone and the server.
 */

/** The longest search that is sent. */
export const POST_SEARCH_MAX = 80;
/** More words than this narrow a search no further than people mean. */
const WORDS_MAX = 6;

const letters = (word: string): number => [...word.replace(/[^\p{L}\p{N}]/gu, '')].length;

/** The words of a search, each once, in the order typed. Every one has to be in a post. */
export function postSearchWords(query: string): string[] {
  const words = query.slice(0, POST_SEARCH_MAX).split(/[^\p{L}\p{N}\p{M}'’‘ʼ\u200C\u0640]+/u);
  return [...new Set(words.filter((word) => letters(word) > 0))].slice(0, WORDS_MAX);
}

/** Whether a search has a word of two letters or more; a single letter stands in nearly every post. */
export function findsPosts(query: string): boolean {
  return postSearchWords(query).some((word) => letters(word) >= 2);
}

/** A word this short is looked for as a whole word, a longer one anywhere in a word. */
export function isShortWord(word: string): boolean {
  return letters(word) < 3;
}

/** Lowercase, without accents or marks, in letters both sides of a comparison are brought to. */
const plain = (text: string): string =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\p{M}\u200B-\u200F\u0640'’‘ʼ]/gu, '')
    .replace(/ı/g, 'i')
    .replace(/[يىێ]/g, 'ی')
    .replace(/[كڪ]/g, 'ک')
    .replace(/[ەةھ]/g, 'ه')
    .replace(/ۆ/g, 'و')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** What somebody types who may want to hurt themselves, in the languages of the app. A part of a word is enough. */
const CARE = [
  'suicid', 'kill myself', 'end my life', 'want to die', 'self harm', 'selfharm', 'cut myself', 'hurt myself',
  'xwekuştin', 'xwe bikujim', 'xwe kuştin', 'dixwazim bimirim', 'intihar',
  'خۆکوشتن', 'خۆم بکوژم', 'خۆم دەکوژم', 'دەمەوێت بمرم',
  'zelfmoord', 'zelfdoding', 'mezelf doden', 'wil dood', 'mezelf snijden', 'mezelf pijn',
  'selbstmord', 'suizid', 'mich umbringen', 'will sterben', 'mir das leben nehmen',
  'suicidio', 'matarme', 'quiero morir', 'autolesi', 'quitarme la vida', 'cortarme',
  'me tuer', 'me suicider', 'veux mourir', 'automutil', 'me faire du mal',
  'självmord', 'ta mitt liv', 'vill dö', 'skada mig själv', 'självskad', 'skära mig',
  'kendimi öldür', 'ölmek istiyorum', 'canıma kıy', 'kendime zarar',
  'انتحار', 'اقتل نفسي', 'أقتل نفسي', 'اريد ان اموت', 'أريد أن أموت', 'ايذاء النفس', 'إيذاء النفس',
  'خودکشی', 'خودم را بکشم', 'می‌خواهم بمیرم', 'خودزنی',
].map((said) => ` ${plain(said)}`);

/** Whether a search sounds like somebody who may want to hurt themselves: they are shown where help is, not posts. */
export function needsCare(query: string): boolean {
  const said = ` ${plain(query)}`;
  return CARE.some((one) => said.includes(one));
}
