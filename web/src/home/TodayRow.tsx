import { Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { WELCOME_BACK_CARD_FROM, daysMissed, fireLevel, homeRow, questRing, type HomeRow, type HomeStep } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button, LinkButton } from '../components/Button';
import { Fire } from '../components/Fire';
import { CheckIcon } from '../components/icons';
import { RollingNumber } from '../components/RollingNumber';
import { hasDailyZer } from '../daily/DailyZer';
import { dailyAction, learnedToday, type Today, type TodayView } from '../daily/today';
import { thisWeek } from '../daily/WeekRow';
import { useLocale, useT } from '../i18n/I18nProvider';
import { prefersReducedMotion } from '../lib/motion';
import { useMediaQuery } from '../lib/useMediaQuery';
import { useOptimistic } from '../lib/optimistic';
import { lazyPart } from '../lib/lazyPart';
import { useQuestBoard, type QuestBoard } from '../quests/useQuestDay';
import { useRail, useRailPresent } from '../social/RailProvider';
import { FirstLessonCard, FROM_HOME } from './FirstLessonCard';
import { readSeen, writeSeen, type Seen } from './seen';
import { TodaySheet, type TodayPart } from './TodaySheet';
import { WeekRecapCard, useWeekRecap } from './WeekRecap';
import { WelcomeBackCard, useWelcomeBack } from './WelcomeBack';
import './today-row.css';

// The chest opening is fetched when a chest is first opened, not with the home page.
const ChestScreen = lazyPart(() => import('../quests/ChestScreen').then((m) => m.ChestScreen));

/** Where Continue goes: the lesson Learn would open next (pages/NextLesson.tsx), told to come back Home. */
const NEXT_LESSON = '/app/learn/next';
/** The fire's height in the row and by the title: the largest of the plain flames drawn beside text (shared `FIRE_SMALL`). */
const ROW_FIRE = 28;
/** The quests' ring beside it, of about the fire's weight: its box and its line. */
const RING = { size: 24, stroke: 3 } as const;
/** How long a finished day's lit row stays before it folds away, unless the wall is scrolled first. */
const DWELL_MS = 1500;
/** The fold's own length (today-row.css), after which the row is gone; it is instant under reduced motion. */
const FOLD_MS = 300;
/** Where the friends column stands open beside the page, so the day goes there instead (styles/rail.css). */
const WIDE = '(min-width: 1180px)';

type Open = { kind: 'sheet'; at: TodayPart } | { kind: 'chest'; back: boolean } | null;

/** How the row stands once today's lesson is done and nothing waits: shown, folding, or folded into the title's fire. */
type Fold = 'open' | 'folding' | 'folded';

/**
 * Home's day as one slim row over the wall, in the wall's own surface: the streak's fire and days, today's quests as
 * a ring, and at most one button (shared `homeRow`). Someone new sees only the way in. Anyone not shown a day count
 * sees this week's learned days as dots, and only an adult ever sees the late tint. Once the lesson is done and nothing
 * waits, the lit row stays a moment and folds away, leaving a lit fire by the page's title (`titleSlot`) for the rest
 * of the day. On a wide screen with the friends column open, the day sits at its top instead. Hidden from Home, only
 * the title's fire stays. Every part opens one sheet of the day. Nothing for a visitor. The page asks for the day
 * (`today`), since its caught-up line also offers today's lesson.
 */
export function TodayRow({ titleSlot, today }: { titleSlot: HTMLElement | null; today: Today }): React.JSX.Element | null {
  const { status } = useAuth();
  if (status !== 'signedIn') return null;
  return <Day titleSlot={titleSlot} today={today} />;
}

/** Each of today's quests' filled share, 0 to 1, by quest. */
function barShares(board: QuestBoard): Record<string, number> {
  return Object.fromEntries(board.rows.map((r) => [r.id, Math.min(1, r.target > 0 ? r.to / r.target : 0)]));
}

function Day({ titleSlot, today }: { titleSlot: HTMLElement | null; today: Today }): React.JSX.Element {
  const t = useT();
  const { client, user, refreshUser } = useAuth();
  const board = useQuestBoard();
  const rail = useRail();
  const railHere = useRailPresent();
  const wide = useMediaQuery(WIDE);
  const [open, setOpen] = useState<Open>(null);
  const who = user?.id ?? '';
  // What the last visit showed, read once, so this visit moves on from there.
  const [seen] = useState<Seen>(() => readSeen(who));
  const [fold, setFold] = useState<Fold>('open');
  const [onHome, wantOnHome] = useOptimistic(user?.homeToday !== false, (next) => client.request('PATCH', '/me', { body: { homeToday: next } }), {
    onSaved: () => void refreshUser(),
  });

  const view = today.view;
  const adult = user?.knownAdult === true;
  // The server says who sees a day count; an older one leaves it to whether the learner is known to be an adult.
  const weekly = view?.dailyStreak !== undefined ? !view.dailyStreak : !adult;
  const row: HomeRow | null =
    view && !board.loading
      ? homeRow({
          chests: board.chests.length,
          zer: hasDailyZer(view.daily) && dailyAction(view.daily) === 'claim',
          learnedToday: learnedToday(view),
          streak: view.streak.current,
          questsLeft: board.day ? Math.max(0, board.rows.length - board.done) : 0,
          daysLearned: view.streak.daysLearned ?? (view.streak.longest > 0 ? 1 : 0),
          young: !adult,
          hour: new Date().getHours(),
        })
      : null;
  // The lesson is done and nothing waits: quests left show only on the ring, and the row folds away.
  const dayDone = !!row && (row.mood === 'done' || (row.mood === 'learned' && !row.action));
  const foldedBefore = dayDone && !!view && seen.folded === view.today;
  const folded = dayDone && (foldedBefore || fold === 'folded');
  // Someone new is invited in the wall's own column, where the eye already is, even beside an open friends column.
  const inRail = row?.mood !== 'first' && railHere && wide && !rail.collapsed && !!rail.daySlot && onHome;
  const day = view?.today ?? null;
  const covered = open !== null;

  // A finished day's row stays lit a moment, then folds away at the first scroll or after the dwell; kept for the day.
  // Never behind the sheet or a chest, where the fold would go unseen: the dwell starts again once they close.
  useEffect(() => {
    if (!dayDone || foldedBefore || fold !== 'open' || inRail || !onHome || !day || covered) return;
    let timer = 0;
    const start = (): void => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', start);
      writeSeen(who, { folded: day });
      setFold('folding');
    };
    timer = window.setTimeout(start, DWELL_MS);
    window.addEventListener('scroll', start, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', start);
    };
  }, [dayDone, foldedBefore, fold, inRail, onHome, day, who, covered]);
  useEffect(() => {
    if (fold !== 'folding') return;
    const timer = window.setTimeout(() => setFold('folded'), prefersReducedMotion() ? 0 : FOLD_MS);
    return () => window.clearTimeout(timer);
  }, [fold]);

  // The streak and the ring as shown now are where the next visit moves on from.
  const sharesKey = board.day ? JSON.stringify(barShares(board)) : null;
  const streakNow = view?.streak.current;
  useEffect(() => {
    if (streakNow !== undefined) writeSeen(who, { streak: streakNow });
  }, [who, streakNow]);
  useEffect(() => {
    if (sharesKey) writeSeen(who, { bars: JSON.parse(sharesKey) as Record<string, number> });
  }, [who, sharesKey]);

  const openSheet = (at: TodayPart): void => setOpen({ kind: 'sheet', at });
  const parts: Parts = { view, board, row, weekly, seen, onSheet: openSheet, onChest: () => setOpen({ kind: 'chest', back: false }) };
  // A return after a gap is met first; its warm-up is then the one button, so the row holds its own back.
  const welcome = useWelcomeBack(view);
  const back = welcome.back && view && row?.mood !== 'first' ? welcome.back : null;
  // Early in a new week, a look back at the last one; a return after a gap is greeted first, and someone new not at all.
  const away = view ? daysMissed(view.lastLearnedOn ?? null, view.today) : null;
  const returning = !!view && away !== null && away >= WELCOME_BACK_CARD_FROM && !learnedToday(view);
  const lastWeek = useWeekRecap(view, !onHome || returning || !!welcome.back || !row || row.mood === 'first');

  let shown: React.JSX.Element | null = null;
  if (onHome && !inRail && !folded) {
    const quiet = back && row ? { ...row, action: false } : row;
    shown = quiet ? <RowBody {...parts} row={quiet} folding={fold === 'folding'} /> : <Waiting loading={today.loading || board.loading} onRetry={today.reload} />;
  }

  // The title's fire: the day's state while the row is hidden, its lit fire once folding; none while the column holds it.
  // Taken off Home, the fire stays even before the first lesson, as the switch promises; on Home that first card stands in for it.
  const titleFire = !!view && !!row && !inRail && (!onHome || (row.mood !== 'first' && (folded || fold === 'folding')));

  return (
    <>
      {back && view && <WelcomeBackCard back={back} view={view} onPutAway={welcome.putAway} onRepair={() => openSheet('top')} />}
      {!back && lastWeek.recap && <WeekRecapCard recap={lastWeek.recap} onPutAway={lastWeek.putAway} />}
      {shown}
      {inRail && rail.daySlot && createPortal(<Module {...parts} loading={today.loading || board.loading} onRetry={today.reload} />, rail.daySlot)}
      {titleFire && titleSlot && createPortal(<TitleFire view={view} lit={learnedToday(view)} weekly={weekly} onOpen={() => openSheet('top')} />, titleSlot)}
      <TodaySheet
        open={open?.kind === 'sheet'}
        at={open?.kind === 'sheet' ? open.at : 'top'}
        onClose={() => setOpen(null)}
        today={today}
        board={board}
        weekly={weekly}
        onHome={onHome}
        onShowOnHome={wantOnHome}
        onOpenChest={() => setOpen({ kind: 'chest', back: true })}
      />
      {open?.kind === 'chest' && (
        <Suspense fallback={null}>
          <ChestScreen
            chests={board.chests}
            onOpened={board.opened}
            onClose={() => setOpen(open.back ? { kind: 'sheet', at: 'quests' } : null)}
            doneLabel={t('common.done')}
          />
        </Suspense>
      )}
    </>
  );
}

interface Parts {
  view: TodayView | null;
  board: QuestBoard;
  row: HomeRow | null;
  weekly: boolean;
  seen: Seen;
  onSheet: (at: TodayPart) => void;
  onChest: () => void;
}

/** Held at the row's height while the day loads, so the wall does not jump; a failed read keeps a way to try again. */
function Waiting({ loading, onRetry }: { loading: boolean; onRetry: () => void }): React.JSX.Element {
  const t = useT();
  if (loading) return <div className="today-row is-loading" aria-hidden="true" />;
  return (
    <section className="today-row" aria-label={t('learn.today.title')}>
      <button type="button" className="today-row-chip" onClick={onRetry}>
        <span className="today-row-words">{t('net.loadFailed')}</span>
        <span className="today-row-retry">{t('common.retry')}</span>
      </button>
      <span className="today-row-gap" />
      <LinkButton size="sm" to={NEXT_LESSON} state={{ from: FROM_HOME }}>
        {t('learn.continue')}
      </LinkButton>
    </section>
  );
}

/** The row over the wall: the first lesson's card for someone new, else the streak or week, the quests, and the one button. */
function RowBody({ view, board, row, weekly, seen, onSheet, onChest, folding }: Parts & { row: HomeRow; folding: boolean }): React.JSX.Element {
  const t = useT();
  if (row.mood === 'first' || !view) return <FirstLessonCard />;
  const lit = row.mood === 'learned' || row.mood === 'done';
  return (
    <div className={`today-row-fold${folding ? ' is-folding' : ''}`}>
      <section className={`today-row is-${row.mood}`} aria-label={t('learn.today.title')}>
        <StreakChip view={view} lit={lit} weekly={weekly} from={seen.streak} onOpen={() => onSheet('top')} />
        <QuestsChip board={board} from={seen.bars} onOpen={() => onSheet('quests')} />
        <span className="today-row-gap" />
        {row.action && <StepButton step={row.step} onChest={onChest} onZer={() => onSheet('top')} />}
      </section>
    </div>
  );
}

/**
 * The day at the top of the friends column on a wide screen: a small "Today" heading over the same parts, the button
 * across the column, and once the day is done a single line.
 */
function Module({ view, board, row, weekly, seen, onSheet, onChest, loading, onRetry }: Parts & { loading: boolean; onRetry: () => void }): React.JSX.Element | null {
  const t = useT();
  if (!row || !view) {
    if (loading) return null;
    return (
      <section className="today-module" aria-label={t('learn.today.title')}>
        <h2 className="today-module-title">{t('learn.today.title')}</h2>
        <button type="button" className="today-row-chip" onClick={onRetry}>
          <span className="today-row-words">{t('net.loadFailed')}</span>
          <span className="today-row-retry">{t('common.retry')}</span>
        </button>
      </section>
    );
  }
  const lit = row.mood === 'learned' || row.mood === 'done';
  return (
    <section className={`today-module is-${row.mood}`} aria-label={t('learn.today.title')}>
      <h2 className="today-module-title">{t('learn.today.title')}</h2>
      <div className="today-module-parts">
        <StreakChip view={view} lit={lit} weekly={weekly} from={seen.streak} onOpen={() => onSheet('top')} />
        {row.mood === 'done' ? (
          <p className="today-row-words">{t('home.today.doneLine')}</p>
        ) : (
          <QuestsChip board={board} from={seen.bars} onOpen={() => onSheet('quests')} />
        )}
      </div>
      {row.action && <StepButton step={row.step} block onChest={onChest} onZer={() => onSheet('top')} />}
    </section>
  );
}

/**
 * The streak: the fire, the number (rolled on from the last visit's) and, with a lesson done today, a check. For anyone
 * not shown a day count, this week's days as dots. A press opens the day's sheet.
 */
function StreakChip({ view, lit, weekly, from, onOpen }: { view: TodayView; lit: boolean; weekly: boolean; from?: number; onOpen: () => void }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const days = view.streak.current;
  if (weekly) {
    const week = thisWeek(view.days, view.today, view.weekStart, view.holds);
    const learned = week.filter((d) => d.state === 'learned').length;
    return (
      <button
        type="button"
        className="today-row-chip"
        aria-haspopup="dialog"
        aria-label={learned === 1 ? t('home.row.weekDaysOne') : t('home.row.weekDays', { count: number(learned) })}
        onClick={onOpen}
      >
        <span className="today-row-week" aria-hidden="true">
          {week.map((d) => (
            <span key={d.date} className={`today-row-dot${d.state === 'learned' ? ' is-on' : ''}${d.isToday ? ' is-today' : ''}`} />
          ))}
        </span>
      </button>
    );
  }
  const words = days > 0 ? t('learn.today.streak', { count: number(days) }) : t('learn.today.noStreak');
  // Rolled once, up from the number the last visit showed; a streak that ended simply shows its new number.
  const roll = from !== undefined && from < days;
  return (
    <button
      type="button"
      className={`today-row-chip${lit ? ' is-lit' : ''}`}
      aria-haspopup="dialog"
      aria-label={lit ? `${words}. ${t('home.today.learned')}` : words}
      onClick={onOpen}
    >
      <span className="today-row-fire" aria-hidden="true">
        <Fire size={ROW_FIRE} level={fireLevel(days)} still />
      </span>
      <span className="today-row-number" aria-hidden="true">
        {roll ? <RollingNumber from={from} to={days} fade={prefersReducedMotion()} /> : number(days)}
      </span>
      {lit && (
        <span className="today-row-check" aria-hidden="true">
          <CheckIcon size={14} />
        </span>
      )}
      <span className="today-row-label" aria-hidden="true">
        {days === 1 ? t('daily.view.unitOne') : t('daily.view.unit')}
      </span>
    </button>
  );
}

/**
 * Today's quests as one ring, an arc each filling in gold on from the share the last visit showed, with how many are
 * done beside it (in words where the row has room) and a check in the ring once all are. A press opens them.
 */
function QuestsChip({ board, from, onOpen }: { board: QuestBoard; from?: Record<string, number>; onOpen: () => void }): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const swept = useSwept(!!board.day && board.rows.length > 0);
  const { rows, done } = board;
  if (!board.day || rows.length === 0) return null;
  const words = t('quests.card.done', { done: number(done), total: number(rows.length) });
  const shares = barShares(board);
  const ring = questRing(rows.length, RING.size, RING.stroke);
  const mid = RING.size / 2;
  const all = done >= rows.length;
  return (
    <button type="button" className="today-row-chip" aria-haspopup="dialog" aria-label={`${t('quests.title')}, ${words}`} onClick={onOpen}>
      <span className={`today-row-ring${all ? ' is-done' : ''}`} aria-hidden="true">
        <svg width={RING.size} height={RING.size} viewBox={`0 0 ${RING.size} ${RING.size}`}>
          {rows.map((r, i) => {
            const arc = ring.arcs[i]!;
            const now = shares[r.id] ?? 0;
            const share = swept ? now : Math.min(now, from?.[r.id] ?? now);
            const dash = `${arc.length} ${ring.around}`;
            return (
              // Turned so the arc starts at its place from twelve o'clock; a shortened dash is its filled share.
              <g key={r.id} transform={`rotate(${arc.turn - 90} ${mid} ${mid})`}>
                <circle className="today-row-ring-track" cx={mid} cy={mid} r={ring.r} strokeWidth={ring.stroke} strokeDasharray={dash} />
                <circle
                  className={`today-row-ring-fill${share > 0 ? '' : ' is-empty'}`}
                  cx={mid}
                  cy={mid}
                  r={ring.r}
                  strokeWidth={ring.stroke}
                  strokeDasharray={dash}
                  strokeDashoffset={arc.length * (1 - share)}
                />
              </g>
            );
          })}
        </svg>
        {all && <CheckIcon size={12} weight="bold" className="today-row-ring-check" />}
      </span>
      <span className="today-row-count" aria-hidden="true">
        {number(done)}/{number(rows.length)}
      </span>
      <span className="today-row-label" aria-hidden="true">
        {words}
      </span>
    </button>
  );
}

/** False for the first frame the ring is drawn, so its arcs are drawn at the last visit's shares and then sweep on. */
function useSwept(ready: boolean): boolean {
  const [swept, setSwept] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    const frame = requestAnimationFrame(() => setSwept(true));
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  return swept;
}

/** The row's one button: a waiting reward first, else the lesson. */
function StepButton({ step, block, onChest, onZer }: { step: HomeStep; block?: boolean; onChest: () => void; onZer: () => void }): React.JSX.Element {
  const t = useT();
  if (step.kind === 'chest') {
    return (
      <Button size="sm" block={block} aria-haspopup="dialog" onClick={onChest}>
        {t('quests.openChest')}
      </Button>
    );
  }
  if (step.kind === 'zer') {
    return (
      <Button size="sm" block={block} aria-haspopup="dialog" onClick={onZer}>
        {t('daily.claimNow')}
      </Button>
    );
  }
  return (
    <LinkButton size="sm" block={block} to={NEXT_LESSON} state={{ from: FROM_HOME }}>
      {t('learn.continue')}
    </LinkButton>
  );
}

/**
 * The fire by the page's title: lit once today's lesson is done, grey before, with the streak beside it for anyone shown
 * a day count. It fades in as the row folds away. A press opens the day's sheet.
 */
function TitleFire({ view, lit, weekly, onOpen }: { view: TodayView; lit: boolean; weekly: boolean; onOpen: () => void }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const days = view.streak.current;
  const number = new Intl.NumberFormat(locale).format(days);
  const state = lit ? t('home.today.learned') : t('learn.today.title');
  const label = weekly ? state : `${t('learn.today.streak', { count: number })}. ${state}`;
  return (
    <button type="button" className={`today-title-fire${lit ? ' is-lit' : ''}`} aria-haspopup="dialog" aria-label={label} title={label} onClick={onOpen}>
      <span className="today-row-fire" aria-hidden="true">
        {/* One size for anyone shown the week rather than a count, so the fire's growth never stands in for the number. */}
        <Fire size={ROW_FIRE} level={fireLevel(weekly ? 1 : Math.max(1, days))} still />
      </span>
      {!weekly && (
        <span className="today-row-number" aria-hidden="true">
          {number}
        </span>
      )}
    </button>
  );
}
