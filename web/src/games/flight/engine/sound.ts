/**
 * The flight's sound, made in the browser rather than played from files: a soft wind under the flight, a chime that
 * climbs with the streak, a low note for a miss, the rush of air through a cloud and a pigeon's coo. Nothing is made
 * until the first touch or key, since browsers keep sound shut until then, and nothing is heard while muted.
 */

type AudioContextClass = typeof AudioContext;

/** The pentatonic steps a streak's chimes climb. */
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98];

export class FlightSound {
  private ctx: AudioContext | null = null;
  private wind: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private noise: AudioBuffer | null = null;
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
      this.startWind(this.ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  /** Brown noise through a low-pass filter, looped: the wind the pigeon flies in. */
  private startWind(a: AudioContext): void {
    const len = a.sampleRate * 2;
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    const src = a.createBufferSource();
    const lp = a.createBiquadFilter();
    src.buffer = buf;
    src.loop = true;
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    this.wind = a.createGain();
    this.wind.gain.value = 0;
    src.connect(lp).connect(this.wind).connect(a.destination);
    src.start();
    this.windSource = src;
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
  }

  private live(): AudioContext | null {
    return this.muted || this.closed ? null : this.ctx;
  }

  tone(freq: number, when: number, vol: number, decay: number, type: OscillatorType = 'sine', glide = 0): void {
    const a = this.live();
    if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    const t = a.currentTime + when;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(freq * glide, t + decay);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  /** A right answer: a bell a step higher for each in the streak, with a brighter shimmer on a golden cloud. */
  chime(step: number, golden: boolean): void {
    const f = SCALE[Math.min(SCALE.length - 1, Math.max(0, step))]!;
    this.tone(f, 0, 0.14, 1.1);
    this.tone(f * 2, 0, 0.035, 0.7);
    this.tone(f * 1.5, 0.07, 0.05, 0.9);
    if (golden) {
      this.tone(f * 1.25, 0.12, 0.06, 1);
      this.tone(f * 2, 0.2, 0.05, 1.2);
    }
  }

  miss(): void {
    this.tone(246.94, 0, 0.07, 0.5, 'triangle', 0.8);
  }

  /** A friend joins the flock. */
  join(): void {
    this.tone(1318.51, 0, 0.05, 0.6);
    this.tone(1567.98, 0.09, 0.05, 0.7);
  }

  /** A goal met. */
  goal(): void {
    this.tone(1046.5, 0, 0.05, 0.5);
    this.tone(1567.98, 0.09, 0.045, 0.7);
  }

  coo(): void {
    this.tone(330, 0, 0.05, 0.28, 'sine', 0.82);
    this.tone(300, 0.2, 0.045, 0.34, 'sine', 0.8);
  }

  /** Air rushing past: band-passed noise sweeping from one pitch to another. */
  rush(f0: number, f1: number, vol: number, len: number): void {
    const a = this.live();
    if (!a) return;
    if (!this.noise) {
      this.noise = a.createBuffer(1, a.sampleRate * 0.8, a.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = a.createBufferSource();
    const bp = a.createBiquadFilter();
    const g = a.createGain();
    const t = a.currentTime;
    src.buffer = this.noise;
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(f0, t);
    bp.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(bp).connect(g).connect(a.destination);
    src.start(t);
    src.stop(t + len + 0.05);
  }

  /** The wind swells as the pigeon dives, and settles again. */
  swoosh(): void {
    const a = this.live();
    if (!a || !this.wind) return;
    const t = a.currentTime;
    this.wind.gain.cancelScheduledValues(t);
    this.wind.gain.setTargetAtTime(0.12, t, 0.08);
    this.wind.gain.setTargetAtTime(this.windLevel, t + 0.6, 0.4);
  }
}
