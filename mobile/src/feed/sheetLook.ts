import { isDarkTone, paperColors, type LetterPaper } from '@kurda/shared';
import { useCallback, useState } from 'react';
import { blend } from '../theme/tileTones';
import type { SheetLook } from '../theme/turningTypes';

/** How a post's pages look as they turn (theme/PageTurner.tsx): the back of its paper is the paper's own colour, a little lighter. */
export function sheetLook(paper: LetterPaper): SheetLook {
  const { sheet } = paperColors(paper);
  return isDarkTone(paper.tone)
    ? { back: blend('#FFFFFF', sheet, 0.14), sheen: blend('#FFFFFF', sheet, 0.24), shade: 0.42 }
    : { back: blend('#FFFFFF', sheet, 0.45), sheen: blend('#FFFFFF', sheet, 0.7), shade: 0.3 };
}

/** Pictures turn like prints in an album, white at the back. */
export const PRINT: SheetLook = { back: '#FBFAF6', sheen: '#FFFFFF', shade: 0.42 };

/** Which of a row's pictures have come, or never will, so the page they are on can be turned. */
export function useArrived(): { arrived: (index: number) => boolean; onArrived: (index: number) => void } {
  const [those, setThose] = useState<ReadonlySet<number>>(() => new Set());
  const onArrived = useCallback((index: number) => setThose((was) => (was.has(index) ? was : new Set(was).add(index))), []);
  const arrived = useCallback((index: number) => those.has(index), [those]);
  return { arrived, onArrived };
}
