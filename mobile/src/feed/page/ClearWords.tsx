import { useMemo } from 'react';
import type { LetterPaper } from '@kurda/shared';
import { useDirection } from '../../reports/direction';
import { spacing } from '../../theme/tokens';
import { WordsOnPaper } from '../PaperPage';
import type { ClearRoom } from './ClearView';
import { DrawnLeaf, PageLeaves, isDrawn, settleLeaves, type Leaf } from './leaves';

/** A post's words with nothing over them: on their paper, as large as the whole screen lets them be, page by page where they have several. */
export function ClearWords({ title, text, paper, leaves, screen, most, least, land, onShown }: {
  title: string | null;
  text: string | null;
  paper: LetterPaper;
  leaves: readonly Leaf[];
  screen: ClearRoom;
  most: number;
  least: number;
  /** The page to begin on. */
  land: { at: number } | null;
  onShown: (index: number) => void;
}): React.JSX.Element {
  const { rtl } = useDirection();
  const { width, height, top, bottom } = screen;
  const page = useMemo(
    () => ({ paper, width, height, head: 0, bed: bottom, rail: 0, mirrored: rtl, most, least, room: { top: top + spacing.xl, bottom: bottom + spacing.xl, left: spacing.lg, right: spacing.lg } }),
    [paper, width, height, top, bottom, rtl, most, least],
  );
  const { textMost } = useMemo(() => (leaves.length > 1 ? settleLeaves(leaves, page) : { textMost: [] }), [leaves, page]);
  const [leaf] = leaves;
  if (leaves.length > 1) return <PageLeaves {...page} leaves={leaves} textMost={textMost} dots={null} front onCut={uncut} land={land} onShown={onShown} />;
  if (isDrawn(leaf)) return <DrawnLeaf paper={paper} leaf={leaf} width={width} height={height} room={page.room} onCut={uncut} />;
  return <WordsOnPaper {...page} title={title} text={text} />;
}

/** Words that go on past the page are read on the post's own. */
const uncut = (): void => undefined;
