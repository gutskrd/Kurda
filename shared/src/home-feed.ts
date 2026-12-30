/**
 * Home as pages, one to a screen (GET /home): what people posted, with a page from Hevalo between them now and then, and
 * an honest end. The server decides the order; the phone only draws it. This file is the contract between the two.
 */
import type { AppLocale } from './locales.js';
import type { GameDialect } from './games/dialect.js';
import { splitPages } from './post-pages.js';
import type { PostTag } from './post-tags.js';
import type { RojItem, RojPerson } from './roj.js';

/**
 * What Home shows, as its names stand side by side: `community` is a grid of what was met well lately and of who else is
 * here, to choose from, `following` only what the people the reader follows wrote, their friends among them, and `all`,
 * where Home opens, what is new for the reader.
 */
export const HOME_SCOPES = ['community', 'following', 'all'] as const;
export type HomeScope = (typeof HOME_SCOPES)[number];

/** How many pages one answer holds: the first is small, so Home opens at once. */
export const HOME_FIRST_PAGES = 6;
export const HOME_PAGES = 12;
/** How many posts one answer of the Community grid holds: about four screens. */
export const COMMUNITY_POSTS = 18;

/** How much of a post's words its page is sent, with its line breaks; the rest is on the post's own page. */
export const PAGE_TEXT_CHARS = 700;

/** A post's words as its page sets them: a poem keeps its verses. */
export interface PageWords {
  text: string | null;
  /** The words go on past PAGE_TEXT_CHARS. */
  goesOn: boolean;
  /** The pages after the first, of a text written over several. */
  more?: PageWords[];
}

/** How much of a body a page's words are cut from: room for what collapses out of it. */
export const WORDS_READ_CHARS = PAGE_TEXT_CHARS * 2;
/** The word a cut would fall in, left out whole unless it is very long. */
const WORD_CUT = /\s\S{1,40}$/u;

/**
 * A post's words for its page, from its body as read (WORDS_READ_CHARS and one more of each of its `pages`): its lines
 * kept, without the spare room around them. The phone cuts a post its reader just wrote the same way.
 */
export function pageWords(body: string | null, pages = 1): PageWords {
  const [first = '', ...rest] = splitPages(body);
  if (pages < 2) return wordsOfPage(first);
  return { ...wordsOfPage(first), more: Array.from({ length: pages - 1 }, (_, i) => wordsOfPage(rest[i] ?? '')) };
}

function wordsOfPage(body: string): PageWords {
  // Counted as Postgres counts characters, so an emoji is one.
  const readOn = [...body].length > WORDS_READ_CHARS;
  const clean = body
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (clean === '') return { text: null, goesOn: false };
  const chars = [...clean];
  if (chars.length <= PAGE_TEXT_CHARS && !readOn) return { text: clean, goesOn: false };
  const cut = chars.slice(0, PAGE_TEXT_CHARS).join('');
  const inWord = /\S/.test(chars[PAGE_TEXT_CHARS] ?? ' ');
  const word = inWord ? WORD_CUT.exec(cut) : null;
  return { text: cut.slice(0, word?.index).trimEnd(), goesOn: true };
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
 * One page. `post` is a wall post as GET /feed sends it, with its page's words. `day` is one of what somebody the reader
 * does not follow shared with everyone for 24 hours, sent only to an app that asks for them (`days` of GET /home). `rest` is
 * a place to stop: `seen` when there is nothing new left (it is then the last page), `pause` after a good while of reading,
 * with more behind it.
 */
export type HomePage<Post> =
  | { type: 'post'; key: string; post: Post & { words: PageWords } }
  | { type: 'day'; key: string; day: { user: RojPerson; item: RojItem } }
  | { type: 'learn'; key: string; learn: LearnPage }
  | { type: 'rest'; key: string; why: 'seen' | 'pause' };

export interface HomePages<Post> {
  pages: HomePage<Post>[];
  /** Where the next answer goes on; null when the last page is the end. */
  next: string | null;
  /** With the grid's first answer: the kinds of the wall's filter there are enough posts of to narrow it to. */
  kinds?: string[];
  /** And the tags there are enough posts with, the commonest first. */
  tags?: PostTag[];
}

/** A rest page comes after this many posts for a grown-up, and after this many for anyone not known to be one. */
export const PAUSE_AFTER = 30;
export const PAUSE_AFTER_YOUNG = 20;

/** Posts told as seen in one go (POST /home/seen), each as `library:<id>` or `image:<id>`. */
export const SEEN_AT_ONCE = 50;
/** A post counts as seen once its page has stood still this long, in ms. */
export const SEEN_AFTER_MS = 1000;
