/** The story's bookmark: on screen at once, then on the server, as every quick choice is (api/optimistic.ts). */
import { useIntents } from '../api/optimistic';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { setBookmark } from './api';

/** `kept`: the bookmark in the reader's record; `onKept` hears each one the server keeps, with its story. */
export function useBookmark(storyId: string | null, kept: boolean, onKept: (storyId: string, on: boolean) => void): { bookmarked: boolean; toggle: () => void } {
  const { client } = useAuth();
  const bookmarking = useIntents<string, boolean>(async (id, on) => {
    const res = await setBookmark(client, id, on);
    if (res.ok) onKept(id, on);
    return res;
  });
  const bookmarked = storyId ? bookmarking.shown(storyId, kept) : false;
  const toggle = (): void => {
    if (!storyId) return;
    haptic('tap');
    bookmarking.want(storyId, !bookmarked, kept);
  };
  return { bookmarked, toggle };
}
