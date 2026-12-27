import { describe, expect, it } from 'vitest';
import { APP_LOCALE_CODES, persianDigits } from '@kurda/shared';
import {
  dueReminder,
  EXPLORE,
  FALLBACK_HOUR,
  MINOR_LATEST_HOUR,
  familyOf,
  LAST_CHANCE_HOUR,
  OCCASIONS,
  pickTemplate,
  preferredHour,
  REMINDER_HOURS,
  reminderHour,
  reminderMessage,
  reminderTemplate,
  templateIds,
  type ReminderContext,
} from './streak-reminder.js';
import { WORDINGS, type TemplateFamily } from './reminder-copy.js';

/** An adult with a three-day streak, last seen yesterday, an account months old. */
function ctx(over: Partial<ReminderContext> = {}): ReminderContext {
  return {
    adult: true,
    streakAlive: true,
    currentStreak: 3,
    freezes: 0,
    started: true,
    daysAway: 1,
    accountDays: 90,
    localHour: FALLBACK_HOUR,
    historicalHour: null,
    ...over,
  };
}

/** Someone without a live streak, `days` after they last learned. */
const away = (days: number, over: Partial<ReminderContext> = {}): ReminderContext =>
  ctx({ streakAlive: false, currentStreak: 0, daysAway: days, ...over });

const FAMILIES = Object.keys(WORDINGS) as TemplateFamily[];

describe('preferredHour', () => {
  it('uses the historical hour, falling back to 19:00', () => {
    expect(preferredHour(8)).toBe(8);
    expect(preferredHour(null)).toBe(FALLBACK_HOUR);
    expect(preferredHour(99)).toBe(FALLBACK_HOUR); // out of range
  });

  it('uses the hour the learner planned until their own usual hour is known', () => {
    expect(preferredHour(null, 8)).toBe(8);
    expect(preferredHour(18, 8)).toBe(18);
    expect(preferredHour(null, 30)).toBe(FALLBACK_HOUR);
  });
});

describe('reminderHour', () => {
  it('waits an hour past the usual time once a streak is a habit, so it lands only when the time was missed', () => {
    expect(reminderHour({ historicalHour: 8, currentStreak: 10, streakAlive: true })).toBe(8);
    expect(reminderHour({ historicalHour: 8, currentStreak: 28, streakAlive: true })).toBe(9);
    expect(reminderHour({ historicalHour: 23, currentStreak: 60, streakAlive: true })).toBe(23);
    // without a usual hour there is no usual time to miss
    expect(reminderHour({ historicalHour: null, currentStreak: 60, streakAlive: true })).toBe(FALLBACK_HOUR);
  });

  it('never reminds a minor after 20:00, whatever their habit or plan', () => {
    expect(reminderHour({ historicalHour: 22, currentStreak: 3, streakAlive: true, adult: false })).toBe(MINOR_LATEST_HOUR);
    expect(reminderHour({ historicalHour: null, plannedHour: 21, currentStreak: 0, streakAlive: false, adult: false })).toBe(MINOR_LATEST_HOUR);
    expect(reminderHour({ historicalHour: null, plannedHour: 21, currentStreak: 0, streakAlive: false, adult: true })).toBe(21);
    expect(reminderHour({ historicalHour: 8, currentStreak: 3, streakAlive: true, adult: false })).toBe(8);
  });
});

describe('dueReminder', () => {
  it('never fires if the user already practiced today', () => {
    expect(dueReminder(ctx({ daysAway: 0 }))).toBeNull();
    expect(dueReminder(away(0))).toBeNull();
  });

  it('fires the primary reminder at the historical practice hour', () => {
    expect(dueReminder(ctx({ historicalHour: 8, localHour: 8 }))).toBe('primary');
    expect(dueReminder(ctx({ historicalHour: 8, localHour: 9 }))).toBeNull();
  });

  it('falls back to 19:00 when there is no history', () => {
    expect(dueReminder(ctx({ historicalHour: null, localHour: 19 }))).toBe('primary');
  });

  it('sends the late nudge at 21:00 only for an adult’s streak of 7 or more that no freeze would keep', () => {
    expect(dueReminder(ctx({ currentStreak: 7, localHour: LAST_CHANCE_HOUR }))).toBe('last_chance');
    expect(dueReminder(ctx({ currentStreak: 6, localHour: LAST_CHANCE_HOUR }))).toBeNull();
    expect(dueReminder(ctx({ currentStreak: 30, localHour: 22 }))).toBeNull();
    // a freeze held would keep the streak through tonight, so there is nothing to hurry for
    expect(dueReminder(ctx({ currentStreak: 30, freezes: 1, localHour: LAST_CHANCE_HOUR }))).toBeNull();
    // a day already missed and one freeze held: tonight is the last day the freeze covers
    expect(dueReminder(ctx({ currentStreak: 30, freezes: 1, daysAway: 2, localHour: LAST_CHANCE_HOUR }))).toBe('last_chance');
    // never to a minor
    expect(dueReminder(ctx({ adult: false, currentStreak: 30, localHour: LAST_CHANCE_HOUR }))).toBeNull();
  });

  it('counts a rest day or a planned break since the last lesson as kept, not missed, for the late nudge', () => {
    // yesterday was their rest day: tonight is no more pressing than any other evening with a freeze held
    expect(dueReminder(ctx({ currentStreak: 30, freezes: 1, daysAway: 2, heldDays: 1, localHour: LAST_CHANCE_HOUR }))).toBeNull();
    // back from a five-day break with no freeze: tonight still counts
    expect(dueReminder(ctx({ currentStreak: 30, daysAway: 6, heldDays: 5, localHour: LAST_CHANCE_HOUR }))).toBe('last_chance');
  });

  it('sends no late nudge to someone whose usual hour is later, whose own reminder comes then', () => {
    expect(dueReminder(ctx({ currentStreak: 20, historicalHour: 22, localHour: LAST_CHANCE_HOUR }))).toBeNull();
    expect(dueReminder(ctx({ currentStreak: 20, historicalHour: 22, localHour: 22 }))).toBe('primary');
  });

  it('last-chance takes precedence when it coincides with the primary hour', () => {
    expect(dueReminder(ctx({ currentStreak: 10, historicalHour: LAST_CHANCE_HOUR, localHour: LAST_CHANCE_HOUR }))).toBe('last_chance');
  });

  it('welcomes someone who has not begun on their first three days, never on the day they joined, and then lets them be', () => {
    const fresh = (days: number) => away(days, { started: false, accountDays: days });
    expect(dueReminder(fresh(0))).toBeNull();
    expect(dueReminder(fresh(1))).toBe('welcome');
    expect(dueReminder(fresh(3))).toBe('welcome');
    expect(dueReminder(fresh(4))).toBeNull();
    expect(dueReminder(fresh(8))).toBeNull();
    expect(dueReminder({ ...fresh(2), localHour: 9 })).toBeNull();
    // a minor who turned reminders on is welcomed too, with words that carry no streak
    expect(dueReminder({ ...fresh(2), adult: false })).toBe('welcome');
  });

  it('gives an adult a gentle line a day for a week after a lapse, one stop note, then two saved notes and silence', () => {
    const days = Array.from({ length: 40 }, (_, i) => i + 1);
    const heard = days.map((d) => [d, dueReminder(away(d))] as const).filter(([, kind]) => kind !== null);
    expect(heard).toEqual([
      [1, 'lapsed'],
      [2, 'lapsed'],
      [3, 'lapsed'],
      [4, 'lapsed'],
      [5, 'lapsed'],
      [6, 'lapsed'],
      [7, 'lapsed'],
      [8, 'stop'],
      [14, 'saved'],
      [30, 'saved'],
    ]);
  });

  it('sends a minor nothing once their streak has ended', () => {
    for (let d = 1; d <= 40; d++) expect(dueReminder(away(d, { adult: false })), String(d)).toBeNull();
  });
});

describe('familyOf', () => {
  it('lets only adults hear their streak’s length', () => {
    expect(familyOf('primary', true)).toBe('streak');
    expect(familyOf('primary', false)).toBe('gentle');
    expect(familyOf('lapsed', true)).toBe('gentle');
    expect(familyOf('welcome', false)).toBe('welcome');
  });
});

describe('pickTemplate', () => {
  const today = '2026-06-20';
  const none = new Map<string, { sent: number; followed: number }>();
  /** a random source that returns the given values in turn */
  const seq =
    (...values: number[]) =>
    () =>
      values.shift() ?? 0.99;

  it('never repeats words heard within a week while others are left', () => {
    const ids = templateIds('streak');
    const heard = new Map(ids.slice(0, -1).map((id, i) => [id, `2026-06-${String(14 + i).padStart(2, '0')}`]));
    for (let i = 0; i < 20; i++) expect(pickTemplate('streak', heard, today, none)).toBe(ids.at(-1));
  });

  it('takes the words heard longest ago once every one was heard within the week', () => {
    const ids = templateIds('gentle');
    const heard = new Map(ids.map((id, i) => [id, `2026-06-${String(16 + i).padStart(2, '0')}`]));
    expect(pickTemplate('gentle', heard, today, none)).toBe(ids[0]);
  });

  it('counts words heard a week ago or more as fresh again', () => {
    const ids = templateIds('welcome');
    const heard = new Map(ids.map((id, i) => [id, i === 0 ? '2026-06-13' : '2026-06-18']));
    expect(pickTemplate('welcome', heard, today, none)).toBe(ids[0]);
  });

  it('mostly takes the words most often followed by learning, and sometimes any', () => {
    const record = new Map([
      ['gentle.hello', { sent: 100, followed: 10 }],
      ['gentle.homework', { sent: 100, followed: 40 }],
      ['gentle.hiding', { sent: 100, followed: 20 }],
    ]);
    // above EXPLORE: the best of the fresh ones
    expect(pickTemplate('gentle', new Map(), today, record, seq(0.5, 0))).toBe('gentle.homework');
    // below it: any, here the last
    expect(pickTemplate('gentle', new Map(), today, record, seq(EXPLORE / 2, 0.99))).toBe(templateIds('gentle').at(-1));
  });

  it('does not judge a wording on a handful of sends', () => {
    // two of two followed, drawn toward the family’s average, stays below forty of fifty
    const record = new Map([
      ['gentle.hello', { sent: 2, followed: 2 }],
      ['gentle.homework', { sent: 50, followed: 40 }],
      ['gentle.hiding', { sent: 50, followed: 5 }],
      ['gentle.tea', { sent: 50, followed: 5 }],
    ]);
    expect(pickTemplate('gentle', new Map(), today, record, seq(0.5, 0))).toBe('gentle.homework');
  });

  it('has one choice for the single notes', () => {
    expect(pickTemplate('stop', new Map([['stop.quiet', '2026-06-19']]), today, none)).toBe('stop.quiet');
  });
});

describe('reminderTemplate', () => {
  const none = new Map<string, never>();
  type Moment = Parameters<typeof reminderTemplate>[0];
  const moment: Moment = { kind: 'primary', adult: true, streak: 4, today: '2026-06-20', hour: 19 };
  const ids = (over: Partial<Moment>) =>
    new Set(Array.from({ length: 200 }, (_, i) => reminderTemplate({ ...moment, ...over }, none, none, () => i / 200)));
  const families = (over: Partial<Moment>) => new Set([...ids(over)].map((id) => id.split('.')[0]));

  it('tells an adult that the fire grows on the day a lesson brings it to its next size, and counts that lesson in', () => {
    for (const reached of [3, 7, 14, 30, 100, 365]) {
      expect(families({ streak: reached - 1 }), `${reached}`).toEqual(new Set(['grows']));
      for (const id of ['grows.bigger', 'grows.wood', 'grows.chair']) expect(reminderMessage(id, reached - 1).body, id).toMatch(new RegExp(`day ${reached}\\b`, 'i'));
    }
    expect(families({ streak: 7 })).toEqual(new Set(['streak']));
    expect(families({ streak: 6, adult: false })).toEqual(new Set(['gentle']));
    expect(families({ streak: 6, kind: 'last_chance' })).toEqual(new Set(['lastChance']));
  });

  it('has a line of its own for Newroz, the Yelda night and Kurdish Language Day, for everyone being reminded that day', () => {
    expect(ids({ today: '2027-03-21' })).toEqual(new Set(['occasion.newroz']));
    expect(ids({ today: '2027-05-15', adult: false })).toEqual(new Set(['occasion.language']));
    expect(ids({ today: '2026-12-21', kind: 'lapsed' })).toEqual(new Set(['occasion.yelda']));
    expect(families({ today: '2027-03-21', kind: 'welcome' })).toEqual(new Set(['welcome']));
    expect(new Set(OCCASIONS.values())).toEqual(new Set(templateIds('occasion')));
  });

  it('sends the rooster’s word in the morning and the sheep’s in the evening', () => {
    const [morning, evening] = [ids({ hour: 8 }), ids({ hour: 21 })];
    expect(reminderMessage('streak.rooster', 5).title).toMatch(/doodle/);
    expect(reminderMessage('streak.sheep', 5).title).toMatch(/sheep/);
    expect(morning.has('streak.rooster') && !morning.has('streak.sheep')).toBe(true);
    expect(evening.has('streak.sheep') && !evening.has('streak.rooster')).toBe(true);
    for (const id of REMINDER_HOURS.keys()) expect(templateIds(id.split('.')[0] as TemplateFamily), id).toContain(id);
  });
});

describe('reminderMessage', () => {
  it('has enough wordings that weeks go by before one comes back', () => {
    expect(WORDINGS.streak.length).toBeGreaterThanOrEqual(16);
    expect(WORDINGS.gentle.length).toBeGreaterThanOrEqual(14);
  });

  it('tells the streak as its length or as the day today’s lesson makes it, with the noun to match', () => {
    expect(reminderMessage('streak.count', 5)).toEqual({ title: '5 days 🔥', body: 'Shall we make it 6?' });
    expect(reminderMessage('streak.count', 1).title).toBe('1 day 🔥');
    expect(reminderMessage('streak.fire', 1).body).toBe('It’s 1 day old.');
    expect(reminderMessage('streak.count', 1, 'de').title).toBe('1 Tag 🔥');
    expect(reminderMessage('streak.count', 3, 'es').title).toBe('3 días 🔥');
    expect(reminderMessage('streak.count', 12, 'fa').title).toBe(`${persianDigits(12)} روز 🔥`);
    // a number told in one language is told in all of them
    for (const id of [...templateIds('streak'), ...templateIds('grows')]) {
      const told = (locale: string): boolean => /1[23]|۱[۲۳]/.test(Object.values(reminderMessage(id, 12, locale)).join(' '));
      if (told('en')) for (const locale of APP_LOCALE_CODES) if (id !== 'streak.knock') expect(told(locale), `${locale} ${id}`).toBe(true);
    }
  });

  it('never claims every day of the streak was a day of learning', () => {
    for (const locale of APP_LOCALE_CODES) {
      for (const id of templateIds('streak')) {
        expect(reminderMessage(id, 12, locale).body, `${locale} ${id}`).not.toMatch(
          /learned|in a row|gelernt|appris|aprendiendo|geleerd|öğreniyorsun|xwend|خوێندووە|التعلّم/i,
        );
      }
    }
  });

  it('never frames a day off as a loss', () => {
    for (const family of FAMILIES) {
      for (const id of templateIds(family)) {
        const { title, body } = reminderMessage(id, 12);
        expect(`${title} ${body}`, id).not.toMatch(/lose|lost|last chance|save it|ends|alive|don't|miss|sad|\bbreak\b/i);
      }
    }
  });

  it('speaks of no streak and no number in the gentle and welcome lines', () => {
    for (const locale of APP_LOCALE_CODES) {
      for (const id of [...templateIds('gentle'), ...templateIds('welcome')]) {
        const { title, body } = reminderMessage(id, 12, locale);
        expect(`${title} ${body}`, `${locale} ${id}`).not.toMatch(/12|streak|Serie|série|racha|reeks|Seri|Rêze|زنجیرە|سلسلة|سلسلت/i);
      }
    }
  });

  it('is written in every language the app speaks, each line its own', () => {
    for (const locale of APP_LOCALE_CODES) {
      for (const family of FAMILIES) {
        for (const id of templateIds(family)) {
          const msg = reminderMessage(id, 12, locale);
          expect(msg.title.trim(), `${locale} ${id}`).not.toBe('');
          expect(msg.body.trim(), `${locale} ${id}`).not.toBe('');
          if (locale !== 'en') expect(msg, `${locale} ${id}`).not.toEqual(reminderMessage(id, 12, 'en'));
        }
      }
      const bodies = FAMILIES.flatMap((f) => templateIds(f).map((id) => reminderMessage(id, 12, locale).body));
      expect(new Set(bodies).size, locale).toBe(bodies.length);
    }
  });

  it('is read at a glance: a title of a few words, and one short line under it', () => {
    for (const locale of APP_LOCALE_CODES) {
      for (const family of FAMILIES) {
        for (const id of templateIds(family)) {
          const { title, body } = reminderMessage(id, 1234, locale);
          expect(title.length, `${locale} ${id}: ${title}`).toBeLessThanOrEqual(32);
          expect(body.length, `${locale} ${id}: ${body}`).toBeLessThanOrEqual(48);
        }
      }
    }
  });

  it('falls back to English for a language the app does not speak, and to a gentle line for words it does not know', () => {
    expect(reminderMessage('streak.tea', 4, 'xx')).toEqual(reminderMessage('streak.tea', 4, 'en'));
    expect(reminderMessage('streak.tea', 4, null)).toEqual(reminderMessage('streak.tea', 4));
    expect(reminderMessage('streak.nothing', 4)).toEqual(reminderMessage('streak.count', 4));
    expect(reminderMessage('nothing.nothing', 4)).toEqual(reminderMessage('gentle.hello', 4));
  });
});
