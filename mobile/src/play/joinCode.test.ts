import { describe, expect, it } from 'vitest';
import { formatJoinCode, PLAY_GAMES } from '@kurda/shared';
import { contrastRatio } from '../a11y/contrast';
import { DARK, LIGHT } from '../theme/palette';
import { codePath, codeTone, joinCodeError, shareMessage, spelledCode } from './joinCode';

// Keys with their parameters, so a test reads what a person would be told.
const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key} ${JSON.stringify(vars)}` : key);

describe('the words round a code', () => {
  it('spells a code out for a screen reader', () => {
    expect(spelledCode('ABC234')).toBe('A B C 2 3 4');
  });

  it('says where a friend types it, with the arrow pointing the way the language reads', () => {
    expect(codePath(t, false)).toBe('learn.view.games → stories.join.open');
    expect(codePath(t, true)).toBe('learn.view.games ← stories.join.open');
  });

  it('shares the code as it is read out, with where to type it and no link', () => {
    const game = shareMessage({ game: 'Pêşbaziya Peyvan', code: 'ABC234' }, t, false, formatJoinCode);
    expect(game).toBe('play.code.shareText {"code":"ABC 234","path":"learn.view.games → stories.join.open","game":"Pêşbaziya Peyvan"}');
    const story = shareMessage({ game: 'Stories', code: 'ABC234', storyTitle: 'Nanê Germ' }, t, false, formatJoinCode);
    expect(story).toContain('play.code.shareStory');
    expect(story).toContain('"title":"Nanê Germ"');
    expect(`${game}${story}`).not.toMatch(/https?:|\/app\/games/);
  });
});

describe('joinCodeError', () => {
  const error = (over: Record<string, unknown>) => ({ kind: 'client' as const, message: '', status: 400, ...over });

  it('says what each refusal means, and what to do next', () => {
    expect(joinCodeError(error({ status: 404, code: 'GAME_NOT_FOUND' }), t as never)).toBe('play.join.notFound');
    expect(joinCodeError(error({ status: 409, code: 'GAME_FULL' }), t as never)).toBe('stories.join.full');
    expect(joinCodeError(error({ status: 409, code: 'GAME_STARTED' }), t as never)).toBe('stories.join.started');
    // A word battle and a rhyme match say the same in their own codes.
    expect(joinCodeError(error({ status: 409, code: 'BATTLE_FULL' }), t as never)).toBe('stories.join.full');
    expect(joinCodeError(error({ status: 409, code: 'MATCH_FULL' }), t as never)).toBe('stories.join.full');
    expect(joinCodeError(error({ status: 409, code: 'NOT_OPEN' }), t as never)).toBe('stories.join.started');
    expect(joinCodeError(error({ kind: 'rate_limited', status: 429, retryAfterSec: 41 }), t as never)).toBe('play.join.tooMany');
  });

  it('leaves anything else to the app’s usual words', () => {
    expect(joinCodeError(error({ kind: 'network', status: 0 }), t as never)).toBe('error.offline');
    expect(joinCodeError(error({ kind: 'server', status: 500 }), t as never)).toBe('error.server');
  });
});

describe('codeTone', () => {
  it('draws every game’s code in the ink, never a colour, with letters that read on it in both themes', () => {
    for (const palette of [LIGHT, DARK]) {
      for (const game of PLAY_GAMES) {
        const tone = codeTone(palette, game);
        expect(tone.face).toBe(palette.primary);
        expect(contrastRatio(tone.ink, tone.face), `${palette.scheme} ${game}`).toBeGreaterThanOrEqual(4.5);
        expect(tone.lip).not.toBe(tone.face);
        expect(tone.face).not.toBe(palette.accent);
      }
    }
  });

});
