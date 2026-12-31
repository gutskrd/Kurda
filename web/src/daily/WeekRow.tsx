import { recentDays, restDaysAhead, streakWeek, weekdayName, type StreakHolds, type TodayDay, type WeekDay, type WeekDayState } from '@kurda/shared';
import { CheckIcon, IceIcon, MoonIcon } from '../components/icons';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';

/** How a screen reader hears each day, as the lesson's end says it. */
export const DAY_WORDS: Record<WeekDayState, MessageKey> = {
  learned: 'lesson.streak.week.learned',
  frozen: 'lesson.streak.week.frozen',
  rest: 'lesson.streak.week.rest',
  today: 'lesson.streak.week.today',
  missed: 'lesson.streak.week.missed',
  ahead: 'lesson.streak.week.ahead',
};

/**
 * This week's seven days from the view's fourteen, laid out as the streak's week (shared `streakWeek`), with the rest
 * days and break days still to come from `holds`, since the view's days stop at today.
 */
export function thisWeek(days: readonly TodayDay[], today: string, startsOn: number, holds?: StreakHolds): WeekDay[] {
  return streakWeek({ today, recent: [...recentDays(days), ...(holds ? restDaysAhead(holds, today) : [])], startsOn });
}

/**
 * The week in reading order: each day's initial over a circle, filled with a check once learned, with a snowflake when a
 * freeze kept it, a moon on a rest day or a day of a break, today ringed, the others empty.
 */
export function WeekRow({ week }: { week: readonly WeekDay[] }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  return (
    <ol className="week-row" aria-label={t('lesson.streak.week')}>
      {week.map((day) => {
        const name = weekdayName(day.weekday, locale);
        const words = day.isToday && day.state === 'learned' ? t('lesson.streak.week.learnedToday', { day: name }) : t(DAY_WORDS[day.state], { day: name });
        return (
          <li key={day.date} className={`week-day is-${day.state}${day.isToday ? ' is-today' : ''}${day.state === 'frozen' ? ' hue-blue' : ''}`} aria-label={words}>
            <span className="week-day-name" aria-hidden="true">
              {weekdayName(day.weekday, locale, 'narrow')}
            </span>
            <span className="week-dot" aria-hidden="true">
              {day.state === 'learned' ? <CheckIcon size={18} /> : day.state === 'frozen' ? <IceIcon size={18} /> : day.state === 'rest' ? <MoonIcon size={17} /> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
