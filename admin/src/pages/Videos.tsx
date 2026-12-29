import { useId, useState } from 'react';
import {
  NEW_REACTOR_DAYS,
  ROJ_KEEP_DAYS,
  ROJ_NOW,
  ROJ_VIDEO_POSTERS,
  VIDEOS_PAGE,
  VIDEO_SORTS,
  VIDEO_TAKES_PART,
  VIDEO_VIEWS,
  type AdminVideo,
  type AdminVideos,
  type RojVideoPosters,
  type VideoSort,
  type VideoStanding,
  type VideoView,
} from '@kurda/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { go, useRoute } from '../nav';
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  ErrorState,
  Icon,
  Loading,
  PageHeader,
  Pagination,
  Section,
  Select,
  Tabs,
  TextInput,
  Time,
  UserLink,
  clockTime,
  errorLine,
  useDialogs,
  useLoad,
  useToast,
  type Tone,
} from '../ui';

const SORT_NAME: Readonly<Record<VideoSort, string>> = {
  newest: 'Newest',
  reactions: 'Reactions',
  likes: '😍',
  shares: 'Shared',
  ended: 'Seen to the end',
  seen: 'Seen by',
};
const VIEW_NAME: Readonly<Record<VideoView, string>> = { all: 'All', live: 'Up now', unwatched: 'Not watched yet', waiting: 'Waiting', removed: 'Removed' };
const EMPTY: Readonly<Record<VideoView, { title: string; text: string }>> = {
  all: { title: 'No videos in these days', text: 'Videos people share on their day appear here, with how many saw them and reacted.' },
  live: { title: 'No video is up right now', text: 'A video is up for 24 hours.' },
  unwatched: { title: 'The team has watched them all', text: 'A new video comes here until somebody of the team has watched it.' },
  waiting: { title: 'Nothing waiting', text: 'Somebody’s first videos and doubtful ones wait here until they are decided on Picture checks.' },
  removed: { title: 'None removed', text: 'Videos taken down in these days are listed here.' },
};
const STANDING: Readonly<Record<VideoStanding, { text: string; tone: Tone }>> = {
  making: { text: 'Being checked automatically', tone: 'info' },
  waiting: { text: 'Waits for a decision', tone: 'warn' },
  live: { text: 'Up now', tone: 'ok' },
  over: { text: 'Its day is over', tone: 'neutral' },
  removed: { text: 'Removed', tone: 'bad' },
};
const POSTERS: Readonly<Record<RojVideoPosters, { name: string; who?: string; about: string }>> = {
  nobody: { name: 'Nobody', about: 'The app offers no videos. Those already up stay until their day is over.' },
  plus: { name: 'Hevalo+', who: 'Hevalo+ members', about: 'Members who are adults can share one. Everybody can watch.' },
  everyone: { name: 'Everyone', who: 'Every adult', about: 'Every adult can share one. It costs about ten times as much as members alone.' },
};

/** The days the list looks at: some back from today, or the reader's own two dates. */
const PERIODS = { today: 'Today', week: 'Last 7 days', month: `Last ${ROJ_KEEP_DAYS} days`, own: 'Own dates' } as const;
type Period = keyof typeof PERIODS;

interface Asked {
  view: VideoView;
  sort: VideoSort;
  period: Period;
  from: string;
  to: string;
  page: number;
}

const daysAgo = (n: number): string => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const oneOf = <T extends string>(all: readonly T[], asked: string | null, otherwise: T): T => all.find((x) => x === asked) ?? otherwise;

function askedIn(query: URLSearchParams): Asked {
  return {
    view: oneOf(VIDEO_VIEWS, query.get('view'), 'all'),
    sort: oneOf(VIDEO_SORTS, query.get('sort'), 'newest'),
    period: oneOf(Object.keys(PERIODS) as Period[], query.get('days'), 'month'),
    from: query.get('from') ?? daysAgo(6),
    to: query.get('to') ?? daysAgo(0),
    page: Math.max(0, Number.parseInt(query.get('page') ?? '0', 10) || 0),
  };
}

/** The page's own address, so a list can be bookmarked or sent to somebody of the team. */
function addressOf({ view, sort, period, from, to, page }: Asked): string {
  const query = new URLSearchParams({ view, sort, days: period });
  if (period === 'own') {
    query.set('from', from);
    query.set('to', to);
  }
  if (page) query.set('page', String(page));
  return `videos?${query.toString()}`;
}

function listPath({ view, sort, period, from, to, page }: Asked): string {
  const query = new URLSearchParams({ view, sort, page: String(page) });
  const first = period === 'own' ? from : period === 'today' ? daysAgo(0) : period === 'week' ? daysAgo(6) : '';
  if (first) query.set('from', first);
  if (period === 'own' && to) query.set('to', to);
  return `/admin/videos?${query.toString()}`;
}

/**
 * The videos people share on their day (#/videos): how many saw each, saw its end, reacted and passed it on, in the order
 * that is asked for, with a place to watch one and take it down. The switch says who may share one at all.
 */
export function Videos(): React.JSX.Element {
  const route = useRoute();
  const asked = askedIn(route.query);
  const list = useLoad(() => api<AdminVideos>(listPath(asked)), [listPath(asked)]);
  const [open, setOpen] = useState<string | null>(null);
  const change = (next: Partial<Asked>): void => go(addressOf({ ...asked, page: 0, ...next }));
  const data = list.data;
  const opened = data?.videos.find((v) => v.id === open);
  const put = (video: AdminVideo): void => {
    if (data) list.setData({ ...data, videos: data.videos.map((v) => (v.id === video.id ? video : v)) });
  };

  return (
    <div>
      <PageHeader title="Videos" subtitle={`Videos people share on their day, up for 24 hours and kept here for ${ROJ_KEEP_DAYS} days.`} />
      {data && <WhoMayShare posters={data.posters} onChange={(posters) => list.setData({ ...data, posters })} />}
      <Section>
        <Tabs items={VIDEO_VIEWS.map((key) => ({ key, label: VIEW_NAME[key], href: `#/${addressOf({ ...asked, view: key, page: 0 })}` }))} value={asked.view} label="Which videos" />
        <div className="videos-bar">
          <Select label="Order" value={asked.sort} options={VIDEO_SORTS.map((value) => ({ value, label: SORT_NAME[value] }))} onChange={(e) => change({ sort: e.target.value as VideoSort })} />
          <Select
            label="Days"
            value={asked.period}
            options={Object.entries(PERIODS).map(([value, label]) => ({ value, label }))}
            onChange={(e) => change({ period: e.target.value as Period })}
          />
          {asked.period === 'own' && (
            <>
              <TextInput label="First day" type="date" min={daysAgo(ROJ_KEEP_DAYS)} max={asked.to} value={asked.from} onChange={(e) => e.target.value && change({ from: e.target.value })} />
              <TextInput label="Last day" type="date" min={asked.from} max={daysAgo(0)} value={asked.to} onChange={(e) => e.target.value && change({ to: e.target.value })} />
            </>
          )}
        </div>
        {list.error != null && !data ? (
          <ErrorState error={list.error} onRetry={() => void list.reload()} what="videos" />
        ) : !data ? (
          <Loading rows={3} />
        ) : data.videos.length === 0 ? (
          <EmptyState icon={asked.view === 'unwatched' ? 'check' : 'video'} title={EMPTY[asked.view].title}>
            {EMPTY[asked.view].text}
          </EmptyState>
        ) : (
          <>
            <ol className="videos-list" aria-label="Videos">
              {data.videos.map((v, i) => (
                <VideoRow key={v.id} video={v} sort={asked.sort} place={asked.page * VIDEOS_PAGE + i + 1} onOpen={() => setOpen(v.id)} />
              ))}
            </ol>
            {data.total > VIDEOS_PAGE && (
              <Pagination page={asked.page} pageCount={Math.ceil(data.total / VIDEOS_PAGE)} onPage={(page) => change({ page })} total={data.total} pageSize={VIDEOS_PAGE} />
            )}
          </>
        )}
      </Section>
      {opened && <Watch key={opened.id} video={opened} onClose={() => setOpen(null)} onChange={put} onHidden={() => (setOpen(null), void list.reload())} />}
    </div>
  );
}

function WhoMayShare({ posters, onChange }: { posters: RojVideoPosters; onChange: (posters: RojVideoPosters) => void }): React.JSX.Element {
  const id = useId();
  const dialogs = useDialogs();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function choose(next: RojVideoPosters): Promise<void> {
    const yes = await dialogs.confirm({
      title: next === 'nobody' ? 'Turn videos off?' : `Let ${next === 'plus' ? 'Hevalo+ members' : 'every adult'} share videos?`,
      body: `${POSTERS[next].about} The app follows by itself, without a new version.`,
      confirmLabel: next === 'nobody' ? 'Turn off' : 'Change it',
      ...(next === 'nobody' ? { tone: 'danger' as const } : {}),
    });
    if (!yes) return;
    setBusy(true);
    try {
      onChange((await api<{ posters: RojVideoPosters }>('/admin/videos/posters', { method: 'PUT', body: { posters: next } })).posters);
      toast.success(next === 'nobody' ? 'Videos are off.' : `${POSTERS[next].who} can share videos now.`);
    } catch (err) {
      toast.error(errorLine(err, 'videos'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section>
      <fieldset className="segmented" aria-describedby={`${id}-about`} disabled={busy}>
        <legend className="sheet-label">Who can share a video</legend>
        <div className="segmented-row">
          {ROJ_VIDEO_POSTERS.map((p) => (
            <label key={p} className={`segment${posters === p ? ' is-on' : ''}`}>
              <input type="radio" name={`${id}-posters`} checked={posters === p} onChange={() => void choose(p)} />
              {POSTERS[p].name}
            </label>
          ))}
        </div>
        <p id={`${id}-about`} className="sheet-hint">
          {POSTERS[posters].about}
        </p>
      </fieldset>
    </Section>
  );
}

const part = (some: number, all: number): string => (all ? `${Math.round((some / all) * 100)}%` : '');

function Numbers({ video: v, sort }: { video: AdminVideo; sort?: VideoSort }): React.JSX.Element {
  const numbers: [VideoSort, string, number, string?][] = [
    ['seen', 'Seen by', v.seen],
    ['ended', 'To the end', v.ended, part(v.ended, v.seen)],
    ['reactions', 'Reactions', v.reactions, part(v.reactions, v.seen)],
    ['likes', '😍', v.likes],
    ['shares', 'Shared', v.shares],
  ];
  return (
    <dl className="video-numbers">
      {numbers.map(([key, name, count, share]) => (
        <div key={key} className={key === sort ? 'is-sorted' : undefined}>
          <dt>{name}</dt>
          <dd>
            {count.toLocaleString('en-GB')} {share && <small>{share}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** What makes a number doubtful, and what its owner did for others. */
function Marks({ video: v }: { video: AdminVideo }): React.JSX.Element {
  const open = v.standing === 'live' || v.standing === 'over';
  return (
    <div className="video-marks">
      {v.standing !== 'over' && <Badge tone={STANDING[v.standing].tone}>{STANDING[v.standing].text}</Badge>}
      {open && !v.teamSaw && <Badge tone="warn">Not watched yet</Badge>}
      {v.audience === 'friends' && <Badge>Friends only</Badge>}
      {v.reports > 0 && <Badge tone="bad">{v.reports === 1 ? '1 report' : `${v.reports} reports`}</Badge>}
      {v.fromNew > 0 && (
        <Badge tone={v.fromNew * 4 >= v.reactions ? 'warn' : 'neutral'} title={`Reactions from accounts under ${NEW_REACTOR_DAYS} days old. Bought ones usually come from accounts like these.`}>
          {v.fromNew} from new accounts
        </Badge>
      )}
      <span title={`A contest can ask for ${VIDEO_TAKES_PART}.`}>
        {v.reactedTo >= VIDEO_TAKES_PART && <Icon name="check" size={18} />} Reacted to videos by {v.reactedTo === 1 ? '1 other' : `${v.reactedTo} others`}
      </span>
    </div>
  );
}

function VideoRow({ video: v, sort, place, onOpen }: { video: AdminVideo; sort: VideoSort; place: number; onOpen: () => void }): React.JSX.Element {
  return (
    <li className="video-row">
      <button type="button" className="video-open" onClick={onOpen} aria-label={`Open the video by @${v.by.username}`}>
        {v.picture ? <img src={v.picture} alt="" loading="lazy" /> : <Icon name={v.standing === 'removed' ? 'eyeOff' : 'video'} size={28} />}
        {v.video && (
          <span className="video-play">
            <Icon name="play" size={16} />
          </span>
        )}
      </button>
      <div className="video-who">
        {sort !== 'newest' && <span className="video-place">{place}.</span>}
        <UserLink user={v.by} />
        <span className="subtle">
          <Time value={v.at} />
          {v.ms > 0 && ` · ${clockTime(Math.round(v.ms / 1000))}`}
        </span>
      </div>
      <Numbers video={v} sort={sort} />
      <Marks video={v} />
    </li>
  );
}

/** One of them, watched here: seen to its end it counts as watched by the team, and it can be hidden at once. */
function Watch({ video: v, onClose, onChange, onHidden }: { video: AdminVideo; onClose: () => void; onChange: (video: AdminVideo) => void; onHidden: () => void }): React.JSX.Element {
  const { me } = useAuth();
  const dialogs = useDialogs();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function mark(watched: boolean): Promise<void> {
    try {
      await api(`/admin/videos/${v.id}/watched`, { method: 'PUT', body: { watched } });
      onChange({ ...v, teamSaw: watched ? { at: new Date().toISOString(), by: me?.username ?? null } : null });
    } catch (err) {
      toast.error(errorLine(err, 'videos'));
    }
  }

  async function hide(): Promise<void> {
    const yes = await dialogs.confirm({
      title: 'Hide this video?',
      body: `Only @${v.by.username} sees it until it is approved or removed on Picture checks.`,
      confirmLabel: 'Hide it',
      tone: 'danger',
    });
    if (!yes) return;
    setBusy(true);
    try {
      await api(`/admin/videos/${v.id}/hide`, { method: 'POST' });
      toast.success('Hidden. Decide it on Picture checks.');
      onHidden();
    } catch (err) {
      toast.error(errorLine(err, 'videos'));
      setBusy(false);
    }
  }

  const waits = v.standing === 'waiting';
  return (
    <Drawer
      open
      onClose={onClose}
      title={`@${v.by.username}`}
      footer={
        v.video ? (
          <>
            <Button variant="danger" icon="eyeOff" busy={busy} onClick={() => void hide()}>
              Hide it
            </Button>
            <Button icon={v.teamSaw ? undefined : 'check'} onClick={() => void mark(!v.teamSaw)}>
              {v.teamSaw ? 'Mark as not watched' : 'Mark as watched'}
            </Button>
          </>
        ) : waits ? (
          <a className="button-link primary" href="#/picture-checks">
            Decide it on Picture checks
          </a>
        ) : undefined
      }
    >
      {v.video ? (
        <video className="video-stage" src={v.video} poster={v.picture ?? undefined} aria-label={`Video by @${v.by.username}`} controls autoPlay playsInline onEnded={() => !v.teamSaw && void mark(true)} />
      ) : (
        <p className="section-text">{waits ? 'Nobody else sees it before it is decided.' : v.standing === 'making' ? 'It goes up by itself once it has been checked.' : 'It was taken down, and is kept with its case.'}</p>
      )}
      <Marks video={v} />
      <Numbers video={v} />
      {v.each.length > 0 && (
        <ul className="video-each" aria-label="Reactions">
          {v.each.map((e) => (
            <li key={e.reaction}>
              {e.reaction === ROJ_NOW ? 'Own photo' : e.reaction} {e.count}
            </li>
          ))}
        </ul>
      )}
      {v.words && <p dir="auto">{v.words}</p>}
      {v.fromNew > 0 && (
        <p className="subtle">
          {v.fromNew} of {v.reactions} reactions came from accounts under {NEW_REACTOR_DAYS} days old. Bought ones usually do.
        </p>
      )}
      {v.teamSaw && (
        <p className="subtle">
          Watched {v.teamSaw.by ? `by @${v.teamSaw.by} ` : ''}
          <Time value={v.teamSaw.at} />
        </p>
      )}
    </Drawer>
  );
}
