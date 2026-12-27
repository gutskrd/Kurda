/**
 * Pure notification preference logic. A push needs its category on and a moment outside quiet hours: the person's own,
 * and for anyone not known to be an adult the night their age keeps quiet (`minorNight`). The gate runs at delivery, so
 * a change applies to sends already queued. Marketing defaults off: opt-in only, and for known adults alone. A letter's
 * push is not dropped in quiet hours but waits for them to end (`minutesToQuietEnd`, push/service.ts), going then if
 * still news.
 */

export const NOTIFICATION_CATEGORIES = ['streak', 'friends', 'games', 'events', 'marketing', 'progress', 'letters', 'messages', 'garden', 'posts'] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export interface NotificationPrefs {
  streak: boolean;
  friends: boolean;
  games: boolean;
  events: boolean;
  marketing: boolean;
  /** League and badge news: a promotion, a badge earned. */
  progress: boolean;
  /** letters by bird: a pen pal's bird at the window, your own home with an answer */
  letters: boolean;
  /** messages in direct chats and groups */
  messages: boolean;
  /** a friend's visit to the garden, at most one a day */
  garden: boolean;
  /** friends' posts and days, and reactions to one's own (social/friend-news.ts), a few a day */
  posts: boolean;
  /** Minutes-of-day [0,1440). null/null = no quiet hours. May wrap midnight. */
  quietStartMin: number | null;
  quietEndMin: number | null;
}

/** A stretch of the day from `startMin` up to `endMin`, minutes-of-day [0,1440), which may wrap midnight. */
export interface QuietWindow {
  startMin: number;
  endMin: number;
}

/**
 * The nights no push reaches someone not known to be an adult, in their own time zone: from 21:00 below 16, from 22:00
 * at 16 and 17, until 07:00. A rule of their age rather than a setting; their own quiet hours hold pushes as well.
 */
export const NIGHT_UNDER_16: QuietWindow = { startMin: 21 * 60, endMin: 7 * 60 };
export const NIGHT_16_17: QuietWindow = { startMin: 22 * 60, endMin: 7 * 60 };

/**
 * The night that holds a person's pushes: none for a known adult, the later one for a teen known to be 16 or 17, and the
 * earlier one for everyone else, an account whose age is not known included.
 */
export function minorNight(age: { knownAdult: boolean; sixteenOrOver: boolean }): QuietWindow | null {
  if (age.knownAdult) return null;
  return age.sixteenOrOver ? NIGHT_16_17 : NIGHT_UNDER_16;
}

/**
 * Preferences for someone who never changed them. Streak reminders, league and badge news, garden news and friends' posts
 * start off for a minor, as engagement prompts should be a young person's choice; the in-app list still shows the news.
 */
export function defaultPrefs(opts: { minor?: boolean } = {}): NotificationPrefs {
  return {
    streak: !opts.minor,
    friends: true,
    games: true,
    events: true,
    marketing: false, // GDPR: explicit opt-in
    progress: !opts.minor,
    letters: true,
    messages: true,
    garden: !opts.minor,
    posts: !opts.minor,
    quietStartMin: null,
    quietEndMin: null,
  };
}

/** Minute-of-day [0,1440) at `now` in the given IANA timezone. */
export function minuteOfDayInTz(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return (hour % 24) * 60 + minute;
}

/** Whether `minute` falls in `window`, handling a midnight wrap; a window that starts where it ends is empty. */
export function inWindow(window: QuietWindow, minute: number): boolean {
  const { startMin: start, endMin: end } = window;
  if (start === end) return false;
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}

/** The person's own quiet hours as a window, or null while they have none. */
function ownQuiet(prefs: NotificationPrefs): QuietWindow | null {
  return prefs.quietStartMin === null || prefs.quietEndMin === null ? null : { startMin: prefs.quietStartMin, endMin: prefs.quietEndMin };
}

/** Whether `minute` falls in the person's own quiet window, handling a midnight wrap. */
export function inQuietHours(prefs: NotificationPrefs, minute: number): boolean {
  const own = ownQuiet(prefs);
  return own !== null && inWindow(own, minute);
}

/** Category enabled, and not currently in quiet hours or the night of `night`. */
export function allows(prefs: NotificationPrefs, category: NotificationCategory, minute: number, night: QuietWindow | null = null): boolean {
  if (!prefs[category]) return false;
  return !inQuietHours(prefs, minute) && !(night && inWindow(night, minute));
}

/**
 * Minutes from `minute` until neither the person's quiet hours nor `night` hold pushes, or null when neither does now; a
 * push held for them is sent then. Where one window runs straight on from the other, the wait covers both.
 */
export function minutesToQuietEnd(prefs: NotificationPrefs, minute: number, night: QuietWindow | null = null): number | null {
  const windows = [ownQuiet(prefs), night].filter((w): w is QuietWindow => w !== null);
  let waited = 0;
  for (let round = 0; round < windows.length; round++) {
    const at = (minute + waited) % 1440;
    const lefts = windows.filter((w) => inWindow(w, at)).map((w) => (w.endMin - at + 1440) % 1440 || 1440);
    if (lefts.length === 0) break;
    waited += Math.max(...lefts);
  }
  return waited === 0 ? null : waited;
}
