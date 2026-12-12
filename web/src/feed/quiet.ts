import { useCallback, useSyncExternalStore } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useT } from '../i18n/I18nProvider';
import { failureText } from '../lib/optimistic';
import { showNotice } from '../lib/notice';
import { showSnack } from '../lib/snack';
import type { FeedItem } from '../lib/types';

/**
 * Quieting the wall from a post's ⋯ (api feed/quiet.ts): "Not interested" takes that post away, and muting someone takes
 * every post of theirs away, at once and before the server answers. Each says so at the foot of the screen with Undo;
 * a refusal puts the posts back and says why. Kept outside React so every card on every wall hears it.
 */

interface Quieted {
  authors: ReadonlySet<string>;
  posts: ReadonlySet<string>;
}

let quieted: Quieted = { authors: new Set(), posts: new Set() };
const listeners = new Set<() => void>();

function change(next: Quieted): void {
  quieted = next;
  for (const listener of listeners) listener();
}
const toggled = (set: ReadonlySet<string>, id: string, on: boolean): ReadonlySet<string> => {
  const next = new Set(set);
  if (on) next.add(id);
  else next.delete(id);
  return next;
};
/** The key a post is quieted under, so its reposts go with it. */
export const quietKey = (post: Pick<FeedItem, 'targetType' | 'id'>): string => `${post.targetType}:${post.id}`;

/** Takes every post of this person off the walls, or brings them back. */
export const quietAuthor = (id: string, on: boolean): void => change({ ...quieted, authors: toggled(quieted.authors, id, on) });
const quietPost = (key: string, on: boolean): void => change({ ...quieted, posts: toggled(quieted.posts, key, on) });

/** The people and posts quieted from this tab so far, which the wall leaves out. */
export function useQuieted(): Quieted {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => quieted,
  );
}

type QuietPost = Pick<FeedItem, 'targetType' | 'id' | 'author'>;

/** "Not interested" and mute, each optimistic, said in a snack with Undo. */
export function useQuiet(): { notInterested: (item: QuietPost) => void; mute: (item: QuietPost) => void } {
  const { client } = useAuth();
  const t = useT();

  const notInterested = useCallback(
    (item: QuietPost) => {
      const key = quietKey(item);
      const path = `/posts/${item.targetType}/${item.id}/not-interested`;
      const set = async (on: boolean): Promise<void> => {
        quietPost(key, on);
        const res = await client.post(path, { on });
        if (res.ok) return;
        quietPost(key, !on);
        showNotice(failureText(res.error, t));
      };
      void set(true).then(() => {
        if (quieted.posts.has(key)) {
          showSnack({ text: t('feed.notInterestedDone'), action: { label: t('common.undo'), onPress: () => void set(false) } });
        }
      });
    },
    [client, t],
  );

  const mute = useCallback(
    (item: QuietPost) => {
      const { id, username } = item.author;
      const set = async (on: boolean): Promise<void> => {
        quietAuthor(id, on);
        const res = on ? await client.put(`/me/mutes/${id}`, {}) : await client.delete(`/me/mutes/${id}`);
        if (res.ok) return;
        quietAuthor(id, !on);
        showNotice(failureText(res.error, t));
      };
      void set(true).then(() => {
        if (quieted.authors.has(id)) {
          showSnack({ text: t('feed.mutedWho', { name: username }), action: { label: t('common.undo'), onPress: () => void set(false) } });
        }
      });
    },
    [client, t],
  );

  return { notInterested, mute };
}
