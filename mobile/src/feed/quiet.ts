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
 * person's posts away, and a mute all of them, at once and before the server answers. Each says so in a snack with Undo;
 * a refusal puts the posts back and says why.
 */

/** The two ways to hear less of a person, and where the server keeps each. */
export type Quieting = 'mute' | 'less';
const PATH: Record<Quieting, string> = { mute: '/me/mutes', less: '/me/less-from' };

const quieted: Record<Quieting, ReturnType<typeof createHiddenSet>> = { mute: createHiddenSet(), less: createHiddenSet() };
const notInterestedPosts = createHiddenSet();

/** The key a post is hidden under, the same for a library post and a picture with the same id. */
export const quietKey = (post: Pick<FeedItem, 'targetType' | 'id'>): string => `${post.targetType}:${post.id}`;

/** Whether the reader muted this person or asked for less of them here, so the wall leaves them out. */
export function useQuieted(): (authorId: string) => boolean {
  const muted = quieted.mute.useHidden();
  const less = quieted.less.useHidden();
  return (id) => muted.has(id) || less.has(id);
}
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
  const { hide, unhide } = quieted[how];
  (on ? hide : unhide)(userId);
  const path = `${PATH[how]}/${userId}`;
  const res = on ? await client.put(path, {}) : await client.delete(path);
  if (!res.ok) (on ? unhide : hide)(userId);
  return res;
}

type QuietPost = Pick<FeedItem, 'targetType' | 'id'> & { authorId: string; authorName?: string };

async function quietPost(client: ApiClient, post: QuietPost, on: boolean): Promise<ApiResult<unknown>> {
  const { hide, unhide } = notInterestedPosts;
  const key = quietKey(post);
  (on ? hide : unhide)(key);
  const res = await client.post(`/posts/${post.targetType}/${post.id}/not-interested`, { on });
  if (!res.ok) (on ? unhide : hide)(key);
  return res;
}

export interface Quiet {
  notInterested: (post: QuietPost) => void;
  less: (post: QuietPost) => void;
  mute: (post: QuietPost) => void;
  undo: (post: QuietPost, how: TurnedDown) => void;
  /** What was done, in a few words. */
  said: (how: TurnedDown, name: string) => string;
}

/** With `inPlace`, the screen says what was done and offers Undo where the post stood, so no snack does. */
export function useQuiet({ inPlace = false }: { inPlace?: boolean } = {}): Quiet {
  const { client, user } = useAuth();
  const { t } = useI18n();
  const say = useSayNotSaved();
  // Only a grown-up's Home is ordered by what they turned down, so only they are told of fewer.
  const adult = user?.knownAdult === true;

  const set = useCallback(
    async (post: QuietPost, how: TurnedDown, on: boolean): Promise<boolean> => {
      const res = await (how === 'not' ? quietPost(client, post, on) : quietPerson(client, how, post.authorId, on));
      if (!res.ok) {
        haptic('error');
        say(res.error);
      }
      return res.ok;
    },
    [client, say],
  );

  return useMemo(() => {
    const said = (how: TurnedDown, name: string): string =>
      how === 'not' ? t(adult ? 'feed.notInterestedDone' : 'feed.postHidden') : t(how === 'less' ? 'feed.lessFromDone' : 'feed.mutedWho', { name });
    const ask = (how: TurnedDown) => (post: QuietPost) => {
      void set(post, how, true).then((ok) => {
        if (ok && !inPlace) showSnack({ text: said(how, post.authorName ?? ''), action: { label: t('common.undo'), onPress: () => void set(post, how, false) } });
      });
    };
    return { notInterested: ask('not'), less: ask('less'), mute: ask('mute'), undo: (post, how) => void set(post, how, false), said };
  }, [set, t, adult, inPlace]);
}
