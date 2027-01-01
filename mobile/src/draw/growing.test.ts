// @vitest-environment jsdom
import { Skia } from '@shopify/react-native-skia';
import { describe, expect, it, vi } from 'vitest';
import { beginLine, followTo, type Line, type Pen } from './drawKit';
import { paintGrowing, startGrowing } from './growing';
import { coatsOf, paintLine, type Coat } from './ink';

vi.mock('react-native', () => import('react-native-web'));

const LENGTH = 1400;
/** Points to a page unit on a phone. */
const SCALE = 0.36;
/** To and fro over the sheet, `calm` or as quickly as somebody shading a sky. */
const calm = (ms: number): [number, number] => [500 + 300 * Math.sin(ms / 900), 200 + ms / 20];
const quick = (ms: number): [number, number] => [500 + 330 * Math.sin(ms / 130), 200 + ms / 12 + 20 * Math.sin(ms / 57)];

/** What a painter lays on the canvas, a path to a coat. */
function laidBy(paint: (canvas: never) => void): string[] {
  const recorder = Skia.PictureRecorder();
  paint(recorder.beginRecording() as never);
  return (recorder.finishRecordingAsPicture() as unknown as { laid: { d: string }[] }).laid.map(({ d }) => d);
}

/** Draws with a tool for a while, touch by touch, and hands each on as the phone's own thread does. */
function draws(tool: Pen['tool'], width: number, hand: (ms: number) => [number, number], ms: number, each: (line: Line, now: string[], coats: Coat[]) => void): void {
  const coats = coatsOf({ tool, color: 'navy', width }, 'cream');
  const line = beginLine({ tool, width }, ...hand(0), LENGTH, 0, 8000);
  const grown = startGrowing();
  for (let at = 0; at <= ms; at += 8) {
    if (at > 0) followTo(line, ...hand(at), LENGTH, SCALE, at);
    each(
      line,
      laidBy((canvas) => paintGrowing(canvas, coats, grown, line)),
      coats,
    );
  }
}
const whole = (line: Line, coats: Coat[]): string[] => laidBy((canvas) => paintLine(canvas, coats, line));

describe('the line under a finger', () => {
  it.each([
    ['pen', 6],
    ['pencil', 5],
    ['crayon', 23],
    ['watercolour', 49],
    ['marker', 20],
    ['eraser', 34],
  ] as const)('has at every touch the shape it is finished with: %s', (tool, width) => {
    let touches = 0;
    draws(tool, width, quick, 1200, (line, now, coats) => {
      touches += 1;
      expect(now).toEqual(whole(line, coats));
    });
    expect(touches).toBeGreaterThan(100);
  });

  it('has the shape of a brush’s finished line too, whose marks keep up with it', () => {
    /** How far down the sheet a path reaches. */
    const foot = (d: string): number => Math.max(...[...d.matchAll(/[-\d.e]+ ([-\d.e]+)/g)].map(([, y]) => Number(y)));
    draws('brush', 25, calm, 4000, (line, now, coats) => {
      const [shape, ...marks] = whole(line, coats);
      expect(now[0]!.startsWith(shape!.slice(0, shape!.indexOf('Z') + 1))).toBe(true);
      const shown = marks.filter((d) => d !== '');
      if (line.points.length < 40) return;
      expect(now).toHaveLength(1 + shown.length);
      shown.forEach((d, i) => expect(foot(now[i + 1]!)).toBeGreaterThan(200 + (foot(d) - 200) * 0.9 - 4));
    });
  });

  it('parts the bristles of a quick brush, and never outside its line', () => {
    const coats = coatsOf({ tool: 'brush', color: 'navy', width: 60 }, 'cream');
    const line: Line = { ...beginLine({ tool: 'brush', width: 60 }, 100, 300, LENGTH, 0, 8000), points: [], press: '' };
    const grown = startGrowing();
    let now: string[] = [];
    for (let x = 100; x <= 900; x += 8) {
      line.points.push(x, 300);
      line.press += 'k';
      now = laidBy((canvas) => paintGrowing(canvas, coats, grown, line));
    }
    const holes = now[0]!.split('Z').slice(1).filter(Boolean);
    expect(holes.length).toBeGreaterThan(5);
    for (const hole of holes) for (const [, y] of hole.matchAll(/[-\d.e]+ ([-\d.e]+)/g)) expect(Math.abs(Number(y) - 300)).toBeLessThan(30 * (11 / 26) + 1);
  });

  it('costs no more to take on when it is long than when it was short', () => {
    const steps = Object.getPrototypeOf(Skia.PathBuilder.Make()) as { lineTo: () => void; quadTo: () => void };
    const calls = [vi.spyOn(steps, 'lineTo'), vi.spyOn(steps, 'quadTo')];
    for (const [tool, width] of [['pen', 6], ['marker', 20], ['brush', 25]] as const) {
      const cost: number[] = [];
      draws(tool, width, quick, 8000, () => {
        cost.push(calls.reduce((sum, { mock }) => sum + mock.calls.length, 0));
        calls.forEach((one) => one.mockClear());
      });
      const mean = (some: number[]): number => some.reduce((sum, one) => sum + one, 0) / some.length;
      // From the second second to the third, and in the last.
      expect(mean(cost.slice(-125))).toBeLessThan(mean(cost.slice(125, 250)) * 1.6);
    }
    calls.forEach((one) => one.mockRestore());
  });
});
