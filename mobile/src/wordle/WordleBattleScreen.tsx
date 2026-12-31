import { battleEnd, type BattleEnd, type GameEmblem } from '@kurda/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { feelVerdict } from '../feedback/verdict';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { Segmented } from '../theme/glass';
import { radii, spacing, typography } from '../theme/tokens';
import { useShake } from '../theme/animate';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useGameBack } from '../navigation/hardwareBack';
import { HeaderBackScope, useHeaderBack } from '../navigation/headerBack';
import { CHILD_POLL_MS, useLobbyRefresh } from '../play/lobby';
import { askLeaveGame, useLeaveLobbyOnBack } from '../play/backOut';
import { useRoundUnderWay } from '../play/roundUnderWay';
import { OpenRoom } from '../play/OpenRoom';
import { useFaces } from '../play/Rivals';
import { RoomFailed, RoomGone, RoomLobby, RoomOver } from '../play/RoomPages';
import { CountdownBar } from '../games/GameClock';
import { GameGround } from '../games/GameGround';
import { GamePage, PAGE_EDGES } from '../games/GamePage';
import { Verdict } from '../play/Verdict';
import { useEndedHere } from '../play/useEndedHere';
import { backspace, buildBoard, DEL, DIFFICULTIES, DIFFICULTY_KEY, ENTER, typeLetter } from './board';
import { WordleBoard, cellSizeFor } from './WordleBoard';
import { WordleKeyboard } from './WordleKeyboard';
import { StuckLine } from './StuckLine';
import { WordAnswer, WordMeaningLine } from './WordAnswer';
import { leftResults, reportGameFinished } from '../feedback/gameFinished';
import {
  BATTLE_BASE,
  createBattle,
  getBattle,
  getResults,
  guessInBattle,
  joinBattle,
  leaveBattle,
  removeFromBattle,
  showBattleWord,
  startBattle,
  type BattleResults,
  type BattleState,
  type Difficulty,
} from './battleApi';
import { Loading } from '../theme/Loading';
import { useDailyRound } from '../games/dailyRound';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';


/**
 * Peyvok Battle: race a friend to the same word. Built on the poll-safe REST endpoints, so a realtime gateway can
 * be layered on later without changing this screen.
 *
 * Without `id` the screen creates a room or joins one by code; with one it is that room, so a code, an invite or
 * an old invite link opens straight into a match. Backing out of the lobby leaves it after asking (play/backOut),
 * the host can remove a player by seat, and Android's back mid-race asks before leaving the board.
 */
export function WordleBattleScreen({ id: initialId, onExit }: { id?: string; onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const [id, setId] = useState<string | null>(initialId ?? null);
  /*
   * Another battle opened while this screen is up (an invite's Join, a game card, "Invite someone else") arrives
   * as new params on this screen, so the room follows them.
   */
  useEffect(() => {
    if (initialId) setId(initialId);
  }, [initialId]);
  // A game's results are left when another game opens here or the screen closes, and their rating box goes with
  // them (feedback/gameFinished).
  useEffect(() => () => leftResults(), [id]);

  if (!id) return <CreateBattle onEnter={setId} onExit={onExit} />;
  return (
    <Shell game="peyvok" title={t('games.battle.name')} onExit={onExit}>
      <BattleRoom key={id} id={id} onLeave={() => setId(null)} onOpen={setId} onExit={onExit} />
    </Shell>
  );
}

/** Pick a difficulty and friends to ask, and open a room. Games are played for fun, so every battle is friendly. */
function CreateBattle({ onEnter, onExit }: { onEnter: (id: string) => void; onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const round = useDailyRound('peyvok');
  return (
    <OpenRoom
      kind="wordle-battle"
      emblem="peyvok"
      title={t('games.battle.name')}
      line={t('games.battle.intro')}
      label={t('games.battle.create')}
      round={round}
      open={() => createBattle(client, difficulty)}
      emptyCode="EMPTY_POOL"
      onEnter={onEnter}
      onExit={onExit}
    >
      <Segmented<Difficulty> options={DIFFICULTIES} value={difficulty} onChange={setDifficulty} labelOf={(d) => t(DIFFICULTY_KEY[d])} groupLabel={t('games.difficulty')} />
    </OpenRoom>
  );
}

/** One room: lobby, play, scoreboard. Polls until the match is over. */
export function BattleRoom({
  id,
  onLeave,
  onOpen,
  onExit,
  child = false,
}: {
  id: string;
  /** To a new battle, in this screen. */
  onLeave: () => void;
  onOpen: (id: string) => void;
  /** The screen's own back. */
  onExit: () => void;
  /** A child's profile plays on its own routes, with no code to share, names, reports, rematch or invites. */
  child?: boolean;
}): React.JSX.Element {
  const { client, user } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();

  const [battle, setBattle] = useState<BattleState | null>(null);
  const faceOf = useFaces(battle?.players);
  const [results, setResults] = useState<BattleResults | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const loadedOnce = useRef(false);
  // The server has no battle here for this viewer: never one, not theirs, or the host removed them.
  const [gone, setGone] = useState(false);
  const base = child ? BATTLE_BASE.child : BATTLE_BASE.everyone;
  const endedHere = useEndedHere(id, battle?.status === 'active', battle?.status === 'finished');

  const load = useCallback(async () => {
    const res = await getBattle(client, id, base);
    if (res.ok) {
      setBattle(res.data);
      loadedOnce.current = true;
    } else if (res.error.status === 404) {
      setGone(true);
    } else if (!loadedOnce.current) {
      // A later poll failing is a blip; the first one failing is the whole screen.
      setError(res.error.code === 'GAME_STARTED' ? t('stories.join.started') : describeError(res.error, t));
    }
  }, [client, id, t, base]);

  /*
   * Changes (a join, the start, an opponent's guess, the end) are pushed as `play_changed` and the screen
   * refetches then, with a slow poll underneath in case one is missed.
   */
  useEffect(() => {
    void load();
  }, [load]);
  useLobbyRefresh('wordle-battle', id, () => void load(), !gone && battle?.status !== 'finished' && battle?.status !== 'cancelled', child ? CHILD_POLL_MS : undefined);

  // Results are fetched once the battle is over and nothing polls; a failed fetch is shown with a retry, not an
  // endless spinner.
  const [resultsFailed, setResultsFailed] = useState(false);
  const [resultsAsk, setResultsAsk] = useState(0);
  useEffect(() => {
    if (battle?.status !== 'finished' || results) return;
    setResultsFailed(false);
    void getResults(client, id, base).then((r) => {
      if (r.ok) setResults(r.data);
      else setResultsFailed(true);
    });
  }, [battle?.status, results, client, id, resultsAsk, base]);

  /*
   * A battle played to its end here counts as a finished game for the rating box once its results are in, as a
   * rhyme match does; one opened already finished does not.
   */
  const played = useRef(false);
  useEffect(() => {
    if (battle?.status === 'active' && battle.me) played.current = true;
  }, [battle?.status, battle?.me]);
  useEffect(() => {
    if (!results || !played.current) return;
    played.current = false;
    const mine = results.ranking.find((r) => r.isMe ?? r.userId === user?.id);
    if (mine) reportGameFinished({ moment: battleEnd(mine, results.ranking.map((r) => r.rank)) === 'won' ? 'won' : 'other' });
  }, [results, user?.id]);

  // The battle's clock, set afresh from each view the server sends and counted on this phone's wall clock between them.
  const endsAt = useMemo(() => {
    const left = battle?.status === 'active' ? battle.remainingMs : null;
    return typeof left === 'number' ? Date.now() + left : null;
  }, [battle]);
  // At zero the server ends the battle on its next read, so it is asked once rather than left to the slow poll.
  const [timeUp, setTimeUp] = useState(false);
  useEffect(() => {
    if (!timeUp) return;
    const timer = setTimeout(() => {
      setTimeUp(false);
      void load();
    }, 1500);
    return () => clearTimeout(timer);
  }, [timeUp, load]);

  const me = battle?.me ?? null;
  const active = battle?.status === 'active' && me != null && me.status === 'playing' && !me.solved;
  // An invite waits while a battle is on (the banner would sit over the board).
  useRoundUnderWay(battle?.status === 'active');
  const isHost = battle ? (battle.isHost ?? battle.createdBy === user?.id) : false;
  // Backing out of the lobby leaves it after asking; mid-race Android's back asks and the iOS swipe is off.
  useLeaveLobbyOnBack(!gone && battle?.status === 'lobby' && me != null, isHost, () => leaveBattle(client, id, base));
  useGameBack(active ? () => askLeaveGame(t, onExit) : null);

  // A refused guess shakes the board, as in the game played alone.
  const shake = useShake();
  const [room, setRoom] = useState(0);

  const submit = useCallback(async () => {
    if (!battle || !me || !active || busy) return;
    if (draft.length !== battle.targetLength) {
      haptic('wrong');
      shake.run();
      setNotice(t('games.wordle.enterLetters', { count: battle.targetLength }));
      return;
    }
    setBusy(true);
    setNotice(null);
    const res = await guessInBattle(client, id, draft.join(''), base);
    setBusy(false);
    if (res.ok) {
      setBattle(res.data);
      setDraft([]);
      // This guess finished your board (solved or out of tries), so it is felt now; the battle ends when every board has.
      const after = res.data.me;
      if (after && (after.solved || after.status !== 'playing')) feelVerdict(after.solved);
    } else {
      // A rejected guess costs no attempt — the draft stays put, with a reason.
      haptic('wrong');
      shake.run();
      setNotice(guessMessage(res.error, t));
    }
  }, [client, id, battle, me, active, busy, draft, t, base, shake]);

  const press = useCallback(
    (key: string) => {
      if (!active || !battle) return;
      setNotice(null);
      if (key === ENTER) return void submit();
      if (key === DEL) return setDraft((d) => backspace(d));
      setDraft((d) => typeLetter(d, key, battle.targetLength));
    },
    [active, battle, submit],
  );

  const act = async (work: () => Promise<{ ok: true; data: BattleState } | { ok: false; error: ApiError }>) => {
    setBusy(true);
    setNotice(null);
    const res = await work();
    setBusy(false);
    if (res.ok) setBattle(res.data);
    else setNotice(describeError(res.error, t));
  };

  const newLabel = child ? t('child.codeGames.another') : t('games.battle.new');
  if (gone || battle?.status === 'cancelled') return <RoomGone gone={gone} newLabel={newLabel} onNew={onLeave} />;
  if (error && !battle) return <RoomFailed message={error} onRetry={() => void load()} />;
  if (!battle) return <Loading style={styles.loading} />;

  if (battle.status === 'lobby') {
    return (
      <RoomLobby
        game="wordle-battle"
        id={id}
        code={battle.code}
        inside={battle.me != null}
        isHost={isHost}
        count={(battle.me ? 1 : 0) + battle.opponents.length}
        maxPlayers={battle.maxPlayers}
        players={battle.players ?? []}
        child={child}
        notice={notice}
        busy={busy}
        joinLabel={t('games.battle.join')}
        startLabel={t('games.battle.start')}
        onJoin={() => void act(() => joinBattle(client, id))}
        onStart={() => void act(() => startBattle(client, id))}
        onRemove={(seat) => void act(() => removeFromBattle(client, id, seat))}
        // The screen's back asks and then leaves (play/backOut).
        onLeave={child ? () => void leaveBattle(client, id, base).finally(onLeave) : onExit}
      />
    );
  }

  if (battle.status === 'finished') {
    const mine = results?.ranking.find((r) => r.userId === user?.id);
    const end = battleEnd(mine, (results?.ranking ?? []).map((r) => r.rank));
    return (
      <RoomOver
        game="wordle-battle"
        id={id}
        isHost={isHost}
        child={child}
        headline={
          <Verdict won={end === 'won'} live={endedHere && results !== null}>
            {t(END_WORDS[end])}
          </Verdict>
        }
        places={
          results?.ranking.map((r) => {
            const isMe = r.isMe ?? r.userId === user?.id;
            const line = r.solved ? t('games.battle.solvedIn', { count: r.guessCount }) : t('games.battle.lettersProgress', { done: r.progress, total: results.target.length });
            return { userId: r.userId, rank: r.rank, shown: isMe ? t('games.you') : (r.name ?? t('games.opponent')), name: r.name ?? null, photo: faceOf(r.userId, isMe), isMe, seat: r.seat, line, xp: r.xpAwarded };
          }) ?? null
        }
        failed={resultsFailed}
        onRetry={() => setResultsAsk((n) => n + 1)}
        other={results?.ranking.find((r) => !(r.isMe ?? r.userId === user?.id))?.name ?? t('games.opponent')}
        newLabel={newLabel}
        onNew={onLeave}
        onOpen={onOpen}
      >
        {results ? (
          // The word everyone raced for, and what it means: the one thing a battle teaches.
          <View style={styles.told}>
            <Text style={[styles.blurb, { color: colors.textSecondary }]}>
              {t('games.wordle.theWordWas')} {results.target}
            </Text>
            <WordMeaningLine word={results.target} meanings={results.meanings} />
          </View>
        ) : null}
      </RoomOver>
    );
  }

  const rows = me ? buildBoard(me.guesses, battle.targetLength, draft, { finished: !active, maxAttempts: me.guesses.length + me.remainingAttempts }) : [];
  // Done with the word, a player reads it and sees how far the others are; the rows nobody needed go.
  const shown = active ? rows : rows.filter((row) => row.state === 'done');
  const others = (endsAt !== null ? CLOCK : 0) + battle.opponents.length * (FACE + spacing.md);
  return (
    <GamePage
      onRoom={setRoom}
      foot={
        me ? (
          active ? (
            <>
              <StuckLine note={notice} onShow={() => void act(() => showBattleWord(client, id, base))} busy={busy} />
              <WordleKeyboard keyboard={me.keyboard} onKey={press} checking={busy} style={styles.keyboard} />
            </>
          ) : (
            <Text style={[styles.blurb, { color: colors.textSecondary }]}>
              {me.solved ? t('games.battle.youSolvedWaiting') : t(me.remainingAttempts > 0 ? 'games.battle.waiting' : 'games.battle.noTriesWaiting')}
            </Text>
          )
        ) : null
      }
    >
      {endsAt !== null ? <CountdownBar endsAt={endsAt} total={BATTLE_MS} onOver={() => setTimeUp(true)} testID="battle-clock" /> : null}
      {battle.opponents.map((o, i) => (
        <View key={o.userId} style={[styles.opponent, { flexDirection: dir.row }]}>
          <Avatar name={o.name ?? String(i + 1)} size={FACE} photoUrl={faceOf(o.userId, false)} />
          <View style={styles.opponentHow}>
            <View style={[styles.opponentLine, { flexDirection: dir.row }]}>
              {/* One line: a long name is cut short rather than broken in the middle of a word. */}
              <Text style={[styles.opponentName, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                {o.name ?? (battle.opponents.length > 1 ? t('games.battle.opponentNumbered', { n: i + 1 }) : t('games.opponent'))}
              </Text>
              <Text style={[styles.opponentState, { color: o.solved ? colors.success : colors.textSecondary }]}>
                {o.solved ? t('games.battle.opponentSolved') : o.finished ? t('games.battle.opponentDone') : t('games.battle.opponentGuesses', { count: o.guessCount })}
              </Text>
            </View>
            <View accessibilityLabel={t('games.battle.opponentProgress')} style={[styles.track, { backgroundColor: colors.meterTrack }]}>
              <View
                style={[styles.trackFill, { backgroundColor: o.solved ? colors.success : colors.primary, width: `${Math.round((o.progress / battle.targetLength) * 100)}%` }, dir.rtl && styles.trackFillEnd]}
              />
            </View>
          </View>
        </View>
      ))}
      {me ? (
        <View style={styles.board}>
          {shown.length > 0 ? (
            <WordleBoard board={shown} cellSize={cellSizeFor(battle.targetLength, ...(active ? [rows.length, room - PAGE_EDGES - others] : []))} shake={shake.translateX} />
          ) : null}
          {!active && battle.target ? <WordAnswer word={battle.target} meanings={battle.meanings} /> : null}
        </View>
      ) : null}
    </GamePage>
  );
}

/** How long the server lets a battle run (api/src/games), which the full bar stands for. */
const BATTLE_MS = 10 * 60_000;

/** An opponent's face beside how far along they are. */
const FACE = 40;

/** What the battle's clock takes over the board. */
const CLOCK = 40;

/**
 * Why a guess was refused: the two deliberate server rejections get the catalogue's wording; anything else is
 * infrastructure, which `describeError` covers.
 */
/** How the battle ended for whoever holds this phone. */
const END_WORDS: Record<BattleEnd, TranslationKey> = {
  won: 'games.youWon',
  draw: 'games.draw',
  closest: 'games.battle.closest',
  solved: 'games.battle.solvedIt',
  over: 'games.battle.over',
};

function guessMessage(error: ApiError, t: (key: TranslationKey) => string): string {
  if (error.code === 'WRONG_LENGTH') return t('games.wordle.wrongLength');
  if (error.code === 'NOT_A_WORD') return t('games.wordle.notAWord');
  return describeError(error, t);
}

/** A match screen's frame: the game's own ground and the header, whose back the game may hold. Rhyme Match uses it too. */
export function Shell({ game, title, onExit, children }: { game: GameEmblem; title: string; onExit: () => void; children: React.ReactNode }): React.JSX.Element {
  const { back, hold } = useHeaderBack(onExit);
  return (
    <GameGround game={game}>
      <ScreenHeader title={title} onBack={back} />
      <HeaderBackScope value={hold}>{children}</HeaderBackScope>
    </GameGround>
  );
}

const styles = StyleSheet.create({
  blurb: { fontSize: typography.sizes.text, textAlign: 'center', lineHeight: 21 },
  loading: { marginTop: spacing.xxl },
  told: { gap: spacing.xs, alignItems: 'center' },
  board: { flexGrow: 1, justifyContent: 'center' },
  // The keys reach nearer the edges than the rest of the page, so each is as wide as it can be.
  keyboard: { marginHorizontal: -spacing.sm, width: 'auto' },
  opponent: { alignItems: 'center', gap: spacing.sm },
  opponentHow: { flex: 1, minWidth: 0, gap: spacing.xs },
  opponentLine: { alignItems: 'baseline', gap: spacing.sm },
  opponentName: { flex: 1, minWidth: 0, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  track: { height: 6, borderRadius: radii.pill, overflow: 'hidden' },
  trackFill: { height: 6, borderRadius: radii.pill },
  trackFillEnd: { alignSelf: 'flex-end' },
  opponentState: { flexShrink: 0, fontSize: typography.sizes.text },
});
