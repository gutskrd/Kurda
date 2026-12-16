/**
 * How the library page sorts its stories (both apps). Stories begun and not finished stand on the reader's display shelf to go on
 * with. The editors' picks, the legends and the newest stand on shelves that hold only stories not begun, each story on
 * the first of those shelves it belongs to. Bookmarks keep a shelf of their own however far each has been read, and the
 * stories finished end the page on theirs. A category's own page stands its stories on one shelf per level.
 */
import { STORY_LEVELS, type StoryLevel, type StoryLibrary, type StoryListItem } from './stories.js';

export type LibraryShelfKey = 'featured' | 'legends' | 'recent' | 'bookmarks' | 'finished';

export interface LibraryShelf {
  key: LibraryShelfKey;
  stories: StoryListItem[];
}

/** The most books one shelf holds; the rest are a search, a filter or a category away. */
export const SHELF_MOST = 12;

/** Not begun: a visitor's every story, and a reader's until they read past the start. */
export function isUnread(story: StoryListItem): boolean {
  const me = story.me;
  return !me || (me.finishedAt === null && me.share <= 0 && me.paragraph <= 0);
}

export interface LibraryLayout {
  /** begun and not finished, latest read first */
  reading: StoryListItem[];
  /** the shelves with a book on them, in the order the page shows them */
  shelves: LibraryShelf[];
  /** true when the page has stories but the reader has begun every one on its shelves */
  allBegun: boolean;
}

/** Read to the end. */
export function isFinished(story: StoryListItem): boolean {
  return !!story.me?.finishedAt;
}

export function libraryShelves(library: Pick<StoryLibrary, 'featured' | 'legends' | 'recent' | 'continue' | 'bookmarks' | 'finished'>): LibraryLayout {
  const reading = library.continue;
  const placed = new Set(reading.map((s) => s.id));
  const unread = (list: readonly StoryListItem[]): StoryListItem[] => {
    const out: StoryListItem[] = [];
    for (const story of list) {
      if (out.length >= SHELF_MOST) break;
      if (placed.has(story.id) || !isUnread(story)) continue;
      placed.add(story.id);
      out.push(story);
    }
    return out;
  };
  const rows: LibraryShelf[] = [
    { key: 'featured', stories: unread(library.featured) },
    { key: 'legends', stories: unread(library.legends ?? []) },
    { key: 'recent', stories: unread(library.recent) },
  ];
  const stocked = library.featured.length + (library.legends?.length ?? 0) + library.recent.length > 0;
  const shelves = rows.filter((r) => r.stories.length > 0);
  const own: LibraryShelf[] = [
    { key: 'bookmarks', stories: library.bookmarks.slice(0, SHELF_MOST) },
    { key: 'finished', stories: (library.finished ?? []).slice(0, SHELF_MOST) },
  ];
  return {
    reading,
    shelves: [...shelves, ...own.filter((r) => r.stories.length > 0)],
    allBegun: stocked && shelves.length === 0,
  };
}

export interface LevelShelf {
  level: StoryLevel;
  stories: StoryListItem[];
}

/** Stories on one shelf per level, easiest first, each shelf keeping the order the stories came in. */
export function levelShelves(stories: readonly StoryListItem[]): LevelShelf[] {
  return STORY_LEVELS.map((level) => ({ level, stories: stories.filter((s) => s.level === level) })).filter((shelf) => shelf.stories.length > 0);
}
