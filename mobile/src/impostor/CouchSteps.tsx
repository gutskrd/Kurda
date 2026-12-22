import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { COUCH_SECOND_VOTE_SECONDS, couchSpeaker, type CouchState, type GameDialect } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { clockText } from '../i18n/format';
import { PartyTimer } from '../party/Composer';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { UNDO_MS } from './couchEvening';
import { couchStyles } from './couchStyles';
import { kurdishStyle } from './ImpostorBoard';
import { Cloth, GoButton } from './parts';
import { TABLE } from './table';

/**
 * The couch game's steps between the deal and the reveal: the phone passed round, the clues and the talk against the
 * clock, both kinds of vote and the second one, the caught impostor's guess, and the way back from a tap.
 */

/**
 * The way back from a tap: the button, and a line under it that runs out with the moment (under Reduce Motion the
 * button simply goes when the moment is over).
 */
export function UndoBar({ onUndo, onCloth = false }: { onUndo: () => void; onCloth?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const left = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduce) return;
    const run = Animated.timing(left, { toValue: 0, duration: UNDO_MS, easing: (x) => x, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [left, reduce]);
  const ink = onCloth ? TABLE.ink : colors.textPrimary;
  return (
    <View style={styles.undo}>
      <Pressable
        onPress={onUndo}
        accessibilityRole="button"
        accessibilityLabel={t('common.undo')}
        style={({ pressed }) => [styles.undoButton, { flexDirection: dir.row, borderColor: onCloth ? TABLE.veil : colors.clayBorder, opacity: pressed ? pressedDim : 1 }]}
      >
        {/* Back, the way the reader's language reads. */}
        <View style={dir.flip}>
          <Icon name="chevron-left" size={18} color={ink} />
        </View>
        <Text style={[styles.undoText, { color: ink }]}>{t('common.undo')}</Text>
      </Pressable>
      <View style={[styles.undoTrack, { backgroundColor: onCloth ? TABLE.veil : colors.controlTrack }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {/* It runs out towards where the reader started reading. */}
        <Animated.View
          style={[styles.undoTime, { backgroundColor: onCloth ? TABLE.go : colors.textSecondary, transformOrigin: dir.rtl ? 'right' : 'left', transform: [{ scaleX: left }] }]}
        />
      </View>
    </View>
  );
}

/** A tap that would show something new, waiting out its moment: what was chosen, and the way back. */
export function Held({ said, onUndo }: { said: string; onUndo: () => void }): React.JSX.Element {
  return (
    <Cloth style={styles.held}>
      <Text accessibilityLiveRegion="polite" accessibilityRole="header" style={[styles.speaker, { color: TABLE.ink }]}>
        {said}
      </Text>
      <UndoBar onUndo={onUndo} onCloth />
    </Cloth>
  );
}

/** The screen between two players: nothing on it but whose turn it is to hold the phone. */
export function PassTo({ name, title, onMine }: { name: string; title?: string; onMine: () => void }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <Cloth style={styles.pass}>
      <View style={styles.passHalo}>
        <View style={styles.passDisc}>
          <Text style={styles.passDiscText}>{name.slice(0, 1).toUpperCase()}</Text>
        </View>
      </View>
      <Text accessibilityRole="header" style={styles.passTitle}>
        {title ?? t('games.couch.passTo', { name })}
      </Text>
      <GoButton label={t('games.couch.iAm', { name })} onPress={onMine} style={styles.stretch} />
    </Cloth>
  );
}

/** How far the phone has got round the room, as dots. */
export function Progress({ done, of }: { done: number; of: number }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: of }, (_, i) => (
        // Filled in the progress ink; gold is kept for what is earned.
        <View key={i} style={[styles.dot, { backgroundColor: i < done ? colors.primary : i === done ? colors.textPrimary : colors.controlTrack }]} />
      ))}
    </View>
  );
}

/**
 * A clock for one moment of the round: it starts with the moment and says once that its time is up. `small` for one
 * above other things to press.
 */
function Countdown({ seconds, onEnd, small = false }: { seconds: number; onEnd: () => void; small?: boolean }): React.JSX.Element {
  const { t, digits } = useI18n();
  const [from] = useState(() => Date.now());
  const [now, setNow] = useState(from);
  const ended = useRef(false);
  const endsAt = from + seconds * 1000;
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (now < endsAt || ended.current) return;
    ended.current = true;
    onEnd();
  }, [now, endsAt, onEnd]);
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const low = left <= 5;
  return (
    <View style={styles.clock}>
      <Text style={[styles.clockLeft, small ? styles.clockSmall : null, { color: low ? TABLE.low : TABLE.ink }]} accessibilityElementsHidden importantForAccessibility="no">
        {digits(clockText(left * 1000))}
      </Text>
      <PartyTimer share={Math.max(0, endsAt - now) / (seconds * 1000)} low={low} color={TABLE.go} label={t('games.party.timeLeft', { count: left })} />
    </View>
  );
}

export function Clues({ game, onNext, onVote }: { game: CouchState; onNext: () => void; onVote: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const speaker = couchSpeaker(game)!;
  const at = game.turn % game.order.length;
  return (
    <>
      <Cloth style={styles.stage}>
        <Text style={[styles.phase, { color: TABLE.inkSoft }]}>{t('games.impostor.round', { round: speaker.round, rounds: game.settings.rounds })}</Text>
        <Text accessibilityLiveRegion="polite" accessibilityRole="header" style={[styles.speaker, { color: TABLE.ink }]}>
          {t('games.couch.speaker', { name: game.players[speaker.seat]! })}
        </Text>
        <Text style={[couchStyles.note, couchStyles.center, { color: TABLE.inkSoft }]}>{t('games.couch.sayClue')}</Text>
        {game.settings.clueSeconds > 0 ? <Countdown key={game.turn} seconds={game.settings.clueSeconds} onEnd={onNext} /> : null}
        <View style={styles.order}>
          {game.order.map((seat, i) => (
            <View
              key={seat}
              accessible
              accessibilityLabel={game.players[seat]}
              accessibilityState={{ selected: i === at }}
              style={[styles.orderChip, { backgroundColor: i === at ? TABLE.go : TABLE.veil, opacity: i < at ? 0.5 : 1 }]}
            >
              <Text style={[styles.orderText, { color: i === at ? TABLE.goInk : TABLE.ink }]} numberOfLines={1}>
                {game.players[seat]}
              </Text>
            </View>
          ))}
        </View>
      </Cloth>
      <ClayButton label={t('games.couch.next')} tone="primary" size="large" onPress={onNext} />
      <ClayButton label={t('games.couch.toVote')} variant="outline" onPress={onVote} />
    </>
  );
}

/**
 * The room talks it over; the clock running out goes to the vote as the button does, but with no way back, since nobody
 * tapped it.
 */
export function Talk({ game, onVote, onTimeUp }: { game: CouchState; onVote: () => void; onTimeUp: () => void }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <>
      <Cloth style={styles.stage}>
        <Text accessibilityRole="header" style={[styles.speaker, { color: TABLE.ink }]}>
          {t('games.couch.talk.title')}
        </Text>
        <Text style={[couchStyles.note, couchStyles.center, { color: TABLE.inkSoft }]}>{t('games.couch.talk.note')}</Text>
        <Countdown seconds={game.settings.talkSeconds} onEnd={onTimeUp} />
      </Cloth>
      <ClayButton label={t('games.couch.toVote')} tone="primary" size="large" onPress={onVote} />
    </>
  );
}

/** One of the room to choose among: a full-width row a thumb cannot miss. */
function Choice({ label, onPress, kurdish, accent = false }: { label: string; onPress: () => void; kurdish?: GameDialect; accent?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic('select');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      // The guess's words are edged in the ink of what can be pressed; gold is kept for what is earned.
      style={({ pressed }) => [styles.choice, { backgroundColor: colors.glassFill, borderColor: accent ? colors.primary : 'transparent', opacity: pressed ? pressedDim : 1 }]}
    >
      {kurdish ? (
        <Text style={[styles.choiceWord, { writingDirection: kurdishStyle(kurdish).writingDirection, color: colors.textPrimary }]}>{label}</Text>
      ) : (
        <Text style={[styles.choiceText, { color: colors.textPrimary }]}>{label}</Text>
      )}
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
  if (!mine) {
    return (
      <>
        <Progress done={done} of={of} />
        <PassTo name={name} onMine={() => setMine(true)} />
      </>
    );
  }
  return (
    <>
      <Progress done={done} of={of} />
      <Text accessibilityRole="header" style={[styles.speaker, { color: colors.textPrimary }]}>
        {t('games.couch.voteOf', { name })}
      </Text>
      <View style={styles.choices}>
        {suspects
          .filter((seat) => seat !== voter)
          .map((seat) => (
            <Choice key={seat} label={t('games.impostor.vote.pick', { name: names[seat]! })} onPress={() => onVote(seat)} />
          ))}
      </View>
      <ClayButton label={t('games.couch.noChoice')} variant="outline" onPress={() => onVote(null)} />
    </>
  );
}

/** The room's one choice, made by pointing: a choice for each seat it may name, and one for not agreeing. */
export function OpenVote({ names, suspects, onPoint }: { names: readonly string[]; suspects: readonly number[]; onPoint: (seat: number | null) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <>
      <Text accessibilityRole="header" style={[styles.speaker, { color: colors.textPrimary }]}>
        {t('games.couch.point.title')}
      </Text>
      <Text style={[couchStyles.note, couchStyles.center, { color: colors.textSecondary }]}>{t('games.couch.point.pick')}</Text>
      <View style={styles.choices}>
        {suspects.map((seat) => (
          <Choice key={seat} label={names[seat]!} onPress={() => onPoint(seat)} />
        ))}
      </View>
      <ClayButton label={t('games.couch.point.none')} variant="outline" onPress={() => onPoint(null)} />
    </>
  );
}

/**
 * The room's second vote once one of two impostors is caught: what it is for, then the vote against
 * COUCH_SECOND_VOTE_SECONDS. The clock starts when the room is ready, not while the caught impostor holds the phone.
 */
export function SecondVote({ onTimeUp, children }: { onTimeUp: () => void; children: React.ReactNode }): React.JSX.Element {
  const { t } = useI18n();
  const [ready, setReady] = useState(false);
  if (!ready) {
    return (
      <>
        <Cloth style={styles.stage}>
          <Text accessibilityRole="header" style={[styles.speaker, { color: TABLE.ink }]}>
            {t('games.couch.secondVote.title')}
          </Text>
          <Text style={[couchStyles.note, couchStyles.center, { color: TABLE.inkSoft }]}>{t('games.couch.secondVote.note', { count: COUCH_SECOND_VOTE_SECONDS })}</Text>
        </Cloth>
        <ClayButton label={t('games.couch.toVote')} tone="primary" size="large" onPress={() => setReady(true)} />
      </>
    );
  }
  return (
    <>
      <Cloth style={styles.secondClock}>
        <Text style={[couchStyles.note, couchStyles.center, { color: TABLE.inkSoft }]}>{t('games.couch.secondVote.title')}</Text>
        <Countdown seconds={COUCH_SECOND_VOTE_SECONDS} onEnd={onTimeUp} small />
      </Cloth>
      {children}
    </>
  );
}

/** The caught impostor's one guess: handed the phone, they choose a word, and say once more that it is their answer. */
export function Guess({ game, onGuess }: { game: CouchState; onGuess: (option: number) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [mine, setMine] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const name = game.players[game.accused ?? 0]!;
  if (!mine) return <PassTo name={name} title={t('games.couch.guessPass', { name })} onMine={() => setMine(true)} />;
  if (chosen !== null) {
    // The word sits inside the sentence in its own script, whichever way the sentence runs.
    const [before, after] = t('games.couch.guessConfirm', { word: '\u0001' }).split('\u0001');
    return (
      <>
        <Text accessibilityRole="header" style={[styles.speaker, { color: colors.textPrimary }]}>
          {before}
          <Text style={[styles.confirmWord, { color: colors.accentText, writingDirection: kurdishStyle(game.dialect).writingDirection }]}>{game.options[chosen]}</Text>
          {after}
        </Text>
        <ClayButton label={t('games.couch.guessConfirm.yes')} tone="primary" size="large" onPress={() => onGuess(chosen)} />
        <ClayButton label={t('games.couch.guessConfirm.no')} variant="outline" onPress={() => setChosen(null)} />
      </>
    );
  }
  return (
    <>
      <Text accessibilityRole="header" style={[styles.speaker, { color: colors.textPrimary }]}>
        {t('games.impostor.guessPrompt')}
      </Text>
      <View style={styles.choices}>
        {game.options.map((option, i) => (
          <Choice key={`${option}:${i}`} label={option} kurdish={game.dialect} accent onPress={() => setChosen(i)} />
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  stretch: { alignSelf: 'stretch' },
  pass: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xl, paddingHorizontal: spacing.lg },
  passHalo: { width: 140, height: 140, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: `${TABLE.go}26` },
  passDisc: { width: 108, height: 108, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: TABLE.go },
  passDiscText: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, color: TABLE.goInk },
  passTitle: { fontSize: typography.sizes.title, lineHeight: 34, fontWeight: typography.weights.bold, textAlign: 'center', color: TABLE.ink },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 22, height: 6, borderRadius: radii.pill },
  stage: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg, paddingHorizontal: spacing.lg },
  phase: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, letterSpacing: 0.8, textTransform: 'uppercase' },
  speaker: { fontSize: typography.sizes.title, lineHeight: 34, fontWeight: typography.weights.bold, textAlign: 'center' },
  clock: { alignSelf: 'stretch', alignItems: 'stretch', gap: spacing.xs },
  clockLeft: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center', fontVariant: ['tabular-nums'] },
  clockSmall: { fontSize: typography.sizes.title },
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
  // A tap waiting out its moment: what was chosen, on the cloth, with the way back.
  held: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xl, paddingHorizontal: spacing.lg },
  confirmWord: { fontWeight: typography.weights.bold },
  order: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs },
  orderChip: { maxWidth: 140, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radii.pill },
  orderText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  choices: { gap: spacing.sm },
  choice: { minHeight: 56, borderWidth: 1.5, borderRadius: radii.md, paddingHorizontal: spacing.md, justifyContent: 'center' },
  choiceText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  choiceWord: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
});
