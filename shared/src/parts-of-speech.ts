/**
 * Parts of speech as the app and the dictionary's pages name them. Word lists and the dictionary label them in short or long English forms
 * ("adj", "adjective"); this reads either, so each app can show the name in the reader's language.
 */

export const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'preposition',
  'conjunction',
  'numeral',
  'phrase',
  'particle',
  'interjection',
  'question',
  'determiner',
  'copula',
] as const;

export type PartOfSpeech = (typeof PARTS_OF_SPEECH)[number];

const SHORT: Readonly<Record<string, PartOfSpeech>> = {
  n: 'noun',
  v: 'verb',
  adj: 'adjective',
  adv: 'adverb',
  pron: 'pronoun',
  prep: 'preposition',
  conj: 'conjunction',
  num: 'numeral',
  interj: 'interjection',
  intj: 'interjection',
  det: 'determiner',
  cop: 'copula',
};

/** The part of speech a label names, or null when it names none the apps know, which is then shown as written. */
export function partOfSpeech(label: string | null | undefined): PartOfSpeech | null {
  const key = (label ?? '').trim().toLowerCase().replace(/\.$/, '');
  return (PARTS_OF_SPEECH as readonly string[]).includes(key) ? (key as PartOfSpeech) : (SHORT[key] ?? null);
}

/** Whether a label says only that the source did not know the part of speech, which is better left unsaid. */
export const unknownPartOfSpeech = (label: string | null | undefined): boolean => (label ?? '').trim().toLowerCase() === 'other';
