/** Two pictures of one movement shown by turns, as wings or steps are, `times` over a run from 0 to 1: each picture's opacity along it. */
export function byTurns(times: number): { range: number[]; of: (picture: 0 | 1) => number[] } {
  const at = Array.from({ length: times }, (_, i) => i / times);
  const shown = (i: number, picture: 0 | 1): number => (i % 2 === picture ? 1 : 0);
  return {
    range: [...at.flatMap((x, i) => (i === 0 ? [0] : [x - 0.0001, x])), 1],
    of: (picture) => [...at.flatMap((_, i) => (i === 0 ? [shown(0, picture)] : [shown(i - 1, picture), shown(i, picture)])), shown(times - 1, picture)],
  };
}
