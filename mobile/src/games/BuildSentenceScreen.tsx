import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import {
  ACCENT,
  DIFFICULTY_RUNGS,
  GAME_DIFFICULTIES,
  meaningShown,
  rungAt,
  type GameDialect,
  type GameDifficulty,
  type SentenceCorrection,
  type SentenceHint,
  type SentenceItemView,
  type SentenceLadderView,
  type SentenceRung,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { useCourseDialect } from '../learn/courseDialect';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { springTo } from '../theme/animate';
import { display } from '../theme/fonts';
import { Tile, TileButton } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { SoloGameShell, type SoloRound } from './SoloGameShell';
import { ShowAnswer, SoloPage } from './SoloPage';
import { useAvailability, useStanding } from './learnGames';
import { PAPER_SOFT, PIECE, Piece } from './pieces';
import { WOOD } from './pieceTones';
import { useReader } from './reader';

/**
 * Build a Sentence on the phone: the meaning, a shelf to lay the sentence on, and a tray of word tiles
 * (the sentence's words and a few decoys). A tile tapped in the tray snaps onto the line and leaves a ghost behind so
 * nothing shuffles; one tapped on the line goes home. A wrong first try marks the first word out of place; a finished
 * item shows the sentence with each word's meaning where approved sources give one.
 *
 * Before a round, the six steps as stairs. Soranî lines fill from the right; under Reduce Motion nothing travels. The
 * website's games/BuildSentence.tsx stages the same round.
 */

type Round = SoloRound<SentenceItemView, SentenceHint, SentenceCorrection>;

/** A meaning this short is written large. */
const SHORT = 40;
/** The words' shelves: how thick one is, the room from one row of words to the next, and a tile's height until it is measured. */
const SHELF = 12;
const BETWEEN = SHELF + 12;
const TILE = 52;
/** The stairs before a round: the lowest stone, how much each next one is taller, and the face on the learner's own. */
const LOWEST = 14;
const RISE = 8;
const FACE = 32;

const RUNG_KEY: Record<SentenceRung, TranslationKey> = {
  short: 'games.sentence.rung.short',
  question: 'games.sentence.rung.question',
  negation: 'games.sentence.rung.negation',
  ezafe: 'games.sentence.rung.ezafe',
  'verb-final': 'games.sentence.rung.verb-final',
  'two-clauses': 'games.sentence.rung.two-clauses',
};

const WHY_KEY: Record<SentenceRung, TranslationKey> = {
  short: 'games.sentence.why.short',
  question: 'games.sentence.why.question',
  negation: 'games.sentence.why.negation',
  ezafe: 'games.sentence.why.ezafe',
  'verb-final': 'games.sentence.why.verb-final',
  'two-clauses': 'games.sentence.why.two-clauses',
};

/** The difficulty whose rungs hold the learner's own rung. */
export function difficultyForStep(step: number): GameDifficulty {
  const rung = rungAt(step);
  return GAME_DIFFICULTIES.find((d) => DIFFICULTY_RUNGS[d].includes(rung)) ?? 'beginner';
}

/** A tile that has just been laid: it arrives lifted and snaps down onto the line, or dips when the line settles. */
function SnapTile({ children, settle, order, onTall }: { children: React.ReactNode; settle: boolean; order: number; onTall: (height: number) => void }): React.JSX.Element {
  const reduce = useReducedMotion();
  const lift = useRef(new Animated.Value(reduce ? 0 : 1)).current;
  const dip = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const run = springTo(lift, 0, 'bouncy');
    run.start();
    return () => run.stop();
  }, [lift, reduce]);
  useEffect(() => {
    if (!settle || reduce) return;
    const run = Animated.sequence([springTo(dip, 1, 'release', order * 40), springTo(dip, 0, 'bouncy')]);
    run.start();
    return () => run.stop();
  }, [settle, reduce, dip, order]);
  const translateY = Animated.add(
    lift.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }),
    dip.interpolate({ inputRange: [0, 1], outputRange: [0, 4] }),
  );
  const scale = lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  return (
    <Animated.View style={{ transform: [{ translateY }, { scale }] }} onLayout={(e) => onTall(e.nativeEvent.layout.height)}>
      {children}
    </Animated.View>
  );
}

function SentenceBoard({ round, dialect }: { round: Round; dialect: GameDialect }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const { item, result, busy, submit } = round;
  const rtl = dialect === 'ckb';
  const flow = rtl ? 'row-reverse' : 'row';
  const [placed, setPlaced] = useState<number[]>([]);
  const [marked, setMarked] = useState<number | null>(null);
  // The line last sent: sending it again would spend the second try on what was already wrong.
  const [tried, setTried] = useState<string | null>(null);
  const done = result?.done === true;
  const locked = done || busy;
  const fill = useRef(new Animated.Value(0)).current;
  // A shelf under every row the words fill: how tall a tile stands, and the rows together.
  const [tall, setTall] = useState(TILE);
  const [stack, setStack] = useState(TILE);
  const rows = Math.max(1, Math.round((stack + BETWEEN) / (tall + BETWEEN)));

  useEffect(() => {
    setPlaced([]);
    setMarked(null);
    setTried(null);
    fill.setValue(0);
  }, [item.index, fill]);

  useEffect(() => {
    if (!result || result.correct || result.shown) setMarked(null);
    else setMarked(result.done ? (result.correction?.firstWrong ?? null) : (result.hint?.firstWrong ?? null));
    if (result?.correct) {
      if (reduce) fill.setValue(1);
      else springTo(fill, 1, 'standard').start();
    }
  }, [result, fill, reduce]);

  const say = useCallback(
    (line: number[]) => {
      const answer = line.map((i) => item.tiles[i]).join(' ');
      AccessibilityInfo.announceForAccessibility(answer ? t('lesson.tiles.answer', { answer }) : t('lesson.tiles.empty'));
    },
    [item.tiles, t],
  );
  const place = (i: number): void => {
    if (locked || placed.includes(i)) return;
    const next = [...placed, i];
    setPlaced(next);
    setMarked(null);
    haptic('tap');
    say(next);
  };
  const lift = (i: number): void => {
    if (locked || !placed.includes(i)) return;
    const next = placed.filter((p) => p !== i);
    setPlaced(next);
    setMarked(null);
    haptic('tap');
    say(next);
  };

  const meaning = meaningShown(item.meaning, reader) ?? item.meaning.en;
  const correction = done ? result?.correction : null;
  const lineState = result?.correct ? 'right' : 'idle';
  const hint = !done && marked !== null ? (marked >= placed.length ? t('games.sentence.hintMissing') : t('games.sentence.hint')) : null;

  // The words to choose from and the button, at the thumb.
  const hand = (
    <>
      <View style={[styles.tray, { flexDirection: flow }]} accessibilityLabel={t('games.sentence.tray')} testID="sentence-tray">
        {item.tiles.map((word, i) =>
          placed.includes(i) ? (
            <View key={i} style={[styles.ghost, { backgroundColor: colors.controlTrack }]} aria-hidden>
              <Text style={[styles.ghostText, rtl ? styles.rtl : null]}>{word}</Text>
            </View>
          ) : (
            <Tile
              key={i}
              label={word}
              state={locked ? 'disabled' : 'idle'}
              disabled={locked}
              onPress={() => place(i)}
              accessibilityHint={t('lesson.tiles.addHint')}
              textStyle={rtl ? styles.rtl : null}
            />
          ),
        )}
      </View>
      <ShowAnswer busy={busy} />
      <TileButton
        label={result && !result.correct ? t('games.solo.tryAgain') : t('games.solo.check')}
        onPress={() => {
          setTried(placed.join(','));
          void submit({ order: placed });
        }}
        busy={busy}
        disabled={locked || placed.length === 0 || tried === placed.join(',')}
      />
    </>
  );

  return (
    <SoloPage foot={hand} centred>
      <View style={styles.meaning} accessible accessibilityLabel={`${t('games.sentence.prompt')}: ${meaning}`}>
        <Text style={[styles.meaningText, { color: colors.textPrimary, writingDirection: dir.rtl ? 'rtl' : 'ltr' }, meaning.length <= SHORT ? styles.big : null]}>{meaning}</Text>
      </View>

      <View accessibilityLabel={t('games.sentence.line')} testID="sentence-line" style={styles.lineBox}>
        {Array.from({ length: rows }, (_, row) => (
          <View key={row} style={[styles.shelf, { top: tall + row * (tall + BETWEEN) }]}>
            <Animated.View style={[styles.shelfDone, { transform: [{ scaleX: fill }] }, rtl ? styles.fromRight : styles.fromLeft]} />
          </View>
        ))}
        <View style={[styles.line, { flexDirection: flow, minHeight: tall }]} onLayout={(e) => setStack(e.nativeEvent.layout.height)}>
          {placed.map((i, at) => {
            const astray = marked === at;
            return (
              <SnapTile key={i} settle={result?.correct === true} order={at} onTall={setTall}>
                <Tile
                  label={item.tiles[i]}
                  state={astray ? 'wrong' : done && !result?.correct ? 'disabled' : lineState}
                  disabled={locked}
                  onPress={() => lift(i)}
                  accessibilityLabel={astray ? `${item.tiles[i]}, ${t('games.sentence.misplaced')}` : item.tiles[i]}
                  accessibilityHint={t('lesson.tiles.removeHint')}
                  textStyle={rtl ? styles.rtl : null}
                />
              </SnapTile>
            );
          })}
          {!done && marked !== null && marked >= placed.length ? <View style={[styles.gapMark, { backgroundColor: colors.danger }]} /> : null}
        </View>
      </View>
      {hint ? <Text style={[styles.hint, { color: colors.textPrimary, writingDirection: dir.rtl ? 'rtl' : 'ltr' }]}>{hint}</Text> : null}

      {correction ? (
        <Piece radius={radii.lg} faceStyle={[styles.answer, { flexDirection: flow }]}>
          {correction.words.map((w, i) => {
            const m = meaningShown(w.meanings, reader);
            return (
              // One thing to a screen reader: the word and its meaning, or that none is listed.
              <View key={i} style={styles.gloss} accessible accessibilityLabel={`${w.word}, ${m ?? t('games.sentence.noGloss')}`}>
                <Text style={[styles.glossWord, { color: PIECE.cream.ink }, rtl ? styles.rtl : null]}>{w.word}</Text>
                {/* A word with no approved meaning has nothing under it: a dash under each read as a row of blanks. */}
                {m ? <Text style={[styles.glossMeaning, { color: PAPER_SOFT }]}>{m}</Text> : null}
              </View>
            );
          })}
        </Piece>
      ) : null}
    </SoloPage>
  );
}

/** The six steps as stairs: the opened ones green, with the learner standing on their own, whose name is under them. */
export function SentenceStairs({ ladder }: { ladder: SentenceLadderView }): React.JSX.Element {
  const { user } = useAuth();
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const own = ladder.rungs[ladder.step - 1];
  const name = own ? t(RUNG_KEY[own.rung]) : '';
  const place = `${formatNumber(ladder.step, locale)}/${formatNumber(ladder.rungs.length, locale)}`;
  return (
    <View style={styles.stairs} accessible accessibilityLabel={`${t('games.sentence.ladder')}: ${place}, ${name}`} testID="sentence-stairs">
      <View style={[styles.steps, { flexDirection: dir.row }]}>
        {ladder.rungs.map((r, i) => (
          <View key={r.rung} style={styles.step}>
            {i + 1 === ladder.step ? <Avatar name={user?.displayName ?? ''} size={FACE} photoUrl={ownAvatarUrl(user)} /> : null}
            <View style={[styles.stone, { height: LOWEST + i * RISE, backgroundColor: r.open ? ACCENT[scheme].fill : colors.controlTrack }]} />
          </View>
        ))}
      </View>
      <Text style={[styles.stepName, { color: colors.textPrimary, writingDirection: dir.rtl ? 'rtl' : 'ltr' }]}>{name}</Text>
    </View>
  );
}

export function BuildSentenceScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const { colors } = useTheme();
  const dialect = useCourseDialect();
  const { availability, failed, reload } = useAvailability(dialect);
  const standing = useStanding('build-sentence', dialect);
  const [ladder, setLadder] = useState<SentenceLadderView | null>(null);
  const [opened, setOpened] = useState<SentenceRung | null>(null);

  const load = useCallback(async () => {
    const res = await client.get<SentenceLadderView>(`/games/build-sentence/ladder?dialect=${dialect}`);
    if (res.ok) setLadder(res.data);
    return res.ok ? res.data : null;
  }, [client, dialect]);

  useEffect(() => {
    void load();
  }, [load]);

  const game = availability?.games.find((g) => g.id === 'build-sentence');
  const difficulties = availability ? (game?.difficulties ?? []) : null;

  return (
    <SoloGameShell<SentenceItemView, SentenceHint, SentenceCorrection>
      game="build-sentence"
      dialect={dialect}
      title={t('games.sentence.name')}
      blurb={t('games.sentence.intro')}
      line={t('learn.tools.sentenceHint')}
      intro={ladder ? <SentenceStairs ladder={ladder} /> : null}
      difficulties={difficulties}
      unread={failed && !availability ? reload : undefined}
      suggested={ladder ? difficultyForStep(ladder.step) : undefined}
      standing={standing}
      renderRound={(round) => <SentenceBoard round={round} dialect={dialect} />}
      explain={(why) => (why in WHY_KEY ? t(WHY_KEY[why as SentenceRung]) : null)}
      onFinished={() => {
        const was = ladder?.step ?? 1;
        void load().then((now) => setOpened(now && now.step > was ? (now.rungs[now.step - 1]?.rung ?? null) : null));
      }}
      resultsExtra={
        opened ? (
          <Text style={[styles.opened, { color: colors.accentText }]}>{t('games.sentence.ladder.opened', { rung: t(RUNG_KEY[opened]) })}</Text>
        ) : null
      }
      onExit={onExit}
      tone={colors.success}
    />
  );
}


const styles = StyleSheet.create({
  meaning: { alignItems: 'center' },
  meaningText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 26, textAlign: 'center' },
  big: { ...display(typography.sizes.title), lineHeight: 36 },
  lineBox: { paddingBottom: SHELF },
  line: { flexWrap: 'wrap', alignItems: 'flex-end', columnGap: spacing.sm, rowGap: BETWEEN },
  shelf: { position: 'absolute', left: 0, right: 0, height: SHELF, borderRadius: radii.xs, backgroundColor: WOOD.face, borderBottomWidth: 4, borderBottomColor: WOOD.lip, overflow: 'hidden' },
  shelfDone: { flex: 1, backgroundColor: PIECE.green.face },
  // The fill grows from where the line starts reading.
  fromLeft: { transformOrigin: 'left center' },
  fromRight: { transformOrigin: 'right center' },
  gapMark: { width: 3, height: 40, borderRadius: radii.pill, marginBottom: 6 },
  hint: { fontSize: typography.sizes.text, textAlign: 'center' },
  tray: { flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  ghost: { borderRadius: radii.lg, paddingHorizontal: spacing.md, minHeight: 48, justifyContent: 'center' },
  ghostText: { opacity: 0, fontSize: typography.sizes.text },
  answer: { flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.md, rowGap: spacing.sm, padding: spacing.md },
  gloss: { alignItems: 'center', gap: 2 },
  glossWord: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  glossMeaning: { fontSize: typography.sizes.text },
  rtl: { writingDirection: 'rtl' },
  stairs: { alignItems: 'center', gap: spacing.sm },
  steps: { alignItems: 'flex-end', gap: 6 },
  step: { width: 40, alignItems: 'center', gap: spacing.xs },
  stone: { alignSelf: 'stretch', borderRadius: radii.xs },
  stepName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  opened: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
