/** The words each part of a learner's road is said in: who it is for, how much they know and the lessons a day. */
import type { GoalOption, RoadFor, RoadLevel } from '@kurda/shared';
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

export const LEVEL_WORDS: Record<RoadLevel, { label: MessageKey; note: MessageKey }> = {
  new: { label: 'road.level.new', note: 'road.level.newNote' },
  some: { label: 'road.level.some', note: 'road.level.someNote' },
  talk: { label: 'road.level.talk', note: 'road.level.talkNote' },
};

/** A goal said as lessons a day, each its own sentence so no language has to build a plural. */
export const GOAL_WORDS: Record<GoalOption, { label: MessageKey; note: MessageKey }> = {
  10: { label: 'road.goal.one', note: 'road.goal.oneNote' },
  20: { label: 'road.goal.two', note: 'road.goal.twoNote' },
  30: { label: 'road.goal.three', note: 'road.goal.threeNote' },
  50: { label: 'road.goal.five', note: 'road.goal.fiveNote' },
};
