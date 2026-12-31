import { useCallback, useEffect, useState } from 'react';
import { type StreakHolds, type TodayWeek } from '@kurda/shared';
import { lastTime, useForNextTime } from '../api/opening';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { DailyStatus } from '../rewards/daily';
import type { Streak } from '../streak/format';
import type { WindowDay } from '../widget/window';
import { leaveWindowDay } from '../widget/windowDay';
import { todayPath } from './todayPath';

/** GET /me/today: the streak, last week and this one in the learner's zone, today's Zêr and the latest badge. */
export interface TodayView extends TodayWeek {
  streak: Streak;
  daily: DailyStatus;
  /** Whether a day count is shown to this learner; absent on an older server, which leaves it to being known an adult. */
  dailyStreak?: boolean;
  /** The learner's last day with a finished lesson or practice ('YYYY-MM-DD'), null before the first; absent on an older server. */
  lastLearnedOn?: string | null;
  /** The weekly rest day and breaks; absent on an older server, which has neither. */
  holds?: StreakHolds;
}

/** Whether a lesson or practice was finished today: the day's own row, or the daily reward's word on an older server. */
export function learnedToday(view: TodayView): boolean {
  return view.days.find((d) => d.date === view.today)?.learned ?? view.daily.learnedToday ?? false;
}

/** What a claim, a restore or a rest day changed, shown until the server's next answer says it. */
type Change = Partial<Pick<TodayView, 'streak' | 'daily' | 'holds'>>;

export interface Today {
  view: TodayView | null;
  /** The last ask failed and nothing is held. */
  failed: boolean;
  reload: () => void;
  /** Shows a change at once and asks the server again. */
  change: (change: Change) => void;
}

/** What the home-screen window is left of the day. */
function windowDayOf(view: TodayView, adult: boolean): WindowDay {
  return {
    streak: view.streak.current,
    activeOn: view.streak.lastActiveOn,
    learnedOn: view.lastLearnedOn ?? (learnedToday(view) ? view.today : null),
    counts: view.dailyStreak ?? adult,
  };
}

/** An answer with the view's parts; anything else is not shown. */
function isView(data: unknown): data is TodayView {
  const v = data as Partial<TodayView> | null;
  return !!v && Array.isArray(v.days) && !!v.streak && !!v.daily;
}

/** The day as Home last showed it, for the next opening of the app. */
const DAY = 'day';

/**
 * The daily view's data, with the week starting where the reader's language starts it, asked for while `enabled` and
 * again each time it becomes so, and kept between, so a closing sheet keeps its contents. Each answer also reaches the
 * widget on the home screen. Where the app `opens` on it, it starts from what earlier today showed.
 */
export function useToday(enabled = true, opens = false): Today {
  const { client, user } = useAuth();
  const { locale } = useI18n();
  const adult = user?.knownAdult === true;
  const [view, setView] = useState<TodayView | null>(() => (opens && enabled ? lastTime<TodayView>(DAY) : null));
  useForNextTime(opens && enabled ? user?.id : null, DAY, () => view);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0);
  const reload = useCallback(() => setAsked((n) => n + 1), []);

  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    void client.get<TodayView>(todayPath(locale)).then((res) => {
      if (!live) return;
      if (res.ok && isView(res.data)) {
        setView(res.data);
        setFailed(false);
        void leaveWindowDay(windowDayOf(res.data, adult));
      } else if (!res.ok) {
        setFailed(true);
      }
    });
    return () => {
      live = false;
    };
  }, [client, locale, enabled, asked, adult]);

  const change = useCallback(
    (next: Change) => {
      setView((was) => (was ? { ...was, ...next } : was));
      reload();
    },
    [reload],
  );
  return { view, failed, reload, change };
}
