import type { Redis } from 'ioredis';
import { localDay } from '@kurda/shared';
import { batchMessages } from './batching.js';
import { pushPicture } from './pictures.js';
import type { PushMessage, PushProvider } from './provider.js';
import { pushText } from './texts.js';
import type { DeviceTokenService } from './tokens-service.js';
import type { NotificationCategory } from '../notifications/prefs.js';

export interface Notification {
  category: NotificationCategory;
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface DeliveryReport {
  sent: number;
  pruned: number;
  /** True when preferences/quiet hours blocked delivery at send time. */
  suppressed?: boolean;
  /** For a push held by quiet hours or a parent's rest to go when they end (`HELD_IN_QUIET`): when that is. */
  heldUntil?: Date;
}

/**
 * How long a push may wait for an offline phone before it is not worth showing. A reminder is about today, so it
 * lapses after two hours (the latest goes at 21:00, so never after midnight); everything else keeps the service's
 * default.
 */
const FRESH_FOR: Partial<Record<NotificationCategory, number>> = {
  streak: 2 * 60 * 60,
  // A message is waiting in the chat once the phone is back, so a day-old banner for it is only noise.
  messages: 24 * 60 * 60,
  posts: 24 * 60 * 60,
};

/**
 * Categories whose push waits for quiet hours, or a parent's rest, to end instead of being dropped: a letter is a person
 * writing to you, while a reminder or badge news is worthless the next morning.
 */
export const HELD_IN_QUIET: ReadonlySet<NotificationCategory> = new Set(['letters']);

/**
 * The pushes Hevalo sends of its own accord: reminders, league and badge news, garden news, events and offers. A person
 * hears at most DAILY_NUDGES of these a day, whatever their mix. A person reaching you (a message, a letter, a friend or
 * family notice, a game invite) is never held back by it.
 */
export const NUDGE_CATEGORIES: ReadonlySet<NotificationCategory> = new Set(['streak', 'progress', 'garden', 'events', 'marketing']);
export const DAILY_NUDGES = 3;
/** Friends' posts and days and reactions to one's own have a few a day of their own beside those (social/friend-news.ts). */
export const DAILY_POSTS = 5;

/** What is counted for a day: the nudges, or friends' posts and reactions. */
export type NudgeCount = 'nudges' | 'posts';

/** Counts a person's nudges on their local day; `take` says whether one more may go, and counts it if so. */
export interface NudgeCap {
  take(userId: string, day: string, what?: NudgeCount): Promise<boolean>;
}

const countedAs = (category: NotificationCategory): NudgeCount | null => (NUDGE_CATEGORIES.has(category) ? 'nudges' : category === 'posts' ? 'posts' : null);

/**
 * The cap kept in Redis, one counter per person and day that lapses two days on. A counter that cannot be read lets the
 * push through: a lost count costs one extra push, a stuck one would silence everyone.
 */
export function redisNudgeCap(redis: Pick<Redis, 'multi'>, limit = DAILY_NUDGES, posts = DAILY_POSTS): NudgeCap {
  return {
    async take(userId, day, what = 'nudges') {
      const key = `push:${what}:${userId}:${day}`;
      try {
        const res = await redis.multi().incr(key).expire(key, 2 * 24 * 60 * 60).exec();
        const count = Number(res?.[0]?.[1] ?? 0);
        return count <= (what === 'posts' ? posts : limit);
      } catch {
        return true;
      }
    },
  };
}

/**
 * Whether something other than the person's own settings keeps a push from them: true for a parent's switch, and the
 * end of the rest while a parent's bedtime or daily limit pauses Hevalo (parental/supervision.ts).
 */
export type PushMute = (userId: string, notification: Notification) => Promise<boolean | Date>;

/** The delivery-time preference gate. */
export interface NotificationGate {
  allows(userId: string, category: NotificationCategory, at?: Date): Promise<boolean>;
  /** when a push held back only by quiet hours could go (notifications/prefs-service.ts) */
  quietUntil?(userId: string, category: NotificationCategory, at?: Date): Promise<Date | null>;
}

/**
 * Push delivery: fans a notification out to all of a user's devices, batched per provider, and prunes tokens the
 * provider rejects. Runs from the queue worker via `makePushSendJob`; re-running `deliver` resends, which providers
 * deduplicate per token.
 */
export class PushService {
  constructor(
    private readonly tokens: DeviceTokenService,
    private readonly provider: PushProvider,
    private readonly gate?: NotificationGate,
    private readonly muted?: PushMute,
    private readonly cap?: NudgeCap,
  ) {}

  /** Send to every device of `userId`; returns counts sent + pruned. */
  async deliver(userId: string, notification: Notification): Promise<DeliveryReport> {
    // Preferences and quiet hours are checked at delivery, so a change applies to sends already queued.
    if (this.gate && !(await this.gate.allows(userId, notification.category))) {
      const heldUntil = HELD_IN_QUIET.has(notification.category) ? await this.gate.quietUntil?.(userId, notification.category) : null;
      return { sent: 0, pruned: 0, suppressed: true, ...(heldUntil ? { heldUntil } : {}) };
    }
    // a teen whose parent switched letters, messages, games or friends off is not pushed about them; the inbox keeps it
    const muted = this.muted ? await this.muted(userId, notification) : false;
    if (muted instanceof Date) {
      return { sent: 0, pruned: 0, suppressed: true, ...(HELD_IN_QUIET.has(notification.category) ? { heldUntil: muted } : {}) };
    }
    if (muted) return { sent: 0, pruned: 0, suppressed: true };

    const { devices, locale, timeZone, minor } = await this.tokens.recipient(userId);
    if (devices.length === 0) return { sent: 0, pruned: 0 };
    // counted only once it would reach a phone, so a push nobody could receive takes no place in the day's few
    const counted = countedAs(notification.category);
    if (this.cap && counted && !(await this.cap.take(userId, localDay(new Date(), timeZone ?? 'UTC'), counted))) {
      return { sent: 0, pruned: 0, suppressed: true };
    }

    // Worded at sending in the reader's current language (texts.ts); the notice keeps its English for the list, which the apps word themselves.
    const { title, body } = pushText(notification, { userId, locale, timeZone, minor }) ?? notification;
    // The category rides along so the app can open something sensible for data naming no screen (a streak reminder opens lessons).
    const picture = pushPicture(notification.data);
    const data = { ...notification.data, ...(picture ? { picture } : {}), category: notification.category };
    const ttlSeconds = FRESH_FOR[notification.category];
    const messages: PushMessage[] = devices.map((d) => ({
      token: d.token,
      platform: d.platform,
      title,
      body,
      data,
      ...(ttlSeconds !== undefined ? { ttlSeconds } : {}),
    }));

    let sent = 0;
    const invalid: string[] = [];
    for (const batch of batchMessages(messages)) {
      const res = await this.provider.send(batch);
      sent += res.sent;
      invalid.push(...res.invalidTokens);
    }

    const pruned = await this.tokens.prune(invalid);
    return { sent, pruned };
  }
}
