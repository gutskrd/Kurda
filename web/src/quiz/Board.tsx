import { useState } from 'react';
import { dialectDirection, meaningIn, type MultiMoveAnswer, type MultiView, type QuizBoard, type QuizOutcome } from '@kurda/shared';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { ApiResult } from '../lib/types';
import { seatNamer } from '../play/MultiRoom';
import { PartyTimer, secondsLeft } from '../party/PartyPage';
import { playError } from '../play/playApi';
import { useServerClock } from '../stories/useStoryGame';
import { RankList, RankRow } from '../ui/RankRow';

/**
 * Şeva Pirsan under way. The host's screen is the room's: the question, its clock, how many have answered and the
 * scores. Each player's phone shows the same question with four meanings to tap; once it closes, both show the right
 * one. Whatever the server has not yet revealed is not in the view at all, so nothing here hides an answer.
 */

type QuizView = MultiView<QuizBoard | null>;
type Move = (body: unknown) => Promise<ApiResult<MultiMoveAnswer<QuizBoard | null, QuizOutcome>>>;

/** The scores shown on the host's screen; the rest wait for the podium. */
const SHOWN_STANDINGS = 10;

export function QuizBoardView({ view, skew, move }: { view: QuizView; skew: number; move: Move }): React.JSX.Element | null {
  const board = view.board;
  if (!board || board.phase === 'done') return null;
  return board.role === 'player' ? <PlayerView view={view} board={board} skew={skew} move={move} /> : <HostView view={view} board={board} skew={skew} />;
}

/** The question's number and its clock, the same on every screen. */
function QuestionHead({ board, skew }: { board: QuizBoard; skew: number }): React.JSX.Element {
  const t = useT();
  const now = useServerClock(skew, true);
  const seconds = secondsLeft(board.endsAt, now);
  return (
    <div className="quiz-head">
      <p className="quiz-count muted">{t('games.quiz.questionOf', { n: board.index + 1, total: board.total })}</p>
      {board.phase === 'question' && (
        <>
          <PartyTimer startedAt={board.opensAt} endsAt={board.endsAt} now={now} low={seconds <= 5} label={t('games.quiz.timer')} />
          <p className="quiz-seconds" aria-live="off">
            {t('games.party.seconds', { count: seconds })}
          </p>
        </>
      )}
    </div>
  );
}

/** The Kurdish word asked about, in its variety's script and direction. */
function Word({ view, ku }: { view: QuizView; ku: string }): React.JSX.Element {
  const script = dialectDirection(view.dialect);
  return (
    <p className="quiz-word" lang={script.lang} dir={script.dir}>
      {ku}
    </p>
  );
}

function HostView({ view, board, skew }: { view: QuizView; board: QuizBoard; skew: number }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const name = seatNamer(view, t);
  const revealed = board.phase === 'reveal';
  return (
    <section className="quiz-board is-host" aria-label={t('games.quiz.name')}>
      {board.role === 'host' && <p className="quiz-hosting muted">{t('games.quiz.hosting')}</p>}
      <QuestionHead board={board} skew={skew} />
      {board.question && <Word view={view} ku={board.question.ku} />}
      <ol className="quiz-options">
        {(board.question?.options ?? []).map((o, i) => (
          <li key={i} className={`quiz-option${revealed && board.answer === i ? ' is-right' : ''}`}>
            <span className="quiz-option-text">
              {meaningIn(o, locale)}
              {revealed && board.answer === i && <span className="sr-only">, {t('games.quiz.rightAnswer')}</span>}
            </span>
            {revealed && board.tally && <span className="quiz-option-tally">{board.tally[i] ?? 0}</span>}
          </li>
        ))}
      </ol>
      {!revealed && (
        <p className="quiz-answered" role="status">
          {t('games.quiz.answered', { count: board.answered, total: board.players })}
        </p>
      )}
      <RankList label={t('games.quiz.scores')}>
        {board.standings.slice(0, SHOWN_STANDINGS).map((s, i) => (
          <RankRow key={s.seat} rank={i + 1} name={name(s.seat)} score={t('games.party.points', { count: s.score })} />
        ))}
      </RankList>
    </section>
  );
}

function PlayerView({ view, board, skew, move }: { view: QuizView; board: QuizBoard; skew: number; move: Move }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const mine = board.mine;
  const chosen = mine?.choice ?? null;
  const revealed = board.phase === 'reveal';
  const open = board.phase === 'question' && chosen === null;

  async function answer(choice: number): Promise<void> {
    setBusy(true);
    setNotice(null);
    const res = await move({ choice });
    setBusy(false);
    if (!res.ok) setNotice(playError(res.error, t));
  }

  const verdict = !revealed
    ? chosen !== null
      ? t('games.quiz.sent')
      : t('games.quiz.pick')
    : chosen === null
      ? t('games.quiz.missed')
      : chosen === board.answer
        ? t('games.quiz.right', { count: mine?.points ?? 0 })
        : t('games.quiz.wrong');
  const me = board.standings.find((s) => s.seat === view.me?.seat);

  return (
    <section className="quiz-board is-player" aria-label={t('games.quiz.name')}>
      <QuestionHead board={board} skew={skew} />
      {board.question && <Word view={view} ku={board.question.ku} />}
      <p className={`quiz-verdict${revealed && chosen !== null && chosen === board.answer ? ' is-right' : ''}`} role="status">
        {verdict}
      </p>
      <div className="quiz-choices" role="group" aria-label={t('games.quiz.pick')}>
        {(board.question?.options ?? []).map((o, i) => (
          <button
            key={i}
            type="button"
            className={`quiz-choice${chosen === i ? ' is-chosen' : ''}${revealed && board.answer === i ? ' is-right' : ''}`}
            aria-pressed={chosen === i}
            disabled={!open || busy}
            onClick={() => void answer(i)}
          >
            {meaningIn(o, locale)}
            {revealed && board.answer === i && <span className="sr-only">, {t('games.quiz.rightAnswer')}</span>}
          </button>
        ))}
      </div>
      {notice && (
        <p className="wordle-notice" role="status">
          {notice}
        </p>
      )}
      {me && <p className="quiz-mine muted">{t('games.party.points', { count: me.score })}</p>}
    </section>
  );
}

/** The night's end: its first three on a podium, above the places the room lists. */
export function QuizPodium({ view }: { view: QuizView }): React.JSX.Element | null {
  const t = useT();
  const name = seatNamer(view, t);
  const top = (view.results ?? []).filter((r) => r.place <= 3).slice(0, 3);
  if (top.length === 0) return null;
  return (
    <section className="quiz-podium" aria-label={t('games.quiz.podium')}>
      <ol>
        {top.map((r) => (
          <li key={r.seat} className={`quiz-step is-place-${r.place}`}>
            <span className="quiz-step-place">{r.place}</span>
            <span className="quiz-step-name">{name(r.seat)}</span>
            <span className="quiz-step-score muted">{t('games.party.points', { count: r.score })}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
