import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text, TextInput } from '../theme/Text';
import {
  lastLetterSlip,
  letterDirection,
  meaningShown,
  type LastLetterBoard,
  type LastLetterChainWord,
  type LastLetterOutcome,
  type LastLetterStrikeReason,
  type LetterDialect,
  type MultiMoveAnswer,
  type MultiView,
  type Reader,
  type MultiSeat,
} from '@kurda/shared';
import type { ApiResult } from '../api/types';
import { describeError } from '../api/errors';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { feelVerdict } from '../feedback/verdict';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { dialectNameKey } from '../i18n/dialectName';
import { multiSeatName } from '../play/GameRoom';
import { TurnRing } from '../games/GameClock';
import { GamePage } from '../games/GamePage';
import { useEntryRow } from '../games/entryRow';
import { HOLLOW, PIECE, Piece } from '../games/pieces';
import { EndCard, WordRow } from '../play/EndCard';
import { useFaces } from '../play/Rivals';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { useShake } from '../theme/animate';
import { HevaloIcon } from '../theme/HevaloIcon';
import { Icon } from '../theme/Icon';
import { Rise } from '../theme/MotionParts';
import { ClayButton } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { usePageWidth } from '../theme/pageWidth';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { useReader } from '../games/reader';

export type LastLetterView = MultiView<LastLetterBoard | null>;

/** Why a word was struck, in the reader's words. */
export const REASON_KEY: Record<LastLetterStrikeReason, TranslationKey> = {
  'not-a-word': 'games.lastLetter.reason.notAWord',
  'wrong-letter': 'games.lastLetter.reason.wrongLetter',
  used: 'games.lastLetter.reason.used',
  'not-allowed': 'games.lastLetter.reason.notAllowed',
  'not-one-word': 'games.lastLetter.reason.notOneWord',
  time: 'games.lastLetter.reason.time',
  passed: 'games.lastLetter.reason.passed',
  gone: 'games.lastLetter.reason.gone',
};

/** How a Soranî word is laid out: right to left, aligned to its own start. */
function scriptStyle(dialect: LetterDialect): { writingDirection: 'rtl' | 'ltr'; textAlign: 'right' | 'left' } {
  return letterDirection(dialect) === 'rtl' ? { writingDirection: 'rtl', textAlign: 'right' } : { writingDirection: 'ltr', textAlign: 'left' };
}

/** The language a screen reader reads a chain word in, so it is spoken as Kurdish rather than spelled out. */
function scriptLanguage(dialect: LetterDialect): 'ku' | 'ckb' {
  return letterDirection(dialect) === 'rtl' ? 'ckb' : 'ku';
}

/** What a chain word means to the reader, or the single `meaning` older boards have. */
export function meaningOf(word: Pick<LastLetterChainWord, 'meaning' | 'meanings'>, reader: Reader): string | null {
  return meaningShown(word.meanings, reader) ?? word.meaning ?? null;
}

/**
 * The Last Letter's board inside the room (play/GameRoom): the ring around the next letter emptying by the server's
 * clock, the chain of word cards read in the dialect's direction, each player's three strikes, and on your turn the
 * word box, which flags a visible slip before it is sent. A strike shakes the seat and buzzes the striker's
 * phone; under Reduce Motion only the colour changes.
 */
export function LastLetterBoardView({
  view,
  skew,
  move,
}: {
  view: LastLetterView;
  skew: number;
  move: (body: unknown) => Promise<ApiResult<MultiMoveAnswer<LastLetterBoard | null, LastLetterOutcome>>>;
}): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const board = view.board;
  // The shake every wrong answer in the app has, which is still under Reduce Motion by itself.
  const { translateX: shake, run: runShake } = useShake();
  const [struck, setStruck] = useState<number | null>(null);
  const chain = useRef<ScrollView>(null);
  const faceOf = useFaces(view.players);
  const width = usePageWidth() - 2 * layout.gutter;
  const lastStrike = board?.strikes.at(-1) ?? null;
  const strikeKey = lastStrike ? `${lastStrike.seat}:${lastStrike.turn}:${lastStrike.reason}` : null;
  const seenStrike = useRef(strikeKey);
  const seenLength = useRef(board?.chain.length ?? 0);

  useEffect(() => {
    if (!strikeKey || strikeKey === seenStrike.current || !lastStrike) {
      seenStrike.current = strikeKey;
      return;
    }
    seenStrike.current = strikeKey;
    if (lastStrike.seat === view.me?.seat) feelVerdict(false);
    setStruck(lastStrike.seat);
    runShake();
    const timer = setTimeout(() => setStruck(null), 700);
    return () => clearTimeout(timer);
  }, [strikeKey, lastStrike, view.me?.seat, runShake]);

  useEffect(() => {
    if (!board) return;
    if (board.chain.length > seenLength.current && board.chain.at(-1)?.seat === view.me?.seat) feelVerdict(true);
    seenLength.current = board.chain.length;
    chain.current?.scrollToEnd({ animated: !reduce });
  }, [board, view.me?.seat, reduce]);

  if (!board) return null;
  const name = (seat: number): string => {
    const p = view.players.find((x) => x.seat === seat);
    return p ? multiSeatName(p, t) : t('stories.player', { seat });
  };
  const turn = board.turn;
  const mySeat = board.seats.find((s) => s.seat === view.me?.seat) ?? null;
  const rtl = letterDirection(board.dialect) === 'rtl';
  const last = board.chain.at(-1) ?? null;
  const before = board.chain.slice(0, -1);
  const words = rtl ? before.reverse() : before;
  const letters = [...(last?.word ?? '')];
  // Two or three at the table share its whole width, so a longer name or larger letters are not cut.
  const across = Math.min(board.seats.length, SEATS_ACROSS);
  const seatRoom = Math.max(SEAT_LEAST, Math.floor((width - spacing.md * (across - 1)) / across));
  // The letter the next word begins with, where it stands in the last one; a soft ending passes it to the letter before.
  const goldAt = Math.max(...[board.required ?? '', ...board.requiredSpellings].map((x) => (x ? letters.lastIndexOf(x) : -1)));

  return (
    <GamePage
      foot={
        <>
          {lastStrike ? (
            <Text accessibilityLiveRegion="polite" style={[styles.announce, { color: colors.danger }]}>
              {t('games.lastLetter.strikeLine', { name: name(lastStrike.seat), reason: t(REASON_KEY[lastStrike.reason]) })}
            </Text>
          ) : null}
          {mySeat && !mySeat.out ? <WordBox board={board} move={move} /> : null}
        </>
      }
      contentStyle={styles.board}
    >
      <View style={[styles.seats, { flexDirection: dir.row }]}>
        {board.seats.map((s) => {
          const p = view.players.find((x) => x.seat === s.seat);
          const theirs = turn?.seat === s.seat;
          const face = p?.bot ? <HevaloIcon size={FACE} round /> : <Avatar name={name(s.seat)} size={FACE} photoUrl={p ? faceOf(p.userId, p.isMe) : null} />;
          return (
            <Animated.View key={s.seat} style={[styles.seat, { maxWidth: seatRoom, opacity: s.out ? 0.5 : 1, transform: struck === s.seat && !reduce ? [{ translateX: shake }] : [] }]}>
              {/* The clock runs round the face of whoever is to play. */}
              {turn && theirs ? (
                <TurnRing size={FACE + 16} startedAt={turn.startedAt} endsAt={turn.endsAt} skew={skew} urgent={board.yourTurn} label={(count) => t('games.lastLetter.timeLeft', { count })}>
                  {face}
                </TurnRing>
              ) : (
                <View style={styles.faceRoom}>{face}</View>
              )}
              <Text style={[styles.seatName, { color: colors.textPrimary }]} numberOfLines={1}>
                {name(s.seat)}
              </Text>
              {s.out || (p?.away && !p.isMe) ? (
                <Text style={[styles.tag, { color: colors.textSecondary }]}>{t(!s.out ? 'play.room.away' : s.left ? 'games.lastLetter.reason.gone' : 'games.lastLetter.out')}</Text>
              ) : (
                <View accessible accessibilityRole="image" accessibilityLabel={t('games.lastLetter.strikes', { count: s.strikes, max: board.maxStrikes })} style={[styles.strikes, { flexDirection: dir.row }]}>
                  {Array.from({ length: board.maxStrikes }, (_, i) => (
                    <Icon key={i} name="close" size={16} color={i < s.strikes ? colors.danger : colors.controlTrack} />
                  ))}
                </View>
              )}
            </Animated.View>
          );
        })}
      </View>

      <View style={styles.turn} accessibilityLiveRegion="polite">
        {last ? (
          <Rise key={last.n} delay={0} style={styles.said}>
            <WordTiles letters={letters} dialect={board.dialect} gold={goldAt} width={width} label={[last.word, meaningOf(last, reader), name(last.seat)].filter(Boolean).join(', ')} />
            {meaningOf(last, reader) ? <Text style={[styles.starts, { color: colors.textSecondary }]}>{meaningOf(last, reader)}</Text> : null}
          </Rise>
        ) : null}
        <WordTiles
          letters={[board.requiredSpellings[0] ?? board.required ?? '', '', '', '']}
          dialect={board.dialect}
          gold={board.required ? 0 : null}
          width={width}
          label={board.required ? `${t('games.lastLetter.startsWith')} ${board.requiredSpellings.join(' · ')}` : t('games.lastLetter.placeholderAny')}
        />
        <Text style={[styles.whose, { color: colors.textPrimary }]}>
          {board.yourTurn ? t('games.lastLetter.yourTurn') : turn ? t('games.lastLetter.theirTurn', { name: name(turn.seat) }) : ''}
        </Text>
        {/* The golden letter says what the word begins with; only what it cannot say is written. */}
        {board.required ? null : (
          <Text style={[styles.starts, { color: colors.textSecondary }]}>
            {board.openLetter ? t('games.lastLetter.openLetter', { letter: board.openLetter }) : t('games.lastLetter.firstWord')}
          </Text>
        )}
        {board.required && board.requiredFrom ? (
          <Text style={[styles.starts, { color: colors.textSecondary }]}>
            {t('games.lastLetter.softEnding', { word: board.requiredFrom.word, vowel: board.requiredFrom.vowel, letter: board.required })}
          </Text>
        ) : null}
      </View>

      {words.length === 0 ? null : (
        <ScrollView
          ref={chain}
          horizontal
          showsHorizontalScrollIndicator={false}
          // The word field stays up all game, so a tap on the list reaches its items instead of only closing the keyboard.
          keyboardShouldPersistTaps="handled"
          accessibilityLabel={t('games.lastLetter.chain')}
          style={styles.chainRoom}
          contentContainerStyle={styles.chain}
        >
          {words.map((w) => (
            <View key={w.n} accessible accessibilityLabel={[w.word, meaningOf(w, reader), name(w.seat)].filter(Boolean).join(', ')} style={styles.card}>
              <Text style={[styles.word, scriptStyle(board.dialect)]} accessibilityLanguage={scriptLanguage(board.dialect)}>
                {w.word}
              </Text>
            </View>
          ))}
        </ScrollView>
      )}
    </GamePage>
  );
}

/** A word laid out in letter tiles, as on the game's cover; an empty letter is a hollow still to fill. */
function WordTiles({ letters, dialect, gold, width, label }: { letters: readonly string[]; dialect: LetterDialect; gold: number | null; width: number; label: string }): React.JSX.Element {
  const size = Math.min(TILE_MOST, Math.floor((width - TILE_GAP * (letters.length - 1)) / letters.length));
  const box = { width: size, height: size };
  return (
    <View accessible accessibilityLabel={label} accessibilityLanguage={scriptLanguage(dialect)} style={[styles.tiles, { flexDirection: letterDirection(dialect) === 'rtl' ? 'row-reverse' : 'row' }]}>
      {letters.map((letter, i) =>
        letter ? (
          <Piece key={i} tone={i === gold ? 'gold' : 'cream'} radius={radii.md} style={box} faceStyle={styles.tileFace}>
            <Text style={[styles.letter, size < 40 ? styles.small : null]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
              {letter}
            </Text>
          </Piece>
        ) : (
          <View key={i} style={[styles.hollow, box]} />
        ),
      )}
    </View>
  );
}

/** Every word of a finished game in play order, with who played it and what it means. */
export function ChainReview({ board, players }: { board: LastLetterBoard; players: readonly MultiSeat[] }): React.JSX.Element | null {
  const { t } = useI18n();
  const reader = useReader();
  const faceOf = useFaces(players);
  if (board.chain.length === 0) return null;
  return (
    <EndCard title={t('games.lastLetter.review')}>
      {board.chain.map((w) => {
        const p = players.find((x) => x.seat === w.seat);
        const name = p ? multiSeatName(p, t) : t('stories.player', { seat: w.seat });
        return (
          <WordRow
            key={w.n}
            word={w.word}
            script={scriptStyle(board.dialect)}
            language={scriptLanguage(board.dialect)}
            meaning={meaningOf(w, reader)}
            by={{ name, face: p?.bot ? <HevaloIcon size={28} round /> : <Avatar name={name} size={28} photoUrl={p ? faceOf(p.userId, p.isMe) : null} /> }}
          />
        );
      })}
    </EndCard>
  );
}

/**
 * The word box, which says a slip it can see before the word is sent. It stays through the others' turns, so the
 * keyboard does not come and go and a word can be ready when the turn comes back. A refused word stays in it to be put
 * right, and while it is empty its button passes the turn on.
 */
function WordBox({
  board,
  move,
}: {
  board: LastLetterBoard;
  move: (body: unknown) => Promise<ApiResult<MultiMoveAnswer<LastLetterBoard | null, LastLetterOutcome>>>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const entry = useEntryRow([t('games.lastLetter.pass'), t('games.lastLetter.send')]);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // What the server said of the last word: a mark mistyped, with the word likely meant, or after a pass one that fitted.
  const [told, setTold] = useState<{ key: 'games.lastLetter.didYouMean' | 'games.lastLetter.couldSay'; word: string } | null>(null);
  const reader = useReader();
  const slip = board.yourTurn ? lastLetterSlip(board, word) : null;
  const hint = !slip
    ? null
    : slip.kind === 'script'
      ? t('games.lastLetter.hintScript', { dialect: t(dialectNameKey(board.dialect)) })
      : slip.kind === 'letter'
        ? t('games.lastLetter.hintLetter', { letter: slip.letter })
        : t('games.lastLetter.hintUsed');

  const send = async (): Promise<void> => {
    if (!board.yourTurn || !word.trim() || slip || busy) return;
    setBusy(true);
    setError(null);
    setTold(null);
    const res = await move({ word });
    setBusy(false);
    if (!res.ok) {
      setError(describeError(res.error, t));
      return;
    }
    const { accepted, reason, spelling } = res.data.outcome;
    if (reason) {
      feelVerdict(false);
      setError(t('games.lastLetter.strikeLine', { name: word.trim(), reason: t(REASON_KEY[reason]) }));
    } else if (spelling) {
      setTold({ key: 'games.lastLetter.didYouMean', word: spelling });
      setWord(spelling);
    } else if (accepted) setWord('');
  };
  const pass = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setTold(null);
    const res = await move({ pass: true });
    setBusy(false);
    if (!res.ok) return setError(describeError(res.error, t));
    const { fit } = res.data.outcome;
    if (!fit) return;
    const meaning = meaningShown(fit.meanings, reader);
    setTold({ key: 'games.lastLetter.couldSay', word: meaning ? `${fit.word} (${meaning})` : fit.word });
  };

  return (
    <View style={styles.compose}>
      {(error ?? hint) ? (
        <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.danger }]}>
          {error ?? hint}
        </Text>
      ) : told ? (
        <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.textPrimary }]}>
          {t(told.key, { word: told.word })}
        </Text>
      ) : null}
      <View style={entry.row}>
        <TextInput
          value={word}
          onChangeText={(text) => {
            setWord(text);
            setError(null);
            setTold(null);
          }}
          onSubmitEditing={() => void send()}
          submitBehavior="submit"
          placeholder={board.required ? `${board.requiredSpellings[0] ?? board.required}…` : t('games.lastLetter.yourWord')}
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={t('games.lastLetter.yourWord')}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          maxLength={40}
          returnKeyType="send"
          style={[styles.input, entry.field, scriptStyle(board.dialect), { color: colors.textPrimary, backgroundColor: colors.controlTrack, borderColor: slip ? colors.danger : 'transparent' }]}
        />
        {board.yourTurn && !word.trim() ? (
          <ClayButton label={t('games.lastLetter.pass')} busy={busy} onPress={() => void pass()} testID="last-letter-pass" />
        ) : (
          <ClayButton label={t('games.lastLetter.send')} tone="primary" busy={busy} disabled={!board.yourTurn || !word.trim() || slip !== null} onPress={() => void send()} />
        )}
      </View>
    </View>
  );
}

const FACE = 52;
const SEAT_LEAST = 92;
/** The most seats side by side before the names get too little room. */
const SEATS_ACROSS = 3;
const TILE_MOST = 52;
const TILE_GAP = 5;

const styles = StyleSheet.create({
  board: { justifyContent: 'space-between' },
  turn: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.ms },
  said: { alignItems: 'center', gap: spacing.xs },
  tiles: { gap: TILE_GAP },
  tileFace: { alignItems: 'center', justifyContent: 'center' },
  hollow: { borderRadius: radii.md, backgroundColor: HOLLOW },
  letter: { fontSize: typography.sizes.title, lineHeight: 34, fontWeight: typography.weights.bold, color: PIECE.cream.ink },
  small: { fontSize: typography.sizes.text, lineHeight: 22 },
  whose: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  starts: { fontSize: typography.sizes.text, textAlign: 'center' },
  // The chain runs off both sides of the screen, as something longer than it.
  chainRoom: { flexGrow: 0, marginHorizontal: -layout.gutter },
  chain: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.xs, paddingHorizontal: layout.gutter },
  card: { paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.ms, borderRadius: radii.pill, backgroundColor: PIECE.cream.face },
  word: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, color: PIECE.cream.ink },
  seats: { flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md },
  seat: { alignItems: 'center', minWidth: SEAT_LEAST },
  faceRoom: { width: FACE + 16, height: FACE + 16, alignItems: 'center', justifyContent: 'center' },
  seatName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  strikes: { flexDirection: 'row', gap: 2 },
  tag: { fontSize: typography.sizes.text, textAlign: 'center' },
  announce: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  compose: { gap: spacing.sm },
  input: { minHeight: 54, fontSize: typography.sizes.text, borderWidth: 1, borderRadius: radii.md, paddingHorizontal: 12 },
  hint: { fontSize: typography.sizes.text, textAlign: 'center' },
});
