/** The words for each road choice, the website's own (web/src/road/words.ts), as phone catalogue keys. */
import type { GoalOption, RoadFor, RoadLevel } from '@kurda/shared';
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

export const LEVEL_WORDS: Record<RoadLevel, { label: TranslationKey; note: TranslationKey }> = {
  new: { label: 'road.level.new', note: 'road.level.newNote' },
  some: { label: 'road.level.some', note: 'road.level.someNote' },
  talk: { label: 'road.level.talk', note: 'road.level.talkNote' },
};

/** The daily goal in lessons a day, the way a learner thinks of it, rather than in XP. */
export const GOAL_WORDS: Record<GoalOption, { label: TranslationKey; note: TranslationKey }> = {
  10: { label: 'road.goal.one', note: 'road.goal.oneNote' },
  20: { label: 'road.goal.two', note: 'road.goal.twoNote' },
  30: { label: 'road.goal.three', note: 'road.goal.threeNote' },
  50: { label: 'road.goal.five', note: 'road.goal.fiveNote' },
};
