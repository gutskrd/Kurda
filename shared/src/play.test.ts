import { describe, expect, it } from 'vitest';
import { LEARN_GAMES } from './games/registry.js';
import { MULTI_GAMES } from './games/multi/games.js';
import { PLAY_GAMES, playersWrite } from './play.js';

describe('playersWrite', () => {
  it('agrees with every multiplayer game’s own free-text flag', () => {
    for (const game of MULTI_GAMES) expect(playersWrite(game)).toBe(LEARN_GAMES.find((g) => g.id === game)?.freeText === true);
  });

  it('counts a story’s lines as writing, and the word races as chat-free', () => {
    expect(playersWrite('stories')).toBe(true);
    expect(playersWrite('wordle-battle')).toBe(false);
    expect(playersWrite('rhyme-match')).toBe(false);
    expect(PLAY_GAMES.filter(playersWrite)).toEqual(['stories', 'impostor']);
  });
});
