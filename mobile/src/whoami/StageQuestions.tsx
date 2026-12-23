/** Who Am I?'s questions: those worth asking first, the deck with its answers, the tiles to guess from, and one question in full. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { askedVerdict, meaningShown, type GameDialect, type WhoAmIAsked, type WhoAmIQuestion, type WhoAmITile } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { TABLE } from '../impostor/table';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { kurdish } from './answerWords';
import { PAPER, PAPER_EDGE, PAPER_INK, PAPER_SOFT } from './paper';
import { Stamp } from './StageAnswers';
import { useReader } from '../games/reader';

// ───────────────────────────────────────────────────────────── the questions and the tiles

/**
 * The questions worth asking next, for a learner who does not know where to begin: each on the table's cloth, its
 * Kurdish large with its meaning under it, asked by one tap.
 */
export function SuggestedQuestions({
  dialect,
  questions,
  onAsk,
}: {
  dialect: GameDialect;
  questions: readonly WhoAmIQuestion[];
  onAsk: (question: string) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const reader = useReader();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={styles.section}>
      <Text style={[styles.group, dir.text, { color: colors.textSecondary }]}>{t('games.whoAmI.suggested')}</Text>
      {questions.map((q) => {
        const meaning = meaningShown(q.meanings, reader) ?? q.meanings.en;
        return (
          <Pressable
            key={q.id}
            onPress={() => {
              haptic('select');
              onAsk(q.id);
            }}
            accessibilityRole="button"
            // The meaning is part of what the card says, so a listener hears it as a reader sees it.
            accessibilityLabel={`${t('games.whoAmI.ask')}: ${q.ku} (${meaning})`}
            style={styles.suggestEdge}
          >
            {({ pressed }) => (
              <View style={[styles.suggestFace, { flexDirection: dir.row }, pressed ? styles.down : null]}>
                <View style={styles.suggestText}>
                  <Text style={[styles.suggestKu, kurdish(dialect)]}>{q.ku}</Text>
                  <Text style={[styles.suggestMeaning, dir.text]}>{meaning}</Text>
                </View>
                <View style={dir.flip}>
                  <Icon name="chevron-right" size={20} color={TABLE.go} />
                </View>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * A player's questions as a list: those asked first, each with the card's answer stamped on it, then those still to
 * ask, each with Ask where allowed. `suggested` ones go to the top under their own label, so the eye lands where to
 * begin.
 */
export function QuestionDeck({
  dialect,
  title,
  questions,
  asked,
  suggested = [],
  meanings = false,
  busy = false,
  onAsk,
}: {
  dialect: GameDialect;
  /** The list's heading; none where its container already says what it is. */
  title?: string;
  questions: readonly WhoAmIQuestion[];
  asked: readonly WhoAmIAsked[];
  /** The questions worth asking next, put first under their own label; those already asked stay where they are. */
  suggested?: readonly string[];
  /** Each question's meaning is under it with no tap: the beginner's list. */
  meanings?: boolean;
  busy?: boolean;
  /** Asking one, on the reader's turn; null where the list is only to be read. */
  onAsk: ((question: string) => void) | null;
}): React.JSX.Element {
  const { t } = useI18n();
  const reader = useReader();
  const { colors } = useTheme();
  const dir = useDirection();
  const [open, setOpen] = useState<string | null>(null);
  // The card's own word for each question asked; a list kept before there were three answers holds only yes or no.
  const answers = new Map(asked.map((a) => [a.question, askedVerdict(a)]));
  const first = suggested.map((id) => questions.find((q) => q.id === id)).filter((q): q is WhoAmIQuestion => !!q && !answers.has(q.id));
  const rest = [
    ...asked.map((a) => questions.find((q) => q.id === a.question)).filter((q): q is WhoAmIQuestion => !!q),
    ...questions.filter((q) => !answers.has(q.id) && !first.includes(q)),
  ];
  const row = (q: WhoAmIQuestion): React.JSX.Element => {
    const answer = answers.get(q.id);
    const shown = open === q.id;
    const meaning = meaningShown(q.meanings, reader) ?? q.meanings.en;
    return (
      <View key={q.id} style={[styles.question, { flexDirection: dir.row, backgroundColor: answer === undefined ? colors.glassFill : colors.controlTrack }]}>
        {meanings ? (
          <View style={styles.questionText}>
            <Text style={[styles.questionKu, kurdish(dialect), { color: colors.textPrimary }]}>{q.ku}</Text>
            <Text style={[styles.muted, dir.text, { color: colors.textSecondary }]}>{meaning}</Text>
          </View>
        ) : (
          <Pressable
            onPress={() => setOpen(shown ? null : q.id)}
            accessibilityRole="button"
            accessibilityState={{ expanded: shown }}
            aria-expanded={shown}
            accessibilityLabel={q.ku}
            style={({ pressed }) => [styles.questionText, pressed && heldDim]}
          >
            <Text style={[styles.questionKu, kurdish(dialect), { color: colors.textPrimary }]}>{q.ku}</Text>
            {shown ? <Text style={[styles.muted, dir.text, { color: colors.textSecondary }]}>{meaning}</Text> : null}
          </Pressable>
        )}
        {answer !== undefined ? (
          <Stamp dialect={dialect} answer={answer} />
        ) : onAsk ? (
          <ClayButton
            label={t('games.whoAmI.ask')}
            accessibilityLabel={`${t('games.whoAmI.ask')}: ${q.ku}`}
            tone="primary"
            variant="outline"
            disabled={busy}
            onPress={() => onAsk(q.id)}
          />
        ) : null}
      </View>
    );
  };
  return (
    <View style={styles.section}>
      {title ? (
        <Text accessibilityRole="header" style={[styles.title, dir.text, { color: colors.textPrimary }]}>
          {title}
        </Text>
      ) : null}
      {meanings ? null : <Text style={[styles.muted, dir.text, { color: colors.textSecondary }]}>{t('games.whoAmI.tapToSee')}</Text>}
      {first.length > 0 ? <Text style={[styles.group, dir.text, { color: colors.textSecondary }]}>{t('games.whoAmI.suggested')}</Text> : null}
      {first.map(row)}
      {first.length > 0 && rest.length > 0 ? (
        <Text style={[styles.group, dir.text, { color: colors.textSecondary }]}>{t('games.whoAmI.otherQuestions')}</Text>
      ) : null}
      {rest.map(row)}
    </View>
  );
}

/**
 * The words a player may be, as paper tiles to guess from, online only and only once the player says they know: a list
 * in sight all along would make it a quiz. On one phone a guess is said aloud, and only a beginner sees the tiles, as
 * notes (`TileNotes`).
 */
export function GuessTiles({
  dialect,
  tiles,
  crossed,
  busy = false,
  onGuess,
}: {
  dialect: GameDialect;
  tiles: readonly WhoAmITile[];
  /** The tiles guessed wrongly so far. */
  crossed: readonly string[];
  busy?: boolean;
  onGuess: (tile: string) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const reader = useReader();
  const { colors } = useTheme();
  const dir = useDirection();
  const [picked, setPicked] = useState<string | null>(null);
  const can = picked !== null && !crossed.includes(picked) && !busy;
  const heading = t('games.whoAmI.oneOfThese');
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.title, dir.text, { color: colors.textPrimary }]}>
        {heading}
      </Text>
      <View style={[styles.tiles, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={heading}>
        {tiles.map((tile) => {
          const out = crossed.includes(tile.id);
          const on = picked === tile.id;
          const off = out || busy;
          return (
            <Pressable
              key={tile.id}
              onPress={() => {
                if (!on) haptic('select');
                setPicked(tile.id);
              }}
              disabled={off}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: off }}
              accessibilityLabel={out ? `${tile.word}, ${t('games.whoAmI.notThis')}` : tile.word}
              style={[styles.tileEdge, { opacity: out ? 0.45 : 1 }]}
            >
              {({ pressed }) => (
                <View style={[styles.tile, { borderColor: on ? TABLE.go : 'transparent' }, pressed || on ? styles.down : null]}>
                  <Text style={[styles.tileWord, kurdish(dialect), { textDecorationLine: out ? 'line-through' : 'none' }]}>{tile.word}</Text>
                  {tile.meanings ? <Text style={styles.tileMeaning}>{meaningShown(tile.meanings, reader) ?? tile.meanings.en}</Text> : null}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      <ClayButton label={t('games.whoAmI.guess')} tone="primary" size="large" disabled={!can} onPress={() => (picked ? onGuess(picked) : undefined)} />
    </View>
  );
}

/** The tiles as notes to think with, where a guess is said aloud rather than picked: a beginner's on one phone. */
export function TileNotes({ dialect, tiles }: { dialect: GameDialect; tiles: readonly WhoAmITile[] }): React.JSX.Element {
  const { t } = useI18n();
  const reader = useReader();
  const { colors } = useTheme();
  const dir = useDirection();
  const heading = t('games.whoAmI.oneOfThese');
  return (
    <View style={styles.section} testID="who-am-i-tile-notes">
      <Text accessibilityRole="header" style={[styles.title, dir.text, { color: colors.textPrimary }]}>
        {heading}
      </Text>
      <View style={[styles.tiles, { flexDirection: dir.row }]} accessibilityRole="list" accessibilityLabel={heading}>
        {/* flat and dashed, so a note never looks like a key to press */}
        {tiles.map((tile) => (
          <View key={tile.id} style={[styles.tileNote, { borderColor: colors.textSecondary }]}>
            <Text style={[styles.tileWord, kurdish(dialect), { color: colors.textPrimary }]}>{tile.word}</Text>
            {tile.meanings ? (
              <Text style={[styles.tileMeaning, { color: colors.textSecondary }]}>{meaningShown(tile.meanings, reader) ?? tile.meanings.en}</Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

// ───────────────────────────────────────────────────────────── the question on the table

/**
 * A question in full: its Kurdish large, and its meaning at a tap. `plain` shows the meaning from the start, for a room
 * of beginners reading together.
 */
export function QuestionCard({
  dialect,
  question,
  ink,
  soft,
  size = 'regular',
  plain = false,
}: {
  dialect: GameDialect;
  question: WhoAmIQuestion;
  /** The colours of what it is written on. */
  ink: string;
  soft: string;
  /** `loud` is for the screen that holds nothing else: the question to read out to the room. */
  size?: 'regular' | 'large' | 'loud';
  plain?: boolean;
}): React.JSX.Element {
  const { t } = useI18n();
  const reader = useReader();
  const [open, setOpen] = useState(false);
  const meaning = meaningShown(question.meanings, reader) ?? question.meanings.en;
  const written = size === 'loud' ? styles.saidKuLoud : size === 'large' ? styles.saidKuLarge : styles.saidKu;
  const ku = <Text style={[written, kurdish(dialect), { color: ink }]}>{question.ku}</Text>;
  if (plain) {
    return (
      <View style={styles.said}>
        {ku}
        <Text style={[styles.saidMeaning, { color: soft }]}>{meaning}</Text>
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => setOpen((o) => !o)}
      accessibilityRole="button"
      accessibilityLabel={question.ku}
      accessibilityHint={t('games.whoAmI.tapToSee')}
      accessibilityState={{ expanded: open }}
      aria-expanded={open}
      style={({ pressed }) => [styles.said, pressed && heldDim]}
    >
      {ku}
      <Text style={[open ? styles.saidMeaning : styles.saidHint, { color: soft }]}>{open ? meaning : t('games.whoAmI.tapToSee')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  muted: { fontSize: typography.sizes.text },
  // What a group of questions is, said small over it.
  group: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, letterSpacing: 0.8, textTransform: 'uppercase' },
  // A suggested question stands on its own edge and presses down onto it under the thumb.
  suggestEdge: { borderRadius: radii.lg, backgroundColor: TABLE.nightDeep, paddingBottom: 4 },
  suggestFace: {
    minHeight: 64,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: TABLE.nightLight,
  },
  suggestText: { flex: 1, gap: 2 },
  suggestKu: { fontSize: typography.sizes.text, lineHeight: 30, fontWeight: typography.weights.bold, color: TABLE.ink },
  suggestMeaning: { fontSize: typography.sizes.text, lineHeight: 21, color: TABLE.inkSoft },
  question: { alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, padding: 6 },
  questionText: { flex: 1, minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: 6 },
  questionKu: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  tiles: { flexWrap: 'wrap', gap: spacing.sm },
  // A tile is a paper card on its own edge, and presses down onto it when chosen.
  tileEdge: { minWidth: 120, flexGrow: 1, borderRadius: radii.md, backgroundColor: PAPER_EDGE, paddingBottom: 4 },
  tile: { minHeight: 56, borderWidth: 3, borderRadius: radii.md, padding: spacing.sm, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: PAPER },
  // centred like the tile, so a word or meaning that wraps stays in the middle of it
  tileWord: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, color: PAPER_INK, textAlign: 'center' },
  tileMeaning: { fontSize: typography.sizes.text, color: PAPER_SOFT, textAlign: 'center' },
  // every note grows from the same base, so the notes in a row share it evenly whatever their words
  tileNote: { minWidth: 120, flexBasis: 0, flexGrow: 1, borderWidth: 1, borderStyle: 'dashed', borderRadius: radii.md, padding: spacing.sm, alignItems: 'center', gap: 2 },
  down: { transform: [{ translateY: 3 }] },

  said: { alignSelf: 'stretch', minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', gap: 4 },
  saidKu: { fontSize: typography.sizes.text, lineHeight: 32, fontWeight: typography.weights.bold, textAlign: 'center' },
  saidKuLarge: { fontSize: typography.sizes.title, lineHeight: 38, fontWeight: typography.weights.bold, textAlign: 'center' },
  saidKuLoud: { fontSize: typography.sizes.title, lineHeight: 46, fontWeight: typography.weights.bold, textAlign: 'center' },
  saidMeaning: { fontSize: typography.sizes.text, textAlign: 'center' },
  saidHint: { fontSize: typography.sizes.text, textAlign: 'center' },
});
