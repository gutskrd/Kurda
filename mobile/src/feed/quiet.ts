import { useCallback, useMemo } from 'react';
import { createHiddenSet, useSayNotSaved } from '../api/optimistic';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { showSnack } from '../theme/snack';
import type { FeedItem } from './types';

/**
 * Quieting the wall from a post's menu (api feed/quiet.ts): "Not interested" takes that post away, and muting someone
 * takes every post of theirs away, at once and before the server answers. Each says so in a snack with Undo; a refusal
 * puts the posts back and says why.
 */

const mutedAuthors = createHiddenSet();
const notInterestedPosts = createHiddenSet();

/** The key a post is hidden under, the same for a library post and a picture with the same id. */
export const quietKey = (post: Pick<FeedItem, 'targetType' | 'id'>): string => `${post.targetType}:${post.id}`;

/** People muted from this phone so far, whose posts the wall leaves out. */
export const useMutedAuthors = mutedAuthors.useHidden;
/** Posts marked "Not interested" from this phone so far. */
export const useNotInterested = notInterestedPosts.useHidden;

type QuietPost = Pick<FeedItem, 'targetType' | 'id'> & { authorId: string; authorName?: string };

export function useQuiet(): { notInterested: (post: QuietPost) => void; mute: (post: QuietPost) => void } {
  const { client } = useAuth();
  const { t } = useI18n();
  const say = useSayNotSaved();

  const notInterested = useCallback(
    (post: QuietPost) => {
      const key = quietKey(post);
      const set = async (on: boolean): Promise<boolean> => {
        if (on) notInterestedPosts.hide(key);
        else notInterestedPosts.unhide(key);
        const res = await client.post(`/posts/${post.targetType}/${post.id}/not-interested`, { on });
        if (res.ok) return true;
        if (on) notInterestedPosts.unhide(key);
        else notInterestedPosts.hide(key);
        haptic('error');
        say(res.error);
        return false;
      };
      haptic('tap');
      void set(true).then((done) => {
        if (done) showSnack({ text: t('feed.notInterestedDone'), action: { label: t('common.undo'), onPress: () => void set(false) } });
      });
    },
    [client, t, say],
  );

  const mute = useCallback(
    (post: QuietPost) => {
      const id = post.authorId;
      const set = async (on: boolean): Promise<boolean> => {
        if (on) mutedAuthors.hide(id);
        else mutedAuthors.unhide(id);
        const res = on ? await client.put(`/me/mutes/${id}`, {}) : await client.delete(`/me/mutes/${id}`);
        if (res.ok) return true;
        if (on) mutedAuthors.unhide(id);
        else mutedAuthors.hide(id);
        haptic('error');
        say(res.error);
        return false;
      };
      haptic('tap');
      void set(true).then((done) => {
        if (done) {
          showSnack({ text: t('feed.mutedWho', { name: post.authorName ?? '' }), action: { label: t('common.undo'), onPress: () => void set(false) } });
        }
      });
    },
    [client, t, say],
  );

  return useMemo(() => ({ notInterested, mute }), [notInterested, mute]);
}
