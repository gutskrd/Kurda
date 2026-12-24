/**
 * Home as pages, one to a screen (GET /home): what people posted, with a page from Hevalo between them now and then, and
 * an honest end. The server decides the order; the phone only draws it. This file is the contract between the two.
 */
import type { AppLocale } from './locales.js';
import type { GameDialect } from './games/dialect.js';

/** Whose posts Home shows: everybody's, or only friends'. */
export const HOME_SCOPES = ['all', 'friends'] as const;
export type HomeScope = (typeof HOME_SCOPES)[number];

/** How many pages one answer holds: the first is small, so Home opens at once. */
export const HOME_FIRST_PAGES = 6;
export const HOME_PAGES = 12;

/** How much of a post's words its page is sent, with its line breaks; the rest is on the post's own page. */
export const PAGE_TEXT_CHARS = 700;

/** A post's words as its page sets them: a poem keeps its verses. */
export interface PageWords {
  text: string | null;
  /** The words go on past PAGE_TEXT_CHARS. */
  goesOn: boolean;
}

/** A page from Hevalo itself, in the reader's own written form. */
export type LearnPage =
  | {
      type: 'proverb';
      slug: string;
      dialect: GameDialect;
      text: string;
      /** The proverb in each language it has been put into, and what it means. */
      translations: Partial<Record<AppLocale, { translation: string; meaning: string }>>;
    }
  | {
      type: 'riddle';
      slug: string;
      dialect: GameDialect;
      question: string;
      answer: string;
      translations: Partial<Record<AppLocale, { question: string; answer?: string }>>;
    };

/**
 * One page. `post` is a wall post as GET /feed sends it, with its page's words. `rest` is a place to stop: `seen` when
 * there is nothing new left (it is then the last page), `pause` after a good while of reading, with more behind it.
 */
export type HomePage<Post> =
  | { type: 'post'; key: string; post: Post & { words: PageWords } }
  | { type: 'learn'; key: string; learn: LearnPage }
  | { type: 'rest'; key: string; why: 'seen' | 'pause' };

export interface HomePages<Post> {
  pages: HomePage<Post>[];
  /** Where the next answer goes on; null when the last page is the end. */
  next: string | null;
}

/** A rest page comes after this many posts for a grown-up, and after this many for anyone not known to be one. */
export const PAUSE_AFTER = 30;
export const PAUSE_AFTER_YOUNG = 20;

/** Posts told as seen in one go (POST /home/seen), each as `library:<id>` or `image:<id>`. */
export const SEEN_AT_ONCE = 50;
/** A post counts as seen once its page has stood still this long, in ms. */
export const SEEN_AFTER_MS = 1000;
