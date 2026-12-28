/** What folds away on Who Am I?'s screens, out of the game's way: any part under its title, and how the game scores. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WHO_AM_I_GUESSES, WHO_AM_I_HELP_CAP, WHO_AM_I_HELP_POINTS, WHO_AM_I_QUESTION_COST, WHO_AM_I_START_POINTS, WHO_AM_I_WRONG_GUESS_COST, type WhoAmIAnswerCount } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon, type IconName } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/**
 * A part of the screen folded under its title, out of the game's way. `bare` lays its contents straight on the page,
 * for a list whose rows have fills of their own.
 */
export function Fold({
  title,
  icon,
  bare = false,
  startOpen = false,
  children,
}: {
  title: string;
  icon?: IconName;
  bare?: boolean;
  /** Open from the start, where its contents are the next thing to reach for. */
  startOpen?: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const [open, setOpen] = useState(startOpen);
  return (
    <View style={bare ? styles.foldBare : [styles.fold, { backgroundColor: colors.glassFill }]}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        style={({ pressed }) => [styles.foldHead, { flexDirection: dir.row }, bare ? [styles.foldHeadBare, { backgroundColor: colors.glassFill }] : null, pressed && heldDim]}
      >
        {icon ? <Icon name={icon} size={18} color={colors.textSecondary} grows /> : null}
        <Text style={[styles.foldTitle, dir.text, { color: colors.textPrimary }]}>{title}</Text>
        <View style={open ? styles.turned : null}>
          <Icon name="chevron-down" size={18} color={colors.textSecondary} />
        </View>
      </Pressable>
      {open ? <View style={bare ? null : styles.foldBody}>{children}</View> : null}
    </View>
  );
}

/**
 * How the game scores, folded under its title. `guesses` is how many wrong guesses put a player out (one more in one
 * room than online); `answers` is how many the friends are offered, and only a table of four explains "could be" and
 * "not sure".
 */
export function ScoringNote({ guesses = WHO_AM_I_GUESSES, answers = 4 }: { guesses?: number; answers?: WhoAmIAnswerCount }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const line = [styles.scoringLine, dir.text, { color: colors.textSecondary }];
  return (
    <Fold title={t('games.whoAmI.scoring.title')} icon="star">
      <Text style={line}>
        {t('games.whoAmI.scoring.own', { start: WHO_AM_I_START_POINTS, question: WHO_AM_I_QUESTION_COST, wrong: WHO_AM_I_WRONG_GUESS_COST })}
      </Text>
      <Text style={line}>{t('games.whoAmI.scoring.help', { count: WHO_AM_I_HELP_POINTS, cap: WHO_AM_I_HELP_CAP })}</Text>
      {answers === 4 ? (
        <>
          <Text style={line}>{t('games.whoAmI.scoring.either')}</Text>
          <Text style={line}>{t('games.whoAmI.scoring.unsure')}</Text>
        </>
      ) : null}
      <Text style={line}>{t('games.whoAmI.scoring.out', { count: guesses })}</Text>
    </Fold>
  );
}

const styles = StyleSheet.create({
  fold: { borderRadius: radii.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  // Laid bare, only the title is a surface; what opens under it sits on the page like the rows round it.
  foldBare: { gap: spacing.sm },
  foldHeadBare: { borderRadius: radii.lg, paddingHorizontal: spacing.md },
  foldHead: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', gap: spacing.sm },
  foldTitle: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  foldBody: { gap: spacing.xs, paddingBottom: spacing.sm },
  scoringLine: { fontSize: typography.sizes.text, lineHeight: 22 },
  turned: { transform: [{ rotate: '180deg' }] },
});
