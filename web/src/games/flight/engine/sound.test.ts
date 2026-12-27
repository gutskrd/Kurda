import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlightSound, WIND_FLYING } from './sound';

/** What was played, by the recording's file name, with how fast and how loud. */
let played: { name: string; rate: number; volume: number; loop: boolean }[] = [];
let winds: number[] = [];

class FakeSource {
  buffer: { name: string } | null = null;
  playbackRate = { value: 1 };
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  private out: FakeGain | null = null;
  connect(to: FakeGain): FakeGain {
    this.out = to;
    return to;
  }
  disconnect(): void {}
  start(): void {
    played.push({ name: this.buffer!.name, rate: this.playbackRate.value, volume: this.out!.gain.value, loop: this.loop });
  }
  stop(): void {}
}

class FakeGain {
  gain = { value: 1, setTargetAtTime: (v: number) => void winds.push(v), cancelScheduledValues: () => undefined };
  connect(to: unknown): unknown {
    return to;
  }
  disconnect(): void {}
}

class FakeContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  createBufferSource = (): FakeSource => new FakeSource();
  createGain = (): FakeGain => new FakeGain();
  decodeAudioData = async (data: { name: string }): Promise<{ name: string }> => data;
  close = async (): Promise<void> => undefined;
}

const nameOf = (url: string): string => /([a-z-]+)\.m4a/.exec(url)![1]!;

beforeEach(() => {
  played = [];
  winds = [];
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: nameOf(url) !== 'coo', arrayBuffer: async () => ({ name: nameOf(url) }) })));
});
afterEach(() => vi.unstubAllGlobals());

async function awake(muted: boolean): Promise<FlightSound> {
  const sound = new FlightSound(muted);
  sound.wake();
  await vi.waitFor(() => expect(played.some((p) => p.name === 'wind' && p.loop)).toBe(true));
  await Promise.resolve();
  played = [];
  winds = [];
  return sound;
}

describe('FlightSound', () => {
  it('asks for nothing before the first touch, and then for each recording once', async () => {
    const sound = new FlightSound(false);
    sound.chime(0, false);
    expect(fetch).not.toHaveBeenCalled();
    sound.wake();
    sound.wake();
    expect(vi.mocked(fetch).mock.calls.map(([url]) => nameOf(url as string)).sort()).toEqual(['coo', 'miss', 'rush', 'string-high', 'string-low', 'wind']);
    sound.close();
  });

  it('climbs with the streak and stops at the highest string', async () => {
    const sound = await awake(false);
    for (let i = 0; i < 12; i++) sound.chime(i, false);
    const pitch = played.map((p) => p.rate * (p.name === 'string-high' ? 1.4983 : 1));
    for (let i = 1; i < 9; i++) expect(pitch[i]).toBeGreaterThan(pitch[i - 1]!);
    expect(pitch.slice(8)).toEqual([pitch[8], pitch[8], pitch[8], pitch[8]]);
    played = [];
    sound.chime(0, true);
    expect(played).toHaveLength(3);
  });

  it('is silent while muted, the wind too, and goes on without a recording it could not read', async () => {
    const sound = await awake(true);
    sound.chime(1, true);
    sound.miss();
    sound.setWind(WIND_FLYING);
    expect(played).toEqual([]);
    expect(winds).toEqual([0]);
    sound.setMuted(false);
    expect(winds).toEqual([0, WIND_FLYING]);
    sound.coo();
    expect(played).toEqual([]);
    sound.miss();
    expect(played.map((p) => p.name)).toEqual(['miss']);
  });
});
