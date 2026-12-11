import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  autoplayOn,
  messageSoundsOn,
  onLessonSound,
  playLessonSound,
  playMessageSound,
  resetLessonSounds,
  setAutoplay,
  setLessonSounds,
  setMessageSounds,
  soundName,
} from './sounds';

afterEach(() => {
  setLessonSounds(true);
  setMessageSounds(true);
  resetLessonSounds();
});

/** What a run of plays is heard as, after the switches and the pacing. */
function heard(play: () => void): string[] {
  const out: string[] = [];
  const stop = onLessonSound((s) => out.push(s));
  try {
    play();
  } finally {
    stop();
  }
  return out;
}

describe('the lesson’s chimes on the website', () => {
  it('climbs with a run of right answers, up to the fourth step', () => {
    expect([0, 1, 2, 3, 7].map((step) => soundName('correct', step))).toEqual(['correct-1', 'correct-2', 'correct-3', 'correct-4', 'correct-4']);
  });

  it('has the reward of a streak kept, by its own name', () => {
    const heard: string[] = [];
    const stop = onLessonSound((s) => heard.push(s));
    playLessonSound('reward');
    stop();
    expect(heard).toEqual(['reward']);
  });

  it('plays pronunciations by themselves unless that is turned off on this device', () => {
    expect(autoplayOn()).toBe(true);
    setAutoplay(false);
    expect(autoplayOn()).toBe(false);
    setAutoplay(true);
    expect(autoplayOn()).toBe(true);
  });

  it('is quiet when lesson sounds are turned off, and never twice at once', () => {
    const heard: string[] = [];
    const stop = onLessonSound((s) => heard.push(s));
    playLessonSound('correct');
    playLessonSound('wrong'); // Within 90 ms of the last: not heard.
    resetLessonSounds();
    setLessonSounds(false);
    playLessonSound('complete');
    stop();
    expect(heard).toEqual(['correct-1']);
  });
});

describe('the tree’s, the run’s and the messages’ sounds on the website', () => {
  it('has a sound for a run, and for the tree watered, grown, planted, touched, carried over a square and refused one', () => {
    for (const sound of ['run', 'tree-water', 'tree-grow', 'tree-plant', 'tree-touch', 'tree-step', 'tree-refuse'] as const) {
      resetLessonSounds();
      expect(heard(() => playLessonSound(sound))).toEqual([sound]);
    }
  });

  it('has a gentle sound for the garden raised, a new look, a tile laid and taken up, rain, and a visitor', () => {
    for (const sound of ['garden-raise', 'garden-look', 'garden-tile', 'garden-lift', 'garden-rain', 'garden-visitor'] as const) {
      resetLessonSounds();
      expect(heard(() => playLessonSound(sound))).toEqual([sound]);
    }
  });

  it('lays tiles dragged over many squares without swallowing a chime', () => {
    expect(
      heard(() => {
        playLessonSound('garden-raise');
        playLessonSound('garden-tile');
        playLessonSound('garden-tile'); // Within its own pace: not heard.
        playLessonSound('garden-lift');
      }),
    ).toEqual(['garden-raise', 'garden-tile', 'garden-lift']);
  });

  it('never lets a rustle or a message swallow a chime', () => {
    expect(
      heard(() => {
        playLessonSound('correct');
        playLessonSound('tree-touch');
        playMessageSound('message-received');
        playLessonSound('tree-water'); // Within 90 ms of the last chime: not heard.
      }),
    ).toEqual(['correct-1', 'tree-touch', 'message-received']);
  });

  it('rustles a poked tree at most once in 700 ms, and a busy conversation once a second', () => {
    const now = vi.spyOn(Date, 'now');
    try {
      now.mockReturnValue(10_000);
      expect(heard(() => [0, 1, 2].forEach(() => playLessonSound('tree-touch')))).toEqual(['tree-touch']);
      now.mockReturnValue(10_650);
      expect(heard(() => playLessonSound('tree-touch'))).toEqual([]);
      now.mockReturnValue(10_750);
      expect(heard(() => playLessonSound('tree-touch'))).toEqual(['tree-touch']);
      now.mockReturnValue(20_000);
      expect(heard(() => playMessageSound('message-received'))).toEqual(['message-received']);
      now.mockReturnValue(20_500);
      expect(heard(() => playMessageSound('message-received'))).toEqual([]);
      now.mockReturnValue(21_100);
      expect(heard(() => playMessageSound('message-received'))).toEqual(['message-received']);
    } finally {
      now.mockRestore();
    }
  });

  it('keeps messages to their own switch: quiet with Message sounds off, heard with Lesson sounds off', () => {
    expect(messageSoundsOn()).toBe(true);
    setMessageSounds(false);
    expect(messageSoundsOn()).toBe(false);
    expect(
      heard(() => {
        playMessageSound('message-sent');
        playMessageSound('message-received');
        playLessonSound('tree-water');
      }),
    ).toEqual(['tree-water']);
    setMessageSounds(true);
    setLessonSounds(false);
    resetLessonSounds();
    expect(
      heard(() => {
        playLessonSound('run');
        playMessageSound('message-sent');
      }),
    ).toEqual(['message-sent']);
  });

  it('is quiet with the tab hidden', () => {
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    try {
      expect(
        heard(() => {
          playLessonSound('tree-grow');
          playMessageSound('message-received');
        }),
      ).toEqual([]);
    } finally {
      hidden.mockRestore();
    }
  });
});

describe('the potion’s sound on the website', () => {
  /** A stand-in for the browser's audio: each note's pitch, when it starts, and the level its gain rises to just before. */
  function fakeAudio(): Array<{ freq: number; at: number; level: number }> {
    const notes: Array<{ freq: number; at: number; level: number }> = [];
    let level = 0;
    const param = (): { value: number; setValueAtTime: () => void; linearRampToValueAtTime: (v: number) => void; exponentialRampToValueAtTime: () => void } => ({
      value: 0,
      setValueAtTime: () => undefined,
      linearRampToValueAtTime: (v) => void (level = v),
      exponentialRampToValueAtTime: () => undefined,
    });
    const node = { connect: () => node };
    class FakeContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      createOscillator(): unknown {
        const frequency = param();
        return { ...node, type: 'sine', frequency, start: (at: number) => notes.push({ freq: frequency.value, at, level }), stop: () => undefined };
      }
      createGain(): unknown {
        return { ...node, gain: param() };
      }
    }
    vi.stubGlobal('AudioContext', FakeContext);
    return notes;
  }

  afterEach(() => vi.unstubAllGlobals());

  it('rings three bell notes rising on E, 110 ms apart with a quieter octave each, then a faint high shimmer, as loud as a reward', () => {
    const notes = fakeAudio();
    expect(heard(() => playLessonSound('potion'))).toEqual(['potion']);
    const round = notes.map((n) => ({ freq: Math.round(n.freq), at: Math.round(n.at * 1000), level: Math.round(n.level * 10000) / 10000 }));
    expect(round).toEqual([
      { freq: 659, at: 20, level: 0.07 },
      { freq: 1319, at: 20, level: 0.0175 },
      { freq: 831, at: 130, level: 0.07 },
      { freq: 1661, at: 130, level: 0.0175 },
      { freq: 988, at: 240, level: 0.07 },
      { freq: 1976, at: 240, level: 0.0175 },
      { freq: 1976, at: 350, level: 0.007 },
    ]);
  });
});
