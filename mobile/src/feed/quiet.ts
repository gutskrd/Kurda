import { useCallback, useMemo } from 'react';
import type { ApiClient } from '../api/client';
import { createHiddenSet, useSayNotSaved } from '../api/optimistic';
import type { ApiResult } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { showSnack } from '../theme/snack';
import type { FeedItem } from './types';

/**
 * Quieting the wall from a post (api feed/quiet.ts): "Not interested" takes that post away, "Less from" keeps most of a
 * person's posts away, and a mute all of them, at once and before the server answers. Each says so in a card at the foot
 * with Undo, as saving a post does; a refusal puts the posts back and says why.
 */

/** The two ways to hear less of a person, and where the server keeps each. */
export type Quieting = 'mute' | 'less';
const PATH: Record<Quieting, string> = { mute: '/me/mutes', less: '/me/less-from' };

const quieted: Record<Quieting, ReturnType<typeof createHiddenSet>> = { mute: createHiddenSet(), less: createHiddenSet() };
const notInterestedPosts = createHiddenSet();

const watching = new Set<() => void>();
/** Told just before posts leave or come back, so a page can let what is left move into their room. */
export function beforeQuieting(told: () => void): () => void {
  watching.add(told);
  return () => void watching.delete(told);
}
/** Hides what a set holds, or lets it back. */
function put(set: ReturnType<typeof createHiddenSet>, key: string, on: boolean): void {
  for (const told of watching) told();
  (on ? set.hide : set.unhide)(key);
}

/** The key a post is hidden under, the same for a library post and a picture with the same id. */
export const quietKey = (post: Pick<FeedItem, 'targetType' | 'id'>): string => `${post.targetType}:${post.id}`;

/**
 * Whether the reader muted this person or asked for less of them here, so the wall leaves them out. The same function until
 * that changes, kept by hand: the build does not see that hooks are used here.
 */
export function useQuieted(): (authorId: string) => boolean {
  const muted = quieted.mute.useHidden();
  const less = quieted.less.useHidden();
  return useCallback((id: string) => muted.has(id) || less.has(id), [muted, less]);
}
/** Everybody muted here so far, whose days leave the row too. */
export const useMuted = quieted.mute.useHidden;
/** Posts marked "Not interested" from this phone so far. */
export const useNotInterested = notInterestedPosts.useHidden;

/** How a post was turned down here: itself, or its writer. */
export type TurnedDown = 'not' | Quieting;
export function useTurnedDown(): (post: Pick<FeedItem, 'targetType' | 'id' | 'author'>) => TurnedDown | null {
  const muted = quieted.mute.useHidden();
  const less = quieted.less.useHidden();
  const not = useNotInterested();
  return (post) => (muted.has(post.author.id) ? 'mute' : less.has(post.author.id) ? 'less' : not.has(quietKey(post)) ? 'not' : null);
}

/** Keeps a person's posts away, or lets them back; a refusal leaves it as it was. */
export async function quietPerson(client: ApiClient, how: Quieting, userId: string, on: boolean): Promise<ApiResult<unknown>> {
  put(quieted[how], userId, on);
  const path = `${PATH[how]}/${userId}`;
  const res = on ? await client.put(path, {}) : await client.delete(path);
  if (!res.ok) put(quieted[how], userId, !on);
  return res;
}

/** A post to quiet, and who wrote it. */
export type QuietPost = Pick<FeedItem, 'targetType' | 'id'> & { authorId: string; authorName?: string };

async function quietPost(client: ApiClient, post: QuietPost, on: boolean): Promise<ApiResult<unknown>> {
  const key = quietKey(post);
  put(notInterestedPosts, key, on);
  const res = await client.post(`/posts/${post.targetType}/${post.id}/not-interested`, { on }, { repeatable: true });
  if (!res.ok) put(notInterestedPosts, key, !on);
  return res;
}

/** Somebody to hear less of, or nothing. */
export type QuietPersonAsk = Pick<QuietPost, 'authorId' | 'authorName'>;

export interface Quiet {
  notInterested: (post: QuietPost) => void;
  less: (who: QuietPersonAsk) => void;
  mute: (who: QuietPersonAsk) => void;
}

export function useQuiet(): Quiet {
  const { client, user } = useAuth();
  const { t } = useI18n();
  const say = useSayNotSaved();
  // Only a grown-up's Home is ordered by what they turned down, so only they are told of fewer.
  const adult = user?.knownAdult === true;

  return useMemo(() => {
    const done = async (set: (on: boolean) => Promise<ApiResult<unknown>>, on: boolean): Promise<boolean> => {
      const res = await set(on);
      if (!res.ok) {
        haptic('error');
        say(res.error);
      }
      return res.ok;
    };
    const ask = (set: (on: boolean) => Promise<ApiResult<unknown>>, text: string): void => {
      void done(set, true).then((ok) => {
        if (ok) showSnack({ icon: 'check-circle-fill', text, action: { label: t('common.undo'), onPress: () => void done(set, false) } });
      });
    };
    return {
      notInterested: (post) => ask((on) => quietPost(client, post, on), t(adult ? 'feed.notInterestedDone' : 'feed.postHidden')),
      less: ({ authorId, authorName: name = '' }) => ask((on) => quietPerson(client, 'less', authorId, on), t('feed.lessFromDone', { name })),
      mute: ({ authorId, authorName: name = '' }) => ask((on) => quietPerson(client, 'mute', authorId, on), t('feed.mutedWho', { name })),
    };
  }, [client, say, t, adult]);
}
