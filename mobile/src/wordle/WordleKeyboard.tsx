import { memo } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../theme/Text';
import { PressAtOnce, Pressable } from '../theme/Pressable';
import { fontScaleCap, radii, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { useSteady } from '../theme/useSteady';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from '../theme/Icon';
import { useKeyboardPrefs } from '../keyboard/prefs';
import { DEL, ENTER, keyboardRows, keyFeedback, type Feedback, type PeyvokDialect } from './board';
import { scriptRow } from '../alphabet/parts';
import { PIECE } from '../games/pieces';
import { FEEDBACK_PIECE, feedbackWord } from './WordleBoard';
import { pressedDim } from '../theme/motion';

/** The gap between keys; half of it on either side is still the key's to tap. */
const GAP = 6;
/** Taller than the 44pt minimum: a key is tapped fast and often. */
const KEY_HEIGHT = 52;

/**
 * The Kurmancî keyboard, coloured by each letter's best score so far. QWERTY with ç ê î ş û as full keys on their
 * own row, or alphabetical (Settings → Keyboard and accents), as on the web. Every row spans the width, so keys
 * are as wide as possible (about 33 pt on a 390 pt phone, the Kurdish letters twice that), and each key's touch
 * area takes half the gap beside it, leaving no dead space.
 *
 * A key's colour only upgrades (grey, yellow, green), and screen readers hear the letter with its score ("ê, in
 * the word, wrong place"). While a guess is checking (`checking`) keys ignore presses and Enter shows a spinner
 * in place of its arrow; `disabled` is for a board no longer in play (a finished battle), and that fades. Soranî has
 * its alphabet, right to left, whatever the app's language.
 */
export function WordleKeyboard({
  keyboard,
  onKey,
  disabled = false,
  checking = false,
  style,
  dialect = 'kmr',
}: {
  keyboard: Record<string, Feedback>;
  onKey: (key: string) => void;
  disabled?: boolean;
  /** A guess is being scored: no key is taken, and Enter says so. */
  checking?: boolean;
  style?: StyleProp<ViewStyle>;
  /** The game's dialect: Soranî draws its own letters, right to left. */
  dialect?: PeyvokDialect;
}): React.JSX.Element {
  const { t } = useI18n();
  const press = useSteady(onKey);
  const [prefs] = useKeyboardPrefs();
  const rows = keyboardRows(prefs.wordleLayout, dialect);
  const sorani = dialect === 'ckb';

  return (
    <PressAtOnce>
      <View style={[styles.keyboard, style]} accessibilityLabel={t('games.wordle.keyboard')}>
        {rows.map((row, ri) => {
          // QWERTY's middle row sits half a key in, as on every phone; every other row, the Kurdish letters'
          // included, fills the width.
          const inset = !sorani && prefs.wordleLayout === 'qwerty' && ri === 1 ? 0.5 : 0;
          return (
            <View key={ri} style={[styles.keyRow, { flexDirection: scriptRow(dialect) }]}>
              {inset > 0 ? <View style={{ flex: inset }} /> : null}
              {row.map((key) => (
                <Key key={key} letter={key} feedback={keyFeedback(keyboard, key)} sorani={sorani} disabled={disabled} checking={checking} onKey={press} />
              ))}
              {inset > 0 ? <View style={{ flex: inset }} /> : null}
            </View>
          );
        })}
      </View>
    </PressAtOnce>
  );
}

/** One key. A typed letter draws none of them, a scored guess only those whose colour changes. */
const Key = memo(function Key({
  letter,
  feedback,
  sorani,
  disabled,
  checking,
  onKey,
}: {
  /** A letter, `ENTER` or `DEL`. */
  letter: string;
  feedback: Feedback | null;
  sorani: boolean;
  disabled: boolean;
  checking: boolean;
  onKey: (key: string) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const control = letter === ENTER || letter === DEL;
  // A key is a letter's tile, and takes the colour its letter has on the board.
  const tile = feedback ? PIECE[FEEDBACK_PIECE[feedback]] : null;
  const named = letter === ENTER ? t('games.wordle.enter') : letter === DEL ? t('games.wordle.backspace') : letter;
  return (
    <Pressable
      onPress={() => onKey(letter)}
      accessibilityRole="button"
      accessibilityLabel={feedback ? `${letter}, ${feedbackWord(feedback, t)}` : named}
      accessibilityState={{ disabled, busy: checking && letter === ENTER }}
      disabled={disabled || checking}
      hitSlop={GAP / 2}
      style={({ pressed }) => [
        styles.key,
        {
          flex: weight(letter),
          backgroundColor: tile ? tile.face : control ? colors.neutralFill : colors.panel,
          borderBottomColor: tile ? tile.lip : colors.neutralLip,
          opacity: disabled ? 0.55 : pressed ? pressedDim : 1,
        },
      ]}
    >
      {letter === DEL ? (
        // Backspace points the way the letters are deleted, leftwards in Kurmancî and rightwards in Soranî.
        <View style={sorani ? styles.mirrored : null}>
          <Icon name="backspace" size={22} color={colors.textPrimary} />
        </View>
      ) : letter === ENTER ? (
        checking ? (
          <ActivityIndicator color={colors.textPrimary} testID="peyvok-checking" />
        ) : (
          <Icon name="key-return" size={22} color={colors.textPrimary} />
        )
      ) : (
        // A key is as wide as a tenth of the row: its letter grows only as far as still fits it.
        <Text style={[styles.keyText, sorani ? styles.soraniKey : null, { color: tile ? tile.ink : colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
          {letter}
        </Text>
      )}
    </Pressable>
  );
});

/** How many letter widths a key takes: Enter and Delete one and a half. */
function weight(key: string): number {
  return key === ENTER || key === DEL ? 1.5 : 1;
}

const styles = StyleSheet.create({
  keyboard: { gap: GAP, alignSelf: 'stretch', width: '100%', maxWidth: 560 },
  keyRow: { flexDirection: 'row', gap: GAP },
  key: {
    height: KEY_HEIGHT,
    minWidth: 0,
    borderRadius: radii.sm,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  // Arabic letters read more clearly without the bold
  soraniKey: { fontWeight: typography.weights.medium },
  mirrored: { transform: [{ scaleX: -1 }] },
});
