import { useCallback } from 'react';
import { AccessibilityInfo } from 'react-native';
import { GROUP_NOTIFY_MUTES, type GroupNotifications, type GroupNotifyMute } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { showActions, type SheetAction } from '../theme/actionSheet';
import { setGroupNotifications } from './api';
import { groupError } from './groupError';

/** Each length a group can be muted for, as the choice is worded. */
const MUTE_LABEL: Record<GroupNotifyMute, TranslationKey> = {
  '1h': 'groups.notify.for1h',
  '8h': 'groups.notify.for8h',
  '1w': 'groups.notify.for1w',
  always: 'groups.notify.always',
};

/**
 * The thread menu's entry for a group's notifications, once the server has said how the group buzzes the reader:
 * muting asks for how long, turning them back on takes one tap, and either is felt and announced. The chat itself
 * shows every message either way; a refusal goes to `onError`.
 */
export function useGroupMute(
  groupId: string,
  notifications: GroupNotifications | undefined,
  onChanged: (next: GroupNotifications) => void,
  onError: (message: string) => void,
): SheetAction | null {
  const { client } = useAuth();
  const { t } = useI18n();
  const set = useCallback(
    async (mutedFor: GroupNotifyMute | null): Promise<void> => {
      const res = await setGroupNotifications(client, groupId, mutedFor);
      if (!res.ok) {
        haptic('error');
        onError(groupError(res.error, t));
        return;
      }
      haptic('tap');
      onChanged(res.data);
      AccessibilityInfo.announceForAccessibility?.(t(res.data.muted ? 'groups.notify.muted' : 'groups.notify.on'));
    },
    [client, groupId, onChanged, onError, t],
  );
  if (!notifications) return null;
  if (notifications.muted) return { label: t('groups.notify.unmute'), symbol: 'bell', onPress: () => void set(null) };
  return {
    label: t('groups.notify.mute'),
    symbol: 'bell.slash',
    onPress: () =>
      showActions({
        title: t('groups.notify.title'),
        actions: GROUP_NOTIFY_MUTES.map((mutedFor) => ({ label: t(MUTE_LABEL[mutedFor]), onPress: () => void set(mutedFor) })),
        cancel: t('common.cancel'),
      }),
  };
}
