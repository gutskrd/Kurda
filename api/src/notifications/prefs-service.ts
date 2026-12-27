import type pg from 'pg';
import {
  allows,
  defaultPrefs,
  minorNight,
  minuteOfDayInTz,
  minutesToQuietEnd,
  NOTIFICATION_CATEGORIES,
  type NotificationCategory,
  type NotificationPrefs,
  type QuietWindow,
} from './prefs.js';
import { AppError } from '../plugins/errors.js';
import { knownConsentAgeSql, notKnownAdultSql } from '../users/age.js';

interface PrefsRow {
  /** null: never chosen, so the default for their age (`defaultPrefs`) */
  streak: boolean | null;
  friends: boolean;
  games: boolean;
  events: boolean;
  marketing: boolean;
  /** null: never chosen, so the default for their age, like `streak` */
  progress: boolean | null;
  /** Null when never chosen, which follows `friends`, the setting letters used before they had their own. */
  letters: boolean | null;
  /** Null when never chosen, which follows `friends` as letters do, so turning people's news off kept messages off too. */
  messages: boolean | null;
  /** null: never chosen, so the default for their age, like `streak` */
  garden: boolean | null;
  /** Null when never chosen: the default for their age, and off for an adult who turned people's news (`friends`) off. */
  posts: boolean | null;
  quiet_start_min: number | null;
  quiet_end_min: number | null;
}

/** Who the settings are for, as far as they depend on it. */
interface Owner {
  /** defaults a minor's: anyone not known to be an adult */
  minor: boolean;
  /** an adult's own account, the only one offers may be sent to (users/age.ts `isKnownAdultAccount`) */
  knownAdult: boolean;
  /** known to be 16 or over, whose night starts later (`minorNight`) */
  sixteenOrOver: boolean;
  timeZone: string;
}

/** The settings as the apps read them, with the night their age keeps quiet, which is not theirs to change. */
export interface NotificationSettings extends NotificationPrefs {
  night: QuietWindow | null;
}

/** A stored row as the settings it means, for someone of the given age. */
function toPrefs(row: PrefsRow, { minor, knownAdult }: Pick<Owner, 'minor' | 'knownAdult'>): NotificationPrefs {
  return {
    streak: row.streak ?? defaultPrefs({ minor }).streak,
    friends: row.friends,
    games: row.games,
    events: row.events,
    // an "on" kept from an adult account reads as off for anyone else, a guest or a child's profile included
    marketing: knownAdult && row.marketing,
    progress: row.progress ?? defaultPrefs({ minor }).progress,
    letters: row.letters ?? row.friends,
    messages: row.messages ?? row.friends,
    garden: row.garden ?? defaultPrefs({ minor }).garden,
    posts: row.posts ?? (row.friends && defaultPrefs({ minor }).posts),
    quietStartMin: row.quiet_start_min,
    quietEndMin: row.quiet_end_min,
  };
}

export interface PrefsPatch {
  streak?: boolean;
  friends?: boolean;
  games?: boolean;
  events?: boolean;
  marketing?: boolean;
  progress?: boolean;
  letters?: boolean;
  messages?: boolean;
  garden?: boolean;
  posts?: boolean;
  quietStartMin?: number | null;
  quietEndMin?: number | null;
}

/**
 * Notification preferences. Missing rows read as defaults (marketing off). `allows` is the delivery-time gate: the
 * current preferences and time zone judged against the moment of delivery. Streak reminders, progress and garden news default
 * by age (off for minors and accounts with no age on record), so they are stored only once chosen and NULL means
 * "the default for my age", read on each ask; saving other settings leaves them NULL, so a minor's default ends at 18.
 * Offers are for known adults alone, and the night of `minorNight` holds every push to anyone else.
 */
export class NotificationPrefsService {
  constructor(private readonly pool: pg.Pool) {}

  /** The stored row, if any, and who it belongs to. */
  private async stored(userId: string): Promise<{ row: PrefsRow | null; owner: Owner }> {
    const res = await this.pool.query<PrefsRow & { minor: boolean; known_adult: boolean; from16: boolean; timezone: string; has_row: boolean }>(
      `SELECT ${notKnownAdultSql('u')} AS minor, NOT u.guest AND u.kind <> 'child' AND NOT ${notKnownAdultSql('u')} AS known_adult,
              ${knownConsentAgeSql('u')} AS from16, u.timezone, p.user_id IS NOT NULL AS has_row,
              p.streak, p.friends, p.games, p.events, p.marketing, p.progress, p.letters, p.messages, p.garden, p.posts, p.quiet_start_min, p.quiet_end_min
         FROM users u LEFT JOIN notification_prefs p ON p.user_id = u.id
        WHERE u.id = $1`,
      [userId],
    );
    const r = res.rows[0];
    // an unknown account gets a minor's defaults: the safe way to be wrong
    if (!r) return { row: null, owner: { minor: true, knownAdult: false, sixteenOrOver: false, timeZone: 'UTC' } };
    return { row: r.has_row ? r : null, owner: { minor: r.minor, knownAdult: r.known_adult, sixteenOrOver: r.from16, timeZone: r.timezone } };
  }

  private settings(row: PrefsRow | null, owner: Owner): NotificationSettings {
    const prefs = row ? toPrefs(row, owner) : defaultPrefs({ minor: owner.minor });
    return { ...prefs, night: minorNight(owner) };
  }

  async get(userId: string): Promise<NotificationSettings> {
    const { row, owner } = await this.stored(userId);
    return this.settings(row, owner);
  }

  /**
   * Upserts the caller's preferences; unspecified fields keep their value, the age-defaulted ones staying unchosen. Offers
   * cannot be turned on by anyone not known to be an adult, and are stored off whenever such an account saves.
   */
  async update(userId: string, patch: PrefsPatch): Promise<NotificationSettings> {
    const { row, owner } = await this.stored(userId);
    if (patch.marketing === true && !owner.knownAdult) throw new AppError('MARKETING_ADULTS_ONLY', 403, 'offers are sent to adults only');
    const base = defaultPrefs({ minor: owner.minor });
    const next: PrefsRow = {
      streak: patch.streak ?? row?.streak ?? null,
      friends: patch.friends ?? row?.friends ?? base.friends,
      games: patch.games ?? row?.games ?? base.games,
      events: patch.events ?? row?.events ?? base.events,
      marketing: owner.knownAdult && (patch.marketing ?? row?.marketing ?? base.marketing),
      progress: patch.progress ?? row?.progress ?? null,
      letters: patch.letters ?? row?.letters ?? null,
      messages: patch.messages ?? row?.messages ?? null,
      garden: patch.garden ?? row?.garden ?? null,
      posts: patch.posts ?? row?.posts ?? null,
      quiet_start_min: patch.quietStartMin === undefined ? (row?.quiet_start_min ?? null) : patch.quietStartMin,
      quiet_end_min: patch.quietEndMin === undefined ? (row?.quiet_end_min ?? null) : patch.quietEndMin,
    };
    await this.pool.query(
      `INSERT INTO notification_prefs
         (user_id, streak, friends, games, events, marketing, progress, letters, messages, garden, posts, quiet_start_min, quiet_end_min, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, now())
       ON CONFLICT (user_id) DO UPDATE SET
         streak = EXCLUDED.streak, friends = EXCLUDED.friends, games = EXCLUDED.games,
         events = EXCLUDED.events, marketing = EXCLUDED.marketing, progress = EXCLUDED.progress,
         letters = EXCLUDED.letters, messages = EXCLUDED.messages, garden = EXCLUDED.garden, posts = EXCLUDED.posts, quiet_start_min = EXCLUDED.quiet_start_min, quiet_end_min = EXCLUDED.quiet_end_min,
         updated_at = now()`,
      [
        userId,
        next.streak,
        next.friends,
        next.games,
        next.events,
        next.marketing,
        next.progress,
        next.letters,
        next.messages,
        next.garden,
        next.posts,
        next.quiet_start_min,
        next.quiet_end_min,
      ],
    );
    return this.settings(next, owner);
  }

  /** Delivery-time gate: category enabled, and neither the user's quiet hours nor their age's night now where they live. */
  async allows(userId: string, category: NotificationCategory, at: Date = new Date()): Promise<boolean> {
    const { row, owner } = await this.stored(userId);
    const settings = this.settings(row, owner);
    return allows(settings, category, minuteOfDayInTz(at, owner.timeZone), settings.night);
  }

  /**
   * When a push held by the gate would be allowed: the start of the minute quiet hours and the night end, while the
   * category is on and `at` is inside them. Null when the category is off or the moment is not quiet. Counted in
   * minutes of the local day, so on a night the clocks change the push goes an hour early or late, and a later look
   * holds it again if it is early.
   */
  async quietUntil(userId: string, category: NotificationCategory, at: Date = new Date()): Promise<Date | null> {
    const { row, owner } = await this.stored(userId);
    const settings = this.settings(row, owner);
    if (!settings[category]) return null;
    const left = minutesToQuietEnd(settings, minuteOfDayInTz(at, owner.timeZone), settings.night);
    if (left === null) return null;
    const minuteStart = at.getTime() - (at.getTime() % 60_000);
    return new Date(minuteStart + left * 60_000);
  }
}

export { NOTIFICATION_CATEGORIES };
