import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { LIKE_REACTION, type PostReactionPut, type RojMark } from '@kurda/shared';
import { useAccountGate } from '../auth/AccountGate';
import type { FaceRowState } from '../roj/FaceRow';
import { answer } from '../roj/faces';
import { useAnswering, type Answering } from '../roj/useAnswering';
import { showNotice } from '../theme/notice';
import { showSnack } from '../theme/snack';
import { useSteady } from '../theme/useSteady';
import { engaged, onEngaged } from './engaged';
import type { FeedItem, PostEngagement } from './types';

/** The reader's own reaction as it is shown: the mark and the face behind it. */
export interface Mine {
  mark: RojMark;
  face: string | null;
}

/** A post's reactions as drawn, and the taps that change them; shared by its card and its own page. */
export interface PostEngagementState {
  shown: PostEngagement;
  /** The reader's own reaction, or null. */
  mine: Mine | null;
  /** The row of faces, and what a tap in it does. */
  answering: Answering<null>;
  /** Opens the row, or offers a guest an account. */
  open: () => void;
  /** What two taps give: 😍, with the reader's face where one is kept, or the reaction there is already. */
  twice: Mine;
  /** Gives it. One already there stays: two taps only ever add. */
  love: () => void;
}

/** The row that is open now: opening another puts it away, and so does turning the page. */
let shutOpen: (() => void) | null = null;
const watching = new Set<() => void>();
function nowOpen(shut: typeof shutOpen): void {
  shutOpen = shut;
  for (const told of watching) told();
}
export const shutFaces = (): void => shutOpen?.();
export const facesOut = (): boolean => shutOpen !== null;
const watch = (told: () => void): (() => void) => {
  watching.add(told);
  return () => void watching.delete(told);
};
/** Whether a row is out on any post. */
export const useFacesOut = (): boolean => useSyncExternalStore(watch, facesOut);

/** Makes this row the one that is out for as long as it is open. */
export function useOneRow(row: FaceRowState, setRow: (row: FaceRowState) => void): void {
  useEffect(() => {
    if (row === 'shut') return undefined;
    const shut = (): void => setRow('shut');
    shutOpen?.();
    nowOpen(shut);
    return () => {
      if (shutOpen === shut) nowOpen(null);
    };
  }, [row, setRow]);
}

/**
 * Reacting to a post, shown at once and sent behind it like the answer to a day (roj/faces.ts); the server's answer brings
 * everybody else's, and a refusal goes back with a short message. A guest is offered an account first.
 */
export function usePostEngagement(item: FeedItem): PostEngagementState {
  const { require } = useAccountGate();
  // The engagement as the server last told it: the item's, or a fresher answer to a tap here or elsewhere.
  const [told, setTold] = useState(item.engagement);
  useEffect(() => setTold(item.engagement), [item.engagement]);
  useEffect(() => onEngaged((key, engagement) => key === item.key && setTold(engagement)), [item.key]);
  /** The reaction given here and still on its way. */
  const [wish, setWish] = useState<{ mark: RojMark | null; face: string | null } | null>(null);
  const reaction = wish ? wish.mark : told.reaction;

  const answering = useAnswering<null>({
    once: true,
    chosen: () => reaction,
    send: async (sender, _post, mark, how) => {
      const said = await answer<RojMark, PostReactionPut<PostEngagement>>(
        sender,
        { id: item.key, path: `/posts/${item.targetType}/${item.id}/reaction`, reaction, reactionFace: wish ? wish.face : told.reactionFace, note: (to, face) => setWish({ mark: to, face }) },
        mark,
        how,
      );
      if (said.stands) {
        setWish(null);
        if (said.put) engaged(item.key, { ...said.put.engagement, reactionFace: said.put.reactionFace });
      }
      return said;
    },
    say: (text, wrong) => (wrong ? showNotice(text) : showSnack({ text })),
  });
  const { faces, row, setRow, give } = answering;
  const face = faces.still(wish ? wish.face : told.reactionFace);

  useOneRow(row, setRow);

  const open = useCallback(() => {
    if (require('react')) setRow('open');
  }, [require, setRow]);
  const love = useSteady(() => {
    if (reaction === null) give(null, LIKE_REACTION);
  });

  const mine = reaction ? { mark: reaction, face } : null;
  return { shown: { ...told, reaction, reactionFace: face }, mine, answering, open, twice: mine ?? { mark: LIKE_REACTION, face: faces.face(LIKE_REACTION) }, love };
}
