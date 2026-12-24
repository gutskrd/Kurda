import {
  LETTER_CLIPS,
  WORD_SET_CLIPS,
  type AdminFeedbackSummary,
  type AlphabetClip,
  type ModerationSummary,
  type QuietFirstPosts,
} from '@kurda/shared';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api';
import { canOpen, holds, NAV, type SessionAccess } from '../navigation';
import { useSession } from '../session';
import { describeAction } from './Audit';
import { isStoryUsage, type Listing } from '../lessonAudio';
import { PRIORITY_NAME, slaTarget } from '../moderation';
import type { AdminStorySummary } from '../stories';
import { Badge, Button, ErrorState, Icon, Loading, PageHeader, Section, Stat, Time, UserLink, duration, relativeTime, useLoad, type Loaded, type IconName } from '../ui';
import { runState, type LeagueOverview } from '../progress';
import { YourRecording } from './RecordByPerson';

/** The guard of the page a tile is about, so a tile only shows to someone who can act on it. */
function allowed(page: string, session: SessionAccess): boolean {
  const entry = NAV.find((n) => n.page === page);
  return entry ? canOpen(entry.access, session) : false;
}


/** Which refresh the page is on: every panel loads again when it changes, keeping what it showed until the answer is in. */
const Round = createContext(0);

/** Back on the page after this long away, it refreshes by itself. */
const STALE_MS = 2 * 60_000;

/**
 * The start page: what needs this person now first, then what is waiting for their role, each line opening the page
 * that acts on it. Each part loads by itself, so one slow or refused request never blanks the rest.
 */
export function Dashboard(): React.JSX.Element {
  const session = useSession();
  const can = (page: string): boolean => allowed(page, session);
  const moderator = holds(session, 'moderation.act');
  const [round, setRound] = useState(0);
  const [updated, setUpdated] = useState(() => new Date());
  const summary = useLoad(() => (moderator ? api<ModerationSummary>('/admin/moderation/summary') : Promise.resolve(null)), [moderator, round]);

  const refresh = useCallback((): void => {
    setRound((r) => r + 1);
    setUpdated(new Date());
  }, []);

  useEffect(() => {
    const onShow = (): void => {
      if (!document.hidden && Date.now() - updated.getTime() > STALE_MS) refresh();
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [updated, refresh]);

  return (
    <Round.Provider value={round}>
      <PageHeader
        title="Dashboard"
        subtitle="What needs you first, then what is waiting for the pages your role opens."
        actions={
          <>
            <span className="dash-updated subtle" aria-live="polite">
              Updated {updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            <Button icon="refresh" busy={summary.loading && round > 0} onClick={refresh}>
              Refresh
            </Button>
          </>
        }
      />

      {can('security-log') && <SecurityStatus />}
      {moderator && <NeedsYou summary={summary} />}
      <Waiting
        stories={can('stories')}
        lessons={can('lessons')}
        feedback={can('feedback')}
        welcome={can('first-posts')}
        fraud={can('fraud')}
        bots={can('antibot')}
        approvals={can('approvals')}
      />
      {moderator && <ModerationPanel summary={summary} />}
      {can('audio') && <Recordings />}
      {/* Someone who only records: their own voices, since the studio's counts are not theirs to open. */}
      {can('record') && !can('audio') && <YourRecording key={round} />}
      {can('leagues') && <LeaguesPanel />}
      {can('audit') && <RecentAudit />}
    </Round.Provider>
  );
}

interface Need {
  key: string;
  icon: IconName;
  count: number;
  one: string;
  many: string;
  href: string;
  urgent?: boolean;
}

/** The moderation work that has a clock on it, as one list in order of what to do first; only what is waiting. */
function needsFrom(s: ModerationSummary): Need[] {
  const heldUrgent = s.picturesUrgent ?? 0;
  const needs: Need[] = [
    { key: 'urgent', icon: 'flag', count: s.byPriority[0], one: 'urgent case', many: 'urgent cases', href: '#/moderation?priority=0', urgent: true },
    { key: 'pictures-urgent', icon: 'image', count: heldUrgent, one: 'picture held as a child-safety hit', many: 'pictures held as child-safety hits', href: '#/picture-checks', urgent: true },
    { key: 'overdue', icon: 'alert', count: s.slaBreaches, one: 'case past its time', many: 'cases past their time', href: '#/moderation', urgent: true },
    { key: 'escalations', icon: 'shield', count: s.openEscalations, one: 'escalation to file', many: 'escalations to file', href: '#/moderation', urgent: true },
    { key: 'pictures', icon: 'image', count: (s.picturesWaiting ?? 0) - heldUrgent, one: 'picture waiting for a person', many: 'pictures waiting for a person', href: '#/picture-checks' },
    { key: 'bans', icon: 'approve', count: s.pendingApprovals, one: 'ban waiting for a second admin', many: 'bans waiting for a second admin', href: '#/ban-approvals' },
    { key: 'appeals', icon: 'scale', count: s.appealsWaiting, one: 'appeal waiting', many: 'appeals waiting', href: '#/appeals' },
  ];
  return needs.filter((n) => n.count > 0);
}

/** First on the page for a moderator: only what is waiting on a person, or a plain line that nothing is. */
function NeedsYou({ summary }: { summary: Loaded<ModerationSummary | null> }): React.JSX.Element | null {
  const s = summary.data;
  if (summary.error && !s) return null;
  const needs = s ? needsFrom(s) : [];
  return (
    <Section title="Needs you" className="needs">
      {!s ? (
        <Loading rows={2} />
      ) : needs.length === 0 ? (
        <p className="needs-clear">
          <Icon name="check" />
          Nothing is waiting on a person. The queue is clear.
        </p>
      ) : (
        <ul className="needs-list">
          {needs.map((n) => (
            <li key={n.key}>
              <a className={`needs-row${n.urgent ? ' is-urgent' : ''}`} href={n.href}>
                <Icon name={n.icon} className="needs-icon" />
                <span className="needs-text">
                  <strong>{n.count.toLocaleString()}</strong> {n.count === 1 ? n.one : n.many}
                </span>
                <Icon name="chevronRight" size={16} className="needs-go" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/**
 * The security log at a glance for a superadmin: anything to look at, and failed sign-ins against the day before.
 * Shows nothing while loading or on failure, never a reassuring zero.
 */
function SecurityStatus(): React.JSX.Element | null {
  const round = useContext(Round);
  const status = useLoad(
    () => api<{ open: { warning: number; critical: number }; failedSignIns: { now: number; before: number } }>('/admin/security/summary'),
    [round],
  );
  const s = status.data;
  if (!s) return null;
  const open = s.open.critical + s.open.warning;
  return (
    <Section title="Security">
      <div className="stats is-flat">
        <Stat
          icon="shield"
          label="Needs attention"
          value={open.toLocaleString()}
          href="#/security-log"
          tone={s.open.critical > 0 ? 'bad' : open > 0 ? 'warn' : 'ok'}
          hint={s.open.critical > 0 ? `${s.open.critical} critical: look now` : open > 0 ? 'Warnings to review' : 'Nothing to review'}
        />
        <Stat icon="lock" label="Failed sign-ins (24 h)" value={s.failedSignIns.now.toLocaleString()} href="#/security-log" hint={`${s.failedSignIns.before.toLocaleString()} the day before`} />
      </div>
    </Section>
  );
}

/** What still needs a recording, each line opening the studio on what is missing. */
function Recordings(): React.JSX.Element {
  const round = useContext(Round);
  const lessons = useLoad(() => api<Listing>('/admin/lesson-audio'), [round]);
  const letters = useLoad(() => api<{ recordings: Array<{ key: string }>; borrowed?: Array<{ key: string }> }>('/admin/alphabet/audio'), [round]);

  // a word playing another take of the same word is as good as recorded (alphabet/routes.ts on the API)
  const lettersDone = letters.data ? new Set([...letters.data.recordings, ...(letters.data.borrowed ?? [])].map((r) => r.key)) : null;
  const missingOf = (clips: readonly AlphabetClip[]) => (lettersDone ? clips.filter((c) => !lettersDone.has(c.key)).length : null);
  const items = lessons.data?.items ?? null;
  const storyMissing = items ? items.filter((i) => !i.recorded && i.usedIn.some(isStoryUsage)).length : null;
  const lessonMissing = items ? items.filter((i) => !i.recorded && i.usedIn.some((u) => !isStoryUsage(u))).length : null;
  const lessonNeeded = items ? items.filter((i) => i.usedIn.some((u) => !isStoryUsage(u))).length : null;
  const storyNeeded = items ? items.filter((i) => i.usedIn.some(isStoryUsage)).length : null;

  // The words to know are recorded on the alphabet's side of the studio, and counted on a line of their own.
  const rows = [
    { key: 'letters', side: 'letters', label: 'Alphabet: letters and example words', missing: missingOf(LETTER_CLIPS), total: LETTER_CLIPS.length, error: letters.error },
    { key: 'words', side: 'letters', label: 'Words to know: colours, numbers, days, months', missing: missingOf(WORD_SET_CLIPS), total: WORD_SET_CLIPS.length, error: letters.error },
    { key: 'lessons', side: 'lessons', label: 'Lesson sentences and words', missing: lessonMissing, total: lessonNeeded, error: lessons.error },
    { key: 'stories', side: 'stories', label: 'Story sentences', missing: storyMissing, total: storyNeeded, error: lessons.error },
  ] as const;
  const firstMissing = rows.find((r) => (r.missing ?? 0) > 0);
  const totalMissing = rows.reduce((n, r) => n + (r.missing ?? 0), 0);
  const loading = lessons.loading || letters.loading;

  return (
    <Section
      title="What still needs a recording"
      description="Native recordings of the alphabet, the words to know, the lessons’ Kurdish and the stories’ sentences. Until one is recorded, learners hear the synthesised voice or nothing."
      actions={
        <>
          <a className="button-link" href="#/record">
            <Icon name="users" />
            Record by person
          </a>
          {firstMissing && (
            <a className="button-link primary" href={`#/audio/${firstMissing.side}?show=missing`}>
              <Icon name="mic" />
              Record what’s missing
            </a>
          )}
        </>
      }
      className="dash-recordings"
    >
      {loading && totalMissing === 0 && !lessons.data && !letters.data ? (
        <Loading rows={3} />
      ) : (
        <ul className="dash-rec-list">
          {rows.map((r) => (
            <li key={r.key} className="dash-rec">
              <div className="dash-rec-text">
                <span className="dash-rec-label">{r.label}</span>
                {r.error ? (
                  <span className="field-error">Could not count these.</span>
                ) : r.missing === null || r.total === null ? (
                  <span className="subtle">Counting…</span>
                ) : r.missing === 0 ? (
                  <Badge tone="ok">All {r.total} recorded</Badge>
                ) : (
                  <span>
                    <strong className="dash-rec-n">{r.missing}</strong> <span className="subtle">of {r.total} still to record</span>
                  </span>
                )}
              </div>
              {r.total !== null && r.total > 0 && r.missing !== null && (
                <div className="progress" aria-hidden="true">
                  <div className="progress-bar" style={{ width: `${((r.total - r.missing) / r.total) * 100}%` }} />
                </div>
              )}
              <a className="button-link" href={`#/audio/${r.side}${r.missing ? '?show=missing' : ''}`} aria-label={`Record: ${r.label}`}>
                {r.missing ? 'Record' : 'Open'}
                <Icon name="chevronRight" size={16} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function ModerationPanel({ summary }: { summary: Loaded<ModerationSummary | null> }): React.JSX.Element {
  const round = useContext(Round);
  // How long a case takes to decide, typically; a quiet extra, left out when it can't be read.
  const sla = useLoad(() => api<{ medianSeconds: number | null; resolved: number }>('/admin/moderation/sla'), [round]);
  const s = summary.data;
  return (
    <Section
      title="Moderation"
      description="Open cases by priority, each with the time it should be decided in, counted from the first report."
      actions={
        <a className="button-link" href="#/moderation">
          Open the queue
          <Icon name="chevronRight" size={16} />
        </a>
      }
    >
      {summary.error ? (
        <ErrorState error={summary.error} onRetry={() => void summary.reload()} what="the moderation queue" compact />
      ) : !s ? (
        <Loading rows={2} />
      ) : (
        <>
          <div className="stats">
            {([0, 1, 2, 3] as const).map((p) => (
              <Stat
                key={p}
                label={PRIORITY_NAME[p]}
                value={s.byPriority[p]}
                tone={p === 0 && s.byPriority[0] > 0 ? 'bad' : 'neutral'}
                hint={`Decide ${slaTarget(p)} · ${s.slaBreachesByPriority[p] > 0 ? `${s.slaBreachesByPriority[p]} overdue` : 'none overdue'}`}
                href={`#/moderation?priority=${p}`}
              />
            ))}
          </div>
          <div className="dash-facts">
            <span>
              <strong>{s.open}</strong> open
            </span>
            <span>
              Oldest open: <strong>{s.oldestOpenAgeSeconds === null ? 'none' : duration(s.oldestOpenAgeSeconds)}</strong>
            </span>
            <span className={s.slaBreaches > 0 ? 'is-bad' : undefined}>
              Overdue: <strong>{s.slaBreaches}</strong>
            </span>
            <a href="#/appeals">
              Appeals waiting: <strong>{s.appealsWaiting}</strong>
            </a>
            <a href="#/ban-approvals" className={s.pendingApprovals > 0 ? 'is-warn' : undefined}>
              Bans waiting for a second admin: <strong>{s.pendingApprovals}</strong>
            </a>
            {sla.data && sla.data.medianSeconds !== null && (
              <span>
                Median time to a decision: <strong>{duration(sla.data.medianSeconds)}</strong> (of {sla.data.resolved.toLocaleString()} decided)
              </span>
            )}
            {s.openEscalations > 0 && (
              <span className="is-bad">
                Escalations to file: <strong>{s.openEscalations}</strong>
              </span>
            )}
          </div>
        </>
      )}
    </Section>
  );
}

/** A count for a tile: the number, or why there is none. */
function count<T>(loaded: { data: T | undefined; error: unknown }, pick: (d: T) => number): number | string {
  if (loaded.error) return '—';
  return loaded.data === undefined ? '…' : pick(loaded.data);
}

function Waiting({
  stories,
  lessons,
  feedback,
  welcome,
  fraud,
  bots,
  approvals,
}: {
  stories: boolean;
  lessons: boolean;
  feedback: boolean;
  welcome: boolean;
  fraud: boolean;
  bots: boolean;
  approvals: boolean;
}): React.JSX.Element | null {
  const round = useContext(Round);
  const storyList = useLoad(() => (stories ? api<{ stories: AdminStorySummary[] }>('/admin/stories') : Promise.resolve(null)), [stories, round]);
  const lessonList = useLoad(() => (lessons ? api<{ total: number }>('/admin/content/lessons?status=in_review&limit=1') : Promise.resolve(null)), [lessons, round]);
  const feedbackSummary = useLoad(() => (feedback ? api<AdminFeedbackSummary>('/admin/feedback/summary') : Promise.resolve(null)), [feedback, round]);
  const firstPosts = useLoad(() => (welcome ? api<QuietFirstPosts>('/admin/first-posts') : Promise.resolve(null)), [welcome, round]);
  const fraudList = useLoad(() => (fraud ? api<{ reviews: unknown[] }>('/admin/fraud/reviews') : Promise.resolve(null)), [fraud, round]);
  const botList = useLoad(() => (bots ? api<{ flagged: unknown[] }>('/admin/antibot/flagged') : Promise.resolve(null)), [bots, round]);
  const changes = useLoad(() => (approvals ? api<{ pending: unknown[] }>('/admin/config/changes') : Promise.resolve(null)), [approvals, round]);

  if (!stories && !lessons && !feedback && !welcome && !fraud && !bots && !approvals) return null;
  const fb = feedbackSummary.data;
  return (
    <Section title="Waiting for a decision">
      <div className="stats is-flat">
        {welcome && (
          <Stat
            icon="chat"
            label="First posts with no answer"
            value={count(firstPosts, (d) => d!.total)}
            href="#/first-posts"
            tone={firstPosts.data && firstPosts.data.total > 0 ? 'warn' : 'neutral'}
            hint="Newcomers waiting for a kind word"
          />
        )}
        {stories && (
          <Stat
            icon="story"
            label="Stories in review"
            value={count(storyList, (d) => d!.stories.filter((s) => s.status === 'in_review').length)}
            href="#/stories"
            hint="Published once a reviewer approves"
          />
        )}
        {lessons && (
          <Stat icon="book" label="Lessons in review" value={count(lessonList, (d) => d!.total)} href="#/lessons?status=in_review" hint="Approve or send back" />
        )}
        {feedback && (
          <Stat
            icon="star"
            label="New feedback"
            value={count(feedbackSummary, (d) => d!.byStatus.new)}
            href="#/feedback"
            hint={
              fb
                ? fb.last30Days.averageStars === null
                  ? 'No stars in the last 30 days'
                  : `${fb.last30Days.averageStars.toFixed(1)} ★ average, last 30 days`
                : undefined
            }
          />
        )}
        {fraud && (
          <Stat
            icon="alert"
            label="Purchases on hold"
            value={count(fraudList, (d) => d!.reviews.length)}
            href="#/fraud"
            tone={fraudList.data && fraudList.data.reviews.length > 0 ? 'warn' : 'neutral'}
            hint="Held for a fraud check"
          />
        )}
        {bots && (
          <Stat icon="bot" label="Bot flags" value={count(botList, (d) => d!.flagged.length)} href="#/antibot" hint="Accounts scored as likely bots" />
        )}
        {approvals && (
          <Stat
            icon="approve"
            label="Changes to approve"
            value={count(changes, (d) => d!.pending.length)}
            href="#/approvals"
            hint="Shop and event changes a second admin signs off"
          />
        )}
      </div>
    </Section>
  );
}

/** Whether the weekly league runs went through: a failed settle promotes nobody. */
const groupsThisWeek = (n: number): string => `${n.toLocaleString()} ${n === 1 ? 'group' : 'groups'} this week`;

function LeaguesPanel(): React.JSX.Element {
  const round = useContext(Round);
  const week = useLoad(() => api<LeagueOverview>('/admin/leagues'), [round]);
  const settle = week.data ? runState(week.data.settle) : null;
  const merge = week.data ? runState(week.data.merge) : null;
  return (
    <Section title="Leagues">
      <div className="stats is-flat">
        <Stat
          icon="waves"
          label="This week’s settle"
          value={week.error ? '—' : settle ? settle.label : '…'}
          tone={settle?.tone === 'bad' || settle?.tone === 'warn' ? settle.tone : 'neutral'}
          hint={week.data?.settle?.finishedAt ? `Finished ${relativeTime(new Date(week.data.settle.finishedAt))}` : 'Runs Monday 00:00 UTC'}
          href="#/leagues"
        />
        <Stat
          icon="waves"
          label="Wednesday merge"
          value={week.error ? '—' : merge ? merge.label : '…'}
          tone={merge?.tone === 'bad' || merge?.tone === 'warn' ? merge.tone : 'neutral'}
          hint={week.data ? groupsThisWeek(week.data.groups.filter((g) => !g.mergedInto).length) : undefined}
          href="#/leagues"
        />
      </div>
    </Section>
  );
}

interface AuditEntry {
  id: string;
  adminId: string;
  adminUsername: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  createdAt: string;
}

/** Signing in and setting up 2FA are in the trail too, but they are not what anyone did to Hevalo. */
const SIGN_IN = /^POST \/admin\/(auth|2fa|session)\//;

function RecentAudit(): React.JSX.Element {
  const round = useContext(Round);
  const audit = useLoad(
    () => api<{ entries: AuditEntry[] }>('/admin/audit?limit=60').then((r) => ({ entries: r.entries.filter((e) => !SIGN_IN.test(e.action)).slice(0, 8) })),
    [round],
  );
  return (
    <Section
      title="Recent admin actions"
      actions={
        <a className="button-link" href="#/audit">
          Audit log
          <Icon name="chevronRight" size={16} />
        </a>
      }
    >
      {audit.error ? (
        <ErrorState error={audit.error} onRetry={() => void audit.reload()} what="the audit log" compact />
      ) : !audit.data ? (
        <Loading rows={3} />
      ) : audit.data.entries.length === 0 ? (
        <p className="subtle">Nothing yet.</p>
      ) : (
        <ul className="dash-audit">
          {audit.data.entries.map((e) => (
            <li key={e.id}>
              <Time value={e.createdAt} />
              <UserLink user={{ id: e.adminId, username: e.adminUsername }} />
              <span className="dash-audit-action" title={e.action}>
                {(({ verb, where }) => `${verb} · ${where}`)(describeAction(e.action))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
