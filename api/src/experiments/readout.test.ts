import { describe, expect, it } from 'vitest';
import { MIN_SETTLED, readExperiment } from './readout.js';

describe('reading an experiment against week one', () => {
  it('calls a variant clearly better only when both sides are large enough and far enough apart', () => {
    const [control, treatment] = readExperiment([
      { variant: 'treatment', exposed: 1200, settled: 1000, reached: 400 },
      { variant: 'control', exposed: 1200, settled: 1000, reached: 330 },
    ]);
    expect(control!.variant).toBe('control');
    expect(control!.rate).toBeCloseTo(0.33);
    expect(control!.vsControl).toBeNull();
    expect(treatment!.vsControl!.difference).toBeCloseTo(0.07);
    expect(treatment!.vsControl!.z).toBeGreaterThan(3);
    expect(treatment!.vsControl!.verdict).toBe('better');
  });

  it('says clearly worse the other way, and not clear yet for a small gap', () => {
    const worse = readExperiment([
      { variant: 'control', exposed: 900, settled: 800, reached: 320 },
      { variant: 'b', exposed: 900, settled: 800, reached: 250 },
    ]);
    expect(worse[1]!.vsControl!.verdict).toBe('worse');
    const close = readExperiment([
      { variant: 'control', exposed: 600, settled: 500, reached: 200 },
      { variant: 'b', exposed: 600, settled: 500, reached: 210 },
    ]);
    expect(close[1]!.vsControl!.verdict).toBe('unclear');
  });

  it('waits for enough people a week in on each side before calling anything, however big the gap', () => {
    const early = readExperiment([
      { variant: 'control', exposed: 400, settled: MIN_SETTLED - 1, reached: 10 },
      { variant: 'b', exposed: 400, settled: MIN_SETTLED + 100, reached: 250 },
    ]);
    expect(early[1]!.vsControl!.verdict).toBe('too_few');
  });

  it('has no rate before anyone settles and no comparison without a control', () => {
    const fresh = readExperiment([
      { variant: 'control', exposed: 5, settled: 0, reached: 0 },
      { variant: 'b', exposed: 4, settled: 0, reached: 0 },
    ]);
    expect(fresh.map((v) => v.rate)).toEqual([null, null]);
    expect(fresh[1]!.vsControl).toEqual({ difference: 0, z: 0, verdict: 'too_few' });
    const orphan = readExperiment([
      { variant: 'b', exposed: 10, settled: 10, reached: 5 },
      { variant: 'a', exposed: 10, settled: 10, reached: 4 },
    ]);
    expect(orphan.map((v) => v.variant)).toEqual(['a', 'b']);
    expect(orphan.every((v) => v.vsControl === null)).toBe(true);
  });
});
