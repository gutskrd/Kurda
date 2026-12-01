/**
 * The book's sources, read from the course seed files: the road plan, its unit files, and the chapter-end stories; plus
 * the book's own beat tellings (book-beats.json), hand-picked review lines (book-lines.json) and reference page
 * (book-extras.json), which the seeder ignores. Read once and cached, since the files change only with a deploy.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { ROAD_DIR } from '../content/road-seed.js';
import { bookExtrasOf, withBookBeats, withBookLines, type BookBeats, type BookExtras, type BookLines, type BookPlan, type BookStory, type BookUnitDoc } from './road-book.js';

export const STORIES_FILE = new URL('../../content/stories/road.json', import.meta.url);

/** The book's hand-written tellings of the beats, by lesson key: the book's alone, so the app's lessons keep the plan's beats. */
export const BOOK_BEATS_FILE = new URL('book-beats.json', ROAD_DIR);

/** The lines the book's review steps print, picked by hand to fit their scenes, by lesson key. */
export const BOOK_LINES_FILE = new URL('book-lines.json', ROAD_DIR);

/** The months, the numbers and the little words, for the book's reference page. */
export const BOOK_EXTRAS_FILE = new URL('book-extras.json', ROAD_DIR);

export interface RoadBookSources {
  /** the road's plan, each lesson with the book's own telling of its beat beside the beat, and a review step with its picked lines */
  plan: BookPlan;
  /** each chapter's unit file, by chapter */
  docs: Map<number, BookUnitDoc>;
  stories: BookStory[];
  /** what the reference page lists */
  extras: BookExtras;
}

let loaded: Promise<RoadBookSources> | null = null;

/** A JSON file, or `fallback` when it is not there. */
async function readOptional<T>(file: URL, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  } catch (err) {
    if ((err as { code?: string }).code !== 'ENOENT') throw err;
    return fallback;
  }
}

async function load(): Promise<RoadBookSources> {
  const plan = JSON.parse(await readFile(new URL('plan.json', ROAD_DIR), 'utf8')) as BookPlan;
  const docs = new Map<number, BookUnitDoc>();
  for (const name of (await readdir(ROAD_DIR)).filter((f) => /^unit-\d{2}\.json$/.test(f)).sort()) {
    docs.set(Number(name.slice(5, 7)), JSON.parse(await readFile(new URL(name, ROAD_DIR), 'utf8')) as BookUnitDoc);
  }
  const stories = (await readOptional<{ stories?: BookStory[] }>(STORIES_FILE, {})).stories ?? [];
  // without its own tellings the book still prints, from the plan's beats, as best it can fit them
  const beats = await readOptional<BookBeats>(BOOK_BEATS_FILE, {});
  const lines = await readOptional<BookLines>(BOOK_LINES_FILE, {});
  const extras = bookExtrasOf(await readOptional<unknown>(BOOK_EXTRAS_FILE, {}));
  return { plan: withBookLines(withBookBeats(plan, beats), lines), docs, stories, extras };
}

/** A JSON file read at once, or `fallback` when it is not there. */
function readOptionalNow<T>(file: URL, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch (err) {
    if ((err as { code?: string }).code !== 'ENOENT') throw err;
    return fallback;
  }
}

/** The book's sources read at once, uncached: for the road check, which reads everything else the same way. */
export function readRoadBookSources(): RoadBookSources {
  const plan = JSON.parse(readFileSync(new URL('plan.json', ROAD_DIR), 'utf8')) as BookPlan;
  const docs = new Map<number, BookUnitDoc>();
  for (const name of readdirSync(ROAD_DIR).filter((f) => /^unit-\d{2}\.json$/.test(f)).sort()) {
    docs.set(Number(name.slice(5, 7)), JSON.parse(readFileSync(new URL(name, ROAD_DIR), 'utf8')) as BookUnitDoc);
  }
  const stories = readOptionalNow<{ stories?: BookStory[] }>(STORIES_FILE, {}).stories ?? [];
  const told = withBookBeats(plan, readOptionalNow<BookBeats>(BOOK_BEATS_FILE, {}));
  return { plan: withBookLines(told, readOptionalNow<BookLines>(BOOK_LINES_FILE, {})), docs, stories, extras: bookExtrasOf(readOptionalNow<unknown>(BOOK_EXTRAS_FILE, {})) };
}

/** The book's sources, read on first use; a failed read is tried again next time. */
export function loadRoadBookSources(): Promise<RoadBookSources> {
  if (!loaded) {
    loaded = load();
    loaded.catch(() => {
      loaded = null;
    });
  }
  return loaded;
}
