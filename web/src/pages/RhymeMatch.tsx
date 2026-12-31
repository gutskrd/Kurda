import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import type { ApiError, RhymeResult } from '../lib/types';
import { Loading, ErrorState } from '../components/states';
import { Button } from '../components/Button';
import { TrophyIcon } from '../components/icons';
import { GameHead, stageTone } from '../games/GameHead';
import { useRail } from '../social/RailProvider';
import { PlayerChip } from '../ui/PlayerChip';
import { RankList, RankRow } from '../ui/RankRow';
import { useTypeOnly } from '../components/typeOnly';
import { useDigits, useT } from '../i18n/I18nProvider';
import { useGameFinished } from '../feedback/gameFinished';
import type { MessageKey } from '../i18n/en';
import { InviteForm } from '../play/InviteSheet';
import { InviteFriendsButton, InvitedList } from '../play/LobbyInvites';
import { CodeTicket } from '../play/CodeTicket';
import { LeaveLobby, LobbyRoster, RoomUnavailable, seatName, type RoomGone, type SeatPlayer } from '../play/GameRoom';
import { RematchPanel } from '../play/RematchPanel';
import { useLobbyUpdates } from '../play/usePlay';
import { playError } from '../play/playApi';
import { useQuietInvites } from '../play/quietInvites';
import { PlayerReport } from '../reports/PlayerReport';
import type { GameAccess } from '@kurda/shared';
import { dialectDirection, gameEnd, insertAtSelection, specialKeys } from '@kurda/shared';
import { haptic } from '../lib/haptics';
import { MissedRhymes, type RhymeHint, type WordMeanings } from '../components/WordAnswer';
import { KeyBar } from '../keyboard/KeyBar';
import { useCountdown } from '../games/countdown';
import { RhymePrompt, rhymePlaceholder } from '../games/RhymePrompt';
import type { Translate } from '../i18n/I18nProvider';

type Dialect = 'kurmanci' | 'sorani';

interface ScoreEntry {
  /** Yours on your own entry, `seat:N` on everyone else's. */
  userId: string;
  seat: number;
  /** Only when this viewer may see it (a friend, or an open match). */
  name: string | null;
  avatarUrl: string | null;
  score: number;
  accepted: number;
  gone: boolean;
}
interface MatchState {
  id: string;
  status: 'lobby' | 'active' | 'finished' | 'cancelled';
  dialect: Dialect;
  prompt: string | null;
  /** The prompt's meanings and the ending a perfect rhyme shares, once the match is on (absent from older servers). */
  promptMeanings?: WordMeanings | null;
  promptEnding?: string | null;
  windowMs: number;
  remainingMs: number;
  maxPlayers: number;
  createdBy: string;
  isHost: boolean;
  /** Who may join: the host's friends, or any adult with the code. */
  access?: GameAccess;
  /** The code a friend types while the lobby can be joined; null after. */
  code?: string | null;
  /** Everyone in it by seat, as this viewer may see them. */
  players: SeatPlayer[];
  me: { seat: number; score: number; accepted: number; usedWords: string[] } | null;
  scoreboard: ScoreEntry[];
}
interface MatchResults {
  prompt: string;
  dialect: Dialect;
  ranking: Array<{
    userId: string;
    seat: number;
    name: string | null;
    avatarUrl: string | null;
    isMe: boolean;
    rank: number;
    score: number;
    accepted: number;
    xpAwarded: number | null;
  }>;
  /** Perfect rhymes nobody found, with their meanings; absent from older servers. */
  missed?: RhymeHint[];
}

/** A rhyme the player found: its quality and points are known for the ones scored on this page, not after a reload. */
interface FoundRhyme {
  word: string;
  quality: RhymeResult['quality'] | null;
  points: number | null;
}

/**
 * The player's rhymes, newest first. The server keeps the words themselves, so a reload loses none of them; the points
 * scored on this page are kept beside them.
 */
export function foundRhymes(usedWords: readonly string[] | undefined, scored: readonly FoundRhyme[]): FoundRhyme[] {
  const known = new Map(scored.map((f) => [f.word, f]));
  const words = usedWords ?? [];
  const list: FoundRhyme[] = scored.filter((f) => !words.includes(f.word));
  for (const word of [...words].reverse()) list.push(known.get(word) ?? { word, quality: null, points: null });
  return list;
}

/**
 * A player's score and rhyme count, with "1 rhyme" said as one. A narrow chip wraps it only after the dot, so a number
 * never ends a line apart from its word and the dot never starts one.
 */
function playerScore(score: number, count: number, t: Translate): string {
  const line = count === 1 ? t('games.rhymeMatch.playerScore.one', { score }) : t('games.rhymeMatch.playerScore', { score, count });
  return line
    .split(' · ')
    .map((part) => part.replace(/ /g, '\u00a0'))
    .join('\u00a0· ');
}

const REJECT_KEY: Record<string, MessageKey> = {
  'not-a-word': 'games.rhyme.reject.notAWord',
  'is-prompt': 'games.rhyme.reject.isPromptShort',
  'already-used': 'games.rhyme.reject.alreadyUsed',
  'no-rhyme': 'games.rhyme.reject.noRhyme',
  profane: 'games.rhyme.reject.profane',
  // An ending doing all the rhyming (malan for baran) has no sentence of its own yet; the general one is fair.
  inflected: 'games.rhyme.reject.other',
};

/** Rhyme Match: head-to-head timed rhyming. Create and invite, or hand out the code, then play. */
export function RhymeMatch(): React.JSX.Element {
  const [params] = useSearchParams();
  const t = useT();
  const id = params.get('id');
  return (
    <div className="container game-page gs" style={stageTone('rhyme')}>
      <GameHead game="rhyme" title={t('games.rhymeMatch.name')} meaning={t('games.rhymeMatch.meaning')} />
      {id ? <MatchRoom key={id} id={id} /> : <CreateMatch />}
    </div>
  );
}

/** A new match: its variety and friends to ask in one step, the invite sheet's form in place (play/InviteSheet). */
function CreateMatch(): React.JSX.Element {
  const t = useT();
  return (
    <div className="match-lobby match-create">
      <p className="page-sub">{t('games.rhymeMatch.intro')}</p>
      <InviteForm target={{ kind: 'new', game: 'rhyme-match' }} lockGame heading={false} />
    </div>
  );
}

function MatchRoom({ id }: { id: string }): React.JSX.Element {
  const { client } = useAuth();
  const myAvatar = useRail().data.you?.avatarUrl ?? null;
  const t = useT();
  const digits = useDigits();
  const navigate = useNavigate();
  const [match, setMatch] = useState<MatchState | null>(null);
  const [results, setResults] = useState<MatchResults | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [gone, setGone] = useState<RoomGone | null>(null);
  const [word, setWord] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [scored, setScored] = useState<FoundRhyme[]>([]);
  const { handlers: typeOnly, notice: pasteNotice } = useTypeOnly(t('games.rhyme.noPasting'));
  const loadedOnce = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await client.get<MatchState>(`/rhyme/matches/${id}`);
    if (res.ok) {
      setMatch(res.data);
      setGone(null);
      loadedOnce.current = true;
    } else if (res.error.code === 'GAME_STARTED') {
      // A latecomer: the match is running without them, which is not "time's up".
      setGone('started');
    } else if (res.error.status === 404) {
      setGone('gone');
    } else if (!loadedOnce.current) {
      setError(res.error);
    }
  }, [client, id]);

  useEffect(() => {
    void load();
  }, [load]);

  // `play_changed` brings the lobby and scoreboard; a slow read covers a missed event.
  const live = match?.status === 'lobby' || match?.status === 'active';
  useLobbyUpdates('rhyme-match', id, load, live && gone === null);

  useEffect(() => {
    if (match?.status === 'finished' && !results) {
      void client.get<MatchResults>(`/rhyme/matches/${id}/results`).then((r) => {
        if (r.ok) setResults(r.data);
      });
    }
  }, [match?.status, results, client, id]);

  // The clock runs from the server's deadline, set again on each read, so a tab left in the background is right on return.
  const remaining = useCountdown(match?.status === 'active' ? match.remainingMs : 0, match);
  const active = match?.status === 'active' && match.me != null && remaining > 0;
  const found = useMemo(() => foundRhymes(match?.me?.usedWords, scored), [match?.me?.usedWords, scored]);
  // While matching, an invite to something else waits as a chip.
  useQuietInvites(active);
  // The rating box hears of a match that ended while you played, not one opened finished.
  useGameFinished('rhyme-match', match?.me ? id : null, match?.status === 'finished');

  // Time ran out here: the server ends the match on its next read, so ask once rather than wait for the safety read.
  const timeUp = match?.status === 'active' && remaining <= 0;
  useEffect(() => {
    if (!timeUp) return;
    const timer = setTimeout(() => void load(), 1500);
    return () => clearTimeout(timer);
  }, [timeUp, load]);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const w = word.trim();
    if (!w || !active || busy) return;
    setBusy(true);
    setNotice(null);
    const res = await client.post<{ match: MatchState; result: RhymeResult }>(`/rhyme/matches/${id}/submissions`, { word: w });
    setBusy(false);
    if (res.ok) {
      setMatch(res.data.match);
      const { result } = res.data;
      haptic(result.accepted ? 'correct' : 'wrong');
      if (result.accepted) {
        setWord('');
        setScored((f) => [{ word: result.normalized, quality: result.quality, points: result.points }, ...f]);
      } else {
        // The refused word stays, chosen, so one letter can be fixed or the whole typed over.
        setNotice(t(REJECT_KEY[result.reason ?? ''] ?? 'games.rhyme.reject.other'));
        requestAnimationFrame(() => inputRef.current?.select());
      }
      inputRef.current?.focus();
    } else {
      setNotice(res.error.code === 'NOT_ACTIVE' ? t('games.rhymeMatch.timeUpMatch') : describeError(res.error, t));
    }
  }

  async function join(): Promise<void> {
    setBusy(true);
    const res = await client.post<MatchState>(`/rhyme/matches/${id}/join`);
    setBusy(false);
    if (res.ok) setMatch(res.data);
    // Full, started, or not theirs to join, said as every game says it.
    else setNotice(playError(res.error, t));
  }
  async function start(): Promise<void> {
    setBusy(true);
    const res = await client.post<MatchState>(`/rhyme/matches/${id}/start`);
    setBusy(false);
    if (res.ok) setMatch(res.data);
    else setNotice(describeError(res.error, t));
  }
  async function remove(seat: number): Promise<void> {
    const res = await client.post<MatchState>(`/rhyme/matches/${id}/remove`, { seat });
    if (res.ok) setMatch(res.data);
    else setNotice(describeError(res.error, t));
  }
  /** Types a letter from the key bar where the caret is. */
  function insert(letter: string): void {
    const el = inputRef.current;
    const at = { start: el?.selectionStart ?? word.length, end: el?.selectionEnd ?? word.length };
    const { text, caret } = insertAtSelection(word, at, letter);
    setWord(text);
    setNotice(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  }
  async function leave(): Promise<void> {
    await client.post(`/rhyme/matches/${id}/leave`);
    navigate('/app/games');
  }

  if (gone) return <RoomUnavailable why={gone} newPath="/app/games/rhyme-match" newLabel={t('games.rhymeMatch.new')} />;
  if (error && !match) return <ErrorState message={describeError(error, t)} onRetry={() => void load()} />;
  if (!match) return <Loading />;
  if (match.status === 'cancelled') {
    return <RoomUnavailable why="cancelled" newPath="/app/games/rhyme-match" newLabel={t('games.rhymeMatch.new')} />;
  }

  const playerCount = match.players.filter((p) => !p.gone).length;
  const room = Math.max(0, match.maxPlayers - playerCount);
  const seconds = Math.ceil(remaining / 1000);
  // The prompt and rhymes are in the match's own script, so a Soranî word reads right to left.
  const script = dialectDirection(match.dialect === 'sorani' ? 'ckb' : 'kmr');

  if (match.status === 'lobby') {
    return (
      <div className="match-lobby match-room">
        {/* The code anyone can be told, and Invite friends for friends on Hevalo. */}
        <CodeTicket
          game="rhyme-match"
          code={match.code}
          access={match.access}
          invite={match.isHost ? <InviteFriendsButton game="rhyme-match" lobbyId={id} room={room} /> : undefined}
        />
        <LobbyRoster players={match.players} max={match.maxPlayers} canRemove={match.isHost} onRemove={remove} game="rhyme-match" gameId={id} />
        {match.isHost && <InvitedList game="rhyme-match" lobbyId={id} room={room} headingLevel={2} />}
        {notice && <div className="wordle-notice" role="status">{notice}</div>}
        {match.me == null ? (
          <Button size="lg" disabled={busy} onClick={() => void join()}>
            {busy ? t('games.joining') : t('games.rhymeMatch.join')}
          </Button>
        ) : match.isHost ? (
          <Button size="lg" disabled={busy || playerCount < 2} onClick={() => void start()}>
            {playerCount < 2 ? t('games.waitingForPlayer') : busy ? t('games.starting') : t('games.rhymeMatch.start')}
          </Button>
        ) : (
          <p className="muted">{t('games.waitingForHost')}</p>
        )}
        {match.me != null && <LeaveLobby isHost={match.isHost} onLeave={leave} />}
      </div>
    );
  }

  if (match.status === 'finished') {
    const mine = results?.ranking.find((r) => r.isMe);
    const others = results?.ranking.filter((r) => !r.isMe) ?? [];
    const end = gameEnd(mine?.rank, (results?.ranking ?? []).map((r) => r.rank), (mine?.accepted ?? 0) > 0);
    return (
      <div className="match-results">
        <h2 className="match-verdict">
          {end === 'won' && <TrophyIcon size={26} className="verdict-icon" />}
          {t(end === 'won' ? 'games.youWon' : end === 'draw' ? 'games.draw' : 'games.rhymeMatch.over')}
        </h2>
        {results && (
          <>
            <p className="muted">{t('games.rhymeMatch.promptWas', { word: results.prompt })}</p>
            <RankList>
              {results.ranking.map((r) => {
                const me = r.isMe;
                return (
                  <RankRow
                    key={r.seat}
                    stacked
                    rank={r.rank}
                    name={seatName(r, t)}
                    avatarUrl={me ? myAvatar : r.avatarUrl}
                    me={me}
                    score={playerScore(r.score, r.accepted, t)}
                    trailing={
                      <>
                        {r.xpAwarded ? <span className="rank-xp">{digits(`+${r.xpAwarded}`)} XP</span> : null}
                        {/* Another player, reported by seat; the page never has their account. */}
                        {!me && <PlayerReport game="rhyme-match" gameId={id} seat={r.seat} name={seatName(r, t)} />}
                      </>
                    }
                  />
                );
              })}
            </RankList>
            {/* What nobody found, each with its meaning. */}
            <MissedRhymes hints={results.missed} dialect={results.dialect} />
          </>
        )}
        {match.me != null && (
          <RematchPanel
            game="rhyme-match"
            lobbyId={id}
            otherName={others[0] ? seatName(others[0], t) : t('games.opponent')}
            isHost={match.isHost}
          />
        )}
        <Link to="/app/games/rhyme-match" className="btn btn-ghost">{t('games.rhymeMatch.new')}</Link>
      </div>
    );
  }

  // Active.
  return (
    <div className="match-play">
      <div className={`rhyme-stage is-${script.dir}`}>
        <RhymePrompt prompt={match.prompt ?? ''} dialect={match.dialect} meanings={match.promptMeanings} ending={match.promptEnding} />
        <div className="rhyme-meters">
          <div className={`rhyme-timer${seconds <= 5 && active ? ' low' : ''}`} aria-label={t('games.timeLeft')}>{t('games.party.seconds', { count: seconds })}</div>
        </div>
      </div>

      <div className="players">
        {match.scoreboard.map((s) => {
          const me = match.me?.seat === s.seat;
          return (
            <PlayerChip
              key={s.seat}
              name={me ? t('games.you') : (s.name ?? t('games.opponent'))}
              avatarUrl={me ? myAvatar : s.avatarUrl}
              status={playerScore(s.score, s.accepted, t)}
              action={!me && <PlayerReport game="rhyme-match" gameId={id} seat={s.seat} name={s.name} />}
            />
          );
        })}
      </div>

      {active ? (
        <form className="rhyme-compose" onSubmit={submit}>
          {/* Against another person, a pasted rhyme is somebody else's point. */}
          <input
            ref={inputRef}
            className="input"
            value={word}
            onChange={(e) => {
              setWord(e.target.value);
              // A refusal is about the word sent; once the player edits it, it no longer applies.
              setNotice(null);
            }}
            placeholder={rhymePlaceholder({ prompt: match.prompt ?? '', promptEnding: match.promptEnding }, script.dir, t)}
            maxLength={64}
            lang={script.lang}
            dir={script.dir}
            aria-label={t('games.rhyme.yourRhyme')}
            autoFocus
            {...typeOnly}
          />
          {/* Busy, it keeps its word and width; an ellipsis shrank it and said nothing. */}
          <Button type="submit" disabled={busy || word.trim().length === 0} aria-busy={busy || undefined}>
            {t('games.submit')}
          </Button>
          {/* The letters a phone's keyboard lacks: ç ê î ş û, or the Soranî set. */}
          <KeyBar keys={specialKeys(match.dialect)} onKey={insert} disabled={busy} lang={script.lang} dir={script.dir} />
        </form>
      ) : (
        <p className="muted" style={{ textAlign: 'center' }}>{t('games.rhymeMatch.timeUpFinishing')}</p>
      )}

      {/* One slot; a refused paste is the more urgent message. */}
      {(pasteNotice ?? notice) && (
        <div className="wordle-notice" role="status">
          {pasteNotice ?? notice}
        </div>
      )}

      {found.length > 0 && (
        <ul className="rhyme-found" aria-label={t('games.rhyme.foundList')}>
          {found.map((f, i) => (
            <li key={`${f.word}-${i}`} className={f.quality ? `rhyme-chip rhyme-${f.quality}` : 'rhyme-chip'}>
              <span lang={script.lang} dir={script.dir}>
                {f.word}
              </span>
              {f.points != null && <span className="rhyme-pts">{digits(`+${f.points}`)}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
