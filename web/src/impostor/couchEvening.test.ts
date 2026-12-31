import { afterEach, describe, expect, it, vi } from 'vitest';
import { COUCH_DEFAULTS, couchStart, couchToVote, type CouchCard, type CouchState } from '@kurda/shared';
import { freshSeed, keep, readKept, showsOutcome } from './couchEvening';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

// stand-in Kurdish for the fixture, never shown to a learner
const card: CouchCard = {
  word: 'pisîk',
  meanings: { en: 'cat' },
  hint: { ku: 'heywan', meanings: { en: 'animal' } },
  decoys: ['hesp', 'mişk', 'ker'],
  twin: null,
};
const names = ['Ada', 'Bo', 'Cem', 'Dîl'];

describe('what the phone keeps', () => {
  it('reads back the names and settings it kept, and nothing from a slot holding something else', () => {
    expect(readKept()).toBeNull();
    keep({ names, settings: { ...COUCH_DEFAULTS, rounds: 3 } });
    expect(readKept()).toEqual({ names, settings: { ...COUCH_DEFAULTS, rounds: 3 } });
    localStorage.setItem('hevalo.couch', '{not json');
    expect(readKept()).toBeNull();
  });

  it('goes on when the phone will not keep anything', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(() => keep({ names, settings: COUCH_DEFAULTS })).not.toThrow();
  });
});

describe('a round’s draws and its taps', () => {
  it('seeds each round afresh from the browser’s random numbers', () => {
    const seed = freshSeed();
    expect(seed).toMatch(/^[0-9a-f]{32}$/);
    expect(freshSeed()).not.toBe(seed);
  });

  it('holds back a tap that moves the round on, but not one that goes to the vote', () => {
    const clues: CouchState = { ...couchStart('kmr', names, COUCH_DEFAULTS, card, 'seed'), phase: 'clues' };
    expect(showsOutcome(clues, couchToVote(clues))).toBe(false);
    expect(showsOutcome(clues, { ...clues, phase: 'reveal' })).toBe(true);
    expect(showsOutcome(clues, { ...clues, turn: clues.turn + 1 })).toBe(false);
  });
});
