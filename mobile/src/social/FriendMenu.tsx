import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { doesFollow, isFollowedBy } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { Alert } from '../theme/Alert';
import { ActionMenu } from '../theme/ActionMenu';
import type { SheetAction } from '../theme/actionSheet';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { PICTURE_BUTTON } from '../theme/PictureButton';
import { useTheme } from '../theme/ThemeProvider';
import { spacing } from '../theme/tokens';
import { useDirection } from '../reports/direction';
import { useBlock } from './blocks';
import type { Followed, Following } from './useFollow';

/** Ending what is between the reader and somebody, as every menu about a person offers it; each asks first where it should (useFollow). */
export function useEndings(person: Followed, following: Following): SheetAction[] {
  const { t } = useI18n();
  const status = following.standing(person);
  return [
    ...(doesFollow(status) ? [{ label: t('follow.stop'), symbol: 'person.badge.minus', onPress: () => following.stop(person) }] : []),
    ...(isFollowedBy(status) ? [{ label: t('follow.remove'), symbol: 'person.crop.circle.badge.xmark', onPress: () => following.remove(person) }] : []),
  ];
}

/**
 * The "⋯" at the end of somebody's row: stop following them, take them off your followers, report or block, in the order
 * and with the pictures their profile has.
 */
export function FriendMenu({ person, following, onReport }: { person: Followed; following: Following; onReport: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const block = useBlock();
  const endings = useEndings(person, following);
  const { userId, name } = person;
  const lasting = useMemo<SheetAction[]>(
    () => [
      { label: t('moderation.report'), symbol: 'flag', onPress: onReport },
      {
        label: t('moderation.block'),
        symbol: 'nosign',
        destructive: true,
        onPress: () =>
          Alert.alert(t('moderation.blockWhoTitle', { name }), t('moderation.blockNote'), [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('moderation.block'), style: 'destructive', onPress: () => block(userId) },
          ]),
      },
    ],
    [t, name, userId, block, onReport],
  );
  return (
    <ActionMenu title={name} actions={[...endings, ...lasting]} cancel={t('common.cancel')}>
      {(open) => (
        <Pressable
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={t('moderation.moreAbout', { name })}
          testID="friend-more"
          style={({ pressed }) => [styles.more, dir.row === 'row-reverse' ? styles.toLeft : styles.toRight, { opacity: pressed ? pressedDim : 1 }]}
        >
          <Icon name="more" size={24} color={colors.textSecondary} />
        </Pressable>
      )}
    </ActionMenu>
  );
}

const styles = StyleSheet.create({
  // Narrower than the picture buttons and with no disc of its own: it is there when wanted, and leaves the name its room.
  more: { width: 36, height: PICTURE_BUTTON, alignItems: 'center', justifyContent: 'center' },
  // Into the row's padding, so its dots end where the rows' edges line up.
  toRight: { marginRight: -spacing.sm, marginLeft: -spacing.xs },
  toLeft: { marginLeft: -spacing.sm, marginRight: -spacing.xs },
});
