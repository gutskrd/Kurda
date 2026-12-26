import { StyleSheet } from 'react-native';
import { Pressable } from '../theme/Pressable';
import type { PlayGame } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from '../theme/Icon';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReport } from './ask';
import { heldDim } from '../theme/MotionParts';

/**
 * Report one player of a game by their seat: the server maps game and seat to the person, so the phone never holds
 * anyone else's account id. A quiet flag at the end of their row; no Block at the end, since there is no account to block.
 */
export function PlayerReportButton({
  game,
  gameId,
  seat,
  name,
}: {
  game: PlayGame;
  gameId: string;
  seat: number;
  /** What the game calls them: their name when you may see it, else null ("Player 3"). */
  name: string | null;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const report = useReport();
  const label = name ?? t('report.playerSeat', { seat });
  return (
    <Pressable
      onPress={() => report({ target: { type: 'game_player', game, gameId, seat }, name: label })}
      accessibilityRole="button"
      accessibilityLabel={t('report.title.named', { name: label })}
      style={({ pressed }) => [styles.button, pressed && heldDim]}
    >
      <Icon name="flag" size={16} color={colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
});
