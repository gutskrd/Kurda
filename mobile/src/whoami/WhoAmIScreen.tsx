import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLargeText } from '../a11y/useFontScale';
import { Text } from '../theme/Text';
import {
  WHO_AM_I_ANSWER_SECONDS,
  WHO_AM_I_ASK_SECONDS,
  WHO_AM_I_COUCH_MAX_PLAYERS,
  WHO_AM_I_COUCH_MIN_PLAYERS,
  WHO_AM_I_DECIDE_SECONDS,
  WHO_AM_I_TABLE_MAX_PLAYERS,
  WHO_AM_I_TABLE_MIN_PLAYERS,
  listText,
  meaningShown,
  whoAmIPoints,
  type GameDifficulty,
  type MultiMoveAnswer,
  type MultiView,
  type WhoAmICouchOffer,
  type WhoAmITableBoard,
  type WhoAmITableMove,
  type WhoAmITableOutcome,
} from '@kurda/shared';
import type { ApiError, ApiResult } from '../api/types';
import { describeError } from '../api/errors';
import { GuestWall, useAccountGate } from '../auth/AccountGate';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { feelVerdict } from '../feedback/verdict';
import { leftResults } from '../feedback/gameFinished';
import { GameFront } from '../games/GameFront';
import { useI18n } from '../i18n/I18nContext';
import { JoinCodeLine } from '../play/JoinByCode';
import { EmptyNote } from '../theme/EmptyState';
import { TileButton } from '../theme/Tile';
import { clockText, sideBySide } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { useCourseDialect } from '../learn/courseDialect';
import { GameGround } from '../games/GameGround';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { HeaderBackScope, useHeaderBack } from '../navigation/headerBack';
import { GameRoom, multiSeatName } from '../play/GameRoom';
import { InviteSheet } from '../play/InviteSheet';
import { childTableBase, useGameView } from '../play/useGameView';
import { ClayButton } from '../theme/glass';
import { QuietLink } from '../theme/QuietLink';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { SheetSlot } from '../theme/SheetSlot';
import { groupDialects, useMpAvailability } from '../games/mpAvailability';
import { DIFFICULTY_KEY } from '../games/partyChoices';
import { TurnBar, TurnSeconds } from '../games/GameClock';
import { BottomSheet } from '../theme/BottomSheet';
import { GamePage } from '../games/GamePage';
import { Cloth } from '../impostor/parts';
import { useAnswerReports, type AnswerReports } from './AnswerReport';
import { WhoAmICouch, useCouchOffer } from './WhoAmICouch';
import {
  AnswerButtons,
  Foreheads,
  GuessTiles,
  QuestionCard,
  QuestionDeck,
  ScoringNote,
  VerdictCard,
  WornCard,
  answerWord,
  kindOf,
  type TableSeat,
} from './WhoAmIStage';
import { dialectNameKey } from '../i18n/dialectName';
import { useReader } from '../games/reader';

type TableView = MultiView<WhoAmITableBoard | null>;
type Move = (body: unknown) => Promise<ApiResult<MultiMoveAnswer<WhoAmITableBoard | null, WhoAmITableOutcome>>>;

/** How long each of a turn's waits runs, for the share of it that is left. */
const WAIT_SECONDS: Record<WhoAmITableBoard['phase'], number> = { ask: WHO_AM_I_ASK_SECONDS, answer: WHO_AM_I_ANSWER_SECONDS, decide: WHO_AM_I_DECIDE_SECONDS };

/**
 * How each way the game can end reads, under who everyone was. A game called off with everyone gone reads as too few
 * left.
 */
const END_KEY: Record<NonNullable<WhoAmITableBoard['endedBy']>, TranslationKey> = {
  'all-done': 'games.whoAmI.end.allDone',
  time: 'games.whoAmI.end.time',
  'too-few': 'games.whoAmI.end.tooFew',
  abandoned: 'games.whoAmI.end.tooFew',
};

/**
 * Who Am I? on the phone: everyone wears a Kurdish word on their forehead that only the others can read, and finds out
 * who they are by asking yes/no questions. The friends answer yes, could be, no or not sure, judged by the card's own
 * answer. Never played alone.
 *
 * Without an id, the start: the night stage and the game's two ways, each offered only where approved content allows.
 * On this phone (WhoAmICouch.tsx) comes first with the gold button; with friends online, through the invite sheet, is
 * the quieter card under it. With an id, the room (play/GameRoom.tsx), for an account only. `way` is the way a Games
 * card asked for. The website's whoami/WhoAmI.tsx plays the same game.
 */
export function WhoAmIScreen({ id: initialId, way, onExit }: { id?: string; way?: 'phone' | 'friends'; onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const dialect = useCourseDialect();
  const [id, setId] = useState<string | null>(initialId ?? null);
  const [onPhone, setOnPhone] = useState(way === 'phone' && !initialId);
  // Kept above the start, so the sheet a card asked for opens once, not each time the start comes back.
  const [inviting, setInviting] = useState(way === 'friends' && !initialId);
  useEffect(() => {
    if (!initialId) return;
    setId(initialId);
    setInviting(false);
  }, [initialId]);
  useEffect(() => () => leftResults(), [id]);
  // Where the game can be played on one phone in the learner's Kurdish; a room has no use for the answer.
  const offer = useCouchOffer(dialect, !id);
  const { back, hold } = useHeaderBack(onExit);

  if (id) {
    return (
      <GuestWall reason="play" onBack={() => setId(null)}>
        <GameGround game="who-am-i">
          <ScreenHeader title={t('games.whoAmI.name')} onBack={back} />
          <HeaderBackScope value={hold}>
            <WhoAmITableRoom key={id} id={id} onNew={() => setId(null)} onOpen={setId} />
          </HeaderBackScope>
        </GameGround>
      </GuestWall>
    );
  }
  if (onPhone && offer && offer.difficulties.length > 0) {
    return (
      <GameGround game="who-am-i">
        {/* The game on one phone keeps its own header, whose way back asks before a game is lost. */}
        <WhoAmICouch offer={offer} onLeave={() => setOnPhone(false)} />
      </GameGround>
    );
  }
  return <Start offer={offer} inviting={inviting} onInviting={setInviting} onPhone={() => setOnPhone(true)} onExit={onExit} />;
}

// The start.

function Start({
  offer,
  inviting,
  onInviting,
  onPhone,
  onExit,
}: {
  offer: WhoAmICouchOffer | null | undefined;
  /** The invite sheet is open, or was asked for on the way in. */
  inviting: boolean;
  onInviting: (open: boolean) => void;
  onPhone: () => void;
  onExit: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const gate = useAccountGate();
  const dialect = useCourseDialect();
  // A guest is not told where the game is played online, and is offered an account at its door instead.
  const online = useMpAvailability('who-am-i', !gate.isGuest);
  const asking = offer === undefined || (!gate.isGuest && online === null);
  const phone = (offer?.difficulties.length ?? 0) > 0;
  // The same approved identities fill both ways, so what one phone is offered a guest's account would be too.
  const together = gate.isGuest ? phone : groupDialects(online).length > 0;
  const page = { game: 'who-am-i', title: t('games.whoAmI.name'), line: t('games.card.whoAmI'), onBack: onExit, testID: 'game-front' } as const;
  if (!asking && !phone && !together) {
    return (
      <GameFront {...page} foot={<ClayButton label={t('games.solo.backToGames')} tone="neutral" size="large" onPress={onExit} />}>
        <EmptyNote scene="hen">{t('games.whoAmI.notOffered', { dialect: t(dialectNameKey(dialect)) })}</EmptyNote>
      </GameFront>
    );
  }
  const askFriends = (): void => {
    if (gate.require('play')) onInviting(true);
  };
  return (
    <GameFront
      {...page}
      how={[
        t('games.whoAmI.intro'),
        t('games.whoAmI.onePhoneBlurb', { min: WHO_AM_I_COUCH_MIN_PLAYERS, max: WHO_AM_I_COUCH_MAX_PLAYERS }),
        t('games.whoAmI.onlineBlurb', { min: WHO_AM_I_TABLE_MIN_PLAYERS, max: WHO_AM_I_TABLE_MAX_PLAYERS }),
      ]}
      foot={
        <>
          {phone || asking ? <TileButton label={t('games.couch.open')} busy={asking} onPress={onPhone} /> : null}
          {phone || asking ? (
            together || asking ? (
              <ClayButton label={t('stories.lobby.invite')} icon="people" tone="neutral" size="large" disabled={asking} onPress={askFriends} />
            ) : null
          ) : (
            <TileButton label={t('stories.lobby.invite')} onPress={askFriends} />
          )}
        </>
      }
      sheets={
        <SheetSlot>
          {inviting && together && !gate.isGuest ? <InviteSheet target={{ kind: 'new', game: 'who-am-i' }} onClose={() => onInviting(false)} /> : null}
        </SheetSlot>
      }
    >
      <JoinCodeLine />
    </GameFront>
  );
}

// The room.

/** The earlier of the turn's present wait and the game's own end: when the server next settles something by itself. */
function nextDeadline(board: WhoAmITableBoard): string {
  return Date.parse(board.endsAt) < Date.parse(board.phaseEndsAt) ? board.endsAt : board.phaseEndsAt;
}

/** One table's room. With `child`, a child's profile sits at it on its own routes (Play with a code). */
export function WhoAmITableRoom({ id, onNew, onOpen, child = false }: { id: string; onNew: () => void; onOpen: (id: string) => void; child?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const room = useGameView<WhoAmITableBoard | null, WhoAmITableOutcome>('who-am-i', id, {
    base: child ? childTableBase(id) : undefined,
    deadlineOf: (v) => (v.board ? nextDeadline(v.board) : null),
  });
  const reports = useAnswerReports();
  return (
    <>
      <GameRoom
        game="who-am-i"
        id={id}
        room={room}
        onNew={onNew}
        onOpen={onOpen}
        child={child}
        newLabel={child ? t('child.codeGames.another') : t('games.newGame')}
        lobbyNote={(v) => {
          const s = v.settings as { difficulty?: GameDifficulty; minutes?: number };
          return (
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {sideBySide(
                [t(dialectNameKey(v.dialect)), s.difficulty && t(DIFFICULTY_KEY[s.difficulty]), !!s.minutes && t('games.whoAmI.minutesCount', { count: s.minutes })],
                locale,
              )}
            </Text>
          );
        }}
        playing={(v) => <TableBoard view={v} skew={room.skew} move={room.move} reports={reports} />}
        ending={(v) => <TableReveal view={v} />}
        scoreOf={(r) => t('games.whoAmI.points', { count: r.score })}
      />
      {reports.sheet}
    </>
  );
}

/** Why a move was not taken, in the reader's words: the turn has usually moved on under the thumb. */
function moveError(error: ApiError, t: ReturnType<typeof useI18n>['t']): string {
  if (error.code === 'NOT_YOUR_TURN') return t('games.party.notYourTurn');
  if (error.code === 'MOVE_REFUSED') return t('games.party.notNow');
  return describeError(error, t);
}

/**
 * The table inside the room: whose turn it is against the server's clock, the question on the table, the card's
 * verdict, the reader's own questions (suggested first), and everyone as a row of foreheads. While others play, the
 * reader chooses the question they ask next, which is asked by itself when their turn comes, and may guess at any time:
 * "I know who I am!" opens the guess tiles, and a turn that must be a guess opens them unasked. Every card is drawn from the board the server sent this reader, where their own is absent
 * until it is off their forehead.
 */
function TableBoard({ view, skew, move, reports }: { view: TableView; skew: number; move: Move; reports: AnswerReports }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, locale, digits } = useI18n();
  const reader = useReader();
  const big = useLargeText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The tile of a wrong guess just made, said once under the tiles until the next move.
  const [missed, setMissed] = useState<string | null>(null);
  // The reader has the tiles open, or put them away on the turn (`board.turns`) that opened them unasked.
  const [knows, setKnows] = useState(false);
  const [awayAt, setAwayAt] = useState<number | null>(null);
  // The question chosen ahead of the reader's turn.
  const [ahead, setAhead] = useState<string | null>(null);
  const [enoughAt, setEnoughAt] = useState<number | null>(null);
  const board = view.board;
  const me = view.me?.seat ?? null;
  const mine = board?.mine ?? null;
  const act = async (body: WhoAmITableMove): Promise<void> => {
    setBusy(true);
    setError(null);
    setMissed(null);
    const res = await move(body);
    setBusy(false);
    if (body.kind !== 'answer') setKnows(false);
    if (!res.ok) return setError(moveError(res.error, t));
    if (body.kind !== 'guess') return;
    const correct = res.data.outcome.correct === true;
    if (correct) {
      haptic('celebrate');
      playSound('correct');
      return;
    }
    feelVerdict(false);
    setMissed(body.tile);
  };
  const askAhead = useEffectEvent((question: string) => {
    setAhead(null);
    if (!mine?.asked.some((a) => a.question === question)) void act({ kind: 'ask', question });
  });
  // Not from under a reader who is just picking who they are.
  const toAsk = board?.phase === 'ask' && board.turn === me && !knows ? ahead : null;
  useEffect(() => {
    if (toAsk) askAhead(toAsk);
  }, [toAsk]);
  if (!board || board.turn === null) return null;
  const turn = board.turn;
  const { phase, pending, told, dialect } = board;
  // A beginner sees what each question means without asking.
  const beginner = board.difficulty === 'beginner';
  const photo = (seat: number): string | null => view.players.find((p) => p.seat === seat)?.avatarUrl ?? null;
  const name = (seat: number): string => {
    const p = view.players.find((x) => x.seat === seat);
    return p ? multiSeatName(p, t) : t('stories.player', { seat });
  };
  const asker = name(turn);
  const myTurn = turn === me;
  const guessing = !!mine && !mine.solved && !mine.out;
  // The reader's own turn, at a moment something of theirs can be pressed.
  const acting = myTurn && guessing && phase !== 'answer';
  const moment = `${board.turns}:${phase}`;
  // Their own question is being answered, which may be the answer they need.
  const mayGuess = guessing && (acting || !myTurn);
  // A turn that must be a guess has nothing else on it, so the tiles open unasked.
  const choosing = mayGuess && (knows || (acting && mine.mustGuess && awayAt !== board.turns));
  const toAnswer = phase === 'answer' && pending !== null && me !== null && pending.waiting.includes(me);
  const answered = phase === 'answer' && pending !== null && me !== null && pending.answered.includes(me);
  const wait = { startedAt: new Date(Date.parse(board.phaseEndsAt) - WAIT_SECONDS[phase] * 1000).toISOString(), endsAt: board.phaseEndsAt, skew };

  const waitingFor =
    phase === 'answer'
      ? myTurn
        ? t('games.whoAmI.wait.answer.asker')
        : toAnswer
          ? t('games.whoAmI.wait.answer.you', { name: asker })
          : answered
            ? t('games.whoAmI.wait.answer.done')
            : t('games.whoAmI.wait.answer.them', { name: asker })
      : !myTurn
        ? t('games.whoAmI.wait.ask.them', { name: asker })
        : // An open turn needs no line: the buttons say what may be done.
          mine?.mustGuess
          ? t('games.whoAmI.wait.mustGuess')
          : null;

  const seats: TableSeat[] = board.seats.map((s) => ({
    seat: s.seat,
    name: name(s.seat),
    photo: photo(s.seat),
    mine: s.seat === me,
    // The reader's own seat has no card on the board until it is off their forehead: the hidden mark is drawn for it.
    card: s.card,
    kind: s.seat === me && !s.card ? kindOf(mine?.category ?? null, t) : null,
    points: s.points,
    asked: s.asked,
    solved: s.solved,
    out: s.out,
    left: s.left,
    onTurn: s.seat === turn,
    answer: phase === 'answer' && pending ? (pending.answered.includes(s.seat) ? 'answered' : pending.waiting.includes(s.seat) ? 'waiting' : null) : null,
  }));
  // The card the question is about, for those answering it; never the reader's own.
  const askerCard = pending && pending.seat !== me ? (board.seats.find((s) => s.seat === pending.seat)?.card ?? null) : null;
  // The question to answer comes before the table, and on your own turn a full table stands below the questions.
  const aside = (acting && seats.length > 3) || (toAnswer && !myTurn);
  const table = <Foreheads dialect={dialect} seats={seats} label={t('games.whoAmI.table')} />;
  const askerCardSpoken = askerCard
    ? `${t('games.couch.cardOf', { name: asker })}: ${askerCard.word}, ${meaningShown(askerCard.meanings, reader) ?? askerCard.meanings.en}`
    : '';
  const crossed = mine?.guesses.filter((g) => !g.correct).map((g) => g.tile) ?? [];
  const missedWord = missed ? (mine?.tiles.find((x) => x.id === missed)?.word ?? null) : null;

  const wrong = missedWord ? (
    <Text accessibilityLiveRegion="polite" style={[styles.line, { color: colors.danger }]}>
      {t('games.whoAmI.wrongGuess', { word: missedWord })}
    </Text>
  ) : null;
  const deck =
    mine && guessing ? (
      <QuestionDeck
        dialect={dialect}
        title={t(acting ? 'games.whoAmI.questions' : 'games.whoAmI.yourQuestions')}
        // The one being answered is on the page already, and asked.
        questions={mine.questions.filter((q) => !myTurn || q.id !== pending?.question.id)}
        asked={mine.asked}
        suggested={mine.suggested}
        meanings={beginner}
        busy={busy}
        ahead={acting ? undefined : ahead}
        onAsk={acting ? (question) => void act({ kind: 'ask', question }) : (question) => setAhead((q) => (q === question ? null : question))}
      />
    ) : null;
  const tiles = (
    <BottomSheet visible={choosing} title={t('games.whoAmI.oneOfThese')} onClose={() => (setKnows(false), setAwayAt(board.turns))} testID="who-am-i-tiles">
      {mine ? (
        <Text style={[styles.line, { color: colors.textSecondary }]}>
          {sideBySide(
            [
              t('games.whoAmI.worth', { count: whoAmIPoints(mine.asked.length, crossed.length, true) }),
              t('games.whoAmI.guessesLeft', { count: mine.guessesLeft }),
            ],
            locale,
          )}
        </Text>
      ) : null}
      {mine ? <GuessTiles key={crossed.length} dialect={dialect} tiles={mine.tiles} crossed={crossed} busy={busy} onGuess={(tile) => void act({ kind: 'guess', tile })} /> : null}
    </BottomSheet>
  );
  // Only someone who could read the asker's card may report its answer, so the asker is asked only once their card is
  // off their forehead.
  const readsCard = !!told && me !== null && (told.seat !== me || mine?.identity != null);
  // What the card said to the last question, and how each friend's answer went by it. A reader with a question of their
  // own to ask has it quietly below their questions, unless it answers one of theirs.
  const quiet = acting && told?.seat !== me;
  const verdict =
    told && phase !== 'answer' ? (
      <VerdictCard
        dialect={dialect}
        heading={told.seat === me ? t('games.whoAmI.yourQuestion') : t('games.whoAmI.asks', { name: name(told.seat) })}
        question={told.question}
        verdict={told.verdict}
        answers={told.answers.map((a) => ({ seat: a.seat, name: name(a.seat), says: a.says, mark: a.mark }))}
        quiet={quiet}
        plain={beginner}
        report={readsCard ? { about: { game: view.id, seat: told.seat, question: told.question.id }, reports } : null}
      />
    ) : null;
  const answers =
    toAnswer && !myTurn ? (
      <AnswerButtons
        dialect={dialect}
        answers={board.answers}
        disabled={busy}
        onAnswer={(says) => {
          haptic('select');
          void act({ kind: 'answer', says });
        }}
      />
    ) : null;
  const enough = (): void => {
    setEnoughAt(board.turns);
    void act({ kind: 'enough' });
  };
  const hand = answers ? (
    answers
  ) : mayGuess ? (
    <>
      {/* With every question asked the turn is a guess, and the banner says so. */}
      {acting && !mine.mustGuess ? <QuietLink label={t('games.whoAmI.skip')} disabled={busy} onPress={() => void act({ kind: 'pass' })} testID="who-am-i-skip" /> : null}
      <TileButton label={t('games.whoAmI.iKnow')} disabled={busy} onPress={() => setKnows(true)} testID="who-am-i-know" />
    </>
  ) : myTurn && phase === 'answer' ? (
    <ClayButton label={t('stories.question.revealNow')} size="large" busy={enoughAt === board.turns} onPress={enough} testID="who-am-i-enough" />
  ) : null;

  return (
    // Only what the reader has to do brings the page back to its top; the others' moves leave them where they read.
    <GamePage foot={hand} turn={acting || toAnswer ? moment : ''}>
      <Cloth style={styles.banner}>
        <View accessibilityLiveRegion="polite" style={styles.bannerText}>
          <Text accessibilityRole="header" style={[styles.bannerTitle, { color: myTurn ? colors.accentText : colors.textPrimary }]}>
            {myTurn ? t('games.whoAmI.turn.yours') : waitingFor}
          </Text>
          {myTurn && waitingFor ? <Text style={[styles.bannerLine, { color: colors.textSecondary }]}>{waitingFor}</Text> : null}
        </View>
        <TurnBar key={moment} {...wait} urgent={acting || toAnswer} label={(count) => t('games.whoAmI.timeLeft', { count })} />
        {/* The game's own clock, the longest it may run: said in its last minute, so its end is no surprise. */}
        <TurnSeconds startedAt={board.endsAt} endsAt={board.endsAt} skew={skew}>
          {(left) => (
            <>{left > 60 ? null : <Text style={[styles.gameLeft, { color: colors.textSecondary }]}>{t('games.whoAmI.gameLeft', { time: digits(clockText(left * 1000)) })}</Text>}</>
          )}
        </TurnSeconds>
        {aside ? null : table}
      </Cloth>
      {error ? (
        <Text accessibilityRole="alert" style={[styles.line, { color: colors.danger }]}>
          {error}
        </Text>
      ) : null}

      {phase === 'answer' && pending ? (
        myTurn ? (
          <View style={[styles.panel, { backgroundColor: colors.glassFill }]}>
            <Text style={[styles.panelHeading, { color: colors.textSecondary }]}>{t('games.whoAmI.yourQuestion')}</Text>
            <QuestionCard key={pending.question.id} dialect={dialect} question={pending.question} ink={colors.textPrimary} soft={colors.textSecondary} plain={beginner} />
            <Text accessibilityLiveRegion="polite" style={[styles.line, { color: colors.textPrimary }]}>
              {pending.answered.length > 0 ? t('games.whoAmI.answeredSoFar', { names: listText(pending.answered.map(name), locale) }) : t('games.whoAmI.nobodyYet')}
            </Text>
          </View>
        ) : (
          <View style={[styles.panel, { backgroundColor: colors.glassFill }]}>
            {/* The banner says who asks: in large letters the question itself takes this line's room. */}
            {big ? null : <Text style={[styles.panelHeading, { color: colors.textSecondary }]}>{t('games.whoAmI.asks', { name: asker })}</Text>}
            <QuestionCard key={pending.question.id} dialect={dialect} question={pending.question} ink={colors.textPrimary} soft={colors.textSecondary} plain={beginner} />
            {askerCard ? (
              <View accessible accessibilityLabel={askerCardSpoken}>
                <WornCard dialect={dialect} card={askerCard} name={asker} photo={photo(pending.seat)} face={84} large={!big} />
              </View>
            ) : null}
            {answered ? (
              <Text accessibilityLiveRegion="polite" style={[styles.line, { color: colors.textPrimary }]}>
                {pending.says === null ? t('games.whoAmI.wait.answer.done') : t('games.whoAmI.youSaid', { answer: answerWord(dialect, pending.says, t) })}
              </Text>
            ) : null}
          </View>
        )
      ) : null}
      {quiet ? null : verdict}

      {acting ? (
        <>
          {wrong}
          {deck}
        </>
      ) : null}

      {aside ? <Cloth style={styles.banner}>{table}</Cloth> : null}

      {/* The reader's own card, only once the server has sent it: they have it, or are out of guesses. */}
      {mine?.identity ? (
        <View style={styles.mine}>
          <WornCard dialect={dialect} card={mine.identity} name={name(me ?? 0)} photo={photo(me ?? 0)} face={96} large />
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.title, { color: colors.textPrimary }]}>
            {mine.solved ? t('games.whoAmI.youAre', { word: mine.identity.word }) : t('games.whoAmI.youWere', { word: mine.identity.word })}
          </Text>
          <Text style={[styles.line, { color: colors.textPrimary }]}>{t('games.whoAmI.score', { count: mine.points })}</Text>
          <Text style={[styles.blurb, { color: colors.textSecondary }]}>{t('games.whoAmI.keepAnswering')}</Text>
        </View>
      ) : null}
      {guessing && !acting ? (
        <>
          {wrong}
          {deck}
        </>
      ) : null}
      {quiet ? verdict : null}
      <ScoringNote answers={board.answers} />
      {tiles}
    </GamePage>
  );
}

/** The game is over: who everyone was, each card on its forehead, and why it ended. The room adds the places and Play again. */
function TableReveal({ view }: { view: TableView }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const board = view.board;
  if (!board?.reveal) return null;
  const reveal = board.reveal;
  const seats: TableSeat[] = board.seats.map((s) => {
    const p = view.players.find((x) => x.seat === s.seat);
    return {
      seat: s.seat,
      name: p ? multiSeatName(p, t) : t('stories.player', { seat: s.seat }),
      photo: p?.avatarUrl ?? null,
      mine: s.seat === view.me?.seat,
      card: reveal.find((r) => r.seat === s.seat) ?? s.card,
      kind: null,
      points: s.points,
      asked: s.asked,
      solved: s.solved,
      out: s.out,
      left: s.left,
      onTurn: false,
      answer: null,
    };
  });
  return (
    <View style={styles.reveal}>
      <Cloth style={styles.banner}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
          {t('games.whoAmI.reveal')}
        </Text>
        <Foreheads dialect={board.dialect} seats={seats} label={t('games.whoAmI.table')} />
      </Cloth>
      {board.endedBy ? <Text style={[styles.blurb, { color: colors.textSecondary }]}>{t(END_KEY[board.endedBy])}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  blurb: { fontSize: typography.sizes.text, textAlign: 'center', lineHeight: 23 },
  note: { fontSize: typography.sizes.text, textAlign: 'center' },
  banner: { gap: spacing.sm, paddingVertical: spacing.md, paddingHorizontal: spacing.md },
  bannerText: { gap: 2 },
  bannerTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  bannerLine: { fontSize: typography.sizes.text, lineHeight: 21, textAlign: 'center' },
  gameLeft: { fontSize: typography.sizes.text, textAlign: 'center', fontVariant: ['tabular-nums'] },
  panel: { alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radii.xl },
  panelHeading: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  line: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  mine: { alignItems: 'center', gap: spacing.xs },
  reveal: { alignSelf: 'stretch', gap: spacing.sm },
});
