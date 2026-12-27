import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../theme/Text';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { feelVerdict } from '../feedback/verdict';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { leftResults, reportGameFinished } from '../feedback/gameFinished';
import { ClayButton, ErrorRetry, GlassCard, Segmented } from '../theme/glass';
import { radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useGameBack } from '../navigation/hardwareBack';
import { CHILD_POLL_MS, LobbyPeople, useLobbyRefresh } from '../play/lobby';
import { FriendPicker, togglePick, useFriendsToAsk } from '../play/FriendPicker';
import { inviteFriends } from '../play/api';
import { showNotice } from '../theme/notice';
import { askLeaveGame, useLeaveLobbyOnBack } from '../play/backOut';
import { useQuietInvites } from '../play/quietInvites';
import { InviteSheet } from '../play/InviteSheet';
import { LobbyShare } from '../play/CodeTicket';
import { JoinCodeCard } from '../play/JoinByCode';
import { RematchPanel } from '../play/RematchPanel';
import { Verdict } from '../play/Verdict';
import { useEndedHere } from '../play/useEndedHere';
import { PlayerReportButton } from '../reports/PlayerReportButton';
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
import { SheetSlot } from '../theme/SheetSlot';
import { GameArt } from '../games/GameArt';
import { RoundNote, RoundPlayed, useDailyRound } from '../games/dailyRound';
import { useDirection } from '../reports/direction';
import { useCourseDialect } from '../learn/courseDialect';
import { MissedRhymes, wordDirection, wordLanguage } from '../wordle/WordAnswer';
import { KeyBar } from '../keyboard/KeyBar';
import { PromptHelp, foundRhymes, useRhymeTyping, type FoundRhyme } from './rhymeParts';
import { Shell } from '../wordle/WordleBattleScreen';
import { isRhymeOffered, offeredRhymeDialects, openingRhymeDialect, useRhymeOffered } from './availability';
import { dialectNameKey } from '../i18n/dialectName';
import { MAX_INVITEES_PER_REQUEST } from '@kurda/shared';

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


/** How often the local clock ticks between polls, so the timer does not jump. */
const TICK_MS = 200;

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

  return (
    <Shell title={t('games.rhymeMatch.name')} onExit={onExit}>
      {id ? <MatchRoom key={id} id={id} onLeave={() => setId(null)} onOpen={setId} onExit={onExit} /> : <CreateMatch onEnter={setId} />}
    </Shell>
  );
}

/**
 * Pick a dialect and friends to ask, and open a room — or join one with the code a friend gave you. As on the
 * website, asking nobody is fine. Games are played for fun, so every match is friendly.
 */
function CreateMatch({ onEnter }: { onEnter: (id: string) => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const offered = useRhymeOffered();
  const course = useCourseDialect();
  // The learner's own variety where matches are offered in it, until the host picks one.
  const [picked, setPicked] = useState<Dialect | null>(null);
  // A variety picked before the server answered that turns out not to be offered falls back to the opening one.
  const dialect = picked && isRhymeOffered(offered, picked) ? picked : openingRhymeDialect(offered, course, locale);
  const canCreate = isRhymeOffered(offered, dialect);
  const choices = offeredRhymeDialects(offered);
  const round = useDailyRound('rhyme');
  const { friends, recentIds, failed: friendsFailed, retry: retryFriends } = useFriendsToAsk();
  const [asked, setAsked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const res = await createMatch(client, dialect);
    if (res.ok && asked.length > 0) {
      // The room exists whatever happens to the invites; one that did not go is said, and the room can ask again.
      const sent = await inviteFriends(client, 'rhyme-match', res.data.id, asked);
      if (!sent.ok) showNotice(describeError(sent.error, t));
    }
    setBusy(false);
    if (res.ok) onEnter(res.data.id);
    else if (!round.refused(res.error)) setError(res.error.code === 'EMPTY_LEXICON' ? t('games.emptyPool') : describeError(res.error, t));
  };

  return (
    <>
      <GlassCard>
        <View style={styles.card}>
          {/* The game's own cover, as its stamp and the solo round show it. */}
          <GameArt game="rhyme" size={72} />
          <Text style={[styles.blurb, { color: colors.textSecondary }]}>{t('games.rhymeMatch.intro')}</Text>
          {round.spent ? null : (
            <>
              {choices.length > 1 ? (
                <>
                  <Text style={[styles.label, dir.text, { color: colors.textSecondary }]}>{t('games.dialect')}</Text>
                  <View style={styles.stretch}>
                    <Segmented<Dialect>
                      options={choices}
                      value={dialect}
                      onChange={(d) => {
                        setPicked(d);
                        setError(null);
                      }}
                      labelOf={(d) => t(dialectNameKey(d))}
                      groupLabel={t('games.dialect')}
                      wrap
                    />
                  </View>
                </>
              ) : null}
              {/* Who to ask, in the same step, as the website's page has it. */}
              {canCreate ? (
                <View style={[styles.stretch, styles.who]}>
                  <Text style={[styles.label, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
                    {t('play.invite.friends')}
                  </Text>
                  <FriendPicker
                    friends={friends}
                    failed={friendsFailed}
                    onRetry={retryFriends}
                    recentIds={recentIds}
                    picked={asked}
                    onToggle={(friend) => setAsked((list) => togglePick(list, friend, false, MAX_INVITEES_PER_REQUEST))}
                    limit={MAX_INVITEES_PER_REQUEST}
                  />
                </View>
              ) : null}
              {/* A variety with no matches yet says so where Create would be. */}
              {canCreate ? (
                <ClayButton
                  label={t('games.rhymeMatch.create')}
                  // Working: the button spins and ignores a second press, and screen readers are told what it is doing.
                  accessibilityLabel={busy ? t('games.creating') : undefined}
                  busy={busy}
                  icon="game"
                  tone="primary"
                  onPress={() => void create()}
                  style={styles.stretch}
                />
              ) : (
                <Text style={[styles.blurb, styles.stretch, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
                  {t('games.rhyme.notOffered', { dialect: t(dialectNameKey(dialect)) })}
                </Text>
              )}
              {canCreate ? <RoundNote round={round} hosting /> : null}
              {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
            </>
          )}
        </View>
      </GlassCard>
      {round.spent ? <RoundPlayed round={round} /> : null}

      {/* A match somebody else made: its code opens it, whichever game it turns out to be. */}
      <JoinCodeCard />
    </>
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
  const { t, digits } = useI18n();

  const [match, setMatch] = useState<MatchState | null>(null);
  const [results, setResults] = useState<MatchResults | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  // When the round ends by this phone's clock, set afresh from every view of the match the server sends.
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  // Rhymes scored on this screen, with their points; the words themselves come back with every view of the match.
  const [scored, setScored] = useState<FoundRhyme[]>([]);
  const found = useMemo(() => foundRhymes(match?.me?.usedWords, scored), [match?.me?.usedWords, scored]);
  const typing = useRhymeTyping(word, setWord);
  const loadedOnce = useRef(false);
  // Results: "Invite someone else" opens the invite sheet for this game.
  const [inviting, setInviting] = useState(false);
  // The server has no match here for this viewer: never one, not theirs, or the host removed them.
  const [gone, setGone] = useState(false);
  const base = child ? MATCH_BASE.child : MATCH_BASE.everyone;
  const endedHere = useEndedHere(id, match?.status === 'active', match?.status === 'finished');

  /** Takes the server's view of the match, and its time left with it. */
  const take = useCallback((view: MatchState) => {
    const at = Date.now();
    setMatch(view);
    setNow(at);
    setEndsAt(at + view.remainingMs);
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
    if (mine) reportGameFinished({ moment: mine.rank === 1 ? 'won' : 'other' });
  }, [results, user?.id]);

  /* The clock runs locally between polls and resyncs on each, so it neither stutters in whole seconds nor drifts. */
  const remaining = Math.max(0, endsAt - now);
  const ticking = match?.status === 'active' && remaining > 0;
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [ticking]);

  const active = match?.status === 'active' && match.me != null && remaining > 0;
  // An invite waits while a match is on (the banner would sit over the clock).
  useQuietInvites(match?.status === 'active');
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

  // Cancelled by the host, or gone for this viewer: said plainly, with a new match one tap away.
  if (gone || match?.status === 'cancelled') {
    return (
      <GlassCard>
        <View style={styles.card}>
          <Text style={[styles.blurb, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
            {gone ? t('stories.game.unavailable') : t('stories.game.cancelled')}
          </Text>
          <ClayButton label={child ? t('child.codeGames.another') : t('games.rhymeMatch.new')} tone="primary" onPress={onLeave} style={styles.stretch} />
        </View>
      </GlassCard>
    );
  }
  if (error && !match) {
    return (
      <GlassCard>
        <View style={styles.card}>
          <Text style={[styles.error, { color: colors.danger }]}>{error}</Text>
          <ClayButton label={t('common.retry')} tone="primary" onPress={() => void load()} style={styles.stretch} />
        </View>
      </GlassCard>
    );
  }
  if (!match) return <Loading style={styles.loading} />;

  const playerCount = match.scoreboard.length || (match.me ? 1 : 0);
  const seconds = Math.ceil(remaining / 1000);

  // ---- lobby -----------------------------------------------------------------
  if (match.status === 'lobby') {
    return (
      <>
        {/* The code to tell people, with Invite friends beside it: for whoever is in the lobby. */}
        {match.me != null && !child ? (
          <LobbyShare
            game="rhyme-match"
            lobbyId={id}
            code={match.code}
            canInvite={isHost && playerCount < match.maxPlayers}
            mode={match.maxPlayers === 2 ? 'duo' : 'group'}
          />
        ) : null}
        <GlassCard>
          <View style={styles.card}>
            <Text style={[styles.blurb, { color: colors.textSecondary }]}>
              {t('games.lobbyWaiting', { count: playerCount })}
            </Text>
            {match.me != null && !child ? (
              <LobbyPeople
                game="rhyme-match"
                lobbyId={id}
                players={match.players ?? []}
                isHost={isHost}
                onRemove={isHost ? (seat) => void act(() => removeFromMatch(client, id, seat)) : undefined}
              />
            ) : null}
            {notice ? <Text style={[styles.error, { color: colors.danger }]}>{notice}</Text> : null}
            {match.me == null ? (
              <ClayButton
                label={t('games.rhymeMatch.join')}
                accessibilityLabel={busy ? t('games.joining') : undefined}
                busy={busy}
                tone="primary"
                onPress={() => void act(() => joinMatch(client, id))}
                style={styles.stretch}
              />
            ) : isHost && playerCount >= 2 ? (
              <ClayButton
                label={t('games.rhymeMatch.start')}
                accessibilityLabel={busy ? t('games.starting') : undefined}
                busy={busy}
                tone="primary"
                onPress={() => {
                  haptic('tap');
                  void act(() => startMatch(client, id));
                }}
                style={styles.stretch}
              />
            ) : (
              <Text style={[styles.waiting, { color: colors.textSecondary }]}>
                {isHost ? t('games.waitingForPlayer') : t('games.waitingForHost')}
              </Text>
            )}
            {/* The lobby's own way out is the screen's back, which asks and then leaves (play/backOut). */}
            {match.me != null ? (
              <ClayButton
                label={isHost ? t('stories.lobby.cancelGame') : t('stories.lobby.leave')}
                tone="danger"
                variant="outline"
                onPress={child ? () => void leaveMatch(client, id, base).finally(onLeave) : onExit}
                style={styles.stretch}
              />
            ) : null}
          </View>
        </GlassCard>
      </>
    );
  }

  // ---- scoreboard ------------------------------------------------------------
  if (match.status === 'finished') {
    const mine = results?.ranking.find((r) => r.userId === user?.id);
    return (
      <GlassCard>
        <View style={styles.card}>
          <Verdict won={mine?.rank === 1} live={endedHere && results !== null}>{mine?.rank === 1 ? t('games.youWon') : t('games.rhymeMatch.over')}</Verdict>
          {/* What this game did to your rank, with its one plain reason — before the table. */}
          {results ? (
            <>
              <Text style={[styles.blurb, { color: colors.textSecondary }]}>
                {t('games.rhymeMatch.promptWas', { word: results.prompt })}
              </Text>
              <View style={styles.stretch}>
                {results.ranking.map((r) => (
                  <View key={r.userId} style={styles.scoreLine}>
                    <Text style={[styles.rank, { color: colors.textSecondary }]}>{r.rank}</Text>
                    {/* The name has the row's width; the score sits under it, so neither is cut short on a small phone. */}
                    <View style={styles.scoreWho}>
                      <Text style={[styles.scoreName, { color: colors.textPrimary }]} numberOfLines={1}>
                        {r.isMe ?? r.userId === user?.id ? t('games.you') : (r.name ?? t('games.opponent'))}
                      </Text>
                      <Text style={[styles.scoreValue, { color: colors.textSecondary }]}>
                        {r.accepted === 1
                          ? t('games.rhymeMatch.playerScore.one', { score: r.score })
                          : t('games.rhymeMatch.playerScore', { score: r.score, count: r.accepted })}
                      </Text>
                    </View>
                    {r.xpAwarded ? <Text style={[styles.xp, { color: colors.goldText }]}>{digits(`+${r.xpAwarded}`)} XP</Text> : null}
                    {/* Anyone else in the game can be reported, by seat. */}
                    {r.userId !== user?.id && r.seat !== undefined && !child ? (
                      <PlayerReportButton game="rhyme-match" gameId={results.id} seat={r.seat} name={r.name ?? null} />
                    ) : null}
                  </View>
                ))}
              </View>
              {/* What nobody at the table found, each with its meaning: the next match goes better for it. */}
              <MissedRhymes hints={results.missed} dialect={results.dialect} tone="card" />
            </>
          ) : resultsFailed ? (
            <ErrorRetry onRetry={() => setResultsAsk((n) => n + 1)} />
          ) : (
            <Loading />
          )}
          {/* Play again with the same people: a rematch for two, the host's next round for more. */}
          {child ? null : (
            <View style={styles.stretch}>
              <RematchPanel
                game="rhyme-match"
                lobbyId={id}
                isHost={isHost}
                other={results?.ranking.find((r) => !(r.isMe ?? r.userId === user?.id))?.name ?? t('games.opponent')}
                onOpen={onOpen}
                onInviteOthers={() => setInviting(true)}
              />
            </View>
          )}
          <ClayButton label={child ? t('child.codeGames.another') : t('games.rhymeMatch.new')} tone="neutral" onPress={onLeave} style={styles.stretch} />
          <SheetSlot>{inviting ? <InviteSheet target={{ kind: 'new', game: 'rhyme-match' }} onClose={() => setInviting(false)} /> : null}</SheetSlot>
        </View>
      </GlassCard>
    );
  }

  // ---- the timed round -------------------------------------------------------
  return (
    <>
      <View style={styles.stage}>
        <View>
          <Text style={[styles.label, { color: colors.textSecondary }]}>{t('games.rhyme.rhymeWith')}</Text>
          <Text style={[styles.prompt, wordDirection(match.dialect), { color: colors.textPrimary }]} accessibilityLanguage={wordLanguage(match.dialect)}>
            {match.prompt}
          </Text>
          <PromptHelp prompt={match.prompt ?? ''} meanings={match.promptMeanings} ending={match.promptEnding} ink={colors.textPrimary} soft={colors.textSecondary} />
        </View>
        <Text
          accessibilityLabel={t('games.timeLeft')}
          style={[styles.timer, { color: seconds <= 5 && active ? colors.danger : colors.textPrimary }]}
        >
          {t('games.party.seconds', { count: seconds })}
        </Text>
      </View>

      <View style={[styles.board, { backgroundColor: colors.controlTrack }]}>
        {match.scoreboard.map((s) => (
          <Text
            key={s.userId}
            style={[styles.boardEntry, { color: s.userId === user?.id ? colors.primary : colors.textSecondary }]}
          >
            {s.userId === user?.id ? t('games.you') : (s.name ?? t('games.opponent'))}: {s.score}
          </Text>
        ))}
      </View>

      {active ? (
        <View style={styles.compose}>
          <TextInput
            value={word}
            onChangeText={(v) => {
              setWord(v);
              setNotice(null);
            }}
            onSelectionChange={typing.onSelectionChange}
            selection={typing.selection}
            onSubmitEditing={() => void submit()}
            returnKeyType="send"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={64}
            editable={!busy}
            placeholder={t('games.rhyme.placeholder', { word: match.prompt ?? '' })}
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel={t('games.rhyme.yourRhyme')}
            style={[
              styles.input,
              styles.composeInput,
              { backgroundColor: colors.controlTrack, color: colors.textPrimary },
            ]}
          />
          <ClayButton label={t('games.submit')} tone="primary" onPress={() => void submit()} style={styles.send} />
        </View>
      ) : (
        <Text style={[styles.waiting, { color: colors.textSecondary }]}>{t('games.rhymeMatch.timeUpFinishing')}</Text>
      )}

      {active ? (
        // The letters a phone's own keyboard lacks: ç ê î ş û, or the Soranî set.
        <KeyBar
          dialect={match.dialect}
          withShift={false}
          onKey={(letter) => {
            typing.typeKey(letter);
            setNotice(null);
          }}
          disabled={busy}
        />
      ) : null}

      {notice ? <Text style={[styles.error, { color: colors.danger }]}>{notice}</Text> : null}

      {found.length > 0 ? (
        <View style={styles.found} accessibilityLabel={t('games.rhyme.foundList')}>
          {found.map((f, i) => (
            <View key={`${f.word}-${i}`} style={[styles.foundRow, { backgroundColor: colors.controlTrack }]}>
              <Text style={[styles.foundWord, wordDirection(match.dialect), { color: colors.textPrimary }]} accessibilityLanguage={wordLanguage(match.dialect)}>
                {f.word}
              </Text>
              {/* A rhyme found before the match was reopened has its word only; its points are in the score. */}
              {f.quality ? (
                <View style={styles.foundMeta}>
                  <Text style={[styles.foundQuality, { color: f.quality === 'perfect' ? colors.success : colors.goldText }]}>
                    {t(f.quality === 'perfect' ? 'games.rhyme.quality.perfect' : 'games.rhyme.quality.near')}
                  </Text>
                  <Text style={[styles.foundPoints, { color: colors.textSecondary }]}>{digits(`+${f.points}`)}</Text>
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  // Lay out a card's contents on an inner View: a GlassCard's own style only dresses its outside.
  card: { alignItems: 'center', gap: spacing.sm },
  stretch: { alignSelf: 'stretch', marginTop: spacing.sm },
  blurb: { fontSize: typography.sizes.text, textAlign: 'center', lineHeight: 21 },
  // A field's label sits at the start of the line above its control, not centred in the card.
  label: { alignSelf: 'stretch', fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, marginTop: spacing.sm },
  who: { gap: spacing.xs },
  input: {
    minHeight: MIN_TOUCH_TARGET,
    alignSelf: 'stretch',
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.sizes.text,
  },
  error: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  waiting: { fontSize: typography.sizes.text, textAlign: 'center', marginTop: spacing.sm },
  loading: { marginTop: spacing.xxl },
  scoreLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,

    paddingVertical: spacing.sm,
  },
  rank: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, width: 20 },
  scoreWho: { flex: 1, minWidth: 0 },
  scoreName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  scoreValue: { fontSize: typography.sizes.text },
  xp: { flexShrink: 0, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  stage: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  prompt: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
  timer: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  board: { flexDirection: 'row', justifyContent: 'space-around', borderRadius: radii.md, padding: spacing.sm },
  boardEntry: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  compose: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  composeInput: { flex: 1, alignSelf: 'auto' },
  send: { marginTop: 0 },
  found: { gap: spacing.xs },
  foundRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  foundWord: { fontSize: typography.sizes.text },
  foundMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  foundQuality: { fontSize: typography.sizes.text, fontStyle: 'italic' },
  foundPoints: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
