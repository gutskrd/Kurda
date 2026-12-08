import { useEffect, useRef, useState } from 'react';
// Soranî riddles in a typeface made for Arabic script.
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  RIDDLE_XP,
  dialectDirection,
  insertAtSelection,
  riddleXp,
  typingKeys,
  type RiddleDetail,
  type RiddleGuessResult,
  type RiddleNear,
  type RiddleHint,
  type RiddleState,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { ArrowIcon, CheckIcon, HintIcon } from '../components/icons';
import { ErrorState, Loading } from '../components/states';
import { useLocale, usePageMeta, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { KeyBar } from '../keyboard/KeyBar';
import { describeError } from '../lib/api';
import { haptic } from '../lib/haptics';
import { playLessonSound } from '../lib/sounds';
import { RIDDLES, answerPath, inReaderLanguage, inVariety, rememberVisitorRiddle, riddlePath, useReaderLanguage, visitorRiddle } from './api';
import { CATEGORY_KEY, DIFFICULTY_KEY } from './labels';
import { ChallengeButton, GuestNote, Translated } from './LoreParts';
import '../styles/stories.css';
import './lore.css';

type Load = { state: 'loading' } | { state: 'ready'; riddle: RiddleDetail } | { state: 'gone' } | { state: 'error'; message: string };

/** How a near guess is told, by how it was near. */
const NEAR_KEY: Record<RiddleNear, MessageKey> = {
  close: 'lore.riddle.near',
  spelling: 'lore.riddle.spelling',
  language: 'lore.riddle.inKurdish',
};

/** What the answer page receives from here: a right guess's answer and pay, or a confirmed reveal. */
export type AnswerArrival = { solved: Extract<RiddleGuessResult, { correct: true }> } | { reveal: true };

/**
 * A riddle (/app/learn/riddles/:slug), open to everyone: the question in Kurdish with its translation a tap away, a
 * guess the server judges, hints fetched one at a time, and Show the answer, which confirms and opens the answer page.
 * Nothing on the page holds an untaken hint, the answer or its explanation. A visitor's progress is kept in the tab
 * (api.ts), and their taken hints are refetched one by one on return.
 */
export function RiddlePage(): React.JSX.Element {
  const { slug = '' } = useParams();
  return <RiddleLoader key={slug} slug={slug} />;
}

function RiddleLoader({ slug }: { slug: string }): React.JSX.Element {
  const t = useT();
  const { client, status } = useAuth();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (status === 'restoring') return;
    let live = true;
    setLoad({ state: 'loading' });
    void client.get<{ riddle: RiddleDetail }>(`/riddles/${encodeURIComponent(slug)}`).then((res) => {
      if (!live) return;
      if (res.ok && res.data.riddle) setLoad({ state: 'ready', riddle: res.data.riddle });
      // Unpublished looks the same as never published.
      else if (!res.ok && res.error.status === 404) setLoad({ state: 'gone' });
      else if (!res.ok) setLoad({ state: 'error', message: describeError(res.error, t) });
    });
    return () => {
      live = false;
    };
  }, [client, slug, status, nonce, t]);

  return (
    <div className="container lore-page lore-riddle-page">
      <Link to={load.state === 'ready' ? inVariety(RIDDLES, load.riddle.dialect) : RIDDLES} className="back-link">
        <ArrowIcon size={16} />
        {t('lore.riddle.back')}
      </Link>
      {load.state === 'loading' && <Loading label={t('lore.riddle.loading')} />}
      {load.state === 'gone' && <ErrorState title={t('lore.riddle.goneTitle')} message={t('lore.riddle.gone')} />}
      {load.state === 'error' && <ErrorState message={load.message} onRetry={() => setNonce((n) => n + 1)} />}
      {load.state === 'ready' && <Riddle riddle={load.riddle} />}
    </div>
  );
}

function Riddle({ riddle }: { riddle: RiddleDetail }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { client, status } = useAuth();
  const signedIn = status === 'signedIn';
  const location = useLocation();
  const { lang, dir } = dialectDirection(riddle.dialect);
  usePageMeta(t('meta.riddle.title'), t('meta.riddles.description'));
  const tr = useReaderLanguage(riddle.translations, locale, riddle.dialect);
  const [showTr, setShowTr] = useState(false);
  const [state, setState] = useState<RiddleState>(() => (signedIn ? riddle.state : (visitorRiddle(riddle.slug)?.state ?? 'new')));
  const [hints, setHints] = useState<RiddleHint[]>(riddle.hintsUsed);
  const [hintBusy, setHintBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // A returning visitor sees the hints they took in this tab, refetched one by one.
  useEffect(() => {
    if (signedIn) return;
    const taken = Math.min(visitorRiddle(riddle.slug)?.hints ?? 0, riddle.hintCount);
    if (taken === 0) return;
    let live = true;
    void (async () => {
      const got: RiddleHint[] = [];
      for (let index = 0; index < taken; index++) {
        const res = await client.post<{ hint: RiddleHint }>(`/riddles/${encodeURIComponent(riddle.slug)}/hint`, { index });
        if (!res.ok) break;
        got.push(res.data.hint);
      }
      if (live) setHints(got);
    })();
    return () => {
      live = false;
    };
  }, [client, signedIn, riddle.slug, riddle.hintCount]);

  async function takeHint(): Promise<void> {
    const index = hints.length;
    if (index >= riddle.hintCount || hintBusy) return;
    setHintBusy(true);
    setProblem(null);
    const res = await client.post<{ hint: RiddleHint }>(`/riddles/${encodeURIComponent(riddle.slug)}/hint`, { index });
    setHintBusy(false);
    if (!res.ok) {
      setProblem(describeError(res.error, t));
      return;
    }
    setHints((h) => [...h.filter((x) => x.index !== res.data.hint.index), res.data.hint].sort((a, b) => a.index - b.index));
    if (state === 'new') setState('trying');
    if (!signedIn) rememberVisitorRiddle(riddle.slug, { hints: index + 1, state: 'trying' });
  }

  const done = state === 'solved' || state === 'revealed';
  // A visitor arriving directly, such as from a challenge, sees the guest note once; the list already showed it.
  const cameFromList = (location.state as { fromList?: boolean } | null)?.fromList === true;

  return (
    <article className="lore-riddle" aria-labelledby="lore-question">
      <p className="story-meta lore-meta">
        <span className="lore-kind" lang={locale === 'ckb' ? 'ckb' : 'ku'}>
          {t('lore.shelf.riddles.name')}
        </span>
        <span>{t(DIFFICULTY_KEY[riddle.difficulty])}</span>
        <span>{t(CATEGORY_KEY[riddle.category])}</span>
      </p>
      <h1 id="lore-question" className="lore-question lore-display" lang={lang} dir={dir}>
        {riddle.question}
      </h1>
      {tr && (
        <div className="lore-question-tr">
          <button type="button" className="link-btn lore-tr-toggle" aria-expanded={showTr} aria-controls="lore-question-translation" onClick={() => setShowTr((s) => !s)}>
            {showTr ? t('lore.hideTranslation') : t('lore.showTranslation')}
          </button>
          <div id="lore-question-translation" hidden={!showTr}>
            {showTr && <Translated locale={tr.locale}>{tr.value.question}</Translated>}
          </div>
        </div>
      )}

      {done ? (
        <section className={`lore-done is-${state}`} aria-labelledby="lore-done-title">
          <h2 id="lore-done-title" className="lore-done-title">
            {state === 'solved' && <CheckIcon size={18} />}
            {state === 'solved' ? t('lore.riddle.solvedAlready') : t('lore.riddle.revealedAlready')}
          </h2>
          <Link to={answerPath(riddle.slug)} className="btn btn-primary">
            {t('lore.riddle.seeAnswer')}
          </Link>
        </section>
      ) : (
        <>
          <GuessForm riddle={riddle} hintsTaken={hints.length} onWrong={() => state === 'new' && setState('trying')} />
          <Hints riddle={riddle} hints={hints} busy={hintBusy} onTake={() => void takeHint()} />
          {problem && (
            <p className="msg msg-error" role="alert">
              {problem}
            </p>
          )}
          <Reveal riddle={riddle} />
        </>
      )}

      <footer className="lore-riddle-foot">
        <ChallengeButton question={riddle.question} path={riddlePath(riddle.slug)} />
        {!signedIn && status !== 'restoring' && !cameFromList && <GuestNote message="lore.riddles.guest" />}
      </footer>
    </article>
  );
}

/**
 * The guess, typed in Kurdish with a key bar for missing letters and judged by the server. A wrong guess stays to be
 * edited; a right one opens the answer page on the solve.
 */
function GuessForm({ riddle, hintsTaken, onWrong }: { riddle: RiddleDetail; hintsTaken: number; onWrong: () => void }): React.JSX.Element {
  const t = useT();
  const { client, status } = useAuth();
  const signedIn = status === 'signedIn';
  const navigate = useNavigate();
  const { lang, dir } = dialectDirection(riddle.dialect);
  const [guess, setGuess] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(0);
  const [tried, setTried] = useState<string | null>(null);
  // How near the last wrong guess was, shown instead of a plain "not quite".
  const [near, setNear] = useState<RiddleNear | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const locale = useLocale();
  const field = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  // Restore the caret after a key bar letter once the field has it.
  useEffect(() => {
    const at = caret.current;
    if (at === null) return;
    caret.current = null;
    field.current?.focus();
    field.current?.setSelectionRange(at, at);
  }, [guess]);

  const insert = (letter: string): void => {
    const el = field.current;
    const at = el ? { start: el.selectionStart ?? guess.length, end: el.selectionEnd ?? guess.length } : { start: guess.length, end: guess.length };
    const next = insertAtSelection(guess, at, letter);
    caret.current = next.caret;
    setGuess(next.text);
  };

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const text = guess.trim();
    if (!text || busy || text === tried) return;
    setBusy(true);
    setProblem(null);
    // The interface language, so a guess that is the answer in it is told to answer in Kurdish.
    const res = await client.post<RiddleGuessResult>(`/riddles/${encodeURIComponent(riddle.slug)}/guess`, { guess: text, locale });
    setBusy(false);
    if (!res.ok) {
      setProblem(describeError(res.error, t));
      return;
    }
    if (res.data.correct) {
      haptic('celebrate');
      playLessonSound('reward');
      if (!signedIn) rememberVisitorRiddle(riddle.slug, { state: 'solved' });
      const arrival: AnswerArrival = { solved: res.data };
      navigate(answerPath(riddle.slug), { state: arrival });
      return;
    }
    haptic('wrong');
    setNear(res.data.near ?? null);
    setTried(text);
    setWrong((n) => n + 1);
    onWrong();
    if (!signedIn) rememberVisitorRiddle(riddle.slug, { state: 'trying' });
    field.current?.select();
  }

  const hintsLeft = riddle.hintCount - hintsTaken;
  const nearLine = near ? t(NEAR_KEY[near]) : null;
  const verdict =
    wrong === 0
      ? ''
      : (nearLine ?? (wrong === 1 ? t('lore.riddle.wrong.first') : hintsLeft > 0 ? t('lore.riddle.wrong.hint') : t('lore.riddle.wrong.again')));
  const full = RIDDLE_XP[riddle.difficulty];
  const half = riddleXp(riddle.difficulty, { hintsUsed: 1, guesses: 1, revealed: false });

  return (
    <form className="lore-guess" onSubmit={(e) => void submit(e)} noValidate>
      <label htmlFor="lore-guess-input" className="lore-guess-label">
        {t('lore.riddle.yourGuess')}
      </label>
      <div className="lore-guess-row">
        <input
          id="lore-guess-input"
          ref={field}
          className="input lore-guess-input"
          value={guess}
          onChange={(e) => setGuess(e.target.value)}
          lang={lang}
          dir={dir}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-describedby="lore-guess-help lore-guess-verdict"
          maxLength={240}
        />
        <Button type="submit" disabled={busy || guess.trim() === '' || guess.trim() === tried}>
          {t('lore.riddle.guess')}
        </Button>
      </div>
      <KeyBar keys={typingKeys(riddle.dialect)} onKey={insert} disabled={busy} lang={lang} dir={dir} />
      <p id="lore-guess-help" className="lore-help">
        {t('lore.riddle.help')}
      </p>
      <p id="lore-guess-verdict" className={`lore-verdict${wrong > 0 ? ' is-wrong' : ''}`} aria-live="polite">
        {verdict}
      </p>
      {problem && (
        <p className="msg msg-error" role="alert">
          {problem}
        </p>
      )}
      {signedIn && <p className="lore-pays">{hintsTaken > 0 ? t('lore.riddle.paysAfterHint', { xp: half }) : t('lore.riddle.pays', { xp: full, half })}</p>}
    </form>
  );
}

/** The hints taken, each unfolding in place, and the button for the next while there is one. */
function Hints({ riddle, hints, busy, onTake }: { riddle: RiddleDetail; hints: RiddleHint[]; busy: boolean; onTake: () => void }): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const { lang, dir } = dialectDirection(riddle.dialect);
  if (riddle.hintCount === 0) return null;
  const left = riddle.hintCount - hints.length;
  return (
    <section className="lore-hints" aria-labelledby="lore-hints-title">
      <h2 id="lore-hints-title" className="sr-only">
        {t('lore.riddle.hints')}
      </h2>
      {hints.length > 0 && (
        <ol className="lore-hint-list">
          {hints.map((h) => {
            const tr = inReaderLanguage(h.translations, locale, riddle.dialect);
            return (
              <li key={h.index} className="lore-hint">
                <span className="lore-hint-n" aria-hidden="true">
                  <HintIcon size={16} />
                </span>
                <div className="lore-hint-body">
                  <p className="sr-only">{t('lore.riddle.hintN', { n: h.index + 1, total: riddle.hintCount })}</p>
                  <p className="lore-hint-text" lang={lang} dir={dir}>
                    {h.text}
                  </p>
                  {tr && <Translated locale={tr.locale}>{tr.value}</Translated>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {left > 0 && (
        <p className="lore-hint-ask">
          <Button variant="secondary" onClick={onTake} disabled={busy}>
            <HintIcon size={18} />
            {hints.length === 0 ? t('lore.riddle.hint') : t('lore.riddle.anotherHint')}
          </Button>
          <span className="lore-hint-left">{t('lore.riddle.hintsLeft', { count: left })}</span>
        </p>
      )}
    </section>
  );
}

/** Show the answer: a confirmation here, then the answer page. */
function Reveal({ riddle }: { riddle: RiddleDetail }): React.JSX.Element {
  const t = useT();
  const { status } = useAuth();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const sure = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (asking) sure.current?.focus();
  }, [asking]);

  const reveal = (): void => {
    const arrival: AnswerArrival = { reveal: true };
    navigate(answerPath(riddle.slug), { state: arrival });
  };

  if (!asking) {
    return (
      <p className="lore-reveal">
        <button type="button" className="link-btn" onClick={() => setAsking(true)}>
          {t('lore.riddle.showAnswer')}
        </button>
      </p>
    );
  }
  return (
    <div className="lore-confirm" role="group" aria-labelledby="lore-confirm-text">
      <p id="lore-confirm-text">{status === 'signedIn' ? t('lore.riddle.confirm.signedIn') : t('lore.riddle.confirm')}</p>
      <div className="lore-confirm-actions">
        <button ref={sure} type="button" className="btn btn-primary" onClick={reveal}>
          {t('lore.riddle.confirm.yes')}
        </button>
        <Button variant="ghost" onClick={() => setAsking(false)}>
          {t('lore.riddle.confirm.no')}
        </Button>
      </div>
    </div>
  );
}
