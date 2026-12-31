/**
 * How one stop on the course path is named and drawn: its glyph, its classes and look, its full name for a screen
 * reader, and the address of the lesson it opens.
 */
import { PATH_STAMP_MOMENT, TOPIC_STARS, type PathStopLook, type PathUnit, type PlacedStop, type SkillStop } from '@kurda/shared';
import { LockIcon, PracticeIcon, RepostIcon, StarIcon, TalkIcon, WordsIcon } from '../components/icons';
import { useDigits, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import type { SkillNode } from './types';

export type Stop = PlacedStop<SkillNode>['stop'];
export type Unit = PathUnit<SkillNode>;

/** How a skill stands, in words, said after its name to a screen reader. */
function stateKey(stop: SkillStop<SkillNode>): MessageKey {
  if (stop.state === 'current') return 'coursemap.state.current';
  if (stop.state === 'available') return 'coursemap.state.open';
  if (stop.state === 'locked') return 'coursemap.state.locked';
  return stop.finish === 'strong' ? 'coursemap.state.strong' : stop.finish === 'refresh' ? 'coursemap.state.refresh' : 'coursemap.state.done';
}

export const lessonHref = (lessonId: string, courseId: string): string =>
  `/app/learn/lesson/${lessonId}?course=${encodeURIComponent(courseId)}`;

/**
 * The glyph on a stop, so its kind shows by shape as well as colour. A topic's tile shows what its next lesson is:
 * letters for new words, a conversation, or practice (its number, or on the stop to do now a star, from a server too old
 * to say); once finished it is sealed under the wax (path.css). The milestone carries its chapter's number.
 */
export function Glyph({ stop }: { stop: Stop }): React.JSX.Element | null {
  const digits = useDigits();
  if (stop.kind === 'review') return <RepostIcon size={28} weight="bold" />;
  if (stop.kind === 'trophy' || stop.kind === 'story') return null;
  if (stop.state === 'locked') return <LockIcon size={26} weight="bold" />;
  const kind =
    stop.launchKind === 'words' ? (
      <WordsIcon size={32} />
    ) : stop.launchKind === 'talk' ? (
      <TalkIcon size={32} />
    ) : stop.launchKind === 'practice' ? (
      <PracticeIcon size={32} />
    ) : stop.state === 'current' ? (
      <StarIcon size={32} weight="fill" />
    ) : stop.state === 'done' ? null : (
      <span className="lp-node-num">{digits(stop.number)}</span>
    );
  // Still done, with a small sign that a review would help.
  if (stop.state === 'done' && stop.finish === 'refresh') {
    return (
      <>
        {kind}
        <span className="lp-node-badge">
          <RepostIcon size={14} weight="bold" />
        </span>
      </>
    );
  }
  return kind;
}

export function stopClass(stop: Stop): string {
  if (stop.kind === 'review') return 'is-review';
  if (stop.kind === 'trophy') return `is-milestone is-trophy${stop.earned ? ' is-earned' : ''}`;
  if (stop.kind === 'story') return `is-milestone is-story${stop.open ? ' is-won' : ' is-closed'}`;
  return `is-${stop.state}${stop.finish ? ` is-${stop.finish}` : ''}`;
}

/**
 * How a stop is drawn (shared `pathStopSvg`): a finished skill is its unit's tile until it melts into its round wax seal
 * (`WaxSeal`), faded a little when a refresh would help; review is an open stop. A unit's last stop, its story or its trophy, is drawn as its
 * milestone (`MilestoneArt`), and this look says only whether it is won.
 */
export function stopLook(stop: Stop): PathStopLook {
  if (stop.kind === 'review') return 'review';
  if (stop.kind === 'trophy') return stop.earned ? 'chestOpen' : 'chest';
  if (stop.kind === 'story') return stop.open ? 'story' : 'storyLocked';
  if (stop.state === 'done') return stop.finish === 'refresh' ? 'refresh' : 'done';
  return stop.state;
}

/** When, in its sealing moment, a tile melts under the wax, and for how long: its glyph goes with it (shared `melt`). */
export const MELT = (() => {
  const { ms, melt } = PATH_STAMP_MOMENT;
  const from = melt.filter(([, v]) => v === 0).at(-1)![0];
  const to = melt.find(([, v]) => v === 1)![0];
  return { at: Math.round(ms * from), ms: Math.round(ms * (to - from)) };
})();

/** Whether a stop's card offers a lesson to play now, and so is the road's main button, in its unit's colour. */
export function goes(stop: Stop): boolean {
  return stop.kind === 'skill' && stop.state !== 'locked' && Boolean(stop.launch);
}

/** A stop button's full name, matching what is seen: the round once a topic has an apple ("Greetings, Done, round 2 of 3, 3 of 4 lessons"). */
export function useStopLabel(): (stop: Stop, unit: Unit) => string {
  const t = useT();
  return (stop, unit) => {
    if (stop.kind === 'review') return t('coursemap.review.label', { count: stop.due });
    if (stop.kind === 'trophy') {
      return t('coursemap.trophy.label', { n: unit.number, state: t(stop.earned ? 'coursemap.trophy.earned' : 'coursemap.trophy.ahead') });
    }
    if (stop.kind === 'story') return t(stop.open ? 'coursemap.story.label' : 'coursemap.story.labelShut', { title: stop.title });
    const base = { title: stop.skill.title, state: t(stateKey(stop)) };
    if (stop.lessonsTotal === 0) return t('coursemap.node.labelShort', base);
    if (stop.rounds >= TOPIC_STARS) return t('coursemap.node.labelRounds', { ...base, last: TOPIC_STARS });
    if (stop.rounds > 0) return t('coursemap.node.labelRound', { ...base, round: stop.rounds + 1, last: TOPIC_STARS, done: stop.pieces, total: stop.lessonsTotal });
    return t('coursemap.node.label', { ...base, done: stop.lessonsDone, total: stop.lessonsTotal });
  };
}
