// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { AppState } from 'react-native';
import type { Player } from './sounds';
import { loadSoundPref, setSounds } from './soundPref';
import { keyFile, keyPlayers, keyVolume, onKeySound, playKey, resetKeySounds, warmTypewriter, type KeyFile } from './typewriterSounds';
import { memoryStore } from '../keyboard/deviceStore';

/* The typewriter's keys: which sound each plays, how loud, on which player, and when they stay silent. */

/** A player that only remembers what it was asked, made for an asset id. */
interface FakePlayer extends Player {
  source: number;
  plays: number;
  seeks: number[];
}

function fakeMaker(): { made: FakePlayer[]; make: (source: number) => Player } {
  const made: FakePlayer[] = [];
  const make = (source: number): Player => {
    const player: FakePlayer = {
      source,
      plays: 0,
      seeks: [],
      volume: 1,
      seekTo(seconds) {
        player.seeks.push(seconds);
        return Promise.resolve();
      },
      play() {
        player.plays += 1;
      },
    };
    made.push(player);
    return player;
  };
  return { made, make };
}

let heard: { file: KeyFile; volume: number }[] = [];
let stop: () => void = () => undefined;
beforeEach(async () => {
  await loadSoundPref(memoryStore());
  await setSounds(true, memoryStore());
  vi.useFakeTimers();
  vi.setSystemTime(10_000);
  resetKeySounds(null);
  heard = [];
  stop = onKeySound((h) => heard.push(h));
});
afterEach(() => {
  stop();
  resetKeySounds();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('which key sounds', () => {
  it('plays a letter on any strike but the one just heard, so no two in a row are alike', () => {
    expect(keyFile('strike', null, () => 0)).toBe('key-1');
    expect(keyFile('strike', 'key-1', () => 0)).toBe('key-2');
    expect(keyFile('strike', 'key-4', () => 0.999)).toBe('key-3');
    for (const previous of ['key-1', 'key-2', 'key-3', 'key-4'] as const) {
      for (const r of [0, 0.3, 0.6, 0.999]) expect(keyFile('strike', previous, () => r)).not.toBe(previous);
    }
  });

  it('has one sound each for the space bar, a deletion and the carriage return', () => {
    expect(keyFile('space', 'key-2')).toBe('space');
    expect(keyFile('back', null)).toBe('back');
    expect(keyFile('return', null)).toBe('return');
  });

  it('plays each a little louder or softer, within a fifth of the loudness asked', () => {
    expect(keyVolume(1, () => 0)).toBeCloseTo(0.8);
    expect(keyVolume(1, () => 1)).toBeCloseTo(1);
    expect(keyVolume(0.5, () => 0.5)).toBeCloseTo(0.45);
    expect(keyVolume(3, () => 1)).toBe(1);
  });
});

describe('the keys’ players', () => {
  it('makes two for each strike, the space bar and a deletion, and one for the return, taken in turn', () => {
    const { made, make } = fakeMaker();
    const next = keyPlayers(make);
    expect(made).toHaveLength(13);
    const first = next('key-1');
    const second = next('key-1');
    expect(second).not.toBe(first);
    expect(next('key-1')).toBe(first);
    expect(next('return')).toBe(next('return'));
  });

  it('are made once, when first asked for, and a key then plays at its volume from the start', () => {
    const { made, make } = fakeMaker();
    resetKeySounds(make);
    expect(made).toHaveLength(0);
    warmTypewriter();
    warmTypewriter();
    expect(made).toHaveLength(13);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    playKey('return');
    const played = made.filter((p) => p.plays > 0);
    expect(played).toHaveLength(1);
    expect(played[0]).toMatchObject({ plays: 1, seeks: [0], volume: 0.9 });
  });

  it('are made by the first key, should no desk have asked', () => {
    const { made, make } = fakeMaker();
    resetKeySounds(make);
    playKey('strike');
    expect(made).toHaveLength(13);
    expect(made.filter((p) => p.plays > 0)).toHaveLength(1);
  });
});

describe('when the keys are heard', () => {
  it('keep up with fast typing but hear a key repeating faster than a hand once, never a return', () => {
    playKey('strike');
    vi.setSystemTime(10_010);
    playKey('strike');
    vi.setSystemTime(10_030);
    playKey('back');
    vi.setSystemTime(10_040);
    playKey('return');
    expect(heard.map((h) => h.file)).toEqual([expect.stringMatching(/^key-/), 'back', 'return']);
  });

  it('are silent with Settings → Sounds off, and heard again once it is back on', async () => {
    await setSounds(false, memoryStore());
    playKey('strike');
    expect(heard).toEqual([]);
    await setSounds(true, memoryStore());
    playKey('strike');
    expect(heard).toHaveLength(1);
  });

  it('are silent while the app is in the background', () => {
    vi.spyOn(AppState, 'currentState', 'get').mockReturnValue('background');
    playKey('space');
    expect(heard).toEqual([]);
  });

  it('make no player at all on the web, and nothing is thrown', () => {
    resetKeySounds();
    expect(() => {
      warmTypewriter();
      playKey('strike');
    }).not.toThrow();
    expect(heard).toHaveLength(1);
  });
});
