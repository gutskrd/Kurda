import { describe, expect, it } from 'vitest';
import { TYPE_CASTS, TYPE_CODES, TYPE_LETTERS } from './typeLetters';
import { typedStretches, type TypedRun } from './typed';

const typedRuns = (text: string): TypedRun[] => typedStretches(text).flat();
const letters = [...TYPE_LETTERS];
/** The words a run of casts stands for. */
const read = (runs: readonly TypedRun[]): string =>
  [...runs.map((run) => run.text).join('')]
    .map((c) => {
      const code = c.codePointAt(0)! - TYPE_CODES;
      return code >= 0 && code < letters.length * TYPE_CASTS ? letters[Math.floor(code / TYPE_CASTS)] : c;
    })
    .join('');
/** The ink of each letter in turn. */
const inks = (runs: readonly TypedRun[]): number[] => runs.flatMap((run) => [...run.text].map(() => run.ink));

const VERSE = 'Hin bîranîn cihekî di pirtûkekê de heq dikin, ne di roja te ya îro de.';

describe('a typewriter’s ink', () => {
  it('draws the same words, letter for letter', () => {
    for (const text of [VERSE, 'Şîr, nan û 3 hêk (€2).', '  two  spaces ', '']) {
      expect(read(typedRuns(text))).toBe(text);
      expect(inks(typedRuns(text))).toHaveLength([...text].length);
    }
  });

  it('inks letters unevenly, a few of them deep and a few pale', () => {
    const all = inks(typedRuns(VERSE.repeat(12)));
    const share = (from: number, to: number): number => all.filter((ink) => ink > from && ink <= to).length / all.length;
    expect(share(0.95, 1)).toBeGreaterThan(0.06);
    expect(share(0.95, 1)).toBeLessThan(0.22);
    expect(share(0, 0.5)).toBeGreaterThan(0.05);
    expect(share(0, 0.5)).toBeLessThan(0.2);
  });

  it('changes nothing already on the paper as the writing goes on', () => {
    const whole = typedRuns(VERSE);
    const flat = whole.map((run) => run.text).join('');
    for (let n = 1; n < VERSE.length; n += 1) {
      const so = typedRuns(VERSE.slice(0, n));
      expect(so.map((run) => run.text).join('')).toBe(flat.slice(0, n));
      expect(inks(so)).toEqual(inks(whole).slice(0, n));
    }
  });

  it('does not ink a word the same way each time it comes', () => {
    const [first, second] = [typedRuns('berf berf berf berf').map((run) => run.text).join('').split(' ')].map((words) => [words[0], words[3]])[0]!;
    expect(first).not.toBe(second);
  });

  it('leaves whole what it has no casts of: joined letters keep one ink a word, an emoji its own colours', () => {
    const soran = typedRuns('ئەمڕۆ بەفر دەبارێت');
    expect(soran.map((run) => run.text).join('')).toBe('ئەمڕۆ بەفر دەبارێت');
    for (const run of soran) expect(run.text.trim().split(' ').length).toBeGreaterThan(0);
    expect(soran.length).toBeLessThanOrEqual(3);
    expect(Math.min(...soran.map((run) => run.ink))).toBeGreaterThan(0.5);
    expect(typedRuns('🙂')).toEqual([{ text: '🙂', ink: 1 }]);
    // A mark set over a letter has its place only over the plain one.
    expect(typedRuns('x\u0302').map((run) => run.text).join('')).toBe('x\u0302');
  });

  it('inks a very long text letter by letter only at its start, and types again only where a key fell', () => {
    const long = `${VERSE} `.repeat(400);
    const typed = typedStretches(long);
    expect(read(typed.flat())).toBe(long);
    expect(typed.flat().length).toBeLessThan(1200);
    const on = typedStretches(`${long}Û`);
    expect(on.filter((runs, i) => runs !== typed[i]).length).toBeLessThanOrEqual(2);
    // A word without an end is cut into stretches too.
    expect(typedStretches('a'.repeat(3000)).length).toBeGreaterThan(8);
  });

  it('leaves the other paragraphs as they are while one is written', () => {
    const [before, after] = [typedStretches(`Yek\nDu\nSê`), typedStretches(`Yek û nîv\nDu\nSê`)];
    expect(after.slice(1)).toEqual(before.slice(1));
    expect(after[1]).toBe(before[1]);
  });
});
