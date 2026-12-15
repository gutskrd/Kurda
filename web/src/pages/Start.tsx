import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  GOAL_OPTIONS,
  ROAD_DIALECTS,
  ROAD_FOR,
  ROAD_LEVELS,
  ROAD_NAME_MAX,
  ROAD_TITLE_MAX,
  ROAD_WHEN,
  defaultRoadTitle,
  isGoalOption,
  parseRoadPlan,
  roadName,
  type CompanionStatus,
  type DailyGoalStatus,
  type GoalOption,
  type RoadDialect,
  type RoadFor,
  type RoadLevel,
  type RoadWhen,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { AuthCard } from '../auth/AuthCard';
import { Button } from '../components/Button';
import { ChevronIcon } from '../components/icons';
import { useLocale, useT } from '../i18n/I18nProvider';
import { useVisitor } from '../landing/visitor';
import { useApiGet } from '../lib/useApi';
import { keepRoadDraft } from '../road/draft';
import { RoadCard } from '../road/RoadCard';
import { RoadChoices } from '../road/RoadChoices';
import { DIALECT_SAMPLES, DIALECT_WORDS, FOR_CHOICES, GOAL_WORDS, LEVEL_REPLIES, LEVEL_WORDS, WHEN_WORDS } from '../road/words';
import { rememberRoadDialect } from '../stories/prefs';
import '../road/road.css';

type Step = 'dialect' | 'for' | 'level' | 'goal' | 'when' | 'name';
const STEPS: readonly Step[] = ['dialect', 'for', 'level', 'goal', 'when', 'name'];

/** How long the seal takes to press before the page moves on. */
const SEAL_MS = 1100;

/** The first word of a display name, as a starting point for the name on the road; the learner can change it. */
function firstName(displayName: string | null | undefined): string {
  const first = (displayName ?? '').trim().split(/\s+/)[0] ?? '';
  return roadName(first) ? first : '';
}

/**
 * Build your own road (/start), before Hevalo shows anything else: which Kurdish, who it is for, where they start, how
 * many lessons a day, when in the day, and the name it carries, each chosen on its own screen with the card taking shape on the last. Seal it
 * and it is theirs: saved to the account at once, or kept in this browser until a session exists to seal it to
 * (road/RoadDraftApplier.tsx), the guest's whose first lesson comes next, and it heads Learn from the first visit.
 */
export function Start(): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const navigate = useNavigate();
  const { status, user, client, refreshUser } = useAuth();
  const visitor = useVisitor();
  const signedIn = status === 'signedIn';
  const goalNow = useApiGet<DailyGoalStatus>(signedIn && user?.road ? '/me/daily-goal' : null);
  const road = user?.road ?? null;

  const [step, setStep] = useState<Step>('dialect');
  const [back, setBack] = useState(false);
  const [dialect, setDialect] = useState<RoadDialect | null>(road?.dialect ?? null);
  const [whom, setWhom] = useState<RoadFor | null>(road?.for ?? visitor.learningFor);
  const [level, setLevel] = useState<RoadLevel | null>(road?.level ?? null);
  const [goal, setGoal] = useState<GoalOption | null>(null);
  const [when, setWhen] = useState<RoadWhen | null>(road?.when ?? null);
  const [name, setName] = useState(road?.name ?? firstName(user?.displayName));
  const [title, setTitle] = useState(road?.title ?? '');
  const [naming, setNaming] = useState(Boolean(road?.title));
  const [problem, setProblem] = useState<string | null>(null);
  const [sealing, setSealing] = useState(false);
  const [busy, setBusy] = useState(false);
  const leave = useRef<number | null>(null);
  useEffect(() => () => window.clearTimeout(leave.current ?? undefined), []);

  // An account still loading when the page opened fills in once it arrives, without undoing what was already chosen.
  const filledFor = useRef<string | null>(null);
  useEffect(() => {
    if (!user || filledFor.current === user.id) return;
    filledFor.current = user.id;
    const had = user.road ?? null;
    setDialect((d) => d ?? had?.dialect ?? null);
    setWhom((w) => w ?? had?.for ?? null);
    setLevel((l) => l ?? had?.level ?? null);
    setWhen((w) => w ?? had?.when ?? null);
    setName((n) => n || (had?.name ?? firstName(user.displayName)));
    setTitle((v) => v || (had?.title ?? ''));
    if (had?.title) setNaming(true);
  }, [user]);

  // Someone changing the road they have starts from its goal.
  const kept = goalNow.data?.goal;
  useEffect(() => {
    if (kept !== undefined && isGoalOption(kept)) setGoal((g) => g ?? kept);
  }, [kept]);

  const index = STEPS.indexOf(step);
  const go = (to: Step): void => {
    setBack(STEPS.indexOf(to) < index);
    setStep(to);
    setProblem(null);
  };
  const shownName = name.trim();
  const plan = parseRoadPlan({ name, title: title.trim() || null, dialect, for: whom, level, goal, when });

  async function seal(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!plan) {
      setProblem(roadName(name) ? t('start.title.invalid') : t('start.name.invalid'));
      return;
    }
    // Stories, games and the letters open in the Kurdish chosen from now on, account or not.
    rememberRoadDialect(plan.dialect);
    if (signedIn) {
      setBusy(true);
      const res = await client.put('/me/road', plan);
      setBusy(false);
      if (!res.ok) {
        setProblem(t('road.saveFailed'));
        return;
      }
      void refreshUser();
    } else {
      keepRoadDraft(plan);
    }
    setSealing(true);
    leave.current = window.setTimeout(() => {
      // Someone without an account goes straight to a first lesson on it (try/TryLesson.tsx), and keeps it after.
      if (signedIn) navigate('/app/learn', { state: { sealed: true } });
      else navigate('/try');
    }, SEAL_MS);
  }

  const companion: CompanionStatus = sealing ? 'success' : busy ? 'busy' : problem ? 'error' : 'idle';
  const heading = `start-${step}-title`;

  return (
    <div className="auth-wrap start-wrap">
      <AuthCard status={companion} word={sealing ? 'bravo' : 'hello'}>
        <div className="start-top">
          {index > 0 ? (
            <button type="button" className="icon-btn start-back" onClick={() => go(STEPS[index - 1]!)} aria-label={t('common.back')} disabled={sealing}>
              <ChevronIcon size={20} className="back-chevron" />
            </button>
          ) : (
            <span className="start-back" aria-hidden="true" />
          )}
          <ol className="start-steps" aria-label={t('start.step', { step: index + 1, count: STEPS.length })}>
            {STEPS.map((s, i) => (
              <li key={s} className={`start-step${i <= index ? ' is-done' : ''}`} aria-current={i === index ? 'step' : undefined} />
            ))}
          </ol>
          <span className="start-back" aria-hidden="true" />
        </div>

        <div key={step} className={`start-body${back ? ' is-back' : ''}`}>
          {step === 'dialect' && (
            <>
              <div className="auth-head">
                <h1 id={heading}>{t('start.dialect.title')}</h1>
              </div>
              <RoadChoices
                legend={t('start.dialect.title')}
                value={dialect}
                options={ROAD_DIALECTS.map((k) => {
                  const sample = k === 'unsure' ? null : DIALECT_SAMPLES[k];
                  const note = DIALECT_WORDS[k].note;
                  return { value: k, label: t(DIALECT_WORDS[k].label), note: sample ? sample.text : note ? t(note) : undefined, noteLang: sample?.lang };
                })}
                onChange={setDialect}
              />
              {/* Hevalo answers the choice; for Soranî, plainly what there is and what is still being made. */}
              <p className="start-reply" aria-live="polite">
                {dialect ? t(DIALECT_WORDS[dialect].reply) : ' '}
              </p>
              <Button block disabled={!dialect} onClick={() => go('for')}>
                {t('start.next')}
              </Button>
              {!signedIn && (
                <p className="start-account">
                  <Link to="/login" className="reach-line" state={{ from: '/app/learn' }}>
                    {t('start.haveAccount')}
                  </Link>
                </p>
              )}
            </>
          )}

          {step === 'for' && (
            <>
              <div className="auth-head">
                <h1 id={heading}>{t('landing.who.title')}</h1>
              </div>
              <RoadChoices
                legend={t('landing.who.title')}
                value={whom}
                options={ROAD_FOR.map((k) => ({ value: k, label: t(FOR_CHOICES[k].label) }))}
                onChange={setWhom}
              />
              {/* The front page's own reply, said once a choice is made; its place is kept so nothing jumps. */}
              <p className="start-reply" aria-live="polite">
                {whom ? t(FOR_CHOICES[whom].reply) : ' '}
              </p>
              <Button block disabled={!whom} onClick={() => go('level')}>
                {t('start.next')}
              </Button>
            </>
          )}

          {step === 'level' && (
            <>
              <div className="auth-head">
                <h1 id={heading}>{t('start.level.title')}</h1>
              </div>
              <RoadChoices
                legend={t('start.level.title')}
                value={level}
                options={ROAD_LEVELS.map((k) => ({ value: k, label: t(LEVEL_WORDS[k].label), note: t(LEVEL_WORDS[k].note) }))}
                onChange={setLevel}
              />
              <p className="start-reply" aria-live="polite">
                {level ? t(LEVEL_REPLIES[level]) : ' '}
              </p>
              <Button block disabled={!level} onClick={() => go('goal')}>
                {t('start.next')}
              </Button>
            </>
          )}

          {step === 'goal' && (
            <>
              <div className="auth-head">
                <h1 id={heading}>{t('start.goal.title')}</h1>
                <p>{t('start.goal.body')}</p>
              </div>
              <RoadChoices
                legend={t('start.goal.title')}
                value={goal}
                options={GOAL_OPTIONS.map((g) => ({ value: g, label: t(GOAL_WORDS[g].label), note: t(GOAL_WORDS[g].note) }))}
                onChange={setGoal}
              />
              <Button block disabled={!goal} onClick={() => go('when')}>
                {t('start.next')}
              </Button>
            </>
          )}

          {step === 'when' && (
            <>
              <div className="auth-head">
                <h1 id={heading}>{t('start.when.title')}</h1>
                <p>{t('start.when.body')}</p>
              </div>
              <RoadChoices legend={t('start.when.title')} value={when} options={ROAD_WHEN.map((w) => ({ value: w, label: t(WHEN_WORDS[w]) }))} onChange={setWhen} />
              <Button block disabled={!when} onClick={() => go('name')}>
                {t('start.next')}
              </Button>
            </>
          )}

          {step === 'name' && whom && (
            <form onSubmit={seal} noValidate>
              <div className="auth-head">
                <h1 id={heading}>{t('start.name.title')}</h1>
                <p>{t('start.name.body')}</p>
              </div>
              <RoadCard road={{ name: shownName, title: title.trim() || null, for: whom }} goal={goal} sealed={sealing} />
              <div className="field">
                <label className="field-label" htmlFor="start-name">
                  {t('start.name.label')}
                </label>
                <input
                  id="start-name"
                  className="input"
                  value={name}
                  maxLength={ROAD_NAME_MAX}
                  autoComplete="given-name"
                  autoFocus
                  disabled={sealing}
                  aria-invalid={problem ? true : undefined}
                  aria-describedby="start-name-hint"
                  onChange={(e) => {
                    setName(e.target.value);
                    setProblem(null);
                  }}
                />
                <span className="field-hint" id="start-name-hint">
                  {t('road.private')}
                </span>
              </div>
              {naming ? (
                <div className="field">
                  <label className="field-label" htmlFor="start-title">
                    {t('start.title.label')}
                  </label>
                  <input
                    id="start-title"
                    className="input"
                    value={title}
                    maxLength={ROAD_TITLE_MAX}
                    placeholder={shownName ? defaultRoadTitle(shownName, locale) : undefined}
                    autoComplete="off"
                    disabled={sealing}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setProblem(null);
                    }}
                  />
                </div>
              ) : (
                <button type="button" className="link-btn start-rename" onClick={() => setNaming(true)} disabled={sealing}>
                  {t('start.title.change')}
                </button>
              )}
              {problem && (
                <p className="field-problem" role="alert">
                  {problem}
                </p>
              )}
              <Button type="submit" block disabled={busy || sealing || !shownName}>
                {sealing ? t('start.sealed') : t('start.seal')}
              </Button>
            </form>
          )}
        </div>
      </AuthCard>
    </div>
  );
}
