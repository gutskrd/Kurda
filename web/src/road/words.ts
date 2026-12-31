/**
 * The words each part of a learner's road is said in: which Kurdish, who it is for, how much they know, the lessons a
 * day and when in the day.
 */
import type { GoalOption, RoadDialect, RoadFor, RoadLevel, RoadWhen } from '@kurda/shared';
import type { MessageKey } from '../i18n/en';

export const FOR_WORDS: Record<RoadFor, MessageKey> = {
  family: 'road.for.family',
  partner: 'road.for.partner',
  children: 'road.for.children',
  self: 'road.for.self',
  curious: 'road.for.curious',
};

/** The front page's own answers to "who are you learning for?", so the question reads the same in both places. */
export const FOR_CHOICES: Record<RoadFor, { label: MessageKey; reply: MessageKey }> = {
  family: { label: 'landing.who.family', reply: 'landing.who.reply.family' },
  partner: { label: 'landing.who.partner', reply: 'landing.who.reply.partner' },
  children: { label: 'landing.who.children', reply: 'landing.who.reply.children' },
  self: { label: 'landing.who.self', reply: 'landing.who.reply.self' },
  curious: { label: 'landing.who.curious', reply: 'landing.who.reply.curious' },
};

/**
 * Which Kurdish, each with Hevalo's answer. Kurmancî and Soranî are shown by a greeting in their own script rather than a
 * description, since that is how most people recognise the Kurdish they heard at home.
 */
export const DIALECT_WORDS: Record<RoadDialect, { label: MessageKey; note: MessageKey | null; reply: MessageKey }> = {
  kmr: { label: 'road.dialect.kmr', note: null, reply: 'road.dialect.kmrReply' },
  ckb: { label: 'road.dialect.ckb', note: null, reply: 'road.dialect.ckbReply' },
  unsure: { label: 'road.dialect.unsure', note: 'road.dialect.unsureNote', reply: 'road.dialect.unsureReply' },
};

/** A greeting in each variety, the same whatever the interface language. */
export const DIALECT_SAMPLES: Record<'kmr' | 'ckb', { text: string; lang: string }> = {
  kmr: { text: 'Silav! Tu çawa yî?', lang: 'ku' },
  ckb: { text: 'سڵاو! چۆنی؟', lang: 'ckb' },
};

export const LEVEL_WORDS: Record<RoadLevel, { label: MessageKey; note: MessageKey }> = {
  new: { label: 'road.level.new', note: 'road.level.newNote' },
  some: { label: 'road.level.some', note: 'road.level.someNote' },
  talk: { label: 'road.level.talk', note: 'road.level.talkNote' },
};

/** Hevalo's answer to where the learner starts: what their road does with it. */
export const LEVEL_REPLIES: Record<RoadLevel, MessageKey> = {
  new: 'start.level.newReply',
  some: 'start.level.someReply',
  talk: 'start.level.jump',
};

/** A goal said as lessons a day, each its own sentence so no language has to build a plural. */
export const GOAL_WORDS: Record<GoalOption, { label: MessageKey; note: MessageKey }> = {
  10: { label: 'road.goal.one', note: 'road.goal.oneNote' },
  20: { label: 'road.goal.two', note: 'road.goal.twoNote' },
  30: { label: 'road.goal.three', note: 'road.goal.threeNote' },
  50: { label: 'road.goal.five', note: 'road.goal.fiveNote' },
};

/** Each time of day as a moment the learner already has, since a plan tied to a routine is the one that sticks. */
export const WHEN_WORDS: Record<RoadWhen, MessageKey> = {
  breakfast: 'road.when.breakfast',
  afternoon: 'road.when.afternoon',
  dinner: 'road.when.dinner',
  bed: 'road.when.bed',
};
