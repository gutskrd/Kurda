import { describe, expect, it } from 'vitest';
import { boxOf, drawFelt, drawPass, drawRibbon, drawnBox, inkGroups, inkPasses, pathText, pressAt, pressMark, walkLine } from './ink.js';
import { DRAW_TOOLS, STROKE_WIDTHS, checkLetterDecor, strokeLayers, type LetterDecor, type PaperStroke } from './letter-paper.js';

const brush = (over: Partial<PaperStroke> = {}): PaperStroke => ({ tool: 'brush', color: 'sea', width: 40, points: [100, 100, 200, 100, 300, 100], press: 'zzz', ...over });
const paper = { style: 'plain', tone: 'cream', ink: 'navy' } as const;
const check = (stroke: unknown) => checkLetterDecor({ paper, strokes: [stroke], notes: [] }, { strokes: true });

/** The y of everything a path goes through. */
const heights = (d: string): number[] => d.split(/[A-Z]/).flatMap((part) => part.split(' ').flatMap((v, i) => (v && i % 2 ? [Number(v)] : [])));

const long = (count: number): number[] => Array.from({ length: count }, (_, i) => [100 + i * 13, 400 + Math.sin(i / 3) * 90]).flat();

describe('a line that knows how it was pressed', () => {
  it('is as wide at each point as it was pressed there', () => {
    expect([pressAt(pressMark(1), 0), pressAt(pressMark(0.5), 0)]).toEqual([1, 0.5]);
    expect(pressMark(0)).toBe('a');
    const walk = walkLine([0, 0, 100, 0, 200, 0], 'zmz', 20);
    const widths = walk.filter((_, i) => i % 3 === 2);
    expect(widths[0]).toBe(1);
    expect(Math.min(...widths)).toBeLessThan(0.8);
    expect(widths[widths.length - 1]).toBe(1);
  });

  it('is one shape as wide as the brush, with the marks of its bristles in two shades', () => {
    const [body, ...marks] = strokeLayers(brush());
    expect(body).toMatchObject({ filled: true, opacity: 1 });
    expect(Math.min(...heights(body!.d))).toBeCloseTo(80, -0.5);
    expect(Math.max(...heights(body!.d))).toBeCloseTo(120, -0.5);
    expect(marks.map((mark) => mark.shade)).toEqual(['deep', 'light']);
  });

  it('is painted whole where nothing is known of how it was pressed', () => {
    const plain = brush();
    delete plain.press;
    expect(strokeLayers(plain)).toEqual(strokeLayers(brush()));
  });

  it('leaves gaps between the bristles where the hand was quick, and none where it was slow', () => {
    const quick = Array.from({ length: 20 }, (_, i) => [100 + i * 20, 200]).flat();
    const shapes = (mark: string): number => strokeLayers(brush({ points: quick, press: mark.repeat(20) }))[0]!.d.split('Z').length - 1;
    expect(shapes('z')).toBe(1);
    expect(shapes('l')).toBeGreaterThan(6);
  });

  it('is a round dab where the finger did not move', () => {
    const dab = pathText((to) => drawRibbon(to, walkLine([50, 50], 'z', 4), 20));
    expect([Math.min(...heights(dab)), Math.max(...heights(dab))].map(Math.round)).toEqual([40, 60]);
    expect(strokeLayers(brush({ points: [50, 50], press: 'z' }))).toHaveLength(1);
  });

  it('is never written with a number that is none', () => {
    for (const tool of DRAW_TOOLS) {
      for (const points of [[50, 50], [50, 50, 50, 50], [0, 0, 60, 0, 60, 8, 0, 8, 0, 0, 200, 300], long(60)]) {
        const press = tool === 'brush' ? { press: 'kzagz'.repeat(20).slice(0, points.length / 2) } : { press: undefined };
        for (const layer of strokeLayers({ tool, width: STROKE_WIDTHS[tool][1], points, ...press })) expect(layer.d).not.toMatch(/NaN|Infinity/);
      }
    }
  });

  it('is kept with its press only where that fits its points, and only for the brush', () => {
    expect(check(brush())).toMatchObject({ ok: true, value: { strokes: [brush()] } });
    expect(check(brush({ press: 'zz' })).ok).toBe(false);
    expect(check(brush({ press: 'z9z' })).ok).toBe(false);
    expect(check(brush({ tool: 'pen', width: 5 })).ok).toBe(false);
  });
});

describe('the other tools', () => {
  it('let the paper through at the edges of wax and graphite more than in the middle', () => {
    for (const tool of ['crayon', 'pencil'] as const) {
      const passes = inkPasses({ tool, width: 10 });
      const covers = passes.map((pass) => pass.grain!.cover);
      const widths = passes.map((pass) => pass.width);
      expect(covers).toEqual([...covers].sort((a, b) => a - b));
      expect(widths).toEqual([...widths].sort((a, b) => b - a));
    }
  });

  it('draw a felt tip broad one way and slim the other', () => {
    const across = (dx: number, dy: number): number => {
      const d = pathText((to) => drawFelt(to, walkLine([500 - dx, 500 - dy, 500 + dx, 500 + dy], undefined, 4), 20));
      const spots = d.slice(1, -1).split('L').map((spot) => spot.split(' ').map(Number));
      const off = spots.map(([x, y]) => ((x! - 500) * -dy + (y! - 500) * dx) / Math.hypot(dx, dy));
      return Math.max(...off) - Math.min(...off);
    };
    expect(across(100, 126)).toBeCloseTo(24, 0);
    expect(across(100, -126)).toBeCloseTo(10, 0);
  });

  it('draw a dot as a line too short to see', () => {
    expect(pathText((to) => drawPass(to, { shape: 'line', width: 5, opacity: 1 }, { tool: 'pen', width: 5, points: [50, 60] }))).toBe('M50 60L50.1 60');
  });
});

describe('poured paint', () => {
  const pool: PaperStroke = { tool: 'fill', color: 'leaf', width: 1, points: [10, 10, 90, 10, 90.5, 90.5] };

  it('lies under every line, whenever it was poured', () => {
    const lines = [brush(), pool, brush({ color: 'sun' }), { ...pool, color: 'gold' as const }];
    expect(inkGroups(lines)).toEqual([{ strokes: [pool, { ...pool, color: 'gold' }, brush(), brush({ color: 'sun' })], rubs: [] }]);
  });

  it('is painted whole, and kept to a tenth of a unit', () => {
    expect(strokeLayers(pool)).toEqual([expect.objectContaining({ filled: true, d: 'M10 10L90 10L90.5 90.5Z' })]);
    const kept = check({ ...pool, points: [10.04, 10, 90, 10, 90.5, 90.46] });
    expect((kept as { value: LetterDecor }).value.strokes[0]!.points).toEqual([10, 10, 90, 10, 90.5, 90.5]);
    expect(check({ ...pool, points: [10, 10, 90, 10] }).ok).toBe(false);
  });
});

describe('the box round a drawing', () => {
  it('holds everything a tool lays down, at its thinnest and its widest, pressed as hard as can be and round sharp corners', () => {
    const hooks = [300, 300, 620, 310, 320, 330, 640, 900, 640, 905, 310, 880, 300, 300];
    for (const tool of DRAW_TOOLS) {
      for (const width of STROKE_WIDTHS[tool]) {
        for (const points of [hooks, long(30), [500, 500], [500, 500, 501, 500]]) {
          const stroke = { tool, width, points, press: 'z'.repeat(points.length / 2) } as const;
          const [left, top, right, foot] = boxOf(stroke);
          for (const pass of inkPasses(stroke)) {
            const reach = pass.shape === 'line' ? pass.width / 2 : 0;
            const all = pathText((to) => drawPass(to, pass, stroke)).split(/[A-Z]/).flatMap((part) => part.trim().split(' ').filter(Boolean).map(Number));
            const [xs, ys] = [all.filter((_, i) => i % 2 === 0), all.filter((_, i) => i % 2)];
            const where = `${tool} ${width} ${pass.shape} ${points.length}`;
            expect(Math.min(...xs) - reach, where).toBeGreaterThanOrEqual(left);
            expect(Math.max(...xs) + reach, where).toBeLessThanOrEqual(right);
            expect(Math.min(...ys) - reach, where).toBeGreaterThanOrEqual(top);
            expect(Math.max(...ys) + reach, where).toBeLessThanOrEqual(foot);
          }
        }
      }
    }
  });

  it('goes round every line but not round an eraser, which leaves nothing', () => {
    const line = (points: number[], tool: PaperStroke['tool'] = 'pen') => ({ tool, width: 10, points });
    expect(drawnBox([line([100, 200]), line([300, 50]), line([900, 900], 'eraser')])).toEqual([93, 43, 307, 207]);
    expect(drawnBox([line([900, 900], 'eraser')])).toBeNull();
    expect(drawnBox([])).toBeNull();
  });
});

describe('an eraser', () => {
  const rub = (over: Partial<PaperStroke> = {}): PaperStroke => ({ tool: 'eraser', color: 'white', width: 40, points: [100, 100, 200, 100], ...over });

  it('takes away what was drawn before it, and not what comes after', () => {
    const [first, second, after] = [brush(), brush({ color: 'sun' }), brush({ color: 'leaf' })];
    const [one, two] = [rub(), rub({ points: [250, 100, 300, 100] })];
    expect(inkGroups([first, one, second, two, after])).toEqual([
      { strokes: [first], rubs: [one, two] },
      { strokes: [second], rubs: [two] },
      { strokes: [after], rubs: [] },
    ]);
  });

  it('takes away poured paint too, and has nothing to do with what it does not reach', () => {
    const pool: PaperStroke = { tool: 'fill', color: 'leaf', width: 1, points: [90, 90, 300, 90, 300, 300] };
    const [far, near] = [brush({ points: [100, 900, 300, 900] }), brush()];
    expect(inkGroups([far, near, pool, rub()])).toEqual([
      { strokes: [pool], rubs: [rub()] },
      { strokes: [far], rubs: [] },
      { strokes: [near], rubs: [rub()] },
    ]);
  });

  it('takes away only what its own hand drew, where several drew together', () => {
    const [mine, theirs] = [brush(), brush({ hand: 1 })];
    expect(inkGroups([mine, theirs, rub({ hand: 1 })])).toEqual([
      { strokes: [mine], rubs: [] },
      { strokes: [theirs], rubs: [rub({ hand: 1 })] },
    ]);
    expect(check(mine).ok).toBe(true);
    expect(check(theirs).ok).toBe(false);
  });
});
