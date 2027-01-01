import type pg from 'pg';
import {
  COMMUNITY_POSTS,
  HOME_FIRST_PAGES,
  HOME_PAGES,
  PAUSE_AFTER,
  PAUSE_AFTER_YOUNG,
  WORDS_READ_CHARS,
  postTagsFor,
  pageWords,
  type FeedPeriod,
  type FeedSort,
  type GameDialect,
  type HomePage,
  type HomePages,
  type HomeScope,
  type PostTag,
  type RojItem,
  type RojPerson,
} from '@kurda/shared';
import type { Cache } from '../cache/cache.js';
import type { PublicUrl } from '../cosmetics/access.js';
import { askOften } from '../db/often.js';
import { AppError } from '../plugins/errors.js';
import { notKnownAdultSql } from '../users/age.js';
import type { FeedCursor } from './cursor.js';
import { COMMUNITY_CARDS } from './communityOrder.js';
import { CommunityPlanner } from './communityPlan.js';
import { WINDOW_DAYS } from './forYou.js';
import { HOME_DAYS } from './homeOrder.js';
import { DayPlanner } from './dayPlan.js';
import { decodeHomeCursor, encodeHomeCursor, type HomeCursor, type Run } from './homeCursor.js';
import { learnPage, learnShelf } from './homeLearn.js';
import { LEARN_EVERY, LEARN_WHEN_EMPTY, START, slots } from './homePages.js';
import { HomePlanner, type HomeAsked } from './homePlan.js';
import { seenTodaySql } from './homeSeen.js';
import { FeedService, kindOfPost, resolveKind, type FeedItem, type FeedKind, type FeedSection } from './service.js';
import type { FeedRow } from './wallSql.js';

/**
 * Home as pages, one to a screen (shared/src/home-feed.ts). A signed-in reader is shown each post once: a known
 * grown-up's come in the order of homeOrder.ts, anyone else's newest first with nothing worked out about them, and when
 * there is nothing new Home says so and ends. A visitor, who has no record of what they saw, and a grown-up who chose
 * another order get the wall's own pages (service.ts), seen posts and all. Pages from Hevalo and places to rest come
 * between them either way (homePages.ts), and what a card holds is the wall's. A known grown-up's own order also has a day
 * between its posts now and then, of somebody they do not follow (dayPlan.ts), where the app asks for them.
 *
 * The Community grid is posts alone, in the order of communityOrder.ts for a known grown-up and newest first for anyone
 * else, seen or not, and ends after COMMUNITY_CARDS.
 */
export interface HomeReader {
  id: string;
  /** an account nobody signed up for yet: no record of what it saw, so it reads as a visitor */
  guest: boolean;
  /** its wall ends with the last days, newest first (shared/src/country-rules.ts `feedEnds`) */
  feedEnds: boolean;
}

export interface HomeAsk {
  scope: HomeScope;
  section: FeedSection;
  kind: FeedKind;
  /** the Community grid narrowed to one tag */
  tag?: PostTag | null;
  /** the Community grid narrowed to posts with all of these words, the newest first: what a search found */
  words?: readonly string[];
  sort?: FeedSort;
  period?: FeedPeriod;
  cursor?: string;
  /** a visitor's written form; a learner's own course decides theirs */
  dialect?: GameDialect;
  publicUrl: PublicUrl;
  /** the app shows somebody's day as a page */
  days?: boolean;
  /** for tests: the moment Home is opened */
  now?: Date;
}

/** Posts read for one answer, with where the next one goes on; null when nothing is left. */
interface Taken {
  rows: FeedRow[];
  /** posts after these */
  left: number;
  next: ((used: number, run: Run) => HomeCursor) | null;
}

/** A post as a page of Home, with the words of each of its pages. */
const postPage = ({ card, body, pages }: { card: FeedItem; body: string | null; pages: number }): HomePage<FeedItem> => ({ type: 'post', key: card.key, post: { ...card, words: pageWords(body, pages) } });

/** The same place, with the days still to come. */
const withDays = (cursor: HomeCursor, days: string[]): HomeCursor => (cursor.kind === 'list' ? { ...cursor, days } : cursor);

/** Reads days by their ids, as `reader` may see them now (roj/service.ts). */
export type DaysRead = (readerId: string, ids: readonly string[], publicUrl: PublicUrl) => Promise<{ user: RojPerson; item: RojItem }[]>;

export class HomeService {
  private readonly wall: FeedService;
  private readonly planner: HomePlanner;
  private readonly community: CommunityPlanner;
  private readonly dayPlanner: DayPlanner;

  constructor(
    private readonly pool: pg.Pool,
    private readonly cache: Cache,
    /** for tests: what the Community grid's draw is made with */
    random: () => number = Math.random,
    private readonly daysRead: DaysRead = async () => [],
  ) {
    this.wall = new FeedService(pool);
    this.planner = new HomePlanner(pool, cache);
    this.community = new CommunityPlanner(pool, cache, this.planner, random);
    this.dayPlanner = new DayPlanner(pool, cache);
  }

  /** The next pages; null for a kind that cannot be in its half, as the wall answers it. */
  async pages(reader: HomeReader | null, ask: HomeAsk): Promise<HomePages<FeedItem> | null> {
    const half = resolveKind(ask.section, ask.kind);
    if (!half.ok) return null;
    const now = ask.now ?? new Date();
    const known = await this.reader(reader?.id ?? null, now);
    const ranked = known.adult && !reader?.feedEnds && (ask.sort ?? 'foryou') === 'foryou';
    if (ask.scope === 'community') return this.grid(reader, { ...ask, section: half.section }, half.dbType, known.adult, ranked && !ask.words, now);
    const listed = reader !== null && !reader.guest && (ranked || reader.feedEnds || (!known.adult && ['foryou', 'newest'].includes(ask.sort ?? 'foryou')));
    // The wall has no order of its own for a visitor but the newest first.
    const sort = reader?.feedEnds || (ask.sort ?? 'foryou') === 'foryou' ? 'newest' : ask.sort!;

    const cursor = ask.cursor === undefined ? null : decodeHomeCursor(ask.cursor, listed ? null : sort);
    if (ask.cursor !== undefined && !cursor) throw new AppError('BAD_CURSOR', 400, 'unknown home cursor');
    // A second visit on the same day goes on with the day's pages from Hevalo.
    const from = cursor?.run ?? { ...START, learn: Math.floor(known.seenToday / LEARN_EVERY) };
    const size = cursor ? HOME_PAGES : HOME_FIRST_PAGES;
    const pauseAfter = known.adult ? PAUSE_AFTER : PAUSE_AFTER_YOUNG;

    const plain = ask.scope === 'all' && half.section === 'all' && !half.dbType;
    const days = cursor?.kind === 'list' ? cursor.days : ask.days && listed && ranked && plain && !cursor ? await this.dayPlanner.plan(reader.id, now) : [];

    let taken: Taken;
    if (listed) {
      const asked: HomeAsked = {
        section: half.section, dbType: half.dbType, followed: ask.scope === 'following', ranked, readerId: reader.id, days: reader.feedEnds ? WINDOW_DAYS : HOME_DAYS, now,
      };
      taken = await this.fromList(asked, cursor?.kind === 'list' ? cursor : null, (left) => slots(from, size, left, pauseAfter, days.length).slots);
    } else {
      const count = slots(from, size, Infinity, pauseAfter).slots.filter((s) => s === 'post').length;
      const read = await this.wall.read(reader?.id ?? null, {
        section: ask.section, kind: ask.kind, sort, period: ask.period, cursor: cursor?.kind === 'wall' ? cursor.after : null, limit: count, now,
        endsRecent: reader?.feedEnds, followed: ask.scope === 'following', bodyChars: WORDS_READ_CHARS,
      });
      if (!read) return null;
      const after: FeedCursor | null = read.next;
      taken = { rows: read.rows, left: after ? Infinity : 0, next: after && ((_used, run) => ({ kind: 'wall', run, after })) };
    }

    // The last pages are sent together, however the rests and lessons fall among them.
    const laid = slots(from, taken.next ? size : Infinity, taken.rows.length + taken.left, pauseAfter, days.length);
    const used = laid.slots.filter((s) => s === 'post').length;
    const nothing = cursor === null && taken.rows.length === 0;
    const learns = nothing || laid.slots.includes('learn');
    const due = days.slice(0, laid.slots.filter((s) => s === 'day').length);
    const [cards, shown, shelf] = await Promise.all([
      this.wall.turned(taken.rows.slice(0, used), reader?.id ?? null, ask.publicUrl),
      due.length > 0 ? this.daysRead(reader!.id, due, ask.publicUrl) : [],
      learns ? learnShelf(this.pool, this.cache, known.dialect ?? ask.dialect ?? 'kmr') : null,
    ]);

    const pages: HomePage<FeedItem>[] = [];
    const learn = (nth: number): void => {
      const page = shelf && learnPage(shelf, reader && !reader.guest ? reader.id : null, now, nth);
      if (page) pages.push({ type: 'learn', key: `learn:${nth}:${page.slug}`, learn: page });
    };
    let [post, nth, posts, day] = [0, from.learn, from.posts, 0];
    for (const slot of nothing ? Array.from({ length: LEARN_WHEN_EMPTY }, () => 'learn' as const) : laid.slots) {
      if (slot === 'learn') learn(nth++);
      else if (slot === 'pause') pages.push({ type: 'rest', key: `rest:${posts}`, why: 'pause' });
      else if (slot === 'day') {
        // One that is over by now, or closed to this reader, leaves its place out.
        const one = shown.find((d) => d.item.id === due[day]);
        if (one) pages.push({ type: 'day', key: `day:${one.item.id}`, day: one });
        day += 1;
      }
      else {
        pages.push(postPage(cards[post]!));
        post += 1;
        posts += 1;
      }
    }
    if (!taken.next) pages.push({ type: 'rest', key: 'rest:seen', why: 'seen' });
    return { pages, next: taken.next && encodeHomeCursor(withDays(taken.next(used, laid.run), days.slice(due.length))) };
  }

  /** The next posts of the Community grid. */
  private async grid(reader: HomeReader | null, ask: HomeAsk, dbType: string | null, adult: boolean, ranked: boolean, now: Date): Promise<HomePages<FeedItem>> {
    const sort = reader?.feedEnds || (ask.sort ?? 'foryou') === 'foryou' ? 'newest' : ask.sort!;
    const cursor = ask.cursor === undefined ? null : decodeHomeCursor(ask.cursor, ranked ? null : sort);
    if (ask.cursor !== undefined && !cursor) throw new AppError('BAD_CURSOR', 400, 'unknown home cursor');
    const from = cursor?.run ?? START;
    const run: Run = { ...from, posts: from.posts + COMMUNITY_POSTS };

    let rows: FeedRow[];
    let next: HomeCursor | null;
    if (ranked) {
      const asked = { section: ask.section, dbType, tag: ask.tag ?? null, readerId: reader!.id, now };
      const ids = cursor?.kind === 'list' ? cursor.ids : await this.community.plan(asked);
      rows = await this.community.listed(asked, ids, COMMUNITY_POSTS, WORDS_READ_CHARS);
      // Fewer than asked for means the grid has no more this reader may see.
      const left = rows.length < COMMUNITY_POSTS ? [] : ids.slice(ids.indexOf(rows.at(-1)!.id) + 1);
      next = left.length > 0 ? { kind: 'list', run, shown: [], ids: left, days: [] } : null;
    } else {
      const read = await this.wall.read(reader?.id ?? null, {
        section: ask.section, kind: ask.kind, tag: ask.tag, words: ask.words, sort, period: ask.period, cursor: cursor?.kind === 'wall' ? cursor.after : null, limit: COMMUNITY_POSTS, now,
        endsRecent: reader?.feedEnds, bodyChars: WORDS_READ_CHARS,
      });
      rows = read?.rows ?? [];
      next = read?.next && run.posts < COMMUNITY_CARDS ? { kind: 'wall', run, after: read.next } : null;
    }

    const [cards, narrows] = await Promise.all([this.wall.turned(rows, reader?.id ?? null, ask.publicUrl), cursor || ask.words ? undefined : this.community.narrows(now)]);
    const pages: HomePage<FeedItem>[] = cards.map(postPage);
    if (!next) pages.push({ type: 'rest', key: 'rest:seen', why: 'seen' });
    const offered = postTagsFor(adult);
    return { pages, next: next && encodeHomeCursor(next), ...(narrows ? { kinds: narrows.kinds.map(kindOfPost), tags: narrows.tags.filter((tag): tag is PostTag => offered.includes(tag as PostTag)) } : {}) };
  }

  /** What Home needs to know of its reader, in one read. A visitor is not a known grown-up, and has seen nothing. */
  private async reader(id: string | null, now: Date): Promise<{ adult: boolean; dialect: GameDialect | null; seenToday: number }> {
    if (!id) return { adult: false, dialect: null, seenToday: 0 };
    const r = await askOften<{ adult: boolean; road: string | null; seen: number }>(
      this.pool,
      `SELECT NOT u.guest AND NOT ${notKnownAdultSql('u')} AS adult, u.road_dialect AS road, ${seenTodaySql('u.id', '$2::timestamptz')} AS seen
         FROM users u WHERE u.id = $1`,
      [id, now],
    );
    const { adult = false, road = null, seen = 0 } = r.rows[0] ?? {};
    return { adult, dialect: road === 'kmr' || road === 'ckb' ? road : null, seenToday: seen };
  }

  /**
   * The next posts of a reader's list. When it runs out, what has been posted since is set in order anew, without what
   * they were just sent; when that too is nothing, they have seen it all.
   */
  private async fromList(asked: HomeAsked, cursor: Extract<HomeCursor, { kind: 'list' }> | null, lay: (left: number) => string[]): Promise<Taken> {
    const plan = (sent: string[]): Promise<string[]> => (asked.ranked ? this.planner.ranked(asked, sent) : this.planner.newest(asked, sent));
    const rows: FeedRow[] = [];
    let ids = cursor?.ids ?? (await plan([]));
    const take = async (): Promise<void> => {
      const want = lay(rows.length + ids.length).filter((s) => s === 'post').length - rows.length;
      const got = await this.planner.listed(asked, ids, want, WORDS_READ_CHARS);
      // Fewer than asked for means the list has no more this reader may see.
      ids = got.length < want ? [] : got.length > 0 ? ids.slice(ids.indexOf(got.at(-1)!.id) + 1) : ids;
      rows.push(...got);
    };
    await take();
    const sent = (): string[] => [...(cursor?.shown ?? []), ...rows.map((r) => r.id)];
    let isNew = cursor === null;
    if (!isNew && ids.length === 0 && lay(rows.length).length < lay(Infinity).length) {
      isNew = true;
      ids = await plan(sent());
      await take();
    }
    const fits = lay(rows.length + ids.length).filter((s) => s === 'post').length;
    if (isNew && ids.length === 0 && fits >= rows.length) return { rows, left: 0, next: null };
    return {
      rows,
      left: ids.length,
      // A post there was no place for after all goes back to the front of the list.
      next: (used, run) => {
        const read = rows.map((r) => r.id);
        return { kind: 'list', run, shown: [...(cursor?.shown ?? []), ...read.slice(0, used)], ids: [...read.slice(used), ...ids], days: [] };
      },
    };
  }
}

