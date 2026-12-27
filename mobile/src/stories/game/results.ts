import type { StoryGameMode, StoryGameReviewItem, StoryGameStanding, StoryGameView } from '@kurda/shared';

/**
 * How a finished game's standings are laid out: a podium only with four or more players, a duo as both scores and
 * their sum without places, three players in seat order with only your own place said. A solo game has no standings.
 */
type StandingsLayout = 'solo' | 'duo' | 'seats' | 'podium';

export function standingsLayout(mode: StoryGameMode, standings: readonly StoryGameStanding[]): StandingsLayout {
  if (mode === 'solo' || standings.length < 2) return 'solo';
  if (standings.length === 2) return 'duo';
  if (standings.length === 3) return 'seats';
  return 'podium';
}

/** The duo line's numbers: each score as right answers, and the two together out of both totals. */
export function duoTotals(standings: readonly StoryGameStanding[], total: number): { together: number; outOf: number } {
  return { together: standings.reduce((n, s) => n + s.correct, 0), outOf: total * standings.length };
}

/** Seat order, for three players. */
export function bySeat<T extends Pick<StoryGameStanding, 'seat'>>(standings: readonly T[]): T[] {
  return [...standings].sort((a, b) => a.seat - b.seat);
}

/** One person on the results: their standing, or none for somebody who left before the end. */
export interface PlayerRowData {
  seat: number;
  name: string | null;
  avatarUrl: string | null;
  isMe: boolean;
  standing: StoryGameStanding | null;
}

/** Everyone who played: you first in a duo, by seat with three, best first with more; whoever left stands last, still there to report. */
export function rowsOf(view: Pick<StoryGameView, 'players' | 'results'>, layout: StandingsLayout): PlayerRowData[] {
  const standings = view.results?.standings ?? [];
  const ordered = layout === 'seats' ? bySeat(standings) : layout === 'duo' ? [...standings].sort((a, b) => Number(b.isMe) - Number(a.isMe)) : standings;
  const left = bySeat(view.players.filter((p) => !standings.some((s) => s.seat === p.seat)));
  return [...ordered.map((s) => ({ ...s, standing: s })), ...left.map((p) => ({ ...p, standing: null }))];
}

/** The questions as they were asked. */
export function bySlot(review: readonly StoryGameReviewItem[]): StoryGameReviewItem[] {
  return [...review].sort((a, b) => a.index - b.index);
}

/** Going over the questions: the ones you missed first, each group in question order. */
export function reviewOrder(review: readonly StoryGameReviewItem[]): StoryGameReviewItem[] {
  const missed = (r: StoryGameReviewItem) => r.myChoice === null || r.myChoice !== r.correctIndex;
  return [...review].sort((a, b) => Number(missed(b)) - Number(missed(a)) || a.index - b.index);
}
