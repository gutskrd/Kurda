import type pg from 'pg';
import type { AppLocale, GameDialect, LearnPage } from '@kurda/shared';
import type { Cache } from '../cache/cache.js';
import { publishedProverbs } from '../lore/proverbs.js';
import { publishedRiddles } from '../lore/riddles.js';

/**
 * The pages from Hevalo between Home's posts: a proverb and a riddle by turns, in the reader's own written form, from the
 * published ones the Stories show (lore/). Which one comes is worked out from the reader, the day and how many they have
 * had that day, so nothing is noted about it: each day starts one further along the list, and a second one of a day
 * comes from far off in it, so a reader meets nearly all of them before one returns.
 */
export interface LearnShelf {
  proverbs: LearnPage[];
  riddles: LearnPage[];
}

const SHELF_SECONDS = 600;

type Translations<T> = Partial<Record<AppLocale, T>>;
/** Each language's translation as `pick` has it, without those it finds nothing in. */
function translated<From, To>(all: Translations<From>, pick: (t: From) => To | null): Translations<To> {
  const out: Translations<To> = {};
  for (const [locale, t] of Object.entries(all) as Array<[AppLocale, From]>) {
    const to = pick(t);
    if (to) out[locale] = to;
  }
  return out;
}
const filled = (v: string | undefined): v is string => typeof v === 'string' && v.trim() !== '';

/** Everything Home may show between posts in this variety, kept for ten minutes. */
export function learnShelf(db: Pick<pg.Pool, 'query'>, cache: Pick<Cache, 'withCache'>, dialect: GameDialect): Promise<LearnShelf> {
  return cache.withCache('home', `learn:${dialect}`, SHELF_SECONDS, async () => {
    const [proverbs, riddles] = await Promise.all([publishedProverbs(db, { dialect }), publishedRiddles(db, { dialect })]);
    return {
      proverbs: proverbs.map((p) => ({
        type: 'proverb' as const,
        slug: p.payload.slug,
        dialect,
        text: p.payload.text,
        translations: translated(p.translations, ({ translation, meaning }) => ({ translation, meaning })),
      })),
      riddles: riddles.map((r) => ({
        type: 'riddle' as const,
        slug: r.payload.slug,
        dialect,
        question: r.payload.question,
        answer: r.payload.answer,
        translations: translated(r.translations, ({ question, answer }) => (filled(question) ? { question, ...(filled(answer) ? { answer } : {}) } : null)),
      })),
    };
  });
}

/** Where the `n`th step into a list lands, as a share of it: halves, then quarters, each as far as can be from those before. */
function spread(n: number): number {
  let share = 0;
  for (let half = 0.5, left = n; left > 0; half /= 2, left = Math.floor(left / 2)) if (left % 2 === 1) share += half;
  return share;
}

/** The `nth` page from Hevalo of a reader's day; null when there is none in this variety. A visitor has no id, and so the day's own. */
export function learnPage(shelf: LearnShelf, reader: string | null, now: Date, nth: number): LearnPage | null {
  const start = (reader ? parseInt(reader.slice(0, 8), 16) : 0) + Math.floor(now.getTime() / 86_400_000);
  const lists = [shelf.proverbs, shelf.riddles];
  // The day decides which of the two is first, so a reader who meets one a day meets both.
  const list = lists[(start + nth) % 2]!.length > 0 ? lists[(start + nth) % 2]! : lists[(start + nth + 1) % 2]!;
  if (list.length === 0) return null;
  return list[(start + Math.floor(spread(Math.floor(nth / 2)) * list.length)) % list.length]!;
}
