import { useRef } from 'react';
import { useIntents } from '../api/optimistic';
import { useAccountGate } from '../auth/AccountGate';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { showSnack } from '../theme/snack';
import { useNewest } from '../theme/useNewest';
import { repostPost } from './api';
import { engaged } from './engaged';
import type { FeedItem, PostEngagement } from './types';

/**
 * Passing a post on to one's friends, on whose Home it then stands, or taking that back; shown at once and sent behind
 * it. One tap does it, so what it did is said with the way back beside it. A guest is offered an account first.
 */
export function useRepost(post: Pick<FeedItem, 'key' | 'targetType' | 'id'>, told: Pick<PostEngagement, 'reposts' | 'reposted'>): { reposted: boolean; count: number; toggle: () => void } {
  const { client } = useAuth();
  const { require } = useAccountGate();
  const { t } = useI18n();
  const takeBack = useRef<() => void>(() => undefined);
  const posting = useIntents<string, boolean, { on: boolean; engagement: PostEngagement }>(
    async (key, on) => {
      const res = await repostPost(client, post, on);
      if (!res.ok) return res;
      engaged(key, res.data.engagement);
      showSnack(on ? { icon: 'repost-done', text: t('repost.done'), action: { label: t('common.undo'), onPress: () => takeBack.current() } } : { icon: 'repost', text: t('repost.undone') });
      return res;
    },
    { answered: (data) => data.on },
  );
  useNewest(takeBack, () => posting.want(post.key, false, true));
  const reposted = posting.shown(post.key, told.reposted);
  return {
    reposted,
    count: Math.max(0, told.reposts + Number(reposted) - Number(told.reposted)),
    toggle: () => {
      if (require('repost')) posting.want(post.key, !reposted, told.reposted);
    },
  };
}
