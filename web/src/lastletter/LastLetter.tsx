import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LAST_LETTER_DEFAULT_TURN_SECONDS,
  LAST_LETTER_TURN_SECONDS,
  beatsBest,
  type LastLetterBoard,
  type LastLetterOutcome,
  type LastLetterTurnSeconds,
  type LetterDialect,
  type MultiView,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { ChainIcon } from '../components/icons';
import { Loading } from '../components/states';
import { useLocale, useT } from '../i18n/I18nProvider';
import { haptic } from '../lib/haptics';
import { playLessonSound } from '../lib/sounds';
import { GameArt } from '../games/GameArt';
import { useGrowsInto } from '../lib/viewTransition';
import { GameHead, stageTone } from '../games/GameHead';
import { RoundNote, RoundPlayed, useDailyRound } from '../games/dailyRound';
import { dialectName } from '../learn/map';
import { InviteForm } from '../play/InviteSheet';
import { ChipRadio } from '../play/ChipRadio';
import { GameRoom, multiSeatName } from '../play/MultiRoom';
import { playError } from '../play/playApi';
import { useGameView } from '../play/useGameView';
import { defaultVariety } from '../stories/prefs';
import { ChainReview, LastLetterBoardView } from './Board';
import { offeredDialects, useLastLetterAvailability } from './availability';
import './last-letter.css';

const NEW_PATH = '/app/games/last-letter';

/** The dictionary's spelling of a variety, as the rest of the website names them. */
const VARIETY: Record<LetterDialect, 'kurmanci' | 'sorani'> = { kmr: 'kurmanci', ckb: 'sorani' };

/**
 * The Last Letter (/app/games/last-letter), a word chain with friends or against Hevalo. Without an id it is the
 * start page, offering each mode only in dialects that support it; with one it is the room (play/MultiRoom.tsx).
 */
export function LastLetter(): React.JSX.Element {
  const [params] = useSearchParams();
  const t = useT();
  const id = params.get('id');
  return (
    <div className="container game-page ll-page gs" style={stageTone('last-letter')}>
      <GameHead game="last-letter" title={t('games.lastLetter.name')} meaning={t('games.lastLetter.meaning')} />
      {id ? <Room key={id} id={id} /> : <Start />}
    </div>
  );
}

function Start(): React.JSX.Element {
  const t = useT();
  // The cover the Games page card grows into when pressed.
  const cover = useGrowsInto('game:last-letter');
  const locale = useLocale();
  const { client } = useAuth();
  const navigate = useNavigate();
  const answer = useLastLetterAvailability();
  const group = offeredDialects(answer, 'group');
  const solo = offeredDialects(answer, 'solo');
  const preferred: LetterDialect = defaultVariety(locale) === 'sorani' ? 'ckb' : 'kmr';
  const [dialect, setDialect] = useState<LetterDialect | null>(null);
  const [turnSeconds, setTurnSeconds] = useState<LastLetterTurnSeconds>(LAST_LETTER_DEFAULT_TURN_SECONDS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const round = useDailyRound('last-letter');
  if (answer === null) return <Loading />;
  if (group.length === 0) {
    return (
      <div className="state ll-not-offered">
        <ChainIcon size={32} />
        <p>{t('games.lastLetter.notOffered')}</p>
        <Link to="/app/games" className="btn btn-secondary">
          {t('games.back')}
        </Link>
      </div>
    );
  }
  const soloDialect = dialect && solo.includes(dialect) ? dialect : solo.includes(preferred) ? preferred : (solo[0] ?? null);

  async function againstHevalo(): Promise<void> {
    if (!soloDialect) return;
    setBusy(true);
    setError(null);
    const res = await client.post<MultiView<LastLetterBoard | null>>('/mp/last-letter/solo', { dialect: soloDialect, turnSeconds });
    setBusy(false);
    if (res.ok && res.data?.id) navigate(`${NEW_PATH}?id=${encodeURIComponent(res.data.id)}`);
    else if (!res.ok && !round.refused(res.error)) setError(playError(res.error, t));
  }

  return (
    <div className="ll-start">
      <div className="gs-hero">
        <GameArt game="last-letter" size={148} moving ref={cover} />
        <p className="gs-hero-line">{t('games.lastLetter.intro')}</p>
        <p className="gs-hero-line ll-soft-rule">{t('games.lastLetter.softRule')}</p>
      </div>
      {round.spent && <RoundPlayed round={round} />}
      {!round.spent && (
        <section className="ll-way" aria-labelledby="ll-friends">
          <h2 id="ll-friends" className="ll-way-title">
            {t('games.lastLetter.withFriends')}
          </h2>
          <p className="muted">{t('games.lastLetter.withFriendsBlurb')}</p>
          <InviteForm target={{ kind: 'new', game: 'last-letter' }} lockGame heading={false} round={round} />
        </section>
      )}
      {soloDialect && !round.spent && (
        <section className="ll-way" aria-labelledby="ll-hevalo">
          <h2 id="ll-hevalo" className="ll-way-title">
            {t('games.lastLetter.againstHevalo')}
          </h2>
          <p className="muted">{t('games.lastLetter.againstHevaloBlurb')}</p>
          {solo.length > 1 ? (
            <ChipRadio
              label={t('games.lastLetter.kurdish')}
              value={soloDialect}
              onChange={setDialect}
              options={solo.map((d) => ({ value: d, label: dialectName(t, VARIETY[d]) }))}
            />
          ) : (
            // With one dialect there is nothing to choose, but which one it is is still said.
            <p className="muted ll-dialect">{t('games.lastLetter.inDialect', { dialect: dialectName(t, VARIETY[soloDialect]) })}</p>
          )}
          <ChipRadio
            label={t('games.lastLetter.turnTime')}
            value={turnSeconds}
            onChange={setTurnSeconds}
            options={LAST_LETTER_TURN_SECONDS.map((sec) => ({ value: sec, label: t('games.lastLetter.seconds', { count: sec }) }))}
          />
          {error && (
            <p className="wordle-notice" role="status">
              {error}
            </p>
          )}
          <Button disabled={busy} onClick={() => void againstHevalo()}>
            {busy ? t('games.starting') : t('games.play')}
          </Button>
          <RoundNote round={round} />
        </section>
      )}
    </div>
  );
}

/** The words the viewer found in a finished game, and whether that is more than they ever found alone. */
function soloRun(view: MultiView<LastLetterBoard | null>): { words: number; newBest: boolean } {
  const words = view.results?.find((r) => r.seat === view.me?.seat)?.score ?? 0;
  return { words, newBest: beatsBest(words, view.best) };
}

function Room({ id }: { id: string }): React.JSX.Element {
  const t = useT();
  const room = useGameView<LastLetterBoard | null, LastLetterOutcome>('last-letter', id, {
    deadlineOf: (v) => v.board?.turn?.endsAt ?? null,
  });
  const view = room.load.state === 'ready' ? room.load.view : null;
  const playing = useRef(false);
  // Heard and felt as the game ends, not when an old result is opened again.
  useEffect(() => {
    if (view?.status === 'active') playing.current = true;
    else if (view?.status === 'finished' && playing.current) {
      playing.current = false;
      if (!soloRun(view).newBest) return;
      haptic('celebrate');
      playLessonSound('reward');
    }
  }, [view]);
  return (
    <GameRoom
      game="last-letter"
      id={id}
      room={room}
      newPath={NEW_PATH}
      newLabel={t('games.lastLetter.name')}
      lobbyNote={(v) => {
        const s = v.settings as { dialect?: LetterDialect; turnSeconds?: number };
        return (
          <p className="ll-lobby-note muted">
            <span>{dialectName(t, VARIETY[v.dialect])}</span>
            {s.turnSeconds ? ` · ${t('games.lastLetter.seconds', { count: s.turnSeconds })}` : null}
          </p>
        );
      }}
      playing={(v) => <LastLetterBoardView view={v} skew={room.skew} move={room.move} />}
      ending={(v) => {
        const name = (seat: number): string => {
          const p = v.players.find((x) => x.seat === seat);
          return p ? multiSeatName(p, t) : t('stories.game.playerN', { seat });
        };
        const best = soloRun(v).newBest ? (
          <p className="solo-best">{t('games.race.personalBest')}</p>
        ) : v.best ? (
          <p className="muted">{t('games.best', { score: v.best })}</p>
        ) : null;
        const review = v.board ? <ChainReview board={v.board} name={name} /> : null;
        const winner = v.results?.[0];
        const hevaloWon = v.mode === 'solo' && winner && v.players.find((p) => p.seat === winner.seat)?.bot;
        const line =
          v.board?.endedBy === 'chain-full'
            ? t('games.lastLetter.chainFull')
            : hevaloWon
              ? t('games.lastLetter.hevaloWon')
              : winner && winner.seat === v.me?.seat
                ? t('games.lastLetter.lastStanding')
                : null;
        if (!line && !review && !best) return null;
        return (
          <>
            {line && <p className="muted">{line}</p>}
            {best}
            {review}
          </>
        );
      }}
      scoreOf={(r) => t('games.lastLetter.words', { count: r.score })}
    />
  );
}
