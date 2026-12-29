import { describe, expect, it } from 'vitest';
import { PLAY_GAMES, isPlayGame } from '../../play.js';
import { RANKED_GAMES } from '../../ranks.js';
import { invitePath, parseInvite } from '../../game-invites.js';
import {
  MULTI_GAMES,
  PLACEMENT_LAST_XP,
  PLACEMENT_WIN_XP,
  battleEnd,
  gameEnd,
  isMultiGame,
  paidPlacementXp,
  payingPlace,
  placementXp,
  repeatOpponentShare,
} from './games.js';

describe('the multiplayer games', () => {
  it('are play games, ranked games and invite targets, from the one list', () => {
    for (const g of MULTI_GAMES) {
      expect(PLAY_GAMES).toContain(g);
      expect(isPlayGame(g)).toBe(true);
      expect(RANKED_GAMES).toContain(g);
      expect(parseInvite(invitePath({ type: g, id: 'abcdef12' }))).toEqual({ type: g, id: 'abcdef12' });
    }
    expect(isMultiGame('last-letter')).toBe(true);
    expect(isMultiGame('stories')).toBe(false);
  });
});

describe('how a game ended', () => {
  it('is won only alone in first place, and drawn beside somebody else', () => {
    expect(gameEnd(1, [1, 2], true)).toBe('won');
    expect(gameEnd(1, [1, 1, 3], true)).toBe('draw');
    expect(gameEnd(3, [1, 1, 3], true)).toBe('over');
  });

  it('is only over for whoever did nothing, or was not in it', () => {
    expect(gameEnd(1, [1, 1], false)).toBe('over');
    expect(gameEnd(undefined, [1, 2], false)).toBe('over');
  });

  it('knows a battle’s closest guess from its winner', () => {
    const mine = (rank: number, solved: boolean, guessCount = 4) => ({ rank, solved, guessCount });
    expect(battleEnd(mine(1, true), [1, 2])).toBe('won');
    expect(battleEnd(mine(1, false), [1, 2])).toBe('closest');
    expect(battleEnd(mine(1, true), [1, 1])).toBe('draw');
    expect(battleEnd(mine(1, false), [1, 1])).toBe('draw');
    expect(battleEnd(mine(1, false, 0), [1, 1])).toBe('over');
    expect(battleEnd(mine(2, true), [1, 2])).toBe('solved');
    expect(battleEnd(mine(2, false), [1, 2])).toBe('over');
  });
});

describe('placement XP', () => {
  it('pays a draw at the top between winning and losing, by the middle of the places it fills', () => {
    const drawn = placementXp(payingPlace(1, 2), 2);
    expect(drawn).toBe(Math.round((PLACEMENT_WIN_XP + PLACEMENT_LAST_XP) / 2));
    expect(placementXp(payingPlace(1, 2), 5)).toBeGreaterThan(placementXp(3, 5));
    expect(placementXp(payingPlace(1, 1), 5)).toBe(PLACEMENT_WIN_XP);
    expect(payingPlace(3, 2)).toBe(3);
  });


  it('pays first the most and last the least, in even steps', () => {
    expect(placementXp(1, 2)).toBe(PLACEMENT_WIN_XP);
    expect(placementXp(2, 2)).toBe(PLACEMENT_LAST_XP);
    expect(placementXp(2, 3)).toBe(Math.round((PLACEMENT_WIN_XP + PLACEMENT_LAST_XP) / 2));
    expect(placementXp(9, 3)).toBe(PLACEMENT_LAST_XP);
  });

  it('pays nothing for a game with nobody to place against', () => {
    expect(placementXp(1, 1)).toBe(0);
  });

  it('pays less for the same opponents again the same day, then nothing', () => {
    expect([0, 1, 2, 3, 4, 9].map(repeatOpponentShare)).toEqual([1, 1, 0.5, 0.25, 0, 0]);
    expect(paidPlacementXp(1, 2, 0)).toBe(PLACEMENT_WIN_XP);
    expect(paidPlacementXp(1, 2, 2)).toBe(PLACEMENT_WIN_XP / 2);
    expect(paidPlacementXp(1, 2, 4)).toBe(0);
  });
});
