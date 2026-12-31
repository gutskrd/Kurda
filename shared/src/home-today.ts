/**
 * Home's day on the website and the phone: the greeting for the learner's hour, the one next step offered from what the
 * day holds, and how the slim row over the wall looks. Pure, so both apps say the same thing and it is tested once.
 */

/** The part of the day the greeting is for. */
export type HomeGreeting = 'morning' | 'afternoon' | 'evening';

/** The greeting at an hour of the learner's own clock (0–23): morning from five, afternoon from noon, evening from six. */
export function homeGreetingAt(hour: number): HomeGreeting {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

/** What the day holds, as far as the card's next step goes. */
export interface HomeDay {
  /** Chests ready to open, today's and earlier days'. */
  chests: number;
  /** Today's Zêr can be claimed now. */
  zer: boolean;
  /** A lesson or practice was finished today. */
  learnedToday: boolean;
  /** Days in a row so far. */
  streak: number;
  /** Today's quests not yet done. */
  questsLeft: number;
}

/**
 * The card's one next step: the day's lesson while it is not done (to keep a streak, or to start one), then a reward
 * waiting (a chest, then today's Zêr), then the quests still open, and with nothing left, that the day is done. Learning
 * leads so that rewards follow it rather than stand in for it.
 */
export type HomeStep =
  | { kind: 'chest' }
  | { kind: 'zer' }
  | { kind: 'lesson'; keep: boolean }
  | { kind: 'quests'; left: number }
  | { kind: 'done' };

export function homeStep(day: HomeDay): HomeStep {
  if (!day.learnedToday) return { kind: 'lesson', keep: day.streak > 0 };
  if (day.chests > 0) return { kind: 'chest' };
  if (day.zer) return { kind: 'zer' };
  if (day.questsLeft > 0) return { kind: 'quests', left: day.questsLeft };
  return { kind: 'done' };
}

/** The hours before the learner's midnight in which an adult's unlearned day shows its streak in amber. */
export const HOME_LATE_HOURS = 6;
/** The shortest streak worth that amber: a day or two is not yet a habit to look after. */
export const HOME_LATE_STREAK = 3;

/** What the row over the wall needs beyond the next step. */
export interface HomeRowDay extends HomeDay {
  /** Days with a finished lesson or practice, ever; zero for someone who has not finished one yet. */
  daysLearned: number;
  /** Not known to be an adult: shown the week's learned days, never a day count to keep or an hour running out. */
  young: boolean;
  /** The learner's hour, 0–23. */
  hour: number;
}

/**
 * How the row looks. `first` has no numbers yet, only the way in; `todo` waits for today's lesson; `late` is an adult's
 * streak of a few days with the evening running out, tinted and never counted down; `learned` has today's lesson done
 * with something still to do; `done` has nothing left, so the row folds into a lit fire by the page's title.
 */
export type HomeRowMood = 'first' | 'todo' | 'late' | 'learned' | 'done';

export interface HomeRow {
  mood: HomeRowMood;
  step: HomeStep;
  /** Whether the row offers its step as a button: a reward waiting, or the lesson not yet done today. */
  action: boolean;
}

export function homeRow(day: HomeRowDay): HomeRow {
  const step = homeStep(day);
  if (step.kind === 'done') return { mood: 'done', step, action: false };
  if (day.learnedToday) return { mood: 'learned', step, action: step.kind === 'chest' || step.kind === 'zer' };
  if (day.daysLearned === 0) return { mood: 'first', step, action: true };
  const late = !day.young && day.streak >= HOME_LATE_STREAK && day.hour >= 24 - HOME_LATE_HOURS;
  return { mood: late ? 'late' : 'todo', step, action: true };
}

/** One quest's arc on the ring: where it starts, clockwise from twelve o'clock in degrees, and its drawn length. */
export interface QuestArc {
  turn: number;
  length: number;
}

/** Today's quests as one ring cut into an arc each, as the row draws them: the circle, and each arc on it. */
export interface QuestRing {
  size: number;
  stroke: number;
  r: number;
  /** The circle's length, the period every arc's dashes are laid out against. */
  around: number;
  arcs: QuestArc[];
}

/** The room between two arcs, beyond the round ends both draw past their length. */
const ARC_GAP = 2.5;

/**
 * The quest ring at `size` with a `stroke`-wide line: one arc per quest, in the order they are listed, with round ends
 * and an even gap between neighbours; a single quest is the whole circle. Each arc is drawn as a dash starting at its
 * turn, so its filled share is the same dash shortened, which both apps animate.
 */
export function questRing(count: number, size: number, stroke: number): QuestRing {
  const n = Math.max(1, Math.floor(count));
  const r = (size - stroke) / 2;
  const around = 2 * Math.PI * r;
  if (n === 1) return { size, stroke, r, around, arcs: [{ turn: 0, length: around }] };
  // The round ends reach half the line's width past each end, so the gap is cut that much wider.
  const cut = ARC_GAP + stroke;
  const slot = around / n;
  const lead = ((cut / 2) / around) * 360;
  return { size, stroke, r, around, arcs: Array.from({ length: n }, (_, i) => ({ turn: (i * 360) / n + lead, length: slot - cut })) };
}
