import { describe, expect, it } from 'vitest';
import { PACING, createPacer } from './haptics.js';

describe('the pacing', () => {
  it('drops a buzz within 60 ms of the last one', () => {
    const p = createPacer();
    expect(p.allow('tap', 1000)).toBe(true);
    expect(p.allow('tap', 1059)).toBe(false);
    expect(p.allow('select', 1030)).toBe(false);
    expect(p.allow('tap', 1060)).toBe(true);
  });

  it('keeps the one that says more when two arrive at once: a send refused at once is felt as refused', () => {
    const p = createPacer();
    expect(p.allow('tap', 1000)).toBe(true);
    expect(p.allow('error', 1005)).toBe(true);
    // and nothing lighter squeezes in after it
    expect(p.allow('tap', 1010)).toBe(false);
    expect(p.allow('correct', 1020)).toBe(false);
  });

  it('allows at most four in any two seconds, then lets them through again as the window moves on', () => {
    const p = createPacer();
    const at = [0, 100, 200, 300];
    for (const t of at) expect(p.allow('tap', t)).toBe(true);
    expect(p.allow('tap', 400)).toBe(false);
    expect(p.allow('hold', 1999)).toBe(false);
    // the first of the four has left the window
    expect(p.allow('tap', 2000)).toBe(true);
    expect(p.allow('tap', 2061)).toBe(false);
    expect(p.allow('tap', 2100)).toBe(true);
  });

  it('lets a finger glide over eight choices, and the one it takes is still felt', () => {
    const p = createPacer();
    expect(p.allow('hold', 0)).toBe(true);
    for (let i = 1; i <= 8; i += 1) expect(p.allow('select', i * 100)).toBe(true);
    expect(p.allow('select', 900)).toBe(false);
    expect(p.allow('tap', 1000)).toBe(true);
  });

  it('a run of tile taps never uses up the verdict that follows it', () => {
    const p = createPacer();
    for (const t of [0, 100, 200, 300]) expect(p.allow('tap', t)).toBe(true);
    expect(p.allow('tap', 400)).toBe(false);
    expect(p.allow('correct', 500)).toBe(true);
    expect(p.allow('wrong', 900)).toBe(true);
  });

  it('still allows at most four verdicts in any two seconds', () => {
    const p = createPacer();
    for (const t of [0, 100, 200, 300]) expect(p.allow('correct', t)).toBe(true);
    expect(p.allow('wrong', 400)).toBe(false);
    expect(p.allow('error', 500)).toBe(false);
    expect(p.allow('correct', 2000)).toBe(true);
  });

  it('a dropped buzz does not count against the next', () => {
    const p = createPacer();
    for (let t = 0; t < 400; t += 100) p.allow('tap', t);
    // dropped, many times over
    for (let t = 400; t < 2000; t += 70) expect(p.allow('tap', t)).toBe(false);
    expect(p.allow('tap', 2000)).toBe(true);
  });

  it('celebrates once in two seconds: a lesson that ends, keeps the streak and earns a badge buzzes once', () => {
    const p = createPacer();
    expect(p.allow('celebrate', 0)).toBe(true); // lesson complete
    expect(p.allow('celebrate', 0)).toBe(false); // the streak, the same moment
    expect(p.allow('celebrate', 1500)).toBe(false); // the badge, landing a moment later
    expect(p.allow('celebrate', 2000)).toBe(true); // a separate moment
  });

  it('a celebration held back does not stop the other kinds', () => {
    const p = createPacer();
    expect(p.allow('celebrate', 0)).toBe(true);
    expect(p.allow('celebrate', 500)).toBe(false);
    expect(p.allow('tap', 500)).toBe(true);
  });

  it('keeps its numbers as briefed', () => {
    expect(PACING).toEqual({ minGapMs: 60, burstWindowMs: 2000, burstMax: 4, tickMax: 8, celebrateGapMs: 2000, strikeGapMs: 30 });
  });
});

describe('a typewriter’s key strikes', () => {
  it('keep up with fast typing, one in every 30 ms at most', () => {
    const p = createPacer();
    expect(p.allow('strike', 1000)).toBe(true);
    expect(p.allow('strike', 1029)).toBe(false);
    expect(p.allow('strike', 1030)).toBe(true);
    // a whole quick sentence, never capped as a run of taps would be
    for (let t = 1100; t < 4000; t += 70) expect(p.allow('strike', t)).toBe(true);
  });

  it('never use up the allowance of the other light buzzes', () => {
    const p = createPacer();
    for (let t = 0; t < 1000; t += 40) p.allow('strike', t);
    for (const t of [1100, 1200, 1300, 1400]) expect(p.allow('tap', t)).toBe(true);
    expect(p.allow('tap', 1500)).toBe(false);
  });

  it('never hold back a buzz that says more, even the lightest tick', () => {
    const p = createPacer();
    expect(p.allow('strike', 1000)).toBe(true);
    expect(p.allow('select', 1005)).toBe(true);
    const q = createPacer();
    expect(q.allow('strike', 1000)).toBe(true);
    expect(q.allow('tap', 1010)).toBe(true);
  });

  it('give way to any other buzz just felt: a carriage return’s knock is not doubled by its key', () => {
    const p = createPacer();
    expect(p.allow('tap', 1000)).toBe(true);
    expect(p.allow('strike', 1030)).toBe(false);
    expect(p.allow('strike', 1060)).toBe(true);
    // and a dropped strike leaves the next free to come 30 ms after the last one felt
    expect(p.allow('strike', 1090)).toBe(true);
  });

  it('are forgotten with the rest', () => {
    const p = createPacer();
    expect(p.allow('strike', 1000)).toBe(true);
    p.reset();
    expect(p.allow('strike', 1001)).toBe(true);
  });
});
