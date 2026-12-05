import { describe, expect, it } from 'vitest';
import { MULTI_GAMES } from './games/multi/games.js';
import { DAILY_PLAY_GAMES, dailyPlayOf, readDailyPlayDetails } from './daily-play.js';
import { PLAY_GAMES } from './play.js';

describe('the daily free play', () => {
  it('counts every friends’ game against its own game on the Games page, and a story’s questions against none', () => {
    expect(dailyPlayOf('wordle-battle')).toBe('peyvok');
    expect(dailyPlayOf('rhyme-match')).toBe('rhyme');
    expect(dailyPlayOf('stories')).toBeNull();
    for (const game of MULTI_GAMES) expect(dailyPlayOf(game)).toBe(game);
    for (const game of PLAY_GAMES) {
      const counted = dailyPlayOf(game);
      if (counted) expect(DAILY_PLAY_GAMES).toContain(counted);
    }
  });

  it('reads a refusal’s details only when they are whole', () => {
    expect(readDailyPlayDetails({ game: 'race', retryAfterSec: 3600.4 })).toEqual({ game: 'race', retryAfterSec: 3600 });
    expect(readDailyPlayDetails({ game: 'chess', retryAfterSec: 10 })).toBeNull();
    expect(readDailyPlayDetails({ game: 'race' })).toBeNull();
    expect(readDailyPlayDetails(null)).toBeNull();
  });
});
