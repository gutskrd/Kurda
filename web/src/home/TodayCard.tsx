import { Suspense, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { homeGreetingAt, homeStep, todaySceneSvg, treeSkyAt, type HomeGreeting, type HomeStep } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button, LinkButton } from '../components/Button';
import { CheckIcon } from '../components/icons';
import { Skeleton } from '../components/Skeleton';
import { DailySheet } from '../daily/DailySheet';
import { hasDailyZer } from '../daily/DailyZer';
import { StreakStat } from '../daily/StreakStat';
import { dailyAction, useToday, type TodayView } from '../daily/today';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { LeagueStat } from '../leagues/LeagueStat';
import { measuringPen } from '../lib/useWordFit';
import { QuestsSheet } from '../quests/QuestsSheet';
import { QuestsStat } from '../quests/QuestsStat';
import { useQuestBoard } from '../quests/useQuestDay';
import { useDarkPage } from '../theme/useDarkPage';
import { MomentsProvider } from './moments';
import { lazyPart } from '../lib/lazyPart';
import './home.css';

// The chest opening is fetched when a chest is first opened, not with the home page.
const ChestScreen = lazyPart(() => import('../quests/ChestScreen').then((m) => m.ChestScreen));

/** Below this share of the text size a label is not shrunk further: it wraps onto a second line instead. */
const MIN_FIT = 0.8;

const GREETING: Record<HomeGreeting, MessageKey> = {
  morning: 'home.today.morning',
  afternoon: 'home.today.afternoon',
  evening: 'home.today.evening',
};
/** The same, by the name the learner put on their road. */
const GREETING_NAMED: Record<HomeGreeting, MessageKey> = {
  morning: 'home.today.morningName',
  afternoon: 'home.today.afternoonName',
  evening: 'home.today.eveningName',
};

/** Where Continue goes: the lesson Learn would open next (pages/NextLesson.tsx). */
const NEXT_LESSON = '/app/learn/next';

/**
 * The top of Home for a signed-in reader: one "Today" card over a quiet painting of the road's valley under the hour's
 * sky (shared `todaySceneSvg`), with a greeting, the streak, today's quests and the week's league as three columns, and
 * one next step with at most one button (shared `homeStep`). Each column is its own press; the card is not one. The
 * daily view, the quests and the chest screen open from here. Nothing for a visitor.
 */
export function TodayCard(): React.JSX.Element | null {
  const { status } = useAuth();
  if (status !== 'signedIn') return null;
  return (
    <MomentsProvider>
      <Today />
    </MomentsProvider>
  );
}

/** Whether a lesson or practice was finished today: the day's own row, or the daily reward's word on an older server. */
function learnedToday(view: TodayView): boolean {
  return view.days.find((d) => d.date === view.today)?.learned ?? view.daily.learnedToday ?? false;
}

function Today(): React.JSX.Element {
  const t = useT();
  const { user } = useAuth();
  const today = useToday();
  const board = useQuestBoard();
  // Which sheet is open, and for the chest screen, whether it was opened from the quests sheet to go back to.
  const [open, setOpen] = useState<'streak' | 'quests' | 'chest' | null>(null);
  const [chestFromSheet, setChestFromSheet] = useState(false);
  const heading = useId();
  const stats = useRef<HTMLDivElement>(null);
  useLabelFit(stats);
  const hour = new Date().getHours();
  const sky = treeSkyAt(hour);

  const view = today.view;
  const step: HomeStep | null =
    view && !board.loading
      ? homeStep({
          chests: board.chests.length,
          zer: hasDailyZer(view.daily) && dailyAction(view.daily) === 'claim',
          learnedToday: learnedToday(view),
          streak: view.streak.current,
          questsLeft: board.day ? Math.max(0, board.rows.length - board.done) : 0,
        })
      : null;
  const waiting = !step && (today.loading || board.loading);

  return (
    <>
      {/*
        The sky names the painting under the words, so a light page can lift the words off a dusk scene. At night the card
        is the night's in either scheme: the moon over a dark field, with the night's words and buttons.
      */}
      <section className={`today${sky === 'night' ? ' scheme-night' : ''}`} data-sky={sky} aria-labelledby={heading}>
        <TodayScene hour={hour} />
        <h2 className="today-hello" id={heading}>
          {user?.road ? t(GREETING_NAMED[homeGreetingAt(hour)], { name: user.road.name }) : t(GREETING[homeGreetingAt(hour)])}
        </h2>
        <div className="today-stats" ref={stats}>
          <StreakStat today={today} onOpen={() => setOpen('streak')} />
          <QuestsStat board={board} onOpen={() => setOpen('quests')} />
          <LeagueStat />
        </div>
        {step ? (
          <NextStep
            step={step}
            onChest={() => {
              setChestFromSheet(false);
              setOpen('chest');
            }}
            onZer={() => setOpen('streak')}
          />
        ) : waiting ? (
          <div className="today-next is-loading" aria-hidden="true">
            <Skeleton line w="58%" />
          </div>
        ) : null}
      </section>

      <DailySheet open={open === 'streak'} onClose={() => setOpen(null)} today={today} />
      <QuestsSheet
        board={board}
        open={open === 'quests'}
        onClose={() => setOpen(null)}
        onOpenChest={() => {
          setChestFromSheet(true);
          setOpen('chest');
        }}
      />
      {open === 'chest' && (
        <Suspense fallback={null}>
          <ChestScreen chests={board.chests} onOpened={board.opened} onClose={() => setOpen(chestFromSheet ? 'quests' : null)} doneLabel={t('common.done')} />
        </Suspense>
      )}
    </>
  );
}

/** The card's one next step, in words, with its one button; nothing to press once the day is done. */
function NextStep({ step, onChest, onZer }: { step: HomeStep; onChest: () => void; onZer: () => void }): React.JSX.Element {
  const t = useT();
  if (step.kind === 'done') {
    return (
      <p className="today-next is-done">
        <CheckIcon size={18} weight="bold" />
        <span className="today-next-words">{t('home.today.done')}</span>
      </p>
    );
  }
  const words =
    step.kind === 'chest'
      ? t('home.today.chest')
      : step.kind === 'zer'
        ? t('home.today.zer')
        : step.kind === 'lesson'
          ? step.keep
            ? t('home.today.keepStreak')
            : t('learn.today.noStreak')
          : step.left === 1
            ? t('home.today.questsLeftOne')
            : t('home.today.questsLeft', { count: step.left });
  return (
    <div className="today-next">
      <p className="today-next-words">{words}</p>
      {step.kind === 'chest' ? (
        <Button size="sm" aria-haspopup="dialog" onClick={onChest}>
          {t('quests.openChest')}
        </Button>
      ) : step.kind === 'zer' ? (
        <Button size="sm" aria-haspopup="dialog" onClick={onZer}>
          {t('daily.claimNow')}
        </Button>
      ) : (
        <LinkButton size="sm" to={NEXT_LESSON}>
          {t('learn.continue')}
        </LinkButton>
      )}
    </div>
  );
}

/**
 * The painting behind the card, under the sky of the reader's hour and in the page's own light (at night always the
 * dark one, as the card is): its land dimmed under the card's words, and its sun or moon over that, lit. Decorative.
 */
function TodayScene({ hour }: { hour: number }): React.JSX.Element {
  const sky = treeSkyAt(hour);
  const dark = useDarkPage() || sky === 'night';
  const id = `td${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  const land = useMemo(() => ({ __html: todaySceneSvg({ sky, dark, layer: 'land', size: 480, idPrefix: `${id}l` }) }), [sky, dark, id]);
  const light = useMemo(() => ({ __html: todaySceneSvg({ sky, dark, layer: 'light', size: 480, idPrefix: `${id}s` }) }), [sky, dark, id]);
  return (
    <>
      <span className="today-scene" aria-hidden="true" dangerouslySetInnerHTML={land} />
      <span className="today-scene is-light" aria-hidden="true" dangerouslySetInnerHTML={light} />
    </>
  );
}

/**
 * Keeps the three labels at one size that fits the narrowest column on one line (`--today-fit`), measured on a canvas
 * as their words or the card's width change. A language whose label would need under `MIN_FIT` wraps it onto two lines
 * instead (`data-wrap`), sized so its longest word fits.
 */
function useLabelFit(row: React.RefObject<HTMLDivElement | null>): void {
  useLayoutEffect(() => {
    const el = row.current;
    const pen = measuringPen();
    if (!el || !pen) return;
    const measure = (): void => {
      const labels = [...el.querySelectorAll<HTMLElement>('.today-stat:not(.is-loading) .today-stat-label')];
      if (labels.length === 0) return;
      const style = getComputedStyle(labels[0]!);
      const applied = parseFloat(el.style.getPropertyValue('--today-fit')) || 1;
      pen.font = `${style.fontWeight} ${parseFloat(style.fontSize) / applied}px ${style.fontFamily}`;
      const fitOf = (pick: (text: string) => string[]): number =>
        Math.min(
          1,
          ...labels.map((label) => {
            const stat = label.parentElement!;
            const box = getComputedStyle(stat);
            const room = stat.clientWidth - parseFloat(box.paddingInlineStart) - parseFloat(box.paddingInlineEnd);
            const widest = Math.max(0, ...pick(label.textContent ?? '').map((w) => pen.measureText(w).width));
            return widest > 0 && room > 0 ? room / widest : 1;
          }),
        );
      const line = fitOf((text) => [text]);
      const wrap = line < MIN_FIT;
      const fit = wrap ? fitOf((text) => text.split(/\s+/)) : line;
      el.style.setProperty('--today-fit', String(Math.floor(fit * 100) / 100));
      el.toggleAttribute('data-wrap', wrap);
    };
    measure();
    void document.fonts?.ready.then(measure);
    // A column's words arrive with its data and change with the language; the columns' width changes with the window.
    const words = new MutationObserver(measure);
    words.observe(el, { subtree: true, childList: true, characterData: true });
    const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    size?.observe(el);
    return () => {
      words.disconnect();
      size?.disconnect();
    };
  });
}
