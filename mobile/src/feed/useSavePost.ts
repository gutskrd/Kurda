import { useNavigation } from '@react-navigation/native';
import { useIntents } from '../api/optimistic';
import { useAuth } from '../auth/AuthContext';
import { useAccountGate } from '../auth/AccountGate';
import type { RootNavigation } from '../navigation/rootStack';
import { useI18n } from '../i18n/I18nContext';
import { showSnack } from '../theme/snack';
import { savePost } from './api';
import { engaged } from './engaged';
import type { FeedItem, PostEngagement } from './types';

/**
 * Saving a post or letting it go, shown at once and sent behind it. A save is said once it is kept, with the way to the
 * list it joined; letting one go is said quietly. A guest is offered an account first.
 */
export function useSavePost(post: Pick<FeedItem, 'key' | 'targetType' | 'id'>, was: boolean): { saved: boolean; toggle: () => void } {
  const { client } = useAuth();
  const { require } = useAccountGate();
  const { t } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const saving = useIntents<string, boolean, { on: boolean; engagement: PostEngagement }>(
    async (key, on) => {
      const res = await savePost(client, post, on);
      if (!res.ok) return res;
      engaged(key, res.data.engagement);
      showSnack(
        on
          ? { icon: 'bookmark-fill', text: t('feed.savedSnack'), action: { label: t('feed.seeAllSaved'), onPress: () => navigation.navigate('Saved') } }
          : { icon: 'bookmark', text: t('feed.unsavedSnack') },
      );
      return res;
    },
    { answered: (data) => data.on },
  );
  const saved = saving.shown(post.key, was);
  return {
    saved,
    toggle: () => {
      if (require('save')) saving.want(post.key, !saved, was);
    },
  };
}
