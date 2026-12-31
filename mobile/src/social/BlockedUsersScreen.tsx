import { useCallback } from 'react';
import { dateText } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { sideBySide } from '../i18n/format';
import { atHandle } from '../profile/handle';
import { blockedUsers, hideBlocked, unblockUser, unhideBlocked, type BlockedUser } from './blocks';
import { shownName } from './format';
import { PeopleToUndo } from './PeopleToUndo';
import { Alert } from '../theme/Alert';

/** "3 Sep" or "3 Sep 2024" (the year only when it is not this one), in the app's language, not the phone's. */
function when(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const sameYear = d.getFullYear() === new Date().getFullYear();
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) };
  return dateText(d, locale, options);
}

/**
 * The people you have blocked, and the only way back. A block is total (the other person leaves search, your friends
 * list and every board, and their profile answers "no such user" to you), so no other screen could offer to undo it. It
 * lives in Settings because it is account state. Unblocking asks first, as on the website, and says in the question and
 * under the list what people get wrong: it does not restore a friendship, and it puts you back within reach of someone
 * you chose to avoid.
 */
export function BlockedUsersScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const read = useCallback(
    (offset: number) => blockedUsers(client, offset).then((res) => (res.ok ? { ...res, data: { people: res.data.blocked ?? [], total: res.data.total ?? 0 } } : res)),
    [client],
  );
  return (
    <PeopleToUndo<BlockedUser>
      title={t('settings.blocked.title')}
      help={t('settings.blocked.help')}
      none={t('settings.blocked.none')}
      noneBody={t('settings.blocked.noneBody')}
      foot={t('settings.blocked.unblockHint')}
      undo={t('settings.blocked.unblock')}
      keyOf={(user) => user.userId}
      about={(user) => sideBySide([atHandle(user.username), t('settings.blocked.since', { date: when(user.blockedAt, locale) })], locale)}
      read={read}
      onUndo={(user, take) =>
        Alert.alert(t('settings.blocked.unblockWho', { name: shownName(user) }), t('settings.blocked.unblockHint'), [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('settings.blocked.unblock'),
            onPress: () =>
              take(async () => {
                // Back in the lists that left them out, unless the server refuses.
                unhideBlocked(user.userId);
                const res = await unblockUser(client, user.userId);
                if (!res.ok) hideBlocked(user.userId);
                return res;
              }),
          },
        ])
      }
      onExit={onExit}
    />
  );
}
