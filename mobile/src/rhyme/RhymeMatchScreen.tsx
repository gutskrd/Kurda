import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from '../theme/Text';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { feelVerdict } from '../feedback/verdict';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { leftResults, reportGameFinished } from '../feedback/gameFinished';
import { Segmented } from '../theme/glass';
import { spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { gameEnd, type GameEnd } from '@kurda/shared';
import { useGameBack } from '../navigation/hardwareBack';
import { CHILD_POLL_MS, useLobbyRefresh } from '../play/lobby';
import { askLeaveGame, useLeaveLobbyOnBack } from '../play/backOut';
import { useRoundUnderWay } from '../play/roundUnderWay';
import { OpenRoom } from '../play/OpenRoom';
import { Verdict } from '../play/Verdict';
import { useEndedHere } from '../play/useEndedHere';
import {
  createMatch,
  getMatch,
  MATCH_BASE,
  getMatchResults,
  joinMatch,
  leaveMatch,
  removeFromMatch,
  startMatch,
  submitRhyme,
  type Dialect,
  type MatchResults,
  type MatchState,
  type RhymeReject,
} from './matchApi';
import { Loading } from '../theme/Loading';
import { useDailyRound } from '../games/dailyRound';
import { useCourseDialect } from '../learn/courseDialect';
import { MissedRhymes } from '../wordle/WordAnswer';
import { foundRhymes, useRhymeTyping, type FoundRhyme } from './rhymeParts';
import { RhymeHand, RhymePlay } from './RhymeRound';
import { RhymeStage } from './RhymeStage';
import { CountdownBar } from '../games/GameClock';
import { Rivals, useFaces } from '../play/Rivals';
import { RoomFailed, RoomGone, RoomLobby, RoomOver } from '../play/RoomPages';
import { Shell } from '../wordle/WordleBattleScreen';
import { isRhymeOffered, offeredRhymeDialects, openingRhymeDialect, useRhymeOffered } from './availability';
import { dialectNameKey } from '../i18n/dialectName';

const REJECT_KEY: Record<RhymeReject, TranslationKey> = {
  'not-a-word': 'games.rhyme.reject.notAWord',
  'is-prompt': 'games.rhyme.reject.isPromptShort',
  'already-used': 'games.rhyme.reject.alreadyUsed',
  'no-rhyme': 'games.rhyme.reject.noRhyme',
  profane: 'games.rhyme.reject.profane',
  // An ending doing all the rhyming (malan for baran) has no sentence of its own yet; the general one is fair.
  inflected: 'games.rhyme.reject.other',
  'window-closed': 'games.rhymeMatch.timeUpMatch',
};

/** How long after the last second the round's end is asked for: enough for the server's clock to have passed it too. */
const CLOSE_MS = 600;

/** How the match ended for whoever holds this phone. */
const endFor = (mine: MatchResults['ranking'][number] | undefined, results: MatchResults | null): GameEnd =>
  gameEnd(mine?.rank, (results?.ranking ?? []).map((r) => r.rank), (mine?.accepted ?? 0) > 0);
const END_WORDS: Record<GameEnd, TranslationKey> = { won: 'games.youWon', draw: 'games.draw', over: 'games.rhymeMatch.over' };

/**
 * Rhyme Match: out-rhyme a friend against the clock. Built like Peyvok Battle on the poll-safe REST endpoints, so
 * a realtime scoreboard can be layered on later without changing this screen.
 *
 * Without `id` the screen creates a room or joins one by code; with one it is that room, so a code, an invite or
 * an old invite link opens straight into a match. Backing out of the lobby leaves it after asking (play/backOut),
 * the host can remove a player by seat, and Android's back during a round asks before leaving.
 *
 * Matches are made in the learner's own variety when offered there (availability.ts); a variety without enough
 * prompts is left out of the choice. The prompt and rhymes are written in the match's direction, and the results
 * end with the rhymes nobody found, with their meanings.
 */
export function RhymeMatchScreen({ id: initialId, onExit }: { id?: string; onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const [id, setId] = useState<string | null>(initialId ?? null);
  /*
   * Another match opened while this screen is up (an invite's Join, a game card, "Invite someone else") arrives
   * as new params on this screen, so the room follows them.
   */
  useEffect(() => {
    if (initialId) setId(initialId);
  }, [initialId]);
  // A game's results are left when another game opens here or the screen closes, and their rating box goes with
  // them (feedback/gameFinished).
  useEffect(() => () => leftResults(), [id]);

  if (!id) return <CreateMatch onEnter={setId} onExit={onExit} />;
  return (
    <Shell game="rhyme" title={t('games.rhymeMatch.name')} onExit={onExit}>
      <MatchRoom key={id} id={id} onLeave={() => setId(null)} onOpen={setId} onExit={onExit} />
    </Shell>
  );
}

/** Pick a variety and friends to ask, and open a room. Games are played for fun, so every match is friendly. */
function CreateMatch({ onEnter, onExit }: { onEnter: (id: string) => void; onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const offered = useRhymeOffered();
  const course = useCourseDialect();
  // The learner's own variety where matches are offered in it, until the host picks one.
  const [picked, setPicked] = useState<Dialect | null>(null);
  // A variety picked before the server answered that turns out not to be offered falls back to the opening one.
  const dialect = picked && isRhymeOffered(offered, picked) ? picked : openingRhymeDialect(offered, course, locale);
  const canCreate = isRhymeOffered(offered, dialect);
  const choices = offeredRhymeDialects(offered);
  const round = useDailyRound('rhyme');
  return (
    <OpenRoom
      kind="rhyme-match"
      emblem="rhyme"
      title={t('games.rhymeMatch.name')}
      line={t('games.rhymeMatch.intro')}
      label={t('games.rhymeMatch.create')}
      round={round}
      offered={canCreate}
      open={() => createMatch(client, dialect)}
      emptyCode="EMPTY_LEXICON"
      onEnter={onEnter}
      onExit={onExit}
    >
      {choices.length > 1 ? (
        <Segmented<Dialect> options={choices} value={dialect} onChange={setPicked} labelOf={(d) => t(dialectNameKey(d))} groupLabel={t('games.dialect')} wrap />
      ) : null}
      {/* A variety with no matches yet says so where the friends to ask would be. */}
      {canCreate ? null : (
        <Text style={[styles.told, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
          {t('games.rhyme.notOffered', { dialect: t(dialectNameKey(dialect)) })}
        </Text>
      )}
    </OpenRoom>
  );
}

/** One room: lobby, the timed round, the scoreboard. Polls until it is over. */
export function MatchRoom({
  id,
  onLeave,
  onOpen,
  onExit,
  child = false,
}: {
  id: string;
  /** To a new match, in this screen. */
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

  const [match, setMatch] = useState<MatchState | null>(null);
  const faceOf = useFaces(match?.players);
  const [results, setResults] = useState<MatchResults | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  // When the round ends by this phone's clock, set afresh from every view of the match the server sends.
  const [endsAt, setEndsAt] = useState(0);
  // The round's time has run out here; the server closes it on its next read.
  const [over, setOver] = useState(false);
  // Rhymes scored on this screen, with their points; the words themselves come back with every view of the match.
  const [scored, setScored] = useState<FoundRhyme[]>([]);
  const found = useMemo(() => foundRhymes(match?.me?.usedWords, scored), [match?.me?.usedWords, scored]);
  const typing = useRhymeTyping();
  const loadedOnce = useRef(false);
  // The server has no match here for this viewer: never one, not theirs, or the host removed them.
  const [gone, setGone] = useState(false);
  const base = child ? MATCH_BASE.child : MATCH_BASE.everyone;
  const endedHere = useEndedHere(id, match?.status === 'active', match?.status === 'finished');

  /** Takes the server's view of the match, and its time left with it. */
  const take = useCallback((view: MatchState) => {
    setMatch(view);
    setEndsAt(Date.now() + view.remainingMs);
    setOver(view.remainingMs <= 0);
  }, []);

  const load = useCallback(async () => {
    const res = await getMatch(client, id, base);
    if (res.ok) {
      take(res.data);
      loadedOnce.current = true;
    } else if (res.error.status === 404) {
      setGone(true);
    } else if (!loadedOnce.current) {
      // A later poll failing is a blip; the first one failing is the whole screen.
      setError(res.error.code === 'GAME_STARTED' ? t('stories.join.started') : describeError(res.error, t));
    }
  }, [client, id, t, take, base]);

  /*
   * Every scored word, join and start is pushed as `play_changed` and the screen refetches then, with a slow poll
   * underneath in case one is missed.
   */
  useEffect(() => {
    void load();
  }, [load]);
  useLobbyRefresh('rhyme-match', id, () => void load(), !gone && match?.status !== 'finished' && match?.status !== 'cancelled', child ? CHILD_POLL_MS : undefined);

  // The server closes the round on its next read, so it is asked as the time runs out rather than left to the slow poll.
  const closing = over && match?.status === 'active';
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => void load(), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [closing, load]);

  // Results are fetched once the match is over and nothing polls; a failed fetch is shown with a retry, not an
  // endless spinner.
  const [resultsFailed, setResultsFailed] = useState(false);
  const [resultsAsk, setResultsAsk] = useState(0);
  useEffect(() => {
    if (match?.status !== 'finished' || results) return;
    setResultsFailed(false);
    void getMatchResults(client, id, base).then((r) => {
      if (r.ok) setResults(r.data);
      else setResultsFailed(true);
    });
  }, [match?.status, results, client, id, resultsAsk, base]);

  // A match played to its end here counts as a finished game for the rating box; one opened already finished does not.
  const played = useRef(false);
  useEffect(() => {
    if (match?.status === 'active' && match.me) played.current = true;
  }, [match?.status, match?.me]);
  useEffect(() => {
    if (!results || !played.current) return;
    played.current = false;
    const mine = results.ranking.find((r) => r.userId === user?.id);
    if (mine) reportGameFinished({ moment: endFor(mine, results) === 'won' ? 'won' : 'other' });
  }, [results, user?.id]);

  const active = match?.status === 'active' && match.me != null && !over;
  // An invite waits while a match is on (the banner would sit over the clock).
  useRoundUnderWay(match?.status === 'active');
  const isHost = match ? (match.isHost ?? match.createdBy === user?.id) : false;
  // Backing out of the lobby leaves it after asking; during a round Android's back asks and the iOS swipe is off.
  useLeaveLobbyOnBack(!gone && match?.status === 'lobby' && match.me != null, isHost, () => leaveMatch(client, id, base));
  useGameBack(active ? () => askLeaveGame(t, onExit) : null);

  const submit = useCallback(async () => {
    const typed = word.trim();
    if (!typed || !active || busy) return;
    setBusy(true);
    setNotice(null);
    const res = await submitRhyme(client, id, typed, base);
    setBusy(false);
    if (!res.ok) {
      // Time running out is the game, not a failure; anything else kept the word from going.
      if (res.error.code !== 'NOT_ACTIVE') haptic('error');
      setNotice(res.error.code === 'NOT_ACTIVE' ? t('games.rhymeMatch.timeUpMatch') : describeError(res.error, t));
      return;
    }
    take(res.data.match);
    const { result } = res.data;
    feelVerdict(result.accepted);
    if (result.accepted) {
      setWord('');
      setScored((f) => [{ word: result.normalized, quality: result.quality, points: result.points }, ...f]);
    } else {
      setNotice(t(result.reason ? REJECT_KEY[result.reason] : 'games.rhyme.reject.other'));
      // The refused word stays, chosen whole, so the next try replaces it or one letter is fixed.
      typing.chooseAll(word);
    }
  }, [word, active, busy, client, id, t, take, typing, base]);

  const act = async (work: () => Promise<{ ok: true; data: MatchState } | { ok: false; error: ApiError }>) => {
    setBusy(true);
    setNotice(null);
    const res = await work();
    setBusy(false);
    if (res.ok) take(res.data);
    else setNotice(describeError(res.error, t));
  };

  const newLabel = child ? t('child.codeGames.another') : t('games.rhymeMatch.new');
  if (gone || match?.status === 'cancelled') return <RoomGone gone={gone} newLabel={newLabel} onNew={onLeave} />;
  if (error && !match) return <RoomFailed message={error} onRetry={() => void load()} />;
  if (!match) return <Loading style={styles.loading} />;

  if (match.status === 'lobby') {
    return (
      <RoomLobby
        game="rhyme-match"
        id={id}
        code={match.code}
        inside={match.me != null}
        isHost={isHost}
        count={match.scoreboard.length || (match.me ? 1 : 0)}
        maxPlayers={match.maxPlayers}
        players={match.players ?? []}
        child={child}
        notice={notice}
        busy={busy}
        joinLabel={t('games.rhymeMatch.join')}
        startLabel={t('games.rhymeMatch.start')}
        onJoin={() => void act(() => joinMatch(client, id))}
        onStart={() => void act(() => startMatch(client, id))}
        onRemove={(seat) => void act(() => removeFromMatch(client, id, seat))}
        // The screen's back asks and then leaves (play/backOut).
        onLeave={child ? () => void leaveMatch(client, id, base).finally(onLeave) : onExit}
      />
    );
  }

  if (match.status === 'finished') {
    const mine = results?.ranking.find((r) => r.userId === user?.id);
    const end = endFor(mine, results);
    return (
      <RoomOver
        game="rhyme-match"
        id={id}
        isHost={isHost}
        child={child}
        // What nobody at the table found, each with its meaning: the next match goes better for it.
        after={results ? <MissedRhymes hints={results.missed} dialect={results.dialect} /> : null}
        headline={
          <Verdict won={end === 'won'} live={endedHere && results !== null}>
            {t(END_WORDS[end])}
          </Verdict>
        }
        places={
          results?.ranking.map((r) => {
            const isMe = r.isMe ?? r.userId === user?.id;
            const line =
              r.accepted === 1 ? t('games.rhymeMatch.playerScore.one', { score: r.score }) : t('games.rhymeMatch.playerScore', { score: r.score, count: r.accepted });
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
        {results ? <Text style={[styles.told, { color: colors.textSecondary }]}>{t('games.rhymeMatch.promptWas', { word: results.prompt })}</Text> : null}
      </RoomOver>
    );
  }

  return (
    <RhymePlay
      head={
        <Rivals
          clock={<CountdownBar stacked={match.scoreboard.length === 2} endsAt={endsAt} total={match.windowMs} running={!over} onOver={() => setOver(true)} testID="rhyme-clock" />}
          people={[...match.scoreboard]
            // The reader's own side is always the same one.
            .sort((a, b) => Number(b.userId === user?.id) - Number(a.userId === user?.id))
            .map((s) => {
              const isMe = s.userId === user?.id;
              return { key: s.userId, name: isMe ? t('games.you') : (s.name ?? t('games.opponent')), photo: faceOf(s.userId, isMe), score: s.score };
            })}
        />
      }
      stage={<RhymeStage prompt={match.prompt ?? ''} dialect={match.dialect} meanings={match.promptMeanings} ending={match.promptEnding} last={found[0]} />}
      found={found}
      dialect={match.dialect}
      hand={
        active ? (
          <RhymeHand
            dialect={match.dialect}
            value={word}
            onChange={(next) => {
              setWord(next);
              setNotice(null);
            }}
            typing={typing}
            note={notice}
            busy={busy}
            onSend={() => void submit()}
          />
        ) : (
          <Text style={[styles.told, { color: colors.textSecondary }]}>{t('games.rhymeMatch.timeUpFinishing')}</Text>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  told: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center' },
});
