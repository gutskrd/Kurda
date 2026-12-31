import { describe, expect, it } from 'vitest';
import { PLAY_GAMES } from '@kurda/shared';
import { mayOpenCodeGames, openCodeHint } from './open-games';

const adult = { knownAdult: true, minor: false, guest: false, kind: 'person' as const };
const teen = { knownAdult: false, minor: true, guest: false, kind: 'person' as const };
const unknown = { knownAdult: false, minor: false, guest: false, kind: 'person' as const };
const guest = { knownAdult: false, minor: false, guest: true, kind: 'person' as const };

describe('open code games', () => {
  it('lets any account open a game with no chat, and only a known adult or teen open one whose players write', () => {
    for (const game of ['wordle-battle', 'rhyme-match', 'last-letter', 'who-am-i', 'quiz'] as const) {
      for (const who of [adult, teen, unknown]) expect(mayOpenCodeGames(who, game), game).toBe(true);
      expect(mayOpenCodeGames(guest, game), game).toBe(false);
      expect(mayOpenCodeGames(null, game), game).toBe(false);
    }
    for (const game of ['stories', 'impostor'] as const) {
      expect(mayOpenCodeGames(adult, game), game).toBe(true);
      expect(mayOpenCodeGames(teen, game), game).toBe(true);
      expect(mayOpenCodeGames(unknown, game), game).toBe(false);
    }
  });

  it('tells the host who can join: anyone for a game with no chat, else adults or other teens', () => {
    expect(PLAY_GAMES.filter((g) => openCodeHint(g, adult) === 'play.code.hintOpenAll')).toEqual(
      PLAY_GAMES.filter((g) => g !== 'stories' && g !== 'impostor'),
    );
    expect(openCodeHint('impostor', adult)).toBe('play.code.hintOpen');
    expect(openCodeHint('stories', teen)).toBe('play.code.hintOpenTeen');
  });
});
