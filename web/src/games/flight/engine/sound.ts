import COO from './sounds/coo.m4a';
import MISS from './sounds/miss.m4a';
import RUSH from './sounds/rush.m4a';
import STRING_HIGH from './sounds/string-high.m4a';
import STRING_LOW from './sounds/string-low.m4a';
import WIND from './sounds/wind.m4a';
import WING from './sounds/wing.m4a';

/**
 * The flight's sound, out of recordings of real things (mobile/scripts/recordings): a soft wind under the flight, a
 * plucked string that climbs with the streak, a stopped one for a miss, the rush of air through a cloud, a pigeon's
 * wings as it sets off, and a wood pigeon's coo. Nothing is loaded until the first touch or key, since browsers keep sound shut until then, and nothing
 * is heard while muted.
 */

type AudioContextClass = typeof AudioContext;

const FILES = { wind: WIND, low: STRING_LOW, high: STRING_HIGH, miss: MISS, rush: RUSH, coo: COO, wing: WING };
type Recording = keyof typeof FILES;

/** The steps a streak's strings climb, as the string plucked and how much faster it plays: D E F♯ A B, twice over. */
const SCALE: readonly (readonly [Recording, number])[] = [
  ['low', 1],
  ['low', 1.1225],
  ['low', 1.2599],
  ['high', 1],
  ['high', 1.1225],
  ['high', 1.3348],
  ['high', 1.4983],
  ['high', 1.6818],
  ['high', 2],
];

/** Where the wind's file repeats, in seconds: it carries a little of the loop on either side (generate-sounds.mjs). */
const WIND_FROM = 0.15;
const WIND_TO = 5.15;
/** How loud the wind blows under the flight, and as it swells in a dive. */
export const WIND_FLYING = 0.05;
const WIND_DIVE = 0.14;

export class FlightSound {
  private ctx: AudioContext | null = null;
  private readonly heard = new Map<Recording, AudioBuffer>();
  private wind: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windLevel = 0;
  private closed = false;

  constructor(private muted: boolean) {}

  get isMuted(): boolean {
    return this.muted;
  }

  /** Opens the sound on a person's gesture, or wakes it again; does nothing where the page has no sound. */
  wake(): void {
    if (this.closed) return;
    if (!this.ctx) {
      const Ctx = (globalThis as { AudioContext?: AudioContextClass; webkitAudioContext?: AudioContextClass }).AudioContext ??
        (globalThis as { webkitAudioContext?: AudioContextClass }).webkitAudioContext;
      if (!Ctx) return;
      try {
        this.ctx = new Ctx();
      } catch {
        this.ctx = null;
        return;
      }
      void this.load(this.ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  /** Reads every recording, each ready as it arrives; one that cannot be read is only missed. */
  private async load(a: AudioContext): Promise<void> {
    await Promise.all(
      (Object.keys(FILES) as Recording[]).map(async (name) => {
        try {
          const file = await fetch(FILES[name]);
          if (!file.ok) return;
          this.heard.set(name, await a.decodeAudioData(await file.arrayBuffer()));
          if (name === 'wind') this.startWind(a);
        } catch {
          // The flight goes on without it.
        }
      }),
    );
  }

  private startWind(a: AudioContext): void {
    const buffer = this.heard.get('wind');
    if (this.closed || !buffer) return;
    const src = a.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = WIND_FROM;
    src.loopEnd = WIND_TO;
    this.wind = a.createGain();
    this.wind.gain.value = 0;
    src.connect(this.wind).connect(a.destination);
    src.start(0, WIND_FROM);
    this.windSource = src;
    this.setWind(this.windLevel);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.setWind(this.windLevel);
  }

  setWind(v: number): void {
    this.windLevel = v;
    if (this.wind && this.ctx) this.wind.gain.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, 0.4);
  }

  /** The page went out of sight: everything stops until it comes back. */
  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => undefined);
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  close(): void {
    this.closed = true;
    try {
      this.windSource?.stop();
    } catch {
      // a source that never started cannot be stopped
    }
    this.windSource?.disconnect();
    this.wind?.disconnect();
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.wind = null;
    this.windSource = null;
    this.heard.clear();
  }

  /** Plays a recording `when` seconds from now, at `rate` times its own speed and pitch. */
  private play(name: Recording, vol: number, when = 0, rate = 1): void {
    const a = this.ctx;
    const buffer = this.heard.get(name);
    if (!a || !buffer || this.muted || this.closed) return;
    const src = a.createBufferSource();
    const g = a.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    g.gain.value = vol;
    src.connect(g).connect(a.destination);
    src.start(a.currentTime + when);
  }

  private string(step: number, vol: number, when = 0): void {
    const [name, rate] = SCALE[Math.min(SCALE.length - 1, Math.max(0, step))]!;
    this.play(name, vol, when, rate);
  }

  /** A right answer: a string a step higher for each in the streak, answered by the ones above it on a golden cloud. */
  chime(step: number, golden: boolean): void {
    this.string(step, 0.5);
    if (!golden) return;
    this.string(step + 2, 0.4, 0.09);
    this.string(step + 4, 0.4, 0.18);
  }

  miss(): void {
    this.play('miss', 0.4);
  }

  /** A friend joins the flock. */
  join(): void {
    this.string(5, 0.2);
    this.string(6, 0.2, 0.09);
  }

  /** A goal met. */
  goal(): void {
    this.string(3, 0.25);
    this.string(6, 0.25, 0.1);
  }

  coo(): void {
    this.play('coo', 0.35);
  }

  /** Air rushing past, higher (`rate` above 1) as the pigeon climbs through it and lower as it falls. */
  rush(rate: number, vol: number): void {
    this.play('rush', vol, 0, rate);
  }

  /** One beat of the wings, no two quite alike. */
  wing(vol: number): void {
    this.play('wing', vol * (0.85 + Math.random() * 0.3), 0, 0.82 + Math.random() * 0.22);
  }

  /** The wind swells and rises as the pigeon gathers speed, and settles again. */
  swoosh(): void {
    const a = this.ctx;
    if (!a || !this.wind || !this.windSource || this.muted) return;
    const t = a.currentTime;
    const { playbackRate } = this.windSource;
    playbackRate.cancelScheduledValues(t);
    playbackRate.setTargetAtTime(1.3, t + 0.2, 0.22);
    playbackRate.setTargetAtTime(1, t + 0.85, 0.35);
    this.wind.gain.cancelScheduledValues(t);
    this.wind.gain.setTargetAtTime(WIND_DIVE, t, 0.08);
    this.wind.gain.setTargetAtTime(this.windLevel, t + 0.6, 0.4);
  }
}
