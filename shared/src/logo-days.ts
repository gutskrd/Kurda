/**
 * Hevalo's logo on its own days: his portrait as always, with something happening to his face (scripts/brand/moods.mjs
 * paints them). The server says when each is worn, so a day can be added or moved without a new version of the app, and
 * the app reads its own calendar, so the face is right in every time zone and without a connection.
 */

/** Every face with the one flat colour behind it. The special days come before the seasons: of two on one day the first is worn. */
export const LOGO_GROUND = {
  /** Newroz: his antlers burn like torches. */
  newroz: '#1F6F8B',
  /** Yelda: caught with his cheeks full of pomegranate. */
  yelda: '#D8475A',
  /** Kurdish Language Day: his tongue out, with an Ê on it. */
  ziman: '#7CC46B',
  /** Flag Day: the flag painted on his cheeks. */
  ala: '#4FB3E3',
  /** Spring: blossom in his antlers and a butterfly on his nose. */
  behar: '#F6A9B8',
  /** The first snow, caught on his tongue. */
  berf: '#7DC4E8',
  /** Fast asleep. */
  xew: '#4A78B5',
  /** Something new to learn: a whole apple in his mouth. */
  sev: '#BFE08A',
} as const;

/** How much of him the pictures show past the logo's edge on every side, as a share of it, so he can move behind it. */
export const LOGO_ROOM = 1 / 16;

export type LogoMood = keyof typeof LOGO_GROUND;
export const LOGO_MOODS = Object.keys(LOGO_GROUND) as LogoMood[];

/** An app older than a face is told of it all the same, and keeps the usual one. */
export function isLogoMood(value: unknown): value is LogoMood {
  return typeof value === 'string' && Object.hasOwn(LOGO_GROUND, value);
}

/** When a face is worn: from its first day to its last, both included, as dates in the reader's own calendar. */
export interface LogoTime {
  mood: LogoMood;
  from: string;
  until: string;
}

/** One face as the console sets it. */
export interface LogoDay {
  mood: LogoMood;
  /** Its days every year as MM-DD; null for one that is only ever shown by hand. */
  starts: string | null;
  ends: string | null;
  /** Whether it is worn on them. */
  active: boolean;
  /** Shown by hand, whatever the calendar says. */
  shownFrom: string | null;
  shownUntil: string | null;
}

/** How long a face may be shown by hand, in days. */
export const LOGO_SHOWN_DAYS = 60;

/** Whether this is a day of the year, as MM-DD; the last of February counts in every year. */
export function isYearDay(value: string): boolean {
  if (!/^\d\d-\d\d$/.test(value)) return false;
  const at = new Date(`2028-${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(5, 10) === value;
}

/** The first of a face's yearly times that is not over by `day`; days that end before they start run over the new year. */
function nextTime(starts: string, ends: string, day: string): { from: string; until: string } {
  const year = Number(day.slice(0, 4));
  const over = ends < starts ? 1 : 0;
  for (let y = year - 1; ; y += 1) {
    const until = `${y + over}-${ends}`;
    if (until >= day) return { from: `${y}-${starts}`, until };
  }
}

/** Every face's next time from `day` on, the one shown by hand first. */
export function logoTimes(days: readonly LogoDay[], day: string): LogoTime[] {
  const shown = days.flatMap((d) => (d.shownFrom && d.shownUntil && d.shownUntil >= day ? [{ mood: d.mood, from: d.shownFrom, until: d.shownUntil }] : []));
  const yearly = days.flatMap((d) => (d.active && d.starts && d.ends ? [{ mood: d.mood, ...nextTime(d.starts, d.ends, day) }] : []));
  return [...shown, ...yearly];
}

/** The face worn on `day`; null for the usual one. */
export function logoOn(times: readonly LogoTime[], day: string): LogoMood | null {
  return times.find((t) => isLogoMood(t.mood) && t.from <= day && day <= t.until)?.mood ?? null;
}
