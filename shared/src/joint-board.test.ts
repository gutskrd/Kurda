import { describe, expect, it } from 'vitest';
import { boardFrom, boardWith, thingsOn, type JointBoard, type JointStep } from './joint-board.js';
import type { JointThing, JointView } from './joint.js';
import { DEFAULT_PAPER } from './letter-paper.js';

const page = '00000000-0000-4000-8000-000000000001';
const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const note = (n: number, text = `Silav ${n}`, by = id(900)): JointThing => ({ kind: 'note', note: { text, x: 10, y: 10 }, id: id(n), page, by, n }) as unknown as JointThing;
const view = (seq: number, things: JointView['things']): JointView => ({
  id: id(1000), status: 'open', starter: id(900), paper: DEFAULT_PAPER, seq, people: [], pages: [{ id: page, by: id(900) }], things, postId: null,
});
const steps: JointStep[] = [
  { from: 0, seq: 1, things: [note(1)] },
  { from: 1, seq: 2, things: [note(2), note(3)] },
  { from: 2, seq: 3, things: [{ id: id(2), gone: true }] },
  { from: 3, seq: 4, things: [note(3, 'Çawa yî?')] },
];
const start = boardFrom(view(0, []));
const whole = steps.reduce((board, step) => boardWith(board, step)!, start);

describe('a board made together, as a phone holds it', () => {
  it('takes each step in turn', () => {
    expect(whole.seq).toBe(4);
    expect(thingsOn(whole, page)).toEqual([note(1), note(3, 'Çawa yî?')]);
  });

  it('stays as it is when a step arrives twice', () => {
    expect(boardWith(whole, steps[1]!)).toBe(whole);
  });

  it('says that something is missing rather than skip it', () => {
    expect(boardWith(boardWith(start, steps[0]!)!, steps[2]!)).toBeNull();
  });

  it('catches up from the last step it has, and ends on the same board', () => {
    const behind = boardWith(start, steps[0]!)!;
    const caught = boardFrom(view(4, [{ id: id(2), gone: true }, note(3, 'Çawa yî?')]), behind);
    expect([caught.seq, [...caught.things]]).toEqual([whole.seq, [...whole.things]]);
  });

  it('keeps what came over the connection while an older answer was on its way', () => {
    const board: JointBoard = whole;
    expect(boardFrom(view(2, [note(1), note(2), note(3)]), board)).toBe(board);
  });
});
