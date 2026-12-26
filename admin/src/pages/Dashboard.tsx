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
import { daysBefore, ymd } from '../days';
import { canOpen, holds, NAV, type SessionAccess } from '../navigation';
import { useSession } from '../session';
import { describeAction } from './Audit';
import { isStoryUsage, type Listing } from '../lessonAudio';
import { PRIORITY_NAME, slaTarget } from '../moderation';
import type { AdminStorySummary } from '../stories';
import { Avatar, Badge, Button, ErrorState, Icon, Loading, PageHeader, Progress, Section, Time, UserLink, VisuallyHidden, duration, relativeTime, useLoad, type Loaded, type IconName } from '../ui';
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
 * The start page: what needs this person now first, then the week in numbers and what is under way, each line opening
 * the page that acts on it. Each part loads by itself, so one slow or refused request never blanks the rest.
 */
export function Dashboard(): React.JSX.Element {
  const session = useSession();
  const can = (page: string): boolean => allowed(page, session);
  const moderator = holds(session, 'moderation.act');
  const [round, setRound] = useState(0);
  const [updated, setUpdated] = useState(() => new Date());
  const summary = useLoad(() => (moderator ? api<ModerationSummary>('/admin/moderation/summary') : Promise.resolve(null)), [moderator, round]);
  const leagues = can('leagues');
  const week = useLoad(() => (leagues ? api<LeagueOverview>('/admin/leagues') : Promise.resolve(null)), [leagues, round]);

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
        subtitle={
          <>
            {updated.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })} ·{' '}
            <span aria-live="polite">Updated {updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </>
        }
        actions={
          <Button icon="refresh" busy={summary.loading && round > 0} onClick={refresh}>
            Refresh
          </Button>
        }
      />

      <div className="dash">
        <div className="dash-col">
          <NeedsYou can={can} moderation={moderator ? summary : null} week={leagues ? week : null} />
          {can('audio') && <Recordings />}
          {/* Someone who only records: their own voices, since the studio's counts are not theirs to open. */}
          {can('record') && !can('audio') && <YourRecording key={round} />}
          {can('audit') && <RecentAudit />}
        </div>
        <div className="dash-col">
          {can('analytics') && <Week />}
          {moderator && <ModerationPanel summary={summary} />}
          {leagues && <LeaguesPanel week={week} />}
        </div>
      </div>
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
  hint?: string;
  urgent?: boolean;
}

/** The moderation work that has a clock on it, as one list in order of what to do first. */
function moderationNeeds(s: ModerationSummary): Need[] {
  const heldUrgent = s.picturesUrgent ?? 0;
  return [
    { key: 'urgent', icon: 'flag', count: s.byPriority[0], one: 'urgent case', many: 'urgent cases', href: '#/moderation?priority=0', urgent: true },
    { key: 'pictures-urgent', icon: 'image', count: heldUrgent, one: 'picture held as a child-safety hit', many: 'pictures held as child-safety hits', href: '#/picture-checks', urgent: true },
    { key: 'overdue', icon: 'alert', count: s.slaBreaches, one: 'case past its time', many: 'cases past their time', href: '#/moderation', urgent: true },
    { key: 'escalations', icon: 'shield-alert', count: s.openEscalations, one: 'escalation to file', many: 'escalations to file', href: '#/moderation', urgent: true },
    { key: 'pictures', icon: 'image', count: (s.picturesWaiting ?? 0) - heldUrgent, one: 'picture waiting for a person', many: 'pictures waiting for a person', href: '#/picture-checks' },
    { key: 'bans', icon: 'gavel', count: s.pendingApprovals, one: 'ban waiting for a second admin', many: 'bans waiting for a second admin', href: '#/ban-approvals' },
    { key: 'appeals', icon: 'scale', count: s.appealsWaiting, one: 'appeal waiting', many: 'appeals waiting', href: '#/appeals' },
    // Reports that are neither urgent nor late still wait for somebody.
    { key: 'open', icon: 'flag', count: Math.max(0, s.open - s.byPriority[0]), one: 'open report', many: 'open reports', href: '#/moderation', hint: 'In the queue' },
  ];
}

interface SecuritySummary {
  open: { warning: number; critical: number };
  failedSignIns: { now: number; before: number };
}

/** A page with work of its own: what it asks, what of that is waiting, and its name for the line of pages with none. */
interface Source {
  name: string;
  href: string;
  needs: Need[] | null;
  failed: boolean;
}

/** Loads a page's count for someone who can open it, and nothing for anyone else. */
function useCount<T>(on: boolean, path: string): Loaded<T | null> {
  const round = useContext(Round);
  return useLoad(() => (on ? api<T>(path) : Promise.resolve(null)), [on, path, round]);
}

/**
 * First on the page: everything that waits on a person, from every page this login can open, the urgent first. A page
 * with nothing waiting is only a small check below, and one that could not be counted says so rather than showing none.
 */
function NeedsYou({
  can,
  moderation,
  week,
}: {
  can: (page: string) => boolean;
  moderation: Loaded<ModerationSummary | null> | null;
  week: Loaded<LeagueOverview | null> | null;
}): React.JSX.Element | null {
  const security = useCount<SecuritySummary>(can('security-log'), '/admin/security/summary');
  const welcome = useCount<QuietFirstPosts>(can('first-posts'), '/admin/first-posts');
  const fraud = useCount<{ reviews: unknown[] }>(can('fraud'), '/admin/fraud/reviews');
  const changes = useCount<{ pending: unknown[] }>(can('approvals'), '/admin/config/changes');
  const lessons = useCount<{ total: number }>(can('lessons'), '/admin/content/lessons?status=in_review&limit=1');
  const stories = useCount<{ stories: AdminStorySummary[] }>(can('stories'), '/admin/stories');
  const feedback = useCount<AdminFeedbackSummary>(can('feedback'), '/admin/feedback/summary');
  const bots = useCount<{ flagged: unknown[] }>(can('antibot'), '/admin/antibot/flagged');

  const sources: Source[] = [];
  const add = <T,>(on: boolean, name: string, href: string, loaded: Loaded<T | null>, needs: (d: T) => Need[]): void => {
    if (on) sources.push({ name, href, needs: loaded.data ? needs(loaded.data) : null, failed: loaded.data == null && loaded.error != null });
  };
  add(can('security-log'), 'Security', '#/security-log', security, (d) => [
    { key: 'critical', icon: 'shield', count: d.open.critical, one: 'critical security alert', many: 'critical security alerts', href: '#/security-log', hint: 'Look now', urgent: true },
    { key: 'warnings', icon: 'shield', count: d.open.warning, one: 'security warning', many: 'security warnings', href: '#/security-log', hint: 'To review' },
  ]);
  if (moderation) add(true, 'Moderation', '#/moderation', moderation, moderationNeeds);
  if (week)
    add(true, 'Leagues', '#/leagues', week, (d) => [
      { key: 'leagues', icon: 'trophy', count: [d.settle, d.merge].filter((r) => runState(r).tone === 'bad').length, one: 'league run failed', many: 'league runs failed', href: '#/leagues', hint: 'Nobody is promoted until it goes through', urgent: true },
    ]);
  add(can('first-posts'), 'First posts', '#/first-posts', welcome, (d) => [
    { key: 'welcome', icon: 'wave', count: d.total, one: 'first post with no answer', many: 'first posts with no answer', href: '#/first-posts', hint: 'Newcomers waiting for a kind word' },
  ]);
  add(can('fraud'), 'Purchases', '#/fraud', fraud, (d) => [
    { key: 'fraud', icon: 'alert', count: d.reviews.length, one: 'purchase on hold', many: 'purchases on hold', href: '#/fraud', hint: 'Held for a fraud check' },
  ]);
  add(can('approvals'), 'Approvals', '#/approvals', changes, (d) => [
    { key: 'changes', icon: 'approve', count: d.pending.length, one: 'change to approve', many: 'changes to approve', href: '#/approvals', hint: 'Shop and event changes a second admin signs off' },
  ]);
  add(can('lessons'), 'Lessons', '#/lessons?status=in_review', lessons, (d) => [
    { key: 'lessons', icon: 'book', count: d.total, one: 'lesson in review', many: 'lessons in review', href: '#/lessons?status=in_review', hint: 'Approve or send back' },
  ]);
  add(can('stories'), 'Stories', '#/stories', stories, (d) => [
    { key: 'stories', icon: 'story', count: d.stories.filter((s) => s.status === 'in_review').length, one: 'story in review', many: 'stories in review', href: '#/stories', hint: 'Published once a reviewer approves' },
  ]);
  add(can('feedback'), 'Feedback', '#/feedback', feedback, (d) => [
    {
      key: 'feedback',
      icon: 'star',
      count: d.byStatus.new,
      one: 'new piece of feedback',
      many: 'new pieces of feedback',
      href: '#/feedback',
      hint: d.last30Days.averageStars === null ? 'No stars in the last 30 days' : `${d.last30Days.averageStars.toFixed(1)} ★ average, last 30 days`,
    },
  ]);
  add(can('antibot'), 'Bot flags', '#/antibot', bots, (d) => [
    { key: 'bots', icon: 'bot', count: d.flagged.length, one: 'account that looks like a bot', many: 'accounts that look like bots', href: '#/antibot' },
  ]);

  if (sources.length === 0) return null;
  const waiting = sources.flatMap((s) => s.needs ?? []).filter((n) => n.count > 0);
  const needs = [...waiting.filter((n) => n.urgent), ...waiting.filter((n) => !n.urgent)];
  const clear = sources.filter((s) => s.needs?.every((n) => n.count === 0));
  const failed = sources.filter((s) => s.failed);
  const counting = sources.some((s) => s.needs === null && !s.failed);

  return (
    <Section title="Needs you" className="needs">
      {needs.length > 0 && (
        <ul className="rows">
          {needs.map((n) => (
            <li key={n.key}>
              <a className={`row-link${n.urgent ? ' is-urgent' : ''}`} href={n.href}>
                <span className="row-tile">
                  <Icon name={n.icon} />
                </span>
                <span className="row-text">
                  <span className="row-title">
                    <strong>{n.count.toLocaleString()}</strong> {n.count === 1 ? n.one : n.many}
                  </span>
                  {n.hint && <span className="row-sub">{n.hint}</span>}
                </span>
                <span className="row-go">
                  <Icon name="arrowRight" size={18} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {counting && needs.length === 0 && <Loading rows={2} />}
      {!counting && needs.length === 0 && failed.length < sources.length && (
        <p className="needs-clear">
          <span className="needs-check">
            <Icon name="check" />
          </span>
          Nothing is waiting on a person.
        </p>
      )}
      {clear.length > 0 && !(counting && needs.length === 0) && (
        <ul className="clear-list" aria-label="Nothing waiting">
          {clear.map((s) => (
            <li key={s.name}>
              <a className="clear-chip" href={s.href}>
                <Icon name="check" size={16} />
                {s.name}
              </a>
            </li>
          ))}
        </ul>
      )}
      {failed.length > 0 && <p className="field-error">Could not count: {failed.map((s) => s.name).join(', ')}.</p>}
    </Section>
  );
}

interface ActivityPoint {
  day: string;
  dau: number;
  signups: number;
}

/** How many days the strip shows, ending today; the same weekday a week earlier is read with them, to compare with. */
const STRIP = 7;

/** The last seven days as a strip, a dot under each day somebody joined; the chosen day's numbers stand below it. */
function Week(): React.JSX.Element {
  const today = ymd(new Date());
  const [picked, setPicked] = useState<string | null>(null);
  const activity = useCount<{ points: ActivityPoint[] }>(true, `/admin/analytics/activity?from=${daysBefore(today, STRIP * 2 - 1)}&to=${today}`);
  const byDay = new Map((activity.data?.points ?? []).map((p) => [p.day.slice(0, 10), p]));
  const days = Array.from({ length: STRIP }, (_, i) => daysBefore(today, STRIP - 1 - i));
  const day = picked ?? today;
  const at = new Date(`${day}T12:00:00`);
  const now = byDay.get(day);
  const before = byDay.get(daysBefore(day, STRIP));
  const than = `the ${at.toLocaleDateString([], { weekday: 'long' })} before`;
  const against = (n: number, b: number): string => (n === b ? `Same as ${than}` : `${Math.abs(n - b).toLocaleString()} ${n > b ? 'more' : 'fewer'} than ${than}`);
  return (
    <Section
      title={at.toLocaleDateString([], { month: 'long' })}
      actions={
        <a className="button-link" href="#/analytics">
          Analytics
          <Icon name="chevronRight" size={18} />
        </a>
      }
      className="week"
    >
      <div className="week-strip" role="group" aria-label="Day">
        {days.map((d) => {
          const date = new Date(`${d}T12:00:00`);
          return (
            <button key={d} type="button" className="week-day" aria-pressed={d === day} aria-label={date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => setPicked(d)}>
              <span className="week-name">{date.toLocaleDateString([], { weekday: 'short' }).slice(0, 2)}</span>
              <span className="week-number">{date.getDate()}</span>
              <span className={`week-dot${(byDay.get(d)?.signups ?? 0) > 0 ? ' is-on' : ''}`} />
            </button>
          );
        })}
      </div>
      {activity.error != null && !activity.data ? (
        <ErrorState error={activity.error} onRetry={() => void activity.reload()} what="the daily numbers" compact />
      ) : !activity.data ? (
        <Loading rows={2} />
      ) : (
        <dl className="facts">
          <div>
            <dt>People active</dt>
            <dd>
              <strong>{(now?.dau ?? 0).toLocaleString()}</strong>
              <span className="row-sub">{against(now?.dau ?? 0, before?.dau ?? 0)}</span>
            </dd>
          </div>
          <div>
            <dt>New sign-ups</dt>
            <dd>
              <strong>{(now?.signups ?? 0).toLocaleString()}</strong>
              <span className="row-sub">{against(now?.signups ?? 0, before?.signups ?? 0)}</span>
            </dd>
          </div>
        </dl>
      )}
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
  const counted = rows.filter((r) => r.missing !== null && r.total !== null);
  const total = counted.reduce((n, r) => n + (r.total ?? 0), 0);
  const done = total - counted.reduce((n, r) => n + (r.missing ?? 0), 0);

  return (
    <Section
      title="Recordings"
      description="Until a native recording is there, learners hear the synthesised voice or nothing."
      actions={
        <>
          <a className="button-link" href="#/record">
            <Icon name="users" />
            By person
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
      {lessons.loading && letters.loading && counted.length === 0 ? (
        <Loading rows={3} />
      ) : (
        <>
          {total > 0 && <Progress done={done} total={total} label="Recorded" />}
          <ul className="rows">
            {rows.map((r) => (
              <li key={r.key}>
                <a className="row-link" href={`#/audio/${r.side}${r.missing ? '?show=missing' : ''}`} aria-label={`${r.missing === 0 ? 'Open' : 'Record'}: ${r.label}`}>
                  <span className={`row-check${r.missing === 0 ? ' is-done' : ''}`}>{r.missing === 0 && <Icon name="check" size={16} />}</span>
                  <span className="row-text">
                    <span className="row-title">{r.label}</span>
                    {r.error ? (
                      <span className="field-error">Could not count these.</span>
                    ) : r.missing === null || r.total === null ? (
                      <span className="row-sub">Counting…</span>
                    ) : r.missing === 0 ? (
                      <span className="row-sub">All {r.total.toLocaleString()} recorded</span>
                    ) : (
                      <span className="row-sub">
                        {r.missing.toLocaleString()} of {r.total.toLocaleString()} still to record
                      </span>
                    )}
                  </span>
                  <span className="row-go">
                    <Icon name="arrowRight" size={18} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </>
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
      actions={
        <a className="button-link" href="#/moderation">
          Open the queue
          <Icon name="chevronRight" size={18} />
        </a>
      }
    >
      {summary.error && !s ? (
        <ErrorState error={summary.error} onRetry={() => void summary.reload()} what="the moderation queue" compact />
      ) : !s ? (
        <Loading rows={2} />
      ) : (
        <>
          <ul className="priority-tiles" aria-label="Open cases by priority">
            {([0, 1, 2, 3] as const).map((p) => (
              <li key={p}>
                <a className={`priority-tile${s.byPriority[p] > 0 ? ' has-some' : ''}${p === 0 ? ' is-urgent' : ''}`} href={`#/moderation?priority=${p}`} title={`Decide ${slaTarget(p)}`}>
                  <strong>{s.byPriority[p].toLocaleString()}</strong>
                  <span>{PRIORITY_NAME[p]}</span>
                  <VisuallyHidden>decide {slaTarget(p)}</VisuallyHidden>
                  {(s.slaBreachesByPriority?.[p] ?? 0) > 0 && <span className="priority-late">{s.slaBreachesByPriority![p]} late</span>}
                </a>
              </li>
            ))}
          </ul>
          <dl className="facts">
            <div>
              <dt>Open cases</dt>
              <dd>
                <strong>{s.open.toLocaleString()}</strong>
              </dd>
            </div>
            <div>
              <dt>Oldest</dt>
              <dd>{s.oldestOpenAgeSeconds === null ? 'None open' : duration(s.oldestOpenAgeSeconds)}</dd>
            </div>
            <div>
              <dt>Past their time</dt>
              <dd className={s.slaBreaches > 0 ? 'is-bad' : undefined}>{s.slaBreaches === 0 ? 'None' : s.slaBreaches.toLocaleString()}</dd>
            </div>
            {sla.data && sla.data.medianSeconds !== null && (
              <div>
                <dt>Usual time to a decision</dt>
                <dd>{duration(sla.data.medianSeconds)}</dd>
              </div>
            )}
          </dl>
        </>
      )}
    </Section>
  );
}

const groupsThisWeek = (n: number): string => `${n.toLocaleString()} ${n === 1 ? 'group' : 'groups'} this week`;

/** Whether the weekly league runs went through: a failed settle promotes nobody. */
function LeaguesPanel({ week }: { week: Loaded<LeagueOverview | null> }): React.JSX.Element {
  const d = week.data;
  const runs = [
    { key: 'settle', name: 'This week’s settle', run: d?.settle ?? null, sub: d?.settle?.finishedAt ? `Finished ${relativeTime(new Date(d.settle.finishedAt))}` : 'Runs Monday 00:00 UTC' },
    { key: 'merge', name: 'Wednesday merge', run: d?.merge ?? null, sub: d ? groupsThisWeek(d.groups.filter((g) => !g.mergedInto).length) : 'Joins small groups' },
  ];
  return (
    <Section title="Leagues">
      {week.error != null && !d ? (
        <ErrorState error={week.error} onRetry={() => void week.reload()} what="the leagues" compact />
      ) : !d ? (
        <Loading rows={2} />
      ) : (
        <ul className="rows">
          {runs.map((r) => {
            const state = runState(r.run);
            return (
              <li key={r.key}>
                <a className="row-link" href="#/leagues">
                  <span className="row-text">
                    <span className="row-title">{r.name}</span>
                    <span className="row-sub">{r.sub}</span>
                  </span>
                  <Badge tone={state.tone}>{state.label}</Badge>
                </a>
              </li>
            );
          })}
        </ul>
      )}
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
          <Icon name="chevronRight" size={18} />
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
        <ul className="rows is-plain">
          {audit.data.entries.map((e) => {
            const { verb, where } = describeAction(e.action);
            return (
              <li key={e.id} className="row-line">
                <Avatar name={e.adminUsername ?? undefined} size={36} />
                <span className="row-text">
                  <span className="row-title" title={e.action}>
                    {verb} · {where}
                  </span>
                  <span className="row-sub">
                    <UserLink user={{ id: e.adminId, username: e.adminUsername }} /> · <Time value={e.createdAt} />
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
