/** A part of speech in the reader's language, wherever a word shows one (dictionary, search, stories, word of the day). */
import { partOfSpeech, unknownPartOfSpeech, type PartOfSpeech } from '@kurda/shared';
import type { MessageKey } from '../i18n/en';
import type { Translate } from '../i18n/I18nProvider';

const NAME: Readonly<Record<PartOfSpeech, MessageKey>> = {
  noun: 'dictionary.pos.noun',
  verb: 'dictionary.pos.verb',
  adjective: 'dictionary.pos.adjective',
  adverb: 'dictionary.pos.adverb',
  pronoun: 'dictionary.pos.pronoun',
  preposition: 'dictionary.pos.preposition',
  conjunction: 'dictionary.pos.conjunction',
  numeral: 'dictionary.pos.numeral',
  phrase: 'dictionary.pos.phrase',
  particle: 'dictionary.pos.particle',
  interjection: 'dictionary.pos.interjection',
  question: 'dictionary.pos.question',
  determiner: 'dictionary.pos.determiner',
  copula: 'dictionary.pos.copula',
};

/** The label's name in the reader's language; an unknown label stays as written, and "other" says nothing. */
export function posName(t: Translate, label: string | null | undefined): string {
  if (!label || unknownPartOfSpeech(label)) return '';
  const pos = partOfSpeech(label);
  return pos ? t(NAME[pos]) : label;
}

/** The name followed by a separator, ready to lead a definition line, or nothing when there is no name. */
export function posLead(t: Translate, label: string | null | undefined): string {
  const name = posName(t, label);
  return name ? `${name} · ` : '';
}
