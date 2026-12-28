/** Pure notification-preference view helpers, with no React Native. */

import { dateText } from '@kurda/shared';
import type { TranslationKey } from '../i18n/translations.js';
import type { IconName } from '../theme/Icon.js';

export const NOTIFICATION_CATEGORIES = ['streak', 'friends', 'letters', 'messages', 'games', 'events', 'progress', 'garden', 'posts', 'marketing'] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

/** Typed as TranslationKey, not string, so a key cannot be printed untranslated. */
export const CATEGORY_LABEL: Record<NotificationCategory, TranslationKey> = {
  streak: 'notifications.pref.streak',
  friends: 'notifications.pref.friends',
  // Letters by bird have their own switch: somebody writing to you is not a friend's news.
  letters: 'notifications.pref.letters',
  // Messages in chats and groups: a person talking to you, which a friend's news is not either.
  messages: 'notifications.pref.messages',
  games: 'notifications.pref.games',
  events: 'notifications.pref.events',
  progress: 'notifications.pref.progress',
  // A friend's word or watering in the garden, at most once a day; off by default for a minor, like progress.
  garden: 'notifications.pref.garden',
  // What friends post and share of their day, and who reacts, a few a day; off by default for a minor.
  posts: 'notifications.pref.posts',
  marketing: 'notifications.pref.news',
};

/** Each kind's picture, as the app shows that place elsewhere, for whoever does not read the words. */
export const CATEGORY_ICON: Record<NotificationCategory, IconName> = {
  streak: 'flame',
  friends: 'people',
  letters: 'mail',
  messages: 'send',
  games: 'game',
  events: 'target',
  progress: 'trophy',
  garden: 'plant',
  posts: 'image',
  marketing: 'gift',
};

export interface NotificationPrefs {
  streak: boolean;
  friends: boolean;
  /**
   * A pen pal's bird at the window, or your own home with an answer; follows `friends` until chosen (the server's
   * rule).
   */
  letters: boolean;
  /** Messages in chats and groups; follows `friends` until chosen (the server's rule). */
  messages: boolean;
  games: boolean;
  events: boolean;
  /** Leagues and badges: a promotion, safe this week, a badge earned (off by default for a minor). */
  progress: boolean;
  /** A friend's word or watering in the garden, at most one a day. */
  garden: boolean;
  /** Friends' posts and days, and reactions to one's own (off by default for a minor). */
  posts: boolean;
  marketing: boolean;
  quietStartMin: number | null;
  quietEndMin: number | null;
  /** The night every push waits out for anyone not known to be an adult, set by the server for their age; null for an adult. */
  night?: QuietWindow | null;
}

/** A stretch of the day in minutes [0,1440), which may wrap midnight. */
export interface QuietWindow {
  startMin: number;
  endMin: number;
}

// Half an hour, which is what the steppers' spoken names say ("start half an hour earlier").
const STEP = 30;

/** "HH:MM" for a minute-of-day. */
export function formatMinute(min: number, locale?: string): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  // In the reader's language, which decides between twelve and twenty-four hours ("10:00 PM", "22:00"), as every time
  // in the app is.
  if (locale) {
    try {
      return dateText(new Date(2000, 0, 1, h, m), locale, { hour: 'numeric', minute: '2-digit' });
    } catch {
      // A language the phone has no data for: the clock as below.
    }
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Step a minute-of-day by ±30, wrapping within a day. */
export function stepMinute(min: number, dir: 1 | -1): number {
  return (((min + dir * STEP) % 1440) + 1440) % 1440;
}

export function quietEnabled(prefs: NotificationPrefs): boolean {
  return prefs.quietStartMin !== null && prefs.quietEndMin !== null;
}
