import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { COUCH_SECOND_VOTE_SECONDS, couchSpeaker, type CouchState, type GameDialect, type GameEmblem } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { clockText } from '../i18n/format';
import { GameArt } from '../games/GameArt';
import { TurnBar, TurnSeconds } from '../games/GameClock';
import { GamePage } from '../games/GamePage';
import { Counter, RoundTable } from '../party/Counter';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { TileButton } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { EmblemArt } from './art';
import { UNDO_MS } from './couchEvening';
import { couchStyles } from './couchStyles';
import { kurdishStyle } from './ImpostorBoard';
import { Cloth } from './parts';

/**
 * The couch game's steps between the deal and the reveal: the phone passed round, the clues and the talk against the
 * clock, both kinds of vote and the second one, the caught impostor's guess, and the way back from a tap.
 */

/** What every step of a round carries: what stands above it, and for a moment the way back from the last tap. */
interface Frame {
  top: ReactNode;
  undo: ReactNode;
}
const CouchFrame = createContext<Frame>({ top: null, undo: null });
export const CouchFrameScope = CouchFrame.Provider;

/** A step of the round: what the room looks at fills the screen, and its buttons stand at the foot. */
export function CouchStep({ children, foot }: { children: ReactNode; foot?: ReactNode }): React.JSX.Element {
  const { top, undo } = useContext(CouchFrame);
  return (
    <GamePage
      foot={
        undo || foot ? (
          <>
            {undo}
            {foot}
          </>
        ) : null
      }
    >
      {top}
      {children}
    </GamePage>
  );
}

/**
 * The way back from a tap: the button, and a line under it that runs out with the moment (under Reduce Motion the
 * button simply goes when the moment is over).
 */
export function UndoBar({ onUndo }: { onUndo: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const left = useAnimated(1);
  useEffect(() => {
    if (reduce) return;
    const run = Animated.timing(left, { toValue: 0, duration: UNDO_MS, easing: (x) => x, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [left, reduce]);
  return (
    <View style={styles.undo}>
      <Pressable
        onPress={onUndo}
        accessibilityRole="button"
        accessibilityLabel={t('common.undo')}
        style={({ pressed }) => [styles.undoButton, { flexDirection: dir.row, borderColor: colors.clayBorder, opacity: pressed ? pressedDim : 1 }]}
      >
        {/* Back, the way the reader's language reads. */}
        <View style={dir.flip}>
          <Icon name="chevron-left" size={18} color={colors.textPrimary} grows />
        </View>
        <Text style={[styles.undoText, { color: colors.textPrimary }]}>{t('common.undo')}</Text>
      </Pressable>
      <View style={[styles.undoTrack, { backgroundColor: colors.controlTrack }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {/* It runs out towards where the reader started reading. */}
        <Animated.View style={[styles.undoTime, { backgroundColor: colors.textSecondary, transformOrigin: dir.rtl ? 'right' : 'left', transform: [{ scaleX: left }] }]} />
      </View>
    </View>
  );
}

/** A tap that would show something new, waiting out its moment: what was chosen, and the way back. */
export function Held({ said, seat, names, onUndo }: { said: string; seat?: number | null; names: readonly string[]; onUndo: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <CouchStep foot={<UndoBar onUndo={onUndo} />}>
      <Cloth style={styles.stage}>
        {seat === undefined || seat === null ? null : <Counter seat={seat} name={names[seat]!} size={BIG} />}
        <Text accessibilityLiveRegion="polite" accessibilityRole="header" style={[styles.speaker, { color: colors.textPrimary }]}>
          {said}
        </Text>
      </Cloth>
    </CouchStep>
  );
}

/** The screen between two players: the game's cover, lying face up, with the counter of whoever takes the phone on it. */
export function PassTo({ game = 'impostor', seat, name, title, above, onMine }: { game?: GameEmblem; seat: number; name: string; title?: string; above?: ReactNode; onMine: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <CouchStep foot={<TileButton label={t('games.couch.iAm', { name })} onPress={onMine} />}>
      {above}
      <Cloth style={styles.stage}>
        <View style={styles.pass}>
          <GameArt game={game} size={PASS_ART} moving />
          <View style={styles.passCounter}>
            <Counter seat={seat} name={name} size={BIG} />
          </View>
        </View>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.passTitle, { color: colors.textPrimary }]}>
          {title ?? t('games.couch.passTo', { name })}
        </Text>
      </Cloth>
    </CouchStep>
  );
}

/** How far the phone has got round the room, as dots. */
export function Progress({ done, of }: { done: number; of: number }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.dots, { flexDirection: dir.row }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: of }, (_, i) => (
        // Filled in the progress ink; gold is kept for what is earned.
        <View key={i} style={[styles.dot, { backgroundColor: i < done ? colors.primary : i === done ? colors.textPrimary : colors.controlTrack }]} />
      ))}
    </View>
  );
}

/** A clock for one moment of the round: it starts with the moment and says once that its time is up. */
function Countdown({ seconds, onEnd }: { seconds: number; onEnd: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const [turn] = useState(() => {
    const from = Date.now();
    return { startedAt: new Date(from).toISOString(), endsAt: new Date(from + seconds * 1000).toISOString(), skew: 0 };
  });
  return (
    <View style={styles.clock}>
      <TurnSeconds {...turn}>
        {(left) => (
          <Text style={[styles.clockLeft, { color: left <= 5 ? colors.danger : colors.textPrimary }]} accessibilityElementsHidden importantForAccessibility="no">
            {digits(clockText(left * 1000))}
          </Text>
        )}
      </TurnSeconds>
      <TurnBar {...turn} urgent label={(count) => t('games.party.timeLeft', { count })} onOver={onEnd} />
    </View>
  );
}

export function Clues({ game, onNext, onVote }: { game: CouchState; onNext: () => void; onVote: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const { t } = useI18n();
  const speaker = couchSpeaker(game)!;
  const at = game.turn % game.order.length;
  return (
    <CouchStep
      foot={
        <>
          <TileButton label={t('games.couch.next')} onPress={onNext} />
          <ClayButton label={t('games.couch.toVote')} tone="neutral" size="large" onPress={onVote} />
        </>
      }
    >
      <Cloth style={styles.stage}>
        <Counter seat={speaker.seat} name={game.players[speaker.seat]!} size={BIG} />
        <Text style={[styles.phase, { color: colors.textSecondary }]}>{t('games.impostor.round', { round: speaker.round, rounds: game.settings.rounds })}</Text>
        <Text accessibilityLiveRegion="polite" accessibilityRole="header" style={[styles.speaker, { color: colors.textPrimary }]}>
          {t('games.couch.speaker', { name: game.players[speaker.seat]! })}
        </Text>
        <Text style={[couchStyles.note, couchStyles.center, { color: colors.textSecondary }]}>{t('games.couch.sayClue')}</Text>
        {game.settings.clueSeconds > 0 ? <Countdown key={game.turn} seconds={game.settings.clueSeconds} onEnd={onNext} /> : null}
        <View style={[styles.order, { flexDirection: dir.row }]}>
          {game.order.map((seat, i) => (
            <View
              key={seat}
              accessible
              accessibilityLabel={game.players[seat]}
              accessibilityState={{ selected: i === at }}
              style={[styles.orderSeat, { borderColor: i === at ? colors.textPrimary : 'transparent' }]}
            >
              <Counter seat={seat} name={game.players[seat]!} size={SMALL} dim={i < at} />
            </View>
          ))}
        </View>
      </Cloth>
    </CouchStep>
  );
}

/**
 * The room talks it over; the clock running out goes to the vote as the button does, but with no way back, since nobody
 * tapped it.
 */
export function Talk({ game, onVote, onTimeUp }: { game: CouchState; onVote: () => void; onTimeUp: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <CouchStep foot={<TileButton label={t('games.couch.toVote')} onPress={onVote} />}>
      <Cloth style={styles.stage}>
        <RoundTable names={game.players} size={TABLE_SIZE}>
          <EmblemArt emblem="wolf" size={104} />
        </RoundTable>
        <Text accessibilityRole="header" style={[styles.speaker, { color: colors.textPrimary }]}>
          {t('games.couch.talk.title')}
        </Text>
        <Text style={[couchStyles.note, couchStyles.center, { color: colors.textSecondary }]}>{t('games.couch.talk.note')}</Text>
        <Countdown seconds={game.settings.talkSeconds} onEnd={onTimeUp} />
      </Cloth>
    </CouchStep>
  );
}

/** The room to choose from: everybody's counter with the name under it, two in a row. */
function Seats({ names, seats, label = (name) => name, onPick }: { names: readonly string[]; seats: readonly number[]; label?: (name: string) => string; onPick: (seat: number) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.seats, { flexDirection: dir.row }]}>
      {seats.map((seat) => (
        <Pressable
          key={seat}
          onPress={() => {
            haptic('select');
            onPick(seat);
          }}
          accessibilityRole="button"
          accessibilityLabel={label(names[seat]!)}
          style={({ pressed }) => [styles.seat, { backgroundColor: colors.glassFill, opacity: pressed ? pressedDim : 1 }]}
        >
          <Counter seat={seat} name={names[seat]!} size={56} />
          <Text style={[styles.choiceText, { color: colors.textPrimary }]} numberOfLines={2}>
            {names[seat]}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** One of the impostor's words to choose among: a full-width row a thumb cannot miss. */
function Choice({ word, dialect, onPress }: { word: string; dialect: GameDialect; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic('select');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={word}
      style={({ pressed }) => [styles.choice, { backgroundColor: colors.glassFill, opacity: pressed ? pressedDim : 1 }]}
    >
      <Text style={[styles.choiceText, { writingDirection: kurdishStyle(dialect).writingDirection, color: colors.textPrimary }]}>{word}</Text>
    </Pressable>
  );
}

/**
 * One private vote, the phone passed to the voter first: a choice for each seat they may name (never their own, nor the
 * impostor already caught), and one for nobody.
 */
export function SecretVote({
  names,
  voter,
  suspects,
  done,
  of,
  startOpen,
  onVote,
}: {
  names: readonly string[];
  voter: number;
  suspects: readonly number[];
  /** How many of this vote's voters have voted, and how many it has. */
  done: number;
  of: number;
  /** The voter has the phone already (their vote was just taken back). */
  startOpen: boolean;
  onVote: (seat: number | null) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [mine, setMine] = useState(startOpen);
  const name = names[voter]!;
  if (!mine) return <PassTo seat={voter} name={name} above={<Progress done={done} of={of} />} onMine={() => setMine(true)} />;
  return (
    <CouchStep foot={<ClayButton label={t('games.couch.noChoice')} tone="neutral" size="large" onPress={() => onVote(null)} />}>
      <Progress done={done} of={of} />
      <View style={styles.voter}>
        <Counter seat={voter} name={name} size={56} />
      </View>
      <Text accessibilityRole="header" style={[styles.speaker, { color: colors.textPrimary }]}>
        {t('games.couch.voteOf', { name })}
      </Text>
      <Seats names={names} seats={suspects.filter((seat) => seat !== voter)} label={(suspect) => t('games.impostor.vote.pick', { name: suspect })} onPick={onVote} />
    </CouchStep>
  );
}

/** The room's one choice, made by pointing: a choice for each seat it may name, and one for not agreeing. */
export function OpenVote({ names, suspects, onPoint }: { names: readonly string[]; suspects: readonly number[]; onPoint: (seat: number | null) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <CouchStep foot={<ClayButton label={t('games.couch.point.none')} tone="neutral" size="large" onPress={() => onPoint(null)} />}>
      <Text accessibilityRole="header" style={[styles.speaker, { color: colors.textPrimary }]}>
        {t('games.couch.point.title')}
      </Text>
      <Text style={[couchStyles.note, couchStyles.center, { color: colors.textSecondary }]}>{t('games.couch.point.pick')}</Text>
      <Seats names={names} seats={suspects} onPick={onPoint} />
    </CouchStep>
  );
}

/**
 * The room's second vote once one of two impostors is caught: what it is for, then the vote against
 * COUCH_SECOND_VOTE_SECONDS. The clock starts when the room is ready, not while the caught impostor holds the phone.
 */
export function SecondVote({ onTimeUp, children }: { onTimeUp: () => void; children: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const frame = useContext(CouchFrame);
  const [ready, setReady] = useState(false);
  if (!ready) {
    return (
      <CouchStep foot={<TileButton label={t('games.couch.toVote')} onPress={() => setReady(true)} />}>
        <Cloth style={styles.stage}>
          <Text accessibilityRole="header" style={[styles.speaker, { color: colors.textPrimary }]}>
            {t('games.couch.secondVote.title')}
          </Text>
          <Text style={[couchStyles.note, couchStyles.center, { color: colors.textSecondary }]}>{t('games.couch.secondVote.note', { count: COUCH_SECOND_VOTE_SECONDS })}</Text>
        </Cloth>
      </CouchStep>
    );
  }
  const clock = (
    <Cloth style={styles.secondClock}>
      <Text style={[couchStyles.note, couchStyles.center, { color: colors.textSecondary }]}>{t('games.couch.secondVote.title')}</Text>
      <Countdown seconds={COUCH_SECOND_VOTE_SECONDS} onEnd={onTimeUp} />
    </Cloth>
  );
  return <CouchFrameScope value={{ ...frame, top: clock }}>{children}</CouchFrameScope>;
}

/** The caught impostor's one guess: handed the phone, they choose a word, and say once more that it is their answer. */
export function Guess({ game, onGuess }: { game: CouchState; onGuess: (option: number) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [mine, setMine] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const name = game.players[game.accused ?? 0]!;
  if (!mine) return <PassTo seat={game.accused ?? 0} name={name} title={t('games.couch.guessPass', { name })} onMine={() => setMine(true)} />;
  if (chosen !== null) {
    // The word sits inside the sentence in its own script, whichever way the sentence runs.
    const [before, after] = t('games.couch.guessConfirm', { word: '\u0001' }).split('\u0001');
    return (
      <CouchStep
        foot={
          <>
            <TileButton label={t('games.couch.guessConfirm.yes')} onPress={() => onGuess(chosen)} />
            <ClayButton label={t('games.couch.guessConfirm.no')} tone="neutral" size="large" onPress={() => setChosen(null)} />
          </>
        }
      >
        <Cloth style={styles.stage}>
          <Text accessibilityRole="header" style={[styles.speaker, { color: colors.textPrimary }]}>
            {before}
            <Text style={{ color: colors.accentText, writingDirection: kurdishStyle(game.dialect).writingDirection }}>{game.options[chosen]}</Text>
            {after}
          </Text>
        </Cloth>
      </CouchStep>
    );
  }
  return (
    <CouchStep>
      <Text accessibilityRole="header" style={[styles.speaker, { color: colors.textPrimary }]}>
        {t('games.impostor.guessPrompt')}
      </Text>
      <View style={styles.choices}>
        {game.options.map((option, i) => (
          <Choice key={`${option}:${i}`} word={option} dialect={game.dialect} onPress={() => setChosen(i)} />
        ))}
      </View>
    </CouchStep>
  );
}

/** The cover between two players. */
const PASS_ART = 216;
/** Counters: of whoever is meant, of everybody in a row, and the table the room talks at. */
const BIG = 104;
const SMALL = 36;
const TABLE_SIZE = 264;

const styles = StyleSheet.create({
  passTitle: { fontSize: typography.sizes.title, lineHeight: 34, fontWeight: typography.weights.bold, textAlign: 'center' },
  // The counter lies half over the cover's foot.
  pass: { alignItems: 'center', paddingBottom: BIG / 2 },
  passCounter: { position: 'absolute', bottom: 0 },
  voter: { alignItems: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 22, height: 6, borderRadius: radii.pill },
  // What the room looks at has the whole of the screen the buttons leave.
  stage: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.lg, paddingHorizontal: spacing.lg },
  phase: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  speaker: { fontSize: typography.sizes.title, lineHeight: 34, fontWeight: typography.weights.bold, textAlign: 'center' },
  clock: { alignSelf: 'stretch', alignItems: 'stretch', gap: spacing.xs },
  clockLeft: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center', fontVariant: ['tabular-nums'] },
  // The second vote's clock sits above whoever has the phone, smaller than a turn's own stage.
  secondClock: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  // The way back from a tap: a quiet button, and the line that runs out under it.
  undo: { alignSelf: 'center', alignItems: 'stretch', gap: 6, width: 200, maxWidth: '100%' },
  undoButton: {
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderWidth: 1.5,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
  },
  undoText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  undoTrack: { height: 3, borderRadius: radii.pill, overflow: 'hidden' },
  undoTime: { flex: 1, borderRadius: radii.pill },
  order: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs },
  orderSeat: { padding: 3, borderWidth: 2, borderRadius: radii.pill },
  // The choices end where the thumb is, however few they are.
  seats: { flexGrow: 1, flexWrap: 'wrap', alignContent: 'flex-end', justifyContent: 'center', gap: spacing.sm },
  seat: { width: '48%', minHeight: 112, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: radii.lg },
  choices: { flexGrow: 1, justifyContent: 'flex-end', gap: spacing.sm },
  choice: { minHeight: 56, borderRadius: radii.md, paddingHorizontal: spacing.md, justifyContent: 'center' },
  choiceText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
});
