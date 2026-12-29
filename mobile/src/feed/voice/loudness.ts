import { VOICE_BARS } from '@kurda/shared';

/**
 * How loud a voice is from its start to its end, as steps for the round that swells with it. The bars say how loud each
 * stretch was; within one it rises and falls as fast as people speak their syllables, since a stretch can last seconds.
 */

const STEP = 0.16;
const MOST = 1200;
/** What a recording from before voices were measured is drawn as. */
const LEVEL = 4;

export function loudness(bars: string, seconds: number): { at: number[]; loud: number[] } {
  const whole = Math.max(0.5, seconds);
  const steps = Math.min(MOST, Math.max(2, Math.ceil(whole / STEP)));
  const levels = bars ? [...bars].map(Number) : Array<number>(VOICE_BARS).fill(LEVEL);
  const at: number[] = [];
  const loud: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const second = (whole * i) / steps;
    const place = (i / steps) * (levels.length - 1);
    const here = levels[Math.floor(place)]!;
    const level = (here + (levels[Math.ceil(place)]! - here) * (place % 1)) / 9;
    const syllable = 0.5 + 0.3 * Math.sin(second * 17) + 0.2 * Math.sin(second * 27 + 1);
    at.push(second);
    loud.push(Math.round(Math.sqrt(level) * (0.5 + 0.5 * syllable) * 1000) / 1000);
  }
  return { at, loud };
}
