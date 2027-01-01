// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { messageSoundsOn, setMessageSounds, setSounds } from './soundPref';
import { onSound, playSound, resetSounds, soundFile, warmSounds, type Player, type SoundEvent } from './sounds';

afterEach(async () => {
  await setSounds(true);
  await setMessageSounds(true);
  resetSounds();
});

/** What a run of `play` calls is heard as, after the switches and the pacing. */
function heard(play: () => void): string[] {
  const out: string[] = [];
  const stop = onSound((f) => out.push(f));
  try {
    play();
  } finally {
    stop();
  }
  return out;
}

describe('which chime a moment plays', () => {
  // A run of right answers climbs a step each time, and stays at the top.
  it('climbs with a run of right answers, up to the fourth', () => {
    expect([0, 1, 2, 3, 4, 9].map((step) => soundFile('correct', step))).toEqual([
      'correct-1',
      'correct-2',
      'correct-3',
      'correct-4',
      'correct-4',
      'correct-4',
    ]);
  });

  it('has one sound each for a miss, a finished lesson and something earned', () => {
    expect(soundFile('wrong')).toBe('wrong');
    expect(soundFile('complete')).toBe('complete');
    expect(soundFile('reward')).toBe('reward');
  });

  it('has its own sounds for a run, a potion, the tree, the garden and messages', () => {
    const own: SoundEvent[] = [
      'run',
      'potion',
      'paint',
      'tree-water',
      'tree-grow',
      'tree-plant',
      'tree-touch',
      'tree-refuse',
      'garden-look',
      'garden-lay',
      'garden-lift',
      'garden-rain',
      'garden-visitor',
      'garden-oven',
      'garden-mill',
      'message-sent',
      'message-received',
    ];
    expect(own.map((event) => soundFile(event))).toEqual(own);
  });
});

describe('when a sound is heard', () => {
  it('keeps two chimes at once to one, but never lets a rustle or a message swallow a chime', () => {
    expect(
      heard(() => {
        playSound('correct');
        playSound('reward'); // within 90 ms of the last chime: not heard
        playSound('tree-touch');
        playSound('message-received');
      }),
    ).toEqual(['correct-1', 'tree-touch', 'message-received']);
    resetSounds();
    expect(
      heard(() => {
        playSound('tree-touch');
        playSound('tree-water');
      }),
    ).toEqual(['tree-touch', 'tree-water']);
  });

  it('rustles a poked tree at most once in 700 ms, and a busy conversation once a second', () => {
    const now = vi.spyOn(Date, 'now');
    try {
      now.mockReturnValue(10_000);
      expect(heard(() => [0, 1, 2].forEach(() => playSound('tree-touch')))).toEqual(['tree-touch']);
      now.mockReturnValue(10_650);
      expect(heard(() => playSound('tree-touch'))).toEqual([]);
      now.mockReturnValue(10_750);
      expect(heard(() => playSound('tree-touch'))).toEqual(['tree-touch']);
      now.mockReturnValue(20_000);
      expect(heard(() => playSound('message-received'))).toEqual(['message-received']);
      now.mockReturnValue(20_500);
      expect(heard(() => playSound('message-received'))).toEqual([]);
      now.mockReturnValue(21_100);
      expect(heard(() => playSound('message-received'))).toEqual(['message-received']);
    } finally {
      now.mockRestore();
    }
  });

  it('hears a path drawn a stone at a time, never so fast it swallows a chime', () => {
    const now = vi.spyOn(Date, 'now');
    try {
      now.mockReturnValue(30_000);
      expect(heard(() => [0, 1, 2].forEach(() => playSound('garden-lay')))).toEqual(['garden-lay']);
      now.mockReturnValue(30_120);
      expect(
        heard(() => {
          playSound('garden-lay');
          playSound('reward');
        }),
      ).toEqual(['garden-lay', 'reward']);
    } finally {
      now.mockRestore();
    }
  });

  it('keeps messages quiet with Message sounds off, while the other sounds still play', async () => {
    await setMessageSounds(false);
    expect(messageSoundsOn()).toBe(false);
    expect(
      heard(() => {
        playSound('message-sent');
        playSound('message-received');
        playSound('tree-water');
      }),
    ).toEqual(['tree-water']);
  });

  it('keeps everything quiet with Sounds off, messages too', async () => {
    await setSounds(false);
    expect(
      heard(() => {
        playSound('run');
        playSound('message-sent');
        playSound('tree-touch');
      }),
    ).toEqual([]);
  });
});

describe('the players made ahead', () => {
  const maker = () => {
    const made: number[] = [];
    return { made, make: (source: number): Player => (made.push(source), { volume: 1, play: () => undefined, seekTo: () => Promise.resolve() }) };
  };
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('are made one by one, and only once the page has slid in', () => {
    const { made, make } = maker();
    warmSounds('answers', make);
    vi.advanceTimersByTime(600);
    expect(made).toHaveLength(0);
    vi.advanceTimersByTime(110);
    expect(made).toHaveLength(1);
    vi.advanceTimersByTime(2000);
    expect(made).toHaveLength(9);
  });

  it('are made once, whichever game is opened next', () => {
    const { made, make } = maker();
    warmSounds('answers', make);
    vi.advanceTimersByTime(3000);
    warmSounds('answers', make);
    vi.advanceTimersByTime(3000);
    expect(made).toHaveLength(9);
  });

  it('stop being made when the page is left', () => {
    const { made, make } = maker();
    const stop = warmSounds('garden', make);
    vi.advanceTimersByTime(800);
    const so = made.length;
    stop();
    vi.advanceTimersByTime(3000);
    expect(so).toBeGreaterThan(0);
    expect(made).toHaveLength(so);
  });

  it('are not made at all where nothing would be heard', async () => {
    const { made, make } = maker();
    await setMessageSounds(false);
    warmSounds('chat', make);
    vi.advanceTimersByTime(3000);
    await setSounds(false);
    warmSounds('answers', make);
    vi.advanceTimersByTime(3000);
    expect(made).toHaveLength(0);
  });
});
