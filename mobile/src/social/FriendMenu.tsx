import { useMemo } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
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
import { undoAction } from './format';

/**
 * The "⋯" at the end of a friend's row: end the friendship, report or block, in the order and with the pictures their
 * profile has. Ending and blocking name the person and wait for a yes.
 */
export function FriendMenu({ userId, name, onRemove, onReport }: { userId: string; name: string; onRemove: () => void; onReport: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const block = useBlock();
  const actions = useMemo<SheetAction[]>(() => {
    const undo = undoAction('friends')!;
    const ask = (title: string, note: string | undefined, yes: string, run: () => void): void =>
      Alert.alert(title, note, [
        { text: t('common.cancel'), style: 'cancel' },
        { text: yes, style: 'destructive', onPress: run },
      ]);
    return [
      { label: t('friends.removeFriend'), symbol: 'person.badge.minus', onPress: () => ask(t(undo.ask, { name }), undefined, t(undo.confirm), onRemove) },
      { label: t('moderation.report'), symbol: 'flag', onPress: onReport },
      {
        label: t('moderation.block'),
        symbol: 'nosign',
        destructive: true,
        onPress: () => ask(t('moderation.blockWhoTitle', { name }), t('moderation.blockNote'), t('moderation.block'), () => block(userId)),
      },
    ];
  }, [t, name, userId, block, onRemove, onReport]);
  return (
    <ActionMenu title={name} actions={actions} cancel={t('common.cancel')}>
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
