import { describe, expect, it } from 'vitest';
import { mayOpenCodeGame, openHint } from './open-games';

describe('open code games', () => {
  it('lets any account open a game with no chat, and only someone the server lets host one whose players write', () => {
    const person = { kind: 'person' as const };
    for (const game of ['wordle-battle', 'rhyme-match', 'last-letter', 'who-am-i', 'quiz'] as const) {
      expect(mayOpenCodeGame(person, game, false), game).toBe(true);
      expect(mayOpenCodeGame({ ...person, guest: true }, game, true), game).toBe(false);
      expect(mayOpenCodeGame({ kind: 'child' }, game, true), game).toBe(false);
    }
    expect(mayOpenCodeGame(person, 'impostor', false)).toBe(false);
    expect(mayOpenCodeGame(person, 'impostor', true)).toBe(true);
  });

  it('says anyone can join a game with no chat, and names the host’s age band for one whose players write', () => {
    expect(openHint('quiz', { minor: true })).toBe('stories.access.openHintAll');
    expect(openHint('impostor', { minor: false })).toBe('stories.access.openHint');
    expect(openHint('impostor', { minor: true })).toBe('stories.access.openHintTeen');
  });
});
