/**
 * The card a tapped stop on the course path opens: what the stop is, how far along it is, one thing to do next, and
 * what that pays.
 */
import { Link } from 'react-router-dom';
import { TOPIC_STARS, continues, lessonXpRange } from '@kurda/shared';
import { LinkButton } from '../components/Button';
import { BookIcon, CheckIcon, LockIcon } from '../components/icons';
import { useDigits, useLocale, useT } from '../i18n/I18nProvider';
import { useDarkPage } from '../theme/useDarkPage';
import { lessonStates } from './map';
import { AppleRow } from './PathRing';
import { WaxLegend } from './PathScene';
import { goes, lessonHref, type Stop, type Unit } from './pathStops';
import type { PracticeDue, SkillNode } from './types';

/**
 * The card a tapped stop opens: what it is, progress, one thing to do next, and what it pays. A locked skill says what
 * opens it; a topic with rounds played shows its apples and round; a chapter's story says the chapter is complete.
 */
export function StopCard({
  stop,
  unit,
  courseId,
  home,
  review,
  titleId,
  onTips,
}: {
  stop: Stop;
  unit: Unit;
  courseId: string;
  /** Where a lesson opened from here returns to. */
  home: string | null;
  review: PracticeDue | null;
  titleId: string;
  onTips: (skills: SkillNode[], label: string) => void;
}): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const locale = useLocale();
  const dark = useDarkPage();
  const reviewHref = review?.open ? `/app/learn/review/${encodeURIComponent(review.open)}` : '/app/learn/review';
  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);

  if (stop.kind === 'review') {
    return (
      <>
        <p className="lp-pop-eyebrow">{t('review.title')}</p>
        <h3 className="lp-pop-title" id={titleId}>
          {t('coursemap.review.due', { count: stop.due })}
        </h3>
        <p className="lp-pop-line">{t('coursemap.review.why')}</p>
        <LinkButton to={reviewHref} block>
          {review?.open ? t('review.continue') : t('review.start')}
        </LinkButton>
      </>
    );
  }

  if (stop.kind === 'trophy') {
    return (
      <>
        <p className="lp-pop-eyebrow">{t('coursemap.unit', { n: unit.number })}</p>
        <h3 className="lp-pop-title" id={titleId}>
          {stop.earned ? t('coursemap.trophy.done') : t('coursemap.trophy.title')}
        </h3>
        <p className="lp-pop-line">
          {stop.earned ? t('coursemap.trophy.doneWhy', { unit: unit.title }) : t('coursemap.trophy.how', { unit: unit.title })}
        </p>
        {stop.earned && (
          <LinkButton to={reviewHref} variant="secondary" block>
            {t('review.practise')}
          </LinkButton>
        )}
      </>
    );
  }

  if (stop.kind === 'story') {
    return (
      <>
        <p className="lp-pop-eyebrow">{t('coursemap.unit', { n: unit.number })}</p>
        {/* The chapter's prize, in gold. */}
        {stop.open && (
          <p className="lp-pop-won" data-testid="lp-chapter-complete">
            <CheckIcon size={14} weight="bold" />
            {t('coursemap.trophy.done')}
          </p>
        )}
        <h3 className="lp-pop-title" id={titleId}>
          {t('coursemap.story.title')}
        </h3>
        <p className="lp-pop-tale" lang="ku" dir="ltr">
          {stop.title}
        </p>
        <p className="lp-pop-line">{stop.open ? t('coursemap.story.open') : t('coursemap.story.shut')}</p>
        {!stop.open && <p className="lp-pop-line">{t('coursemap.unitDone', { done: number(unit.done), total: number(unit.total) })}</p>}
        {stop.open && (
          <div className="lp-pop-go">
            <LinkButton to={`/app/learn/stories/${encodeURIComponent(stop.slug)}`} block>
              {t('coursemap.story.read')}
            </LinkButton>
            <LinkButton to={reviewHref} variant="secondary" block>
              {t('review.practise')}
            </LinkButton>
          </div>
        )}
      </>
    );
  }

  const { skill } = stop;
  const states = lessonStates(skill);
  // The round being played: its lessons finished, and once a topic has an apple, those of its next round.
  const share = stop.lessonsTotal > 0 ? Math.round(((stop.rounds > 0 ? stop.pieces : stop.lessonsDone) / stop.lessonsTotal) * 100) : 0;
  const action =
    stop.state === 'locked' || !stop.launch
      ? null
      : stop.finish === 'refresh'
        ? { to: reviewHref, label: t('coursemap.refreshLink'), again: null }
        : {
            to: lessonHref(stop.launch, courseId),
            label: stop.state === 'done' ? t('coursemap.again') : continues(stop) ? t('learn.continue') : t('learn.start'),
            // The lesson was finished before: a replay, which pays less.
            again: skill.lessons.find((l) => l.lessonId === stop.launch)?.completed ?? stop.state === 'done',
          };
  // What the lesson pays, from the server's own numbers (@kurda/shared xp.ts).
  const xp = action && action.again !== null ? lessonXpRange(action.again) : null;
  const tips = skill.hasGrammar && (
    <button type="button" className="btn btn-ghost btn-sm lp-pop-tips" onClick={() => onTips([skill], t('coursemap.tipsFor', { skill: skill.title }))}>
      <BookIcon size={18} />
      {t('coursemap.tips')}
    </button>
  );
  // A topic to play now: its name, which lesson or round is next, and one button that says what it pays.
  if (action && goes(stop)) {
    const at = skill.lessons.findIndex((l) => l.lessonId === stop.launch);
    // A finished topic is played again in rounds, so it says which round; any other says which lesson is next.
    const where =
      stop.state === 'done' && stop.rounds > 0
        ? stop.rounds >= TOPIC_STARS
          ? t('coursemap.roundsDone', { last: TOPIC_STARS })
          : t('coursemap.round', { round: stop.rounds + 1, last: TOPIC_STARS, done: stop.pieces, total: stop.lessonsTotal })
        : at >= 0
          ? t('coursemap.lessonOf', { n: number(at + 1), total: number(skill.lessons.length) })
          : null;
    return (
      <>
        <p className="lp-pop-eyebrow">
          {t('coursemap.unit', { n: unit.number })} · {unit.title}
        </p>
        <h3 className="lp-pop-title" id={titleId}>
          {skill.title}
        </h3>
        {where && <p className="lp-pop-line">{where}</p>}
        {stop.rounds > 0 && <AppleRow rounds={stop.rounds} />}
        {stop.state === 'done' && <WaxLegend dark={dark} />}
        <LinkButton to={action.to} state={{ title: skill.title, from: home }} block className="lp-pop-start">
          <span>{action.label}</span>
          {xp && <span className="lp-pop-start-xp">{t(action.again ? 'coursemap.xp.again' : 'coursemap.xp.first', { min: number(xp.min), max: number(xp.max) })}</span>}
        </LinkButton>
        {tips}
      </>
    );
  }
  return (
    <>
      <p className="lp-pop-eyebrow">
        {t('coursemap.unit', { n: unit.number })} · {unit.title}
      </p>
      <h3 className="lp-pop-title" id={titleId}>
        {skill.title}
      </h3>
      {/* What it teaches: its lessons, each a way in once open. */}
      {skill.lessons.length > 0 && (
        <ol className="lp-parts">
          {skill.lessons.map((lesson, i) => {
            const state = states[i]!;
            const mark = (
              <span className="lp-part-mark" aria-hidden="true">
                {state === 'done' ? <CheckIcon size={14} weight="bold" /> : state === 'locked' ? <LockIcon size={13} /> : digits(i + 1)}
              </span>
            );
            const words = (
              <>
                {mark}
                <span className="lp-part-title">{lesson.title}</span>
                <span className="sr-only">, {t(state === 'done' ? 'coursemap.lesson.done' : state === 'next' ? 'coursemap.lesson.next' : 'coursemap.lesson.locked')}</span>
              </>
            );
            return (
              <li key={lesson.lessonId} className={`lp-part is-${state}`}>
                {state === 'locked' ? (
                  <span className="lp-part-row">{words}</span>
                ) : (
                  <Link className="lp-part-row" to={lessonHref(lesson.lessonId, courseId)} state={{ title: lesson.title, from: home }}>
                    {words}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {stop.lessonsTotal > 0 && stop.state !== 'locked' && (
        <div className="lp-pop-progress">
          {stop.rounds > 0 && <AppleRow rounds={stop.rounds} />}
          {stop.rounds < TOPIC_STARS && (
            <div className="lp-bar" aria-hidden="true">
              <span style={{ width: `${share}%` }} />
            </div>
          )}
          <span>
            {stop.rounds >= TOPIC_STARS
              ? t('coursemap.roundsDone', { last: TOPIC_STARS })
              : stop.rounds > 0
                ? t('coursemap.round', { round: stop.rounds + 1, last: TOPIC_STARS, done: stop.pieces, total: stop.lessonsTotal })
                : t('coursemap.progress', { done: stop.lessonsDone, total: stop.lessonsTotal })}
          </span>
        </div>
      )}
      {stop.state === 'done' && stop.rounds > 0 && <p className="lp-pop-line">{t(stop.rounds >= TOPIC_STARS ? 'coursemap.roundsAll' : 'coursemap.roundsWhy')}</p>}
      {stop.state === 'done' && <WaxLegend dark={dark} />}
      {stop.state === 'done' && (
        <p className="lp-pop-line">
          {stop.finish === 'refresh' ? t('coursemap.refreshWhy') : t('coursemap.strength', { percent: skill.strength })}
        </p>
      )}
      {stop.state === 'locked' && (
        <p className="lp-pop-line">{stop.after ? t('coursemap.lockedAfter', { title: stop.after.title }) : t('coursemap.state.locked')}</p>
      )}
      {stop.state !== 'locked' && !stop.launch && <p className="lp-pop-line">{t('coursemap.notYet')}</p>}
      {action && (
        <div className="lp-pop-go">
          <LinkButton to={action.to} state={{ title: skill.title, from: home }} block>
            {action.label}
          </LinkButton>
          {xp && (
            <span className="lp-pop-xp">
              {t(action.again ? 'coursemap.xp.again' : 'coursemap.xp.first', { min: number(xp.min), max: number(xp.max) })}
            </span>
          )}
        </div>
      )}
      {tips}
    </>
  );
}
