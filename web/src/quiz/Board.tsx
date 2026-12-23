import { useState } from 'react';
import { dialectDirection, quizOptions, quizOptionTexts, type MultiMoveAnswer, type MultiView, type QuizBoard, type QuizKind, type QuizOptionText, type QuizOutcome, type QuizQuestionView } from '@kurda/shared';
import { TrophyIcon } from '../components/icons';
import { useDigits, useLocale, useT } from '../i18n/I18nProvider';
import type { ApiResult } from '../lib/types';
import { seatNamer } from '../play/MultiRoom';
import { PartyTimer, secondsLeft } from '../party/PartyPage';
import { playError } from '../play/playApi';
import { useServerClock } from '../stories/useStoryGame';
import { RankList, RankRow } from '../ui/RankRow';

/**
 * Şeva Pirsan under way. The host's screen is the room's: the question, its clock, how many have answered and the
 * scores. Each player's phone shows the same question with four options to tap; once it closes, both show the right one
 * and the other side of all four, so a miss teaches too. Whatever the server has not yet revealed is not in the view at
 * all, so nothing here hides an answer.
 */

type QuizView = MultiView<QuizBoard | null>;
type Move = (body: unknown) => Promise<ApiResult<MultiMoveAnswer<QuizBoard | null, QuizOutcome>>>;

/** The scores the room sees while the night runs: only the first three, so nobody is shown up. */
const SHOWN_STANDINGS = 3;

/** What each kind of question asks. */
const ASK: Record<QuizKind, 'games.quiz.pick' | 'games.quiz.pickWord' | 'games.quiz.pickOdd' | 'lore.round.ask.complete'> = {
  meaning: 'games.quiz.pick',
  word: 'games.quiz.pickWord',
  odd: 'games.quiz.pickOdd',
  proverb: 'lore.round.ask.complete',
};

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
      {board.times > 1 && <p className="quiz-double">{t('games.quiz.double')}</p>}
      {/* the clock keeps its place once the question closes, so the options stay where they were tapped */}
      <div className={`quiz-clock${board.phase === 'question' ? '' : ' is-over'}`}>
        <PartyTimer key={board.index} startedAt={board.opensAt} endsAt={board.endsAt} now={now} low={seconds <= 5} label={t('games.quiz.timer')} />
        <p className="quiz-seconds" aria-live="off">
          {t('games.party.seconds', { count: seconds })}
        </p>
      </div>
    </div>
  );
}

/** What is asked, and what about: a Kurdish word, a meaning, or a proverb round its missing word. An odd one out has only its options. */
function Question({ view, question, answer }: { view: QuizView; question: QuizQuestionView; answer: number | null }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { lang, dir } = dialectDirection(view.dialect);
  const meaning = question.meaning ? quizOptionTexts([question.meaning], locale)[0] : null;
  return (
    <div className="quiz-question">
      <p className="quiz-ask">{t(ASK[question.kind])}</p>
      {question.kind === 'word' && <p className="quiz-word">{meaning}</p>}
      {question.kind === 'meaning' && (
        <p className="quiz-word" lang={lang} dir={dir}>
          {question.ku}
        </p>
      )}
      {question.line && (
        <p className="quiz-word is-line" lang={lang} dir={dir}>
          {question.line.before}{' '}
          <span className={`quiz-gap${answer === null ? '' : ' is-filled'}`} role="img" aria-label={answer === null ? t('lesson.ask.gap') : question.words?.[answer]}>
            {answer === null ? '…' : question.words?.[answer]}
          </span>
          {question.line.after}
        </p>
      )}
      {question.line && answer !== null && meaning && <p className="quiz-line-meaning muted">{meaning}</p>}
    </div>
  );
}

/** An option's two sides: what is picked by, and under it, once the question has closed, the same in the other language. */
function Sides({ view, option }: { view: QuizView; option: QuizOptionText }): React.JSX.Element {
  const kurdish = dialectDirection(view.dialect);
  return (
    <>
      <bdi {...(option.kurdish ? kurdish : {})}>{option.text}</bdi>
      {option.other !== null && (
        <>
          <span className="sr-only">, </span>
          <bdi className="quiz-other" {...(option.kurdish ? {} : kurdish)}>
            {option.other}
          </bdi>
        </>
      )}
    </>
  );
}

function HostView({ view, board, skew }: { view: QuizView; board: QuizBoard; skew: number }): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const locale = useLocale();
  const name = seatNamer(view, t);
  const revealed = board.phase === 'reveal';
  return (
    <section className="quiz-board is-host" aria-label={t('games.quiz.name')}>
      {board.role === 'host' && <p className="quiz-hosting muted">{t('games.quiz.hosting')}</p>}
      <QuestionHead board={board} skew={skew} />
      {board.question && <Question view={view} question={board.question} answer={board.answer} />}
      <ol className="quiz-options">
        {(board.question ? quizOptions(board.question, locale) : []).map((option, i) => (
          <li key={i} className={`quiz-option${revealed && board.answer === i ? ' is-right' : ''}`}>
            <span className="quiz-option-text">
              <Sides view={view} option={option} />
              {revealed && board.answer === i && <span className="sr-only">, {t('games.quiz.rightAnswer')}</span>}
            </span>
            {revealed && board.tally && <span className="quiz-option-tally">{digits(board.tally[i] ?? 0)}</span>}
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
      : null
    : chosen === null
      ? t('games.quiz.missed')
      : chosen === board.answer
        ? t('games.quiz.right', { count: mine?.points ?? 0 })
        : t('games.quiz.wrong');
  const me = board.standings.find((s) => s.seat === view.me?.seat);

  return (
    <section className="quiz-board is-player" aria-label={t('games.quiz.name')}>
      <QuestionHead board={board} skew={skew} />
      {board.question && <Question view={view} question={board.question} answer={board.answer} />}
      <p className={`quiz-verdict${revealed && chosen !== null ? (chosen === board.answer ? ' is-right' : ' is-wrong') : ''}`} role="status">
        {verdict}
      </p>
      <div className="quiz-choices" role="group" aria-label={t(ASK[board.question?.kind ?? 'meaning'])}>
        {(board.question ? quizOptions(board.question, locale) : []).map((option, i) => (
          <button
            key={i}
            type="button"
            className={`quiz-choice${revealed ? ' is-shown' : ''}${chosen === i ? ' is-chosen' : ''}${revealed && board.answer === i ? ' is-right' : revealed && chosen === i ? ' is-wrong' : ''}`}
            aria-pressed={chosen === i}
            disabled={!open || busy}
            onClick={() => void answer(i)}
          >
            <Sides view={view} option={option} />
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

/** The night's end: the winner named, then its first three rising onto a podium (still under Reduce Motion). */
export function QuizPodium({ view }: { view: QuizView }): React.JSX.Element | null {
  const t = useT();
  const digits = useDigits();
  const name = seatNamer(view, t);
  const top = (view.results ?? []).filter((r) => r.place <= 3).slice(0, 3);
  if (top.length === 0) return null;
  const firsts = top.filter((r) => r.place === 1);
  return (
    <section className="quiz-podium" aria-label={t('games.quiz.podium')}>
      {/* The room's headline already says "You won!" to the winner, so the podium names the winner to everyone else. */}
      {(firsts.length !== 1 || firsts[0]!.seat !== view.me?.seat) && (
        <p className="quiz-winner">
          <TrophyIcon size={22} />
          {firsts.length !== 1 ? t('games.party.sharedWin') : t('games.party.winner', { name: name(firsts[0]!.seat) })}
        </p>
      )}
      <ol>
        {top.map((r) => (
          <li key={r.seat} className={`quiz-step is-place-${r.place}`}>
            <span className="quiz-step-place">{digits(r.place)}</span>
            <span className="quiz-step-name">{name(r.seat)}</span>
            <span className="quiz-step-score muted">{t('games.party.points', { count: r.score })}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
