import { useCallback, useEffect, useState } from 'react';
import { LIKE_REACTION, type RojItem, type RojMark } from '@kurda/shared';
import { answer, answerableRoj } from '../../roj/faces';
import { noteReaction, useDayOf } from '../../roj/store';
import { useAnswering, type Answering } from '../../roj/useAnswering';
import { showNotice } from '../../theme/notice';
import { showSnack } from '../../theme/snack';
import { useSteady } from '../../theme/useSteady';
import { useOneRow, type Mine } from '../usePostEngagement';

/**
 * Reacting to somebody's day on a page of Home, with the same row of faces and the same two taps as a post. The reaction
 * is kept with the page, since the app holds only the days that were opened; one given in the player shows here too.
 */
export function useDayReaction(whose: string, item: RojItem): { mine: Mine | null; answering: Answering<null>; open: () => void; twice: Mine; love: () => void } {
  const opened = useDayOf(whose)?.items.find((one) => one.id === item.id);
  const { reaction, reactionFace = null } = opened ?? item;
  const [given, setGiven] = useState({ mark: reaction, face: reactionFace });
  useEffect(() => setGiven({ mark: reaction, face: reactionFace }), [reaction, reactionFace]);

  const answering = useAnswering<null>({
    once: true,
    chosen: () => given.mark,
    send: (sender, _day, mark, how) => {
      const note = (to: RojMark | null, face: string | null): void => {
        setGiven({ mark: to, face });
        noteReaction(item.id, to, face);
      };
      return answer(sender, { ...answerableRoj({ ...item, reaction: given.mark, reactionFace: given.face }), note }, mark, how);
    },
    say: (text, wrong) => (wrong ? showNotice(text) : showSnack({ text })),
  });
  const { faces, row, setRow, give } = answering;
  useOneRow(row, setRow);

  const open = useCallback(() => setRow('open'), [setRow]);
  // One already there stays: two taps only ever add.
  const love = useSteady(() => {
    if (given.mark === null) give(null, LIKE_REACTION);
  });
  const mine = given.mark ? { mark: given.mark, face: faces.still(given.face) } : null;
  return { mine, answering, open, twice: mine ?? { mark: LIKE_REACTION, face: faces.face(LIKE_REACTION) }, love };
}
