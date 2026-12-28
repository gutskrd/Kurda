import { explained, glossTokens, isWord } from './asks';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import type { TranslationKey } from '../i18n/translations';
import type { Exercise } from './types';

/**
 * The tip a kind of question gets the first time it comes, said by Hevalo over the dimmed page with the part it is about
 * left lit (LessonTip.tsx): which part, which words, and which tips this phone has already given.
 */

/** A part of a question a tip can light up, marked by its component with `TipSpot`. */
export type SpotName = 'line' | 'answers' | 'bank' | 'field' | 'take' | 'talk' | 'translate';

export interface LessonTip {
  /** Told once. */
  id: string;
  spot: SpotName;
  words: TranslationKey;
}

const TIPS = {
  picture: { spot: 'answers', words: 'lessonTip.picture' },
  meaning: { spot: 'answers', words: 'lessonTip.meaning' },
  'choose-kurdish': { spot: 'answers', words: 'lessonTip.chooseKurdish' },
  reply: { spot: 'answers', words: 'lessonTip.reply' },
  missing: { spot: 'answers', words: 'lessonTip.missing' },
  pairs: { spot: 'answers', words: 'lessonTip.pairs' },
  order: { spot: 'bank', words: 'lessonTip.order' },
  write: { spot: 'field', words: 'lessonTip.write' },
  // The words of a line open: a Kurdish one's to their meanings, the learner's own to their Kurdish.
  words: { spot: 'line', words: 'lessonTip.words' },
  peek: { spot: 'line', words: 'lessonTip.peek' },
  hear: { spot: 'line', words: 'lessonTip.hear' },
  repeat: { spot: 'take', words: 'lessonTip.repeat' },
  talk: { spot: 'talk', words: 'lessonTip.talk' },
  translate: { spot: 'translate', words: 'lessonTip.translate' },
} as const satisfies Record<string, Omit<LessonTip, 'id'>>;

type Kind = keyof typeof TIPS;

/** Every tip an item could give, the one that helps most first. `tiles`: answered from word tiles where it has any. */
function kindsOf(exercise: Exercise, tiles: boolean): Kind[] {
  const built: Kind = tiles && exercise.bank && exercise.bank.length > 0 ? 'order' : 'write';
  const opens = glossTokens(exercise.prompt ?? '', exercise.promptTokens, exercise.newWords).some((token) => isWord(token.text) && explained(token));
  switch (exercise.type) {
    case 'multiple_choice':
      if (exercise.ask === 'meaning') return opens ? ['words'] : ['meaning'];
      if (exercise.ask === 'choose-kurdish') return opens ? ['peek', 'choose-kurdish'] : ['choose-kurdish'];
      return exercise.ask === 'picture' || exercise.ask === 'reply' || exercise.ask === 'missing' ? [exercise.ask] : [];
    case 'translate':
    case 'writing':
      if (exercise.ask === 'missing') return ['write'];
      return exercise.ask === 'to-kurdish' && opens ? [built, 'peek'] : [built];
    case 'listening':
      return ['hear', built];
    case 'speaking':
      return ['repeat'];
    case 'match_pairs':
      return ['pairs'];
    case 'conversation':
      return ['talk', 'translate'];
    default:
      return [];
  }
}

/** The tips an item could give that this phone has not given yet, the one that helps most first. */
export function tipsFor(exercise: Exercise, tiles: boolean, told: ReadonlySet<string>): LessonTip[] {
  return kindsOf(exercise, tiles)
    .filter((kind) => !told.has(kind))
    .map((kind) => ({ id: kind, ...TIPS[kind] }));
}

const KEY = 'hevalo:lesson:tips';

/** The tips this phone has given. */
export async function toldTips(store: DeviceStore = deviceStore): Promise<Set<string>> {
  return new Set((await store.get(KEY))?.split(' ').filter(Boolean));
}

export function keepToldTips(told: ReadonlySet<string>, store: DeviceStore = deviceStore): void {
  void store.set(KEY, [...told].join(' '));
}
