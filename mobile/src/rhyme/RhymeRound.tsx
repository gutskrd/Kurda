import type { ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET, reachRoom } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { Hand } from '../games/GamePage';
import { useEntryRow } from '../games/entryRow';
import { useBarRoom } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { ScrollView } from '../theme/Scroll';
import { Text, TextInput } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { wordDirection, wordLanguage } from '../wordle/WordAnswer';
import type { Dialect } from './matchApi';
import type { FoundRhyme, useRhymeWords } from './rhymeParts';
import { PAPER, PAPER_INK } from './RhymeStage';

/** The pieces of a timed rhyme round, the same against the clock alone and against a friend. */

/**
 * The round's page: time and points over the two birds, which say the word and the rhyme just found, then every rhyme so
 * far as a paper tag, and the hand at the foot.
 */
export function RhymePlay({ head, stage, found, dialect, hand }: {
  head: ReactNode;
  stage: ReactNode;
  found: readonly FoundRhyme[];
  dialect: Dialect | undefined;
  hand: ReactNode;
}): React.JSX.Element {
  const { bottom, behind } = useBarRoom(spacing.sm);
  return (
    <KeyboardFollow behind={behind}>
      <View style={styles.page}>
        {head}
        {stage}
      </View>
      {/* The newest is the one the bird sings. */}
      <FoundTags found={found.slice(1)} dialect={dialect} />
      <Hand bottom={bottom}>{hand}</Hand>
    </KeyboardFollow>
  );
}

/** The rhymes so far, newest first, in one row of paper tags that is swept sideways when it is long. */
function FoundTags({ found, dialect }: { found: readonly FoundRhyme[]; dialect: Dialect | undefined }): React.JSX.Element {
  const { t, digits } = useI18n();
  const dir = useDirection();
  return (
    <ScrollView
      horizontal
      style={[styles.tags, ROOM.scroller]}
      contentContainerStyle={[styles.tagRow, ROOM.content, { flexDirection: dir.row }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="none"
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={t('games.rhyme.foundList')}
    >
      {found.map((f) => (
        <View
          key={f.word}
          accessible
          accessibilityLabel={[f.word, f.quality ? t(f.quality === 'perfect' ? 'games.rhyme.quality.perfect' : 'games.rhyme.quality.near') : '', f.points ? digits(`+${f.points}`) : ''].filter(Boolean).join(', ')}
          style={styles.tag}
        >
          <Text style={[styles.tagWord, wordDirection(dialect)]} accessibilityLanguage={wordLanguage(dialect)}>
            {f.word}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

/** The player's own part: a rhyme to type, and Add; with nothing typed, a hint where the round gives them. */
export function RhymeHand({ dialect, words, shift, onSend, onHint, hinting = false }: {
  dialect: Dialect | undefined;
  words: ReturnType<typeof useRhymeWords>;
  /** Moves the field aside, as a refused word shakes it. */
  shift?: Animated.Value | Animated.AnimatedInterpolation<number>;
  onSend: () => void;
  onHint?: () => void;
  /** A hint is on its way. */
  hinting?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const entry = useEntryRow(onHint ? [t('games.hint'), t('games.rhyme.add')] : [t('games.rhyme.add')]);
  // What came of the last word; a line that starts with + is points.
  const { note, value, typing } = words;
  const won = note?.startsWith('+') ?? false;
  return (
    <>
      {note ? (
        <Text accessibilityLiveRegion="polite" style={[styles.note, { color: won ? colors.success : colors.danger }]}>
          {won ? digits(note) : note}
        </Text>
      ) : null}
      <Animated.View style={shift ? { transform: [{ translateX: shift }] } : null}>
        <View style={entry.row}>
          <TextInput
            style={[styles.input, entry.field, wordDirection(dialect), { backgroundColor: colors.controlTrack, color: colors.textPrimary }]}
            // The field's purpose for screen readers too, since not all read placeholders.
            accessibilityLabel={t('games.rhyme.yourRhyme')}
            placeholder={t('games.rhyme.yourRhyme')}
            placeholderTextColor={colors.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            maxLength={64}
            value={value}
            onChangeText={words.onChange}
            onSelectionChange={typing.onSelectionChange}
            selection={typing.selection}
            onSubmitEditing={onSend}
            submitBehavior="submit"
            returnKeyType="send"
          />
          {/* Add stays until the word is judged: nothing flickers after each one, and a second tap on it asks for no hint. */}
          {onHint && value.trim() === '' && (hinting || words.waiting === 0) ? (
            <ClayButton label={t('games.hint')} tone="neutral" busy={hinting} onPress={onHint} testID="rhyme-hint" />
          ) : (
            <ClayButton label={t('games.rhyme.add')} tone="primary" onPress={onSend} />
          )}
        </View>
      </Animated.View>
    </>
  );
}

/** The round's rhymes, newest first, each with how well it rhymes and its points. */
export function FoundList({ found, dialect }: { found: readonly FoundRhyme[]; dialect: Dialect | undefined }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const dir = useDirection();
  return (
    <View style={styles.found} accessibilityLabel={t('games.rhyme.foundList')}>
      {found.map((f, i) => (
        <View key={`${f.word}-${i}`} style={[styles.foundRow, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
          <Text style={[styles.foundWord, wordDirection(dialect), { color: colors.textPrimary }]} accessibilityLanguage={wordLanguage(dialect)}>
            {f.word}
          </Text>
          {/* A rhyme found before a match was opened again has its word only; its points are in the score. */}
          {f.quality ? (
            <View style={[styles.foundMeta, { flexDirection: dir.row }]}>
              {/* Perfect and near rhymes are both right; the word says which. */}
              <Text style={[styles.foundQuality, { color: f.quality === 'perfect' ? colors.success : colors.textSecondary }]}>
                {t(f.quality === 'perfect' ? 'games.rhyme.quality.perfect' : 'games.rhyme.quality.near')}
              </Text>
              <Text style={[styles.foundPoints, { color: colors.textSecondary }]}>{digits(`+${f.points}`)}</Text>
            </View>
          ) : f.meaning ? (
            <Text style={[styles.foundQuality, styles.foundMeaning, dir.free, { color: colors.textSecondary }]}>{f.meaning}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** The tags' shadows and reach stay whole inside the row that scrolls. */
const ROOM = reachRoom(spacing.xs);

const styles = StyleSheet.create({
  page: { flex: 1, minHeight: 0, paddingHorizontal: layout.gutter, gap: spacing.sm },
  // The row keeps its place before the first rhyme, so nothing above it moves as one is found.
  tags: { flexGrow: 0, minHeight: 56 },
  tagRow: { flexGrow: 1, alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter },
  tag: { backgroundColor: PAPER, borderRadius: radii.pill, paddingHorizontal: spacing.ms, paddingVertical: spacing.sm },
  tagWord: { color: PAPER_INK, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  note: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  // minWidth: a text field will not shrink below its own idea of a width, and pushed Add off the screen.
  input: { minHeight: MIN_TOUCH_TARGET, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: typography.sizes.text },
  found: { gap: spacing.xs },
  foundRow: { alignItems: 'center', justifyContent: 'space-between', borderRadius: radii.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  foundWord: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  foundMeta: { alignItems: 'center', gap: spacing.md },
  foundQuality: { fontSize: typography.sizes.text },
  foundMeaning: { flexShrink: 1 },
  foundPoints: { fontSize: typography.sizes.text },
});
