/** The words for each road choice, the website's own (web/src/road/words.ts), as phone catalogue keys. */
import type { GoalOption, RoadDialect, RoadFor, RoadLevel, RoadWhen } from '@kurda/shared';
import type { TranslationKey } from '../i18n/translations';

/** Who the road is for, as its card says it: "For my family". */
export const FOR_WORDS: Record<RoadFor, TranslationKey> = {
  family: 'road.for.family',
  partner: 'road.for.partner',
  children: 'road.for.children',
  self: 'road.for.self',
  curious: 'road.for.curious',
};

/** The same choice as it is asked ("My family"), and what Hevalo answers once it is made. */
export const FOR_CHOICES: Record<RoadFor, { label: TranslationKey; reply: TranslationKey }> = {
  family: { label: 'landing.who.family', reply: 'landing.who.reply.family' },
  partner: { label: 'landing.who.partner', reply: 'landing.who.reply.partner' },
  children: { label: 'landing.who.children', reply: 'landing.who.reply.children' },
  self: { label: 'landing.who.self', reply: 'landing.who.reply.self' },
  curious: { label: 'landing.who.curious', reply: 'landing.who.reply.curious' },
};

/** Which Kurdish the road is in, how it is asked, and what Hevalo answers once it is chosen. */
export const DIALECT_WORDS: Record<RoadDialect, { label: TranslationKey; note: TranslationKey | null; reply: TranslationKey }> = {
  kmr: { label: 'road.dialect.kmr', note: null, reply: 'road.dialect.kmrReply' },
  ckb: { label: 'road.dialect.ckb', note: null, reply: 'road.dialect.ckbReply' },
  unsure: { label: 'road.dialect.unsure', note: 'road.dialect.unsureNote', reply: 'road.dialect.unsureReply' },
};

/** A greeting in each variety, the same whatever the interface language. */
export const DIALECT_SAMPLES: Record<'kmr' | 'ckb', string> = {
  kmr: 'Silav! Tu çawa yî?',
  ckb: 'سڵاو! چۆنی؟',
};

/** The note under a Kurdish choice: a greeting in it, or the help for someone not sure. */
export function dialectNote(dialect: RoadDialect, t: (key: TranslationKey) => string): string | undefined {
  if (dialect !== 'unsure') return DIALECT_SAMPLES[dialect];
  const note = DIALECT_WORDS[dialect].note;
  return note ? t(note) : undefined;
}

export const LEVEL_WORDS: Record<RoadLevel, { label: TranslationKey; note: TranslationKey }> = {
  new: { label: 'road.level.new', note: 'road.level.newNote' },
  some: { label: 'road.level.some', note: 'road.level.someNote' },
  talk: { label: 'road.level.talk', note: 'road.level.talkNote' },
};

/** Hevalo's answer to where the learner starts: what their road does with it. */
export const LEVEL_REPLIES: Record<RoadLevel, TranslationKey> = {
  new: 'start.level.newReply',
  some: 'start.level.someReply',
  talk: 'start.level.jump',
};

/** The daily goal in lessons a day, the way a learner thinks of it, rather than in XP. */
export const GOAL_WORDS: Record<GoalOption, { label: TranslationKey; note: TranslationKey }> = {
  10: { label: 'road.goal.one', note: 'road.goal.oneNote' },
  20: { label: 'road.goal.two', note: 'road.goal.twoNote' },
  30: { label: 'road.goal.three', note: 'road.goal.threeNote' },
  50: { label: 'road.goal.five', note: 'road.goal.fiveNote' },
};

/** Each time of day as a moment the learner already has, since a plan tied to a routine is the one that sticks. */
export const WHEN_WORDS: Record<RoadWhen, TranslationKey> = {
  breakfast: 'road.when.breakfast',
  afternoon: 'road.when.afternoon',
  dinner: 'road.when.dinner',
  bed: 'road.when.bed',
};
