import { Link, useSearchParams } from 'react-router-dom';
import { QUIZ_SEATS_PLUS, learnGame, playerRoom, type MultiView, type QuizBoard, type QuizOutcome } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { UsersIcon } from '../components/icons';
import { Loading } from '../components/states';
import { GameArt } from '../games/GameArt';
import { isKnownAdult, isPlusMember } from '../gifts/nudges';
import { GameHead, stageTone } from '../games/GameHead';
import { groupDialects, useMpAvailability } from '../games/mpAvailability';
import { useDigits, useT } from '../i18n/I18nProvider';
import { dialectName } from '../learn/map';
import { InviteForm } from '../play/InviteSheet';
import { GameRoom } from '../play/MultiRoom';
import { useGameView } from '../play/useGameView';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { QuizBoardView, QuizPodium } from './Board';
import '../learn/path.css';
import './quiz.css';

const PATH = '/app/games/quiz';
const TONE = learnGame('quiz').tone;
const STEPS = ['games.quiz.how.host', 'games.quiz.how.answer', 'games.quiz.how.podium'] as const;

type View = MultiView<QuizBoard | null>;

/**
 * Şeva Pirsan, the quiz night (/app/games/quiz): one person hosts on a screen the room can see, everyone else answers
 * on their own phone, unless the host chose to play along and no one presents. Without an id it shows the start; with
 * one, the room (play/MultiRoom.tsx). How many a room seats is the server's to say, from the host's membership.
 */
export function Quiz(): React.JSX.Element {
  const [params] = useSearchParams();
  const t = useT();
  const id = params.get('id');
  return (
    <div className={`container game-page quiz-page gs lp-tone-${TONE}`} style={stageTone('quiz')}>
      <GameHead game="quiz" title={t('games.quiz.name')} meaning={t('games.quiz.meaning')} />
      {id ? <Room key={id} id={id} /> : <Start />}
    </div>
  );
}

/**
 * The one line a host who is not a member is shown about bigger rooms: what membership gives, and a link to read about
 * it. Only to a known adult while the Hevalo+ page is open; it asks nothing, and the server sizes rooms whatever it says.
 */
export function PlusSeatsLine(): React.JSX.Element | null {
  const t = useT();
  const { user } = useAuth();
  if (!PLUS_PAGE_OPEN || !isKnownAdult(user) || isPlusMember(user)) return null;
  return (
    <p className="quiz-plus-line muted">
      {t('games.quiz.plusSeats', { count: QUIZ_SEATS_PLUS })} <Link to="/app/plus?from=host" className="reach-line">{t('games.quiz.plusLink')}</Link>
    </p>
  );
}

function Start(): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const offers = useMpAvailability('quiz');
  if (offers === null) return <Loading />;
  if (groupDialects(offers).length === 0) {
    return (
      <div className="state quiz-not-offered">
        <UsersIcon size={32} />
        <p>{t('games.quiz.notOffered')}</p>
        <Link to="/app/games" className="btn btn-secondary">
          {t('games.back')}
        </Link>
      </div>
    );
  }
  return (
    <div className="quiz-start">
      <div className="gs-hero">
        <GameArt game="quiz" size={160} moving />
        <p className="gs-hero-line">{t('games.quiz.blurb')}</p>
      </div>
      <section className="quiz-panel" aria-labelledby="quiz-how">
        <h2 id="quiz-how" className="quiz-panel-title">
          {t('games.party.howTitle')}
        </h2>
        <ol className="party-steps">
          {STEPS.map((key, i) => (
            <li key={key} className="party-step">
              <span className="party-step-n" aria-hidden="true">
                {digits(i + 1)}
              </span>
              <span>{t(key)}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="quiz-panel" aria-labelledby="quiz-host">
        <h2 id="quiz-host" className="quiz-panel-title">
          {t('games.quiz.host')}
        </h2>
        <InviteForm target={{ kind: 'new', game: 'quiz' }} lockGame heading={false} />
        <PlusSeatsLine />
      </section>
    </div>
  );
}

function Room({ id }: { id: string }): React.JSX.Element {
  const t = useT();
  const room = useGameView<QuizBoard | null, QuizOutcome>('quiz', id, { deadlineOf: (v) => (v.board && v.board.phase !== 'done' ? v.board.endsAt : null) });
  return (
    <GameRoom
      game="quiz"
      id={id}
      room={room}
      newPath={PATH}
      newLabel={t('games.quiz.name')}
      lobbyNote={(v) => <LobbyNote view={v} />}
      hostNote={false}
      playing={(v) => <QuizBoardView view={v} skew={room.skew} move={room.move} />}
      ending={(v) => <QuizPodium view={v} />}
      scoreOf={(r) => t('games.party.points', { count: r.score })}
    />
  );
}

/** The room's settings for those waiting, how many players it seats, and to its host, when the room is not a member's, the one line about bigger rooms. */
function LobbyNote({ view }: { view: View }): React.JSX.Element {
  const t = useT();
  const s = view.settings as { questions?: number };
  const players = playerRoom(view);
  return (
    <div className="quiz-lobby-note">
      <p className="muted">
        <span lang={view.dialect === 'ckb' ? 'ckb' : 'ku'}>{dialectName(view.dialect === 'ckb' ? 'sorani' : 'kurmanci')}</span>
        {s.questions ? ` · ${t('stories.setup.questionCount', { count: s.questions })}` : null}
        {` · ${t('games.quiz.seats', { count: players })}`}
      </p>
      {view.isHost && players < QUIZ_SEATS_PLUS && <PlusSeatsLine />}
    </div>
  );
}
