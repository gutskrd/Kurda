import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useLargeText } from '../a11y/useFontScale';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { useReader } from '../games/reader';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Alert } from '../theme/Alert';
import { Icon } from '../theme/Icon';
import { QuietLink } from '../theme/QuietLink';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { shownMeaning, type WordMeanings } from './WordAnswer';

/**
 * The one line over Peyvok's keys, for whoever is stuck: a hint first, which is what the word means, and after it the
 * word itself. What a refused guess is told stands in the same place, so nothing on the page moves.
 * Large letters get a line for each of the two, since beside the way to the word a hint would be cut off.
 */
export function StuckLine({ note, hint, onHint, onShow, busy = false }: {
  /** Why the last guess was not taken; it goes with the next letter. */
  note: string | null;
  hint?: string | null;
  /** Asks for the hint; a race has none, and offers the word alone. */
  onHint?: () => void;
  onShow: () => void;
  busy?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const large = useLargeText();
  const ask = (): void =>
    Alert.alert(t('lore.riddle.confirmTitle'), t('games.wordle.overThen'), [
      { text: t('lore.riddle.keepThinking'), style: 'cancel' },
      { text: t('lore.riddle.showAnswer'), onPress: onShow },
    ]);
  if (note) {
    return (
      <View style={styles.line}>
        <Text style={[styles.note, { color: colors.danger }]} accessibilityLiveRegion="polite">
          {note}
        </Text>
      </View>
    );
  }
  if (onHint && !hint) {
    return (
      <View style={styles.line}>
        <QuietLink label={t('games.hint')} onPress={onHint} disabled={busy} testID="peyvok-hint" />
      </View>
    );
  }
  return (
    <View style={[styles.line, large ? styles.stacked : { flexDirection: dir.row }]}>
      {hint ? (
        <View style={[styles.hint, !large && styles.beside, { flexDirection: dir.row }]}>
          <Icon name="lightbulb" size={20} color={colors.textSecondary} />
          <Text style={[styles.meaning, dir.free, { color: colors.textPrimary }]} numberOfLines={2} accessibilityLiveRegion="polite" testID="peyvok-hint-line">
            {hint}
          </Text>
        </View>
      ) : null}
      <QuietLink label={t('lore.riddle.showAnswer')} onPress={ask} disabled={busy} testID="peyvok-show" />
    </View>
  );
}

/** A game's hint once it was asked for, kept while that game is on the screen. */
export function useHint(gameId: string | undefined): { hint: string | null; ask: () => void; error: string | null; busy: boolean } {
  const { client } = useAuth();
  const { t } = useI18n();
  const reader = useReader();
  const [told, setTold] = useState<{ id: string; meanings: WordMeanings; first: string } | null>(null);
  const [failed, setFailed] = useState<{ id: string; line: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = useCallback(() => {
    if (!gameId) return;
    setBusy(true);
    setFailed(null);
    void client.get<{ meanings: WordMeanings; first: string }>(`/wordle/games/${gameId}/hint`).then((res) => {
      setBusy(false);
      if (res.ok) setTold({ id: gameId, ...res.data });
      else setFailed({ id: gameId, line: describeError(res.error, t) });
    });
  }, [client, gameId, t]);
  const mine = told && told.id === gameId ? told : null;
  const hint = mine ? (shownMeaning(mine.meanings, reader, '') ?? t('games.lastLetter.hintLetter', { letter: mine.first })) : null;
  return { hint, ask, error: failed && failed.id === gameId ? failed.line : null, busy };
}

const styles = StyleSheet.create({
  line: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  note: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  stacked: { gap: 0 },
  hint: { alignItems: 'center', gap: spacing.sm },
  beside: { flex: 1, minWidth: 0 },
  meaning: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold, lineHeight: 21 },
});
