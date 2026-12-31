import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import {
  IMPOSTOR_CLUE_LIMITS,
  IMPOSTOR_UNSURE_VOTE,
  dialectDirection,
  impostorClueSlip,
  meaningShown,
  type ImpostorBoard,
  type ImpostorOutcome,
  type MultiMoveAnswer,
  type MultiView,
} from '@kurda/shared';
import type { ApiResult } from '../api/types';
import type { Translate } from '../api/errors';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useFontScale } from '../a11y/useFontScale';
import { useAuth } from '../auth/AuthContext';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { feelVerdict } from '../feedback/verdict';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { TurnBar } from '../games/GameClock';
import { GamePage } from '../games/GamePage';
import { multiSeatName, type ResultParts } from '../play/GameRoom';
import { PartyComposer } from '../party/Composer';
import { partyTextError, slipText } from '../party/text';
import { QuietLink } from '../theme/QuietLink';
import { useTheme } from '../theme/ThemeProvider';
import { usePageWidth } from '../theme/pageWidth';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { wordsCap } from '../theme/wordWidth';
import { PULSE_MS, pressedDim } from '../theme/motion';
import { timing, turnCard } from '../theme/animate';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PIECE, Piece } from '../games/pieces';
import { EmblemArt } from './art';
import { Cloth } from './parts';
import { TABLE } from './table';
import { useReader } from '../games/reader';
import { useOfflineLine } from '../net/saysOffline';

export type ImpostorView = MultiView<ImpostorBoard | null>;
type Move = (body: unknown) => Promise<ApiResult<MultiMoveAnswer<ImpostorBoard | null, ImpostorOutcome>>>;

/** How each way the game can end reads, above the places. */
const IMPOSTOR_END_KEY: Record<NonNullable<ImpostorBoard['endedBy']>, TranslationKey> = {
  escaped: 'games.impostor.end.escaped',
  caught: 'games.impostor.end.caught',
  guessed: 'games.impostor.end.guessed',
  'impostor-left': 'games.impostor.end.left',
  'too-few': 'games.impostor.end.tooFew',
  abandoned: 'games.impostor.end.tooFew',
};

/** How a variety's Kurdish is laid out: Soranî right to left, aligned to its own start. */
export function kurdishStyle(dialect: ImpostorBoard['dialect']): { writingDirection: 'rtl' | 'ltr'; textAlign: 'right' | 'left' } {
  return dialectDirection(dialect).dir === 'rtl' ? { writingDirection: 'rtl', textAlign: 'right' } : { writingDirection: 'ltr', textAlign: 'left' };
}

/**
 * Impostor's staging inside the room (play/GameRoom.tsx), as the website stages it: the players along the table's two
 * sides with the one giving a clue lit (a soft pulse, still under Reduce Motion), your card with the category and, for
 * all but the impostor, the word, the clues by round, and the box for your part (a clue, a vote, or the caught
 * impostor's four words). The vote includes "not sure", which names nobody but still counts, so the table is not kept
 * waiting.
 */
export function ImpostorBoardView({ view, skew, move }: { view: ImpostorView; skew: number; move: Move }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reader = useReader();
  const board = view.board;
  const glow = useRef(new Animated.Value(1)).current;
  const speaking = board?.phase === 'clues' ? (board.turn?.seat ?? null) : null;
  // The mark on whose turn it is breathes only while the table is the screen in front.
  const alive = useMotionAlive();
  useEffect(() => {
    if (!alive || speaking === null) {
      glow.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        timing(glow, 0.55, PULSE_MS.turn, { easing: Easing.inOut(Easing.sin) }),
        timing(glow, 1, PULSE_MS.turn, { easing: Easing.inOut(Easing.sin) }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [alive, speaking, glow]);

  if (!board) return null;
  const name = seatName(view, t);
  const script = kurdishStyle(board.dialect);
  // The card's lines start on the reading side, whichever script each is in.
  const lead = { textAlign: dir.rtl ? 'right' : 'left' } as const;
  const wait = board.phase === 'clues' ? board.turn : board.phase === 'vote' ? board.vote : board.guess;
  const mine = board.yourTurn || board.yourVote || board.yourGuess;
  const voted = new Set(board.vote?.voted ?? []);
  // At most four to a row, and never one left alone where the rows can share.
  const across = board.seats.length <= 4 ? board.seats.length : Math.ceil(board.seats.length / 2);
  const status =
    board.phase === 'clues'
      ? board.yourTurn
        ? t('games.impostor.yourTurn')
        : t('games.impostor.theirTurn', { name: name(board.turn?.seat ?? 0) })
      : board.phase === 'vote'
        ? t('games.impostor.vote.title')
        : board.guess
          ? board.yourGuess
            ? t('games.impostor.guessPrompt')
            : t('games.impostor.guessWaiting', { name: name(board.guess.seat) })
          : '';

  const seatView = (s: ImpostorBoard['seats'][number]): React.JSX.Element => {
    const p = view.players.find((x) => x.seat === s.seat);
    const lit = speaking === s.seat;
    const tag = lit
      ? t('games.impostor.speaking')
      : voted.has(s.seat)
        ? t('games.impostor.voted')
        : s.left
          ? t('games.lastLetter.reason.gone')
          : p?.away
            ? t('play.room.away')
            : null;
    // Every clue lies as a slip of paper under whoever gave it, so the table is read at a glance while thinking or voting.
    const given = board.clues.filter((c) => c.seat === s.seat).map((c) => c.text);
    return (
      <View
        key={s.seat}
        accessible
        accessibilityLabel={[name(s.seat), ...given.map((clue) => clue ?? t('games.impostor.noClue')), tag].filter(Boolean).join(', ')}
        accessibilityState={{ selected: lit }}
        style={[styles.seat, { opacity: s.left ? 0.5 : 1 }]}
      >
        <View style={[styles.ring, { borderColor: lit ? colors.accentText : 'transparent' }]}>
          <Avatar name={name(s.seat)} size={board.seats.length > 6 ? 52 : 64} photoUrl={p?.avatarUrl} />
          {voted.has(s.seat) && !lit ? (
            <View style={styles.voted}>
              <Icon name="check" size={16} color={PIECE.green.ink} weight="bold" />
            </View>
          ) : null}
        </View>
        <Text style={[styles.seatName, { color: colors.textPrimary }]} numberOfLines={1}>
          {name(s.seat)}
        </Text>
        {given.map((clue, i) =>
          clue === null ? (
            <Text key={i} style={[styles.seatTag, { color: colors.textSecondary }]}>
              {t('games.impostor.noClue')}
            </Text>
          ) : (
            <Text key={i} style={[styles.slip, { writingDirection: script.writingDirection }]} numberOfLines={2}>
              {clue}
            </Text>
          ),
        )}
        {lit ? (
          <Animated.Text style={[styles.slip, styles.speaking, { opacity: glow }]}>…</Animated.Text>
        ) : tag && !voted.has(s.seat) ? (
          <Text style={[styles.seatTag, { color: colors.textSecondary }]} numberOfLines={1}>
            {tag}
          </Text>
        ) : null}
      </View>
    );
  };

  // The box is there through the others' turns, for as long as the reader has a clue left to give.
  const clueToGive = board.phase === 'clues' && board.hand !== null && board.clues.filter((c) => c.seat === view.me?.seat).length < board.rounds;
  const acting = clueToGive || (board.phase === 'vote' && view.me) || (board.phase === 'guess' && board.guess);
  return (
    <GamePage
      foot={
        acting ? (
          <>
            {board.yourTurn ? <SkipClue move={move} /> : null}
            {clueToGive ? (
              <PartyComposer
                waiting={!board.yourTurn}
                label={t('games.impostor.yourClue')}
                placeholder={dialectDirection(board.dialect).dir === 'rtl' ? '…' : t('games.impostor.cluePlaceholder')}
                sendLabel={t('games.impostor.send')}
                dialect={board.dialect}
                maxLength={IMPOSTOR_CLUE_LIMITS.maxChars}
                slip={(text) => {
                  const why = impostorClueSlip(board, text);
                  if (!why) return null;
                  if (why === 'says-word') return t('games.impostor.slip.saysWord');
                  return slipText(why, t, board.dialect);
                }}
                onSend={async (clue) => {
                  const res = await move({ clue });
                  if (res.ok) haptic('tap');
                  return res;
                }}
                errorOf={(e) => partyTextError(e, t, 'games.impostor.slip.saysWord', board.dialect, locale)}
              />
            ) : null}
            {board.phase === 'vote' && view.me ? <Vote view={view} board={board} name={name} move={move} /> : null}
            {board.phase === 'guess' && board.guess ? <Guess board={board} move={move} /> : null}
          </>
        ) : null
      }
    >
      <View accessibilityLiveRegion="polite" style={styles.status}>
        <Text style={[styles.phase, { color: colors.textSecondary }]}>
          {board.phase === 'clues' && board.turn
            ? t('games.impostor.round', { round: board.turn.round, rounds: board.rounds })
            : board.phase === 'vote'
              ? t('games.impostor.vote.phase')
              : t('games.impostor.guessPhase')}
        </Text>
        <Text style={[styles.whose, { color: mine ? colors.primary : colors.textPrimary }]}>{status}</Text>
        {board.phase === 'guess' && board.accused ? (
          <Text style={[styles.caught, { color: colors.danger }]}>
            {board.accused.seat === view.me?.seat ? t('games.impostor.youCaught') : t('games.impostor.caught', { name: name(board.accused.seat) })}
          </Text>
        ) : null}
      </View>
      {wait ? <TurnBar startedAt={wait.startedAt} endsAt={wait.endsAt} skew={skew} urgent={mine} label={(count) => t('games.party.timeLeft', { count })} /> : null}

      <View accessibilityLabel={t('games.impostor.table')}>
        <Cloth style={styles.table}>
          <Piece radius={radii.lg} style={styles.card} faceStyle={[styles.cardFace, { flexDirection: dir.row }]}>
            {board.hand ? <EmblemArt emblem={board.hand.role === 'player' ? 'deer' : 'wolf'} size={68} /> : null}
            <View style={styles.cardWords}>
              <Text style={[styles.cardHint, lead]}>
                <Text style={{ writingDirection: script.writingDirection }}>{board.hint.ku}</Text> · {meaningShown(board.hint.meanings, reader)}
              </Text>
              {board.hand?.role === 'player' ? (
                <>
                  <Text style={[styles.cardWord, lead, { writingDirection: script.writingDirection }]}>{board.hand.word}</Text>
                  <Text style={[styles.cardMeaning, lead]}>{meaningShown(board.hand.meanings, reader)}</Text>
                </>
              ) : board.hand?.role === 'impostor' ? (
                <>
                  <Text style={[styles.cardWord, styles.odd, lead]}>{t('games.impostor.youAreImpostor')}</Text>
                  <Text style={[styles.cardMeaning, lead]}>{t('games.impostor.blendIn')}</Text>
                </>
              ) : null}
            </View>
          </Piece>
          {[board.seats.slice(0, across), board.seats.slice(across)].map((row, i) =>
            row.length > 0 ? (
              <View key={i} style={[styles.seats, { flexDirection: dir.row }]}>
                {row.map(seatView)}
              </View>
            ) : null,
          )}
        </Cloth>
      </View>
    </GamePage>
  );
}

/** No clue comes to mind: the turn goes on without one, rather than everybody waiting for the clock. */
function SkipClue({ move }: { move: Move }): React.JSX.Element {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  return (
    <QuietLink
      label={t('games.whoAmI.skip')}
      disabled={busy}
      testID="impostor-skip"
      onPress={() => {
        setBusy(true);
        void move({ skip: true }).finally(() => setBusy(false));
      }}
    />
  );
}

function Vote({ view, board, name, move }: { view: ImpostorView; board: ImpostorBoard; name: (seat: number) => string; move: Move }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useOfflineLine(error);
  const others = board.seats.filter((s) => !s.left && s.seat !== view.me?.seat);
  const mine = board.vote?.mine ?? null;
  // A seat, or IMPOSTOR_UNSURE_VOTE for "not sure".
  const vote = async (seat: number): Promise<void> => {
    haptic('select');
    setBusy(true);
    setError(null);
    const res = await move({ vote: seat });
    setBusy(false);
    if (!res.ok) setError(partyTextError(res.error, t, 'games.impostor.slip.saysWord', board.dialect, locale));
  };
  return (
    <View style={styles.section}>
      {mine !== null ? (
        <Text accessibilityLiveRegion="polite" style={[styles.cast, { color: colors.textPrimary }]}>
          {mine === IMPOSTOR_UNSURE_VOTE ? t('games.impostor.vote.castUnsure') : t('games.impostor.vote.cast', { name: name(mine) })}
        </Text>
      ) : board.yourVote ? (
        <View style={[styles.options, { flexDirection: dir.row }]}>
          {others.map((s) => (
            <Pressable
              key={s.seat}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t('games.impostor.vote.pick', { name: name(s.seat) })}
              onPress={() => void vote(s.seat)}
              style={({ pressed }) => [styles.option, styles.face, { flexDirection: dir.row, borderColor: colors.clayBorder, backgroundColor: colors.glassFill, opacity: pressed || busy ? 0.7 : 1 }]}
            >
              <Avatar name={name(s.seat)} size={32} photoUrl={view.players.find((p) => p.seat === s.seat)?.avatarUrl} />
              <Text style={[styles.optionText, styles.who, { color: colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.heading}>
                {name(s.seat)}
              </Text>
            </Pressable>
          ))}
          {/* The quieter choice, set apart by its dashed edge: it names nobody, and still counts as this player's
             vote. */}
          <Pressable
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={t('games.impostor.vote.unsure')}
            onPress={() => void vote(IMPOSTOR_UNSURE_VOTE)}
            style={({ pressed }) => [styles.option, styles.unsure, { borderColor: colors.clayBorder, opacity: pressed || busy ? 0.7 : 1 }]}
          >
            <Text style={[styles.optionText, { color: colors.textSecondary }]} maxFontSizeMultiplier={fontScaleCap.heading}>
              {t('games.impostor.vote.unsure')}
            </Text>
          </Pressable>
        </View>
      ) : null}
      <Text style={[styles.muted, { color: colors.textSecondary }]}>
        {t('games.impostor.vote.waiting', { count: board.vote?.voted.length ?? 0, total: board.seats.filter((s) => !s.left).length })}
      </Text>
      {error ? <Text style={[styles.muted, { color: colors.danger }]}>{error}</Text> : null}
    </View>
  );
}

function Guess({ board, move }: { board: ImpostorBoard; move: Move }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const [busy, setBusy] = useState(false);
  const script = kurdishStyle(board.dialect);
  const options = board.guess?.options ?? [];
  const cap = wordsCap(options, (usePageWidth() - layout.gutter * 2 - spacing.sm) / 2 - (spacing.md + 2) * 2, useFontScale({ max: Infinity }));
  return (
    <View style={[styles.options, { flexDirection: dir.row }]}>
      {options.map((o, i) => (
        <Pressable
          key={`${o}:${i}`}
          disabled={busy || !board.yourGuess}
          accessibilityRole="button"
          accessibilityLabel={o}
          accessibilityState={{ disabled: busy || !board.yourGuess }}
          onPress={async () => {
            setBusy(true);
            const res = await move({ guess: i });
            setBusy(false);
            if (res.ok) feelVerdict(res.data.outcome.kind === 'guess' && !!res.data.outcome.right);
          }}
          // Edged in the ink of what can be pressed, as on one phone; gold is kept for what is earned.
          style={({ pressed }) => [styles.option, { borderColor: colors.primary, backgroundColor: colors.glassFill, opacity: !board.yourGuess ? 0.6 : pressed ? pressedDim : 1 }]}
        >
          <Text style={[styles.guessText, script, { color: colors.textPrimary }]} maxFontSizeMultiplier={cap}>
            {o}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** The end told player by player: their points, their clues as slips of paper, and the faces of those who voted for them. */
export function ImpostorTold({ view, of }: { view: ImpostorView; of: ResultParts }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const dir = useDirection();
  const board = view.board;
  if (!board?.reveal) return null;
  const { impostor, votes } = board.reveal;
  const script = kurdishStyle(board.dialect);
  const name = seatName(view, t);
  const named = namedAs(view, t, user);
  const photo = (seat: number): string | null | undefined => view.players.find((p) => p.seat === seat)?.avatarUrl;
  const faces = (from: typeof votes): React.JSX.Element => (
    <View style={[styles.wrap, { flexDirection: dir.row }]}>
      {from.map((v) => (
        <Avatar key={v.seat} name={name(v.seat)} size={28} photoUrl={photo(v.seat)} />
      ))}
    </View>
  );
  const undecided = votes.filter((v) => v.for === null || v.for === IMPOSTOR_UNSURE_VOTE);
  return (
    <View style={[styles.rows, { backgroundColor: colors.glassFill }]}>
      {(view.results ?? []).map((r) => {
        const said = board.clues.filter((c) => c.seat === r.seat && c.text !== null).map((c) => c.text!);
        const from = votes.filter((v) => v.for === r.seat);
        const odd = r.seat === impostor;
        return (
          <View key={r.seat} style={[styles.toldRow, { flexDirection: dir.row }]} testID={`result-${r.seat}`}>
            <View
              accessible
              accessibilityLabel={[
                name(r.seat),
                odd && t('games.impostor.impostorTag'),
                of.score(r),
                ...(said.length > 0 ? said : [t('games.impostor.noClue')]),
                ...from.map((v) => t('games.impostor.votedFor', { name: named(v.seat), target: named(r.seat) })),
              ]
                .filter(Boolean)
                .join(', ')}
              style={[styles.told, { flexDirection: dir.row }]}
            >
              <View style={[styles.ring, { borderColor: odd ? colors.danger : 'transparent' }]}>
                <Avatar name={name(r.seat)} size={44} photoUrl={photo(r.seat)} />
              </View>
              <View style={styles.saidBy}>
                <View style={[styles.toldHead, { flexDirection: dir.row }]}>
                  <Text style={[styles.clueText, styles.who, dir.free, { color: odd ? colors.danger : colors.textPrimary }]} numberOfLines={1}>
                    {name(r.seat)}
                  </Text>
                  <Text style={[styles.muted, { color: colors.textSecondary }]}>{of.score(r)}</Text>
                </View>
                {said.length > 0 ? (
                  <View style={[styles.wrap, { flexDirection: dir.row }]}>
                    {said.map((clue, i) => (
                      <Text key={i} style={[styles.slip, { writingDirection: script.writingDirection }]}>
                        {clue}
                      </Text>
                    ))}
                  </View>
                ) : (
                  <Text style={[styles.muted, dir.text, { color: colors.textSecondary }]}>{t('games.impostor.noClue')}</Text>
                )}
                {from.length > 0 ? (
                  <View style={[styles.toldHead, { flexDirection: dir.row }]}>
                    <Text style={[styles.muted, { color: colors.textSecondary }]}>{t('games.impostor.votes')}</Text>
                    {faces(from)}
                  </View>
                ) : null}
              </View>
              {of.xp(r)}
            </View>
            {of.flag(r.seat)}
          </View>
        );
      })}
      {undecided.length > 0 ? (
        <View
          accessible
          accessibilityLabel={undecided.map((v) => t(v.for === null ? 'games.impostor.noVote' : 'games.impostor.votedUnsure', { name: named(v.seat) })).join(', ')}
          style={[styles.toldHead, styles.undecided, { flexDirection: dir.row }]}
        >
          <Text style={[styles.muted, dir.text, { color: colors.textSecondary }]}>{t('games.impostor.vote.unsure')}</Text>
          {faces(undecided)}
        </View>
      ) : null}
    </View>
  );
}

/** What a seat is called on the board, "You" for the reader's own. */
const seatName =
  (view: ImpostorView, t: Translate) =>
  (seat: number): string => {
    const p = view.players.find((x) => x.seat === seat);
    return p ? multiSeatName(p, t) : t('stories.player', { seat });
  };

/**
 * The same as a sentence takes it, the reader's own name included: "You" in its place reads wrongly in Kurdish, where
 * the voter takes another form (te, not tu), and in English after "wasn't".
 */
function namedAs(view: ImpostorView, t: Translate, user: { displayName?: string | null; username: string } | null): (seat: number) => string {
  const name = seatName(view, t);
  const mine = user ? user.displayName || user.username : null;
  return (seat) => (mine && view.players.find((p) => p.seat === seat)?.isMe ? mine : name(seat));
}

/**
 * The reveal on the game's table: the impostor's face turns over (at once under Reduce Motion) beside the word, one
 * line says how it ended, and a row per player holds their clues and who voted for them.
 */
export function ImpostorReveal({ view }: { view: ImpostorView }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const reader = useReader();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const board = view.board;
  const turn = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      turn.setValue(1);
      return;
    }
    turnCard(turn).start();
  }, [reduce, turn]);
  const dir = useDirection();
  if (!board?.reveal) return null;
  const reveal = board.reveal;
  const script = kurdishStyle(board.dialect);
  const name = seatName(view, t);
  const named = namedAs(view, t, user);
  // An older server sends no reason, and the reveal simply says the impostor got away.
  const escape = reveal.escape ?? null;
  const why =
    escape === 'tie'
      ? t('games.impostor.end.tie')
      : escape === 'wrong-out' && board.accused
        ? t('games.impostor.end.wrongOut', { name: named(board.accused.seat) })
        : board.accused?.tied && board.accused.seat === reveal.impostor
          ? t('games.impostor.end.tieCaught')
          : board.endedBy
            ? t(IMPOSTOR_END_KEY[board.endedBy])
            : null;
  const scaleX = turn.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 1] });
  // The turn goes a touch past flat before it settles, so the face is already there by then.
  const face = turn.interpolate({ inputRange: [0, 0.5, 0.51, 1], outputRange: [0, 0, 1, 1], extrapolate: 'clamp' });
  return (
    <View style={styles.reveal}>
      <Cloth style={[styles.shown, { flexDirection: dir.row }]}>
        <View
          accessible
          accessibilityLabel={reveal.impostor === view.me?.seat ? t('games.impostor.reveal.youWere') : t('games.impostor.reveal.impostor', { name: name(reveal.impostor) })}
          style={styles.half}
        >
          <Animated.View style={[styles.unmasked, { transform: [{ scaleX }] }]}>
            <Animated.View style={{ opacity: face }}>
              <Avatar name={name(reveal.impostor)} size={UNMASKED} photoUrl={view.players.find((p) => p.seat === reveal.impostor)?.avatarUrl} />
              <View style={styles.mask}>
                <EmblemArt emblem="wolf" size={36} />
              </View>
            </Animated.View>
          </Animated.View>
          <Text style={[styles.shownLabel, { color: colors.textSecondary }]}>{t('games.impostor.impostorTag')}</Text>
          <Text style={[styles.shownName, { color: colors.textPrimary }]} numberOfLines={2}>
            {name(reveal.impostor)}
          </Text>
        </View>
        <View accessible accessibilityLabel={`${t('games.impostor.reveal.title')} ${reveal.word}, ${meaningShown(reveal.meanings, reader)}`} style={[styles.half, styles.paper]}>
          <Text style={styles.cardMeaning}>{t('games.impostor.reveal.title')}</Text>
          <Text style={[styles.cardWord, { writingDirection: script.writingDirection }]} adjustsFontSizeToFit minimumFontScale={0.6} numberOfLines={2}>
            {reveal.word}
          </Text>
          <Text style={styles.cardMeaning}>{meaningShown(reveal.meanings, reader)}</Text>
        </View>
      </Cloth>
      {why ? <Text style={[styles.why, { color: colors.textSecondary }]}>{why}</Text> : null}
      {reveal.guessed ? (
        <Text style={[styles.why, { color: colors.textSecondary }]}>
          {t('games.impostor.guessedWith')} {reveal.guessed}
        </Text>
      ) : null}
    </View>
  );
}

const UNMASKED = 84;

const styles = StyleSheet.create({
  status: { gap: 2 },
  phase: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  whose: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  caught: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  table: { gap: spacing.ms, paddingVertical: spacing.md, paddingHorizontal: spacing.sm },
  seats: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs },
  seat: { flex: 1, maxWidth: 120, alignItems: 'center', gap: spacing.xs, padding: spacing.xs, minHeight: MIN_TOUCH_TARGET },
  ring: { padding: 2, borderWidth: 3, borderRadius: radii.pill },
  voted: { position: 'absolute', right: -2, bottom: -2, padding: 4, borderRadius: radii.pill, backgroundColor: PIECE.green.face },
  seatName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, maxWidth: '100%' },
  slip: {
    maxWidth: '100%',
    overflow: 'hidden',
    paddingVertical: 3,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: PIECE.cream.face,
    color: PIECE.cream.ink,
    fontSize: typography.sizes.text,
    fontWeight: typography.weights.semibold,
    textAlign: 'center',
  },
  speaking: { minWidth: 40 },
  seatTag: { fontSize: typography.sizes.text },
  // The card in the reader's hand is paper, whatever the theme.
  card: { alignSelf: 'stretch' },
  cardFace: { alignItems: 'center', gap: spacing.md, padding: spacing.md },
  cardWords: { flex: 1, gap: 2 },
  cardHint: { fontSize: typography.sizes.text, color: TABLE.paperSoft },
  cardWord: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center', color: TABLE.paperInk },
  cardMeaning: { fontSize: typography.sizes.text, textAlign: 'center', color: TABLE.paperSoft },
  odd: { fontSize: typography.sizes.text, color: TABLE.paperOdd },
  section: { gap: spacing.xs },
  sectionTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  muted: { fontSize: typography.sizes.text },
  clueBy: { fontSize: typography.sizes.text },
  clueText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  // Two to a row, so a table of eight fits under the thumb.
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: { flexBasis: '47%', flexGrow: 1, minHeight: 52, borderWidth: 1.5, borderRadius: radii.md, paddingHorizontal: spacing.md, justifyContent: 'center' },
  face: { alignItems: 'center', justifyContent: 'flex-start', gap: spacing.sm },
  who: { flexShrink: 1 },
  optionText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  unsure: { borderStyle: 'dashed', backgroundColor: 'transparent' },
  guessText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  cast: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  reveal: { alignSelf: 'stretch', gap: spacing.md },
  shown: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.sm, padding: spacing.ms },
  half: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, padding: spacing.sm },
  unmasked: { padding: 3, borderWidth: 3, borderRadius: radii.pill, borderColor: TABLE.paperOdd, marginBottom: spacing.xs },
  mask: { position: 'absolute', right: -8, bottom: -6 },
  shownLabel: { fontSize: typography.sizes.text, textAlign: 'center' },
  shownName: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  paper: { borderRadius: radii.lg, backgroundColor: TABLE.paper },
  why: { fontSize: typography.sizes.text, textAlign: 'center' },
  rows: { borderRadius: radii.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  toldRow: { alignItems: 'flex-start' },
  told: { flex: 1, alignItems: 'flex-start', gap: spacing.sm, paddingVertical: spacing.sm },
  toldHead: { alignItems: 'center', gap: spacing.sm },
  saidBy: { flex: 1, gap: spacing.xs },
  wrap: { flexWrap: 'wrap', gap: spacing.xs, flexShrink: 1 },
  undecided: { minHeight: MIN_TOUCH_TARGET },
});
