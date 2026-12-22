/**
 * A post's poll under its words (shared post-poll): a button per choice while the reader may vote, and the results once
 * they may see them, after voting or once it has closed. A vote shows at once, its bars growing
 * when the counts arrive, and is taken back with the reason if refused. The answer is kept with the post in this tab's
 * memory (lib/apiMemory.ts), so the wall and the post's page agree after a vote.
 */
import { useEffect, useRef, useState } from 'react';
import { numberFormat, pollLeaders, pollPercents, pollResultsShown, pollTimeLeft, type PostPollView } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { CountWords, useCountForms } from '../components/Count';
import { CheckIcon } from '../components/icons';
import type { ComposedPost } from '../composer/types';
import { type Translate, useDigits, useI18n, useT } from '../i18n/I18nProvider';
import { lastAnswer, remember } from '../lib/apiMemory';
import { haptic } from '../lib/haptics';
import { showNotice } from '../lib/notice';
import { failureText } from '../lib/optimistic';
import { useMemoryOwner } from '../lib/useApi';
import { SignInSheet } from './SignInSheet';
import './postAnswers.css';

const postPath = (id: string): string => `/library/posts/${id}`;
const votePath = (id: string): string => `/library/posts/${id}/poll/vote`;

/** The poll as last heard, or this tab's own vote in it when the poll was fetched before that vote. */
function withOwnVote(poll: PostPollView, who: string | null, postId: string): PostPollView {
  if (!who || poll.mine !== null) return poll;
  const voted = lastAnswer<{ poll: PostPollView }>(who, votePath(postId))?.data.poll;
  return voted && voted.mine !== null ? voted : poll;
}

/** Keeps a vote's answer, and the post's own page's copy of the poll when this tab holds one. */
function keepVote(who: string, postId: string, poll: PostPollView): void {
  remember(who, votePath(postId), { poll });
  const held = lastAnswer<ComposedPost>(who, postPath(postId));
  if (held) remember(who, postPath(postId), { ...held.data, poll });
}

/** "2 days left", in the largest whole unit, or "Final results" once it has closed. */
function timeLeftText(poll: PostPollView, t: Translate): string {
  const left = poll.ended ? null : pollTimeLeft(poll.endsAt);
  if (!left) return t('poll.final');
  if (left.unit === 'day') return left.n === 1 ? t('poll.dayLeft') : t('poll.daysLeft', { n: left.n });
  if (left.unit === 'hour') return left.n === 1 ? t('poll.hourLeft') : t('poll.hoursLeft', { n: left.n });
  return left.n === 1 ? t('poll.minuteLeft') : t('poll.minutesLeft', { n: left.n });
}

export function PollBlock({
  postId,
  poll,
  onChange,
}: {
  postId: string;
  poll: PostPollView;
  /** The poll as the server now has it, after a vote or a refetch, for whatever holds the post. */
  onChange?: (poll: PostPollView) => void;
}): React.JSX.Element {
  const { client, status } = useAuth();
  const who = useMemoryOwner();
  const t = useT();
  const digits = useDigits();
  const { locale } = useI18n();
  const { short, whole } = useCountForms();
  const signedIn = status === 'signedIn';
  const [shown, setShown] = useState(() => withOwnVote(poll, who, postId));
  const [asking, setAsking] = useState(false);
  // A vote on its way: the server's poll, heard meanwhile, does not replace the one on screen.
  const sending = useRef(false);

  useEffect(() => {
    if (!sending.current) setShown(withOwnVote(poll, who, postId));
  }, [poll, who, postId]);

  async function refetch(): Promise<void> {
    const res = await client.get<ComposedPost>(postPath(postId));
    if (!res.ok || !res.data.poll) return;
    setShown(res.data.poll);
    onChange?.(res.data.poll);
  }

  async function vote(choice: number): Promise<void> {
    if (!signedIn) {
      setAsking(true);
      return;
    }
    if (sending.current) return;
    const before = shown;
    sending.current = true;
    setShown({ ...before, mine: choice, canVote: false, voters: before.voters + 1 });
    const res = await client.post<{ poll: PostPollView }>(votePath(postId), { choice });
    sending.current = false;
    if (res.ok) {
      haptic('correct');
      if (who) keepVote(who, postId, res.data.poll);
      setShown(res.data.poll);
      onChange?.(res.data.poll);
      return;
    }
    haptic('wrong');
    setShown(before);
    switch (res.error.code) {
      case 'POLL_ENDED':
        showNotice(t('poll.ended'));
        setShown({ ...before, ended: true, canVote: false });
        // Its counts are open to everyone once it has closed.
        void refetch();
        return;
      case 'ALREADY_VOTED':
        // Voted elsewhere: the post as it stands shows that vote.
        void refetch();
        return;
      case 'NOT_FOUND':
        showNotice(t('poll.gone'));
        return;
      default:
        showNotice(failureText(res.error, t));
    }
  }

  // A visitor sees the choices as a reader who may vote does, and a press asks them to join.
  const voting = !shown.ended && shown.mine === null && !pollResultsShown(shown) && (shown.canVote || !signedIn);
  const votes = shown.choices.map((c) => c.votes);
  const known = votes.every((v): v is number => v !== null);
  const percents = known ? pollPercents(votes) : votes.map(() => 0);
  const leaders = known ? pollLeaders(votes) : [];
  const percent = (n: number): string => {
    try {
      return numberFormat(locale, { style: 'percent' }).format(n / 100);
    } catch {
      return digits(`${n}%`);
    }
  };

  return (
    <div className="poll" role="group" aria-label={t('poll.label')}>
      {voting ? (
        <div className="poll-choices">
          {shown.choices.map((c, i) => (
            <button key={i} type="button" className="poll-vote" aria-label={t('poll.voteFor', { choice: c.text })} onClick={() => void vote(i)}>
              <span dir="auto">{c.text}</span>
            </button>
          ))}
        </div>
      ) : (
        // Busy while a vote's counts are on their way, so the rows are read once they are known.
        <ol className="poll-results" aria-busy={known ? undefined : true}>
          {shown.choices.map((c, i) => {
            const mine = shown.mine === i;
            const said = known ? t(mine ? 'poll.resultMine' : 'poll.result', { choice: c.text, percent: percents[i]! }) : c.text;
            return (
              <li key={i} className={`poll-row${leaders.includes(i) ? ' is-leader' : ''}${mine ? ' is-mine' : ''}`}>
                <span className="poll-bar" style={{ width: `${percents[i]}%` }} aria-hidden="true" />
                <span className="poll-row-text" aria-hidden="true">
                  <span className="poll-choice" dir="auto">
                    {c.text}
                  </span>
                  {mine && <CheckIcon size={16} className="poll-mine" />}
                </span>
                {known && (
                  <span className="poll-percent" aria-hidden="true">
                    {percent(percents[i]!)}
                  </span>
                )}
                <span className="sr-only">{said}</span>
              </li>
            );
          })}
        </ol>
      )}
      <p className="poll-foot">
        {shown.voters === 1 ? (
          t('poll.voteOne')
        ) : (
          <CountWords shown={t('poll.votes', { count: short(shown.voters) })} said={t('poll.votes', { count: whole(shown.voters) })} />
        )}
        <span aria-hidden="true"> · </span>
        {timeLeftText(shown, t)}
      </p>
      {!signedIn && <SignInSheet open={asking} onClose={() => setAsking(false)} what="gate.what.vote" />}
    </div>
  );
}
