import { useCallback } from 'react';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { Reactor } from '../roj/RojFaces';
import { WhoReacted } from '../roj/WhoReacted';
import { showNotice } from '../theme/notice';
import { getEngagement, getReactors, takeOffReaction } from './api';
import { engaged } from './engaged';
import type { FeedItem } from './types';

/**
 * Who reacted to a post: how often each reaction was given, which everybody sees, and the people this reader is told
 * about, their friends or everyone on a post of their own, who may take any of them off.
 */
export function ReactedPeople({ item, open, onClose }: { item: FeedItem; open: boolean; onClose: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const { t } = useI18n();
  const { targetType, id, key } = item;
  const read = useCallback(() => getReactors(client, { targetType, id }), [client, targetType, id]);
  const takeOff = (person: Reactor): void => {
    void takeOffReaction(client, item, person.user.id).then(async (res) => {
      if (!res.ok && res.error.status !== 404) return showNotice(describeError(res.error, t));
      const now = await getEngagement(client, item);
      if (now.ok) engaged(key, now.data.engagement);
    });
  };
  return <WhoReacted open={open} read={read} mayTakeOff={() => user?.id === item.author.id} onTakeOff={takeOff} onClose={onClose} testID="post-reactors" />;
}
