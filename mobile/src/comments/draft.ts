import type { Dispatch, SetStateAction } from 'react';
import { keep, kept, useKept } from '../api/kept';
import type { CommentSurface } from './thread';

/** Words begun under a post, held while the app runs: closing its comments and opening them again finds them still in the box. */

const keyOf = (surface: CommentSurface, postId: string): string => `comment-draft:${surface}:${postId}`;

export function useCommentDraft(surface: CommentSurface, postId: string): [string, Dispatch<SetStateAction<string>>] {
  return useKept(keyOf(surface, postId), '');
}

/** Puts words that were not sent back in the box for the next visit, before anything begun since. */
export function keepForLater(surface: CommentSurface, postId: string, words: readonly string[]): void {
  const key = keyOf(surface, postId);
  const begun = kept<string>(key);
  keep(key, [...words, ...(begun ? [begun] : [])].join('\n'));
}
