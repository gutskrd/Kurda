import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
import { clearPlace, noteRoom, type Box } from './places';

const MIDDLE = { x: 500, y: 700 };
const covers = (a: Box, b: Box): boolean => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;

describe('where something new goes', () => {
  it('is the middle while that is free, and beside what lies there when it is not', () => {
    const size = { w: 300, h: 60 };
    expect(clearPlace(MIDDLE, size, [])).toEqual(MIDDLE);
    const taken: Box[] = [];
    for (let i = 0; i < 6; i++) {
      const place = { ...clearPlace(MIDDLE, size, taken), ...size };
      expect(taken.some((box) => covers(place, box))).toBe(false);
      taken.push(place);
    }
  });

  it('stays on the page, and in sight where everything is taken', () => {
    const { x, y } = clearPlace({ x: 20, y: 1400 }, { w: 300, h: 300 }, [{ x: 500, y: 700, w: 1000, h: 1414 }]);
    expect([x >= 150, y <= 1264]).toEqual([true, true]);
  });

  it('knows about how much room words take', () => {
    const [short, long] = [noteRoom({ text: 'Silav', size: 'm' }), noteRoom({ text: 'Silav hevalno, îro em ê li ser vî rûpelî çi xêz bikin?', size: 'm' })];
    expect([long.w > short.w, long.h > short.h]).toEqual([true, true]);
  });
});
