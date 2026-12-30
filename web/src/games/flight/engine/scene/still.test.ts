// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mix } from '../paint';
import { newPose, plumageOf } from '../pigeon';
import type { SceneCloud, SceneState } from './scene';
import { CAST, FLAPS, FOLDED, makeStill } from './still';

const cloud = (more: Partial<SceneCloud> = {}): SceneCloud => ({
  x: 65, w: 122, high: 0, passed: 0, grow: 1, fade: 1, golden: false, state: 'idle', tint: 0, seed: 100, burst: -1, said: { lines: ['bird'], size: 17, family: 'Inter', rtl: false }, label: 1, ...more,
});
const state = (more: Partial<SceneState> = {}): SceneState => ({
  view: 'play', opening: -1, hold: 0.4, lane: 195, goal: null, out: 0, turn: 0, birds: [{ at: [0, 0, 0], pose: newPose(), size: 1, tones: plumageOf('grey') }], clouds: [], dash: 0, bound: false, day: 0, shake: 0, still: false, ...more,
});

/** A canvas whose pen only notes what is laid on it. */
function still(tall: number): { scene: ReturnType<typeof makeStill>; laid: unknown[][] } {
  const laid: unknown[][] = [];
  const pen = new Proxy({} as Record<string, unknown>, {
    get: (own, key: string) => own[key] ?? (key === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : key === 'drawImage' ? (...all: unknown[]) => laid.push(all) : () => undefined),
    set: (own, key: string, value) => Reflect.set(own, key, value),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never);
  vi.stubGlobal('Image', class { onload: (() => void) | null = null; set src(_: string) { queueMicrotask(() => this.onload?.()); } });
  const canvas = document.createElement('canvas');
  document.body.replaceChildren(canvas);
  const scene = makeStill(canvas);
  scene.resize(390, tall, tall, { film: false, rich: 0, words: true });
  scene.picture('clouds', document.createElement('canvas'));
  return { scene, laid };
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the flight laid together from pictures', () => {
  it.each([844, 700, 398])('waits with its clouds where the page has their places, on a page %i high', (tall) => {
    const { scene } = still(tall);
    const [left, middle] = [cloud(), cloud({ x: 195 })];
    for (let i = 0; i < 40; i++) scene.draw(0.05, state({ clouds: [left, middle] }));
    const at = scene.cloudAt(middle)!;
    expect(at.x).toBeCloseTo(195, 0);
    expect(Math.abs(at.y / tall - 0.37)).toBeLessThan(0.02);
    expect(at.scale).toBeCloseTo(1, 1);
    expect(Math.abs(scene.cloudAt(left)!.x - 65)).toBeLessThan(2);
    expect(Math.abs(scene.birdAt().y / tall - 0.72)).toBeLessThan(0.03);
  });

  it('leaves every cloud in its place while the pigeon flies out to one, and lets it hit that in the middle', () => {
    const { scene } = still(844);
    const [chosen, beside] = [cloud(), cloud({ x: 325, high: 34 })];
    const clouds = [chosen, beside];
    scene.draw(0.05, state({ clouds }));
    const before = clouds.map((c) => scene.cloudAt(c));
    const heights: number[] = [];
    for (let i = 0; i <= 20; i++) {
      scene.draw(0.05, state({ clouds, lane: mix(195, 65, i / 20), goal: chosen, out: i / 20, turn: 1, dash: i / 20, bound: true, shake: i / 20 }));
      expect(clouds.map((c) => scene.cloudAt(c))).toEqual(before);
      heights.push(scene.birdAt().y);
    }
    for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeLessThan(heights[i - 1]!);
    expect(Math.hypot(before[0]!.x - scene.birdAt().x, before[0]!.y - scene.birdAt().y)).toBeLessThan(1);
    // and as the eye goes on through it, its middle stays where it was
    chosen.passed = 0.5;
    expect(scene.cloudAt(chosen)).toEqual({ ...before[0]!, scale: 2 });
  });

  it('shows the pigeon as it holds its wings: through a beat, and shut in a dive', async () => {
    const { scene, laid } = still(844);
    await Promise.resolve();
    const roomOf = (pose: Partial<ReturnType<typeof newPose>>): number => {
      laid.length = 0;
      scene.draw(0.016, state({ birds: [{ at: [0, 0, 0], pose: { ...newPose(), ...pose }, size: 1, tones: plumageOf('grey') }] }));
      const bird = laid.find((x) => x.length === 9 && x[7] === CAST.w)!;
      return Math.round(Number(bird[1]) / Number(bird[3])) + Math.round(Number(bird[2]) / Number(bird[4])) * CAST.columns;
    };
    expect(roomOf({ glide: 0, phase: 0 })).toBe(0);
    expect(roomOf({ glide: 0, phase: Math.PI })).toBe(FLAPS / 2);
    expect(roomOf({ glide: 0, phase: Math.PI * 2 - 0.01 })).toBe(0);
    expect(roomOf({ fold: 0.86 })).toBe(FOLDED);
  });

  it('lets nothing move of itself under Reduce Motion', () => {
    const { scene } = still(844);
    const quiet = state({ clouds: [], still: true });
    scene.draw(0.05, quiet);
    const valley = document.querySelector<HTMLImageElement>('.kv-far img')!;
    const before = [valley.style.transform, scene.birdAt()];
    for (let i = 0; i < 40; i++) scene.draw(0.05, quiet);
    expect([valley.style.transform, scene.birdAt()]).toEqual(before);
  });
});
