import { CIRCLE_MAX, goalShare, type TogetherCircle, type TogetherGoal, type TogetherPerson } from '@kurda/shared';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { CheckIcon, GemIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import { goalLine } from './words';

/** One person's face in a circle: ringed once they have learned this week, faded and marked while an ask waits for an answer. */
function Face({ person }: { person: TogetherPerson }): React.JSX.Element {
  const t = useT();
  const state = !person.joined ? t('together.waiting') : person.helped ? t('together.helped') : t('together.notHelped');
  const name = person.you ? t('together.you') : person.name;
  return (
    <li className={`together-face${person.helped ? ' is-helped' : ''}${person.joined ? '' : ' is-asked'}`}>
      <span className="together-face-pic">
        <Avatar url={person.avatarUrl} glyphSize={20} />
        {person.helped && (
          <span className="together-face-tick" aria-hidden="true">
            <CheckIcon size={12} />
          </span>
        )}
      </span>
      <span className="together-face-name">{name}</span>
      <span className={person.joined ? 'sr-only' : 'together-face-state'}>{state}</span>
    </li>
  );
}

/** A week's shared goal: the bar, the count in words, and the learner's own part of it. */
function GoalBar({ goal, number }: { goal: TogetherGoal; number: (n: number) => string }): React.JSX.Element {
  const t = useT();
  const line = goalLine(goal, t, number);
  const share = goal.kind === 'days' ? t('together.share.days', { count: number(goal.yourShare) }) : t('together.share.lessons', { count: number(goal.yourShare) });
  return (
    <div className="together-goal">
      <div
        className={`together-bar${goal.done ? ' is-done' : ''}`}
        role="progressbar"
        aria-label={line}
        aria-valuemin={0}
        aria-valuemax={goal.target}
        aria-valuenow={goal.progress}
      >
        <span className="together-bar-fill" style={{ inlineSize: `${Math.round(goalShare(goal) * 100)}%` }} />
      </div>
      <p className="together-goal-line">{goal.done ? t('together.done') : line}</p>
      {!goal.done && <p className="together-goal-share">{share}</p>}
    </div>
  );
}

/** Collecting a met goal's gems; the same few words for this week's goal and last week's. */
function Collect({ goal, busy, onClaim, number }: { goal: TogetherGoal; busy: boolean; onClaim: () => void; number: (n: number) => string }): React.JSX.Element | null {
  const t = useT();
  if (goal.claimed) return <p className="together-collected">{t('together.collected')}</p>;
  if (!goal.claimable) return goal.done ? <p className="together-goal-share">{t('together.notYet')}</p> : null;
  return (
    <Button variant="primary" block busy={busy} onClick={onClaim} className="together-claim">
      <GemIcon size={18} />
      {t('together.claim', { count: number(goal.gems) })}
    </Button>
  );
}

/**
 * A circle the learner is in: who is in it and who has learned this week, the shared goal, the gems once it is met,
 * last week's gems while they still wait, and ways to ask one more person in or to leave.
 */
export function CircleCard({
  circle,
  busy,
  number,
  onClaim,
  onAsk,
  onLeave,
}: {
  circle: TogetherCircle;
  busy: string | null;
  number: (n: number) => string;
  onClaim: (week: string) => void;
  onAsk: () => void;
  onLeave: () => void;
}): React.JSX.Element {
  const t = useT();
  const room = circle.people.length < CIRCLE_MAX;
  return (
    <article className={`together-card${circle.goal.done ? ' is-done' : ''}`}>
      <ul className="together-faces">
        {circle.people.map((p) => (
          <Face key={p.id} person={p} />
        ))}
      </ul>
      <GoalBar goal={circle.goal} number={number} />
      <Collect goal={circle.goal} busy={busy === `claim:${circle.id}:${circle.goal.week}`} onClaim={() => onClaim(circle.goal.week)} number={number} />
      {circle.last && (
        <div className="together-last">
          <p className="together-goal-share">{t('together.last')}</p>
          <Collect goal={circle.last} busy={busy === `claim:${circle.id}:${circle.last.week}`} onClaim={() => onClaim(circle.last!.week)} number={number} />
        </div>
      )}
      <div className="together-actions">
        {room && (
          <Button variant="secondary" size="sm" onClick={onAsk}>
            {t('together.ask')}
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={onLeave}>
          {t('together.leave')}
        </Button>
      </div>
    </article>
  );
}

/** A circle the learner was asked into: who asked, who is there already, and Join or Not now. */
export function AskedCard({ circle, busy, onJoin, onDecline }: { circle: TogetherCircle; busy: string | null; onJoin: () => void; onDecline: () => void }): React.JSX.Element {
  const t = useT();
  const others = circle.people.filter((p) => !p.you && p.joined);
  return (
    <article className="together-card is-asked">
      <p className="together-asked">{circle.askedBy ? t('together.asked', { name: circle.askedBy }) : t('together.askedSomeone')}</p>
      <ul className="together-faces">
        {others.map((p) => (
          <Face key={p.id} person={p} />
        ))}
      </ul>
      <div className="together-actions">
        <Button variant="primary" size="sm" busy={busy === `join:${circle.id}`} onClick={onJoin}>
          {t('together.join')}
        </Button>
        <Button variant="ghost" size="sm" busy={busy === `leave:${circle.id}`} onClick={onDecline}>
          {t('together.decline')}
        </Button>
      </div>
    </article>
  );
}
