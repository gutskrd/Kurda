/** The story list: the filter it asks the server with, and what its columns and coverage summary show. */
import { MIN_QUESTION_BANK, STORY_DIALECTS, STORY_LENGTHS, isStoryLevel, type StoryDialect, type StoryLength, type StoryLevel } from '@kurda/shared';
import type { AdminStorySummary, StoryReviewStatus, StoryStatus } from './model';

/**
 * What the list asks the server for. The server filters and pages
 * (GET /admin/stories?…&limit&offset), so every choice here is a query
 * parameter; `query` is matched against the title and the address.
 */
export interface ListFilter {
  status: StoryStatus | 'all';
  dialect: StoryDialect | 'all';
  level: StoryLevel | 'all';
  /** A category slug. */
  category: string | 'all';
  review: StoryReviewStatus | 'all';
  /** Only the library's featured stories. */
  featured: boolean;
  query: string;
}

export const STATUS_TABS: ReadonlyArray<StoryStatus | 'all'> = ['all', 'draft', 'in_review', 'published', 'archived'];

export const DEFAULT_FILTER: ListFilter = { status: 'all', dialect: 'all', level: 'all', category: 'all', review: 'all', featured: false, query: '' };

/** How many rows a page of the list holds (the server allows up to 100). */
export const PAGE_SIZE = 50;

/** A saved filter read back, each part checked, so a stale or hand-edited one cannot ask for what the server refuses. */
export function readListFilter(raw: unknown): ListFilter {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_FILTER;
  const r = raw as Partial<Record<keyof ListFilter, unknown>>;
  return {
    status: STATUS_TABS.some((s) => s === r.status) ? (r.status as ListFilter['status']) : 'all',
    dialect: r.dialect === 'kurmanci' || r.dialect === 'sorani' ? r.dialect : 'all',
    level: isStoryLevel(r.level) ? r.level : 'all',
    category: typeof r.category === 'string' && r.category !== '' ? r.category : 'all',
    review: r.review === 'unreviewed' || r.review === 'approved' ? r.review : 'all',
    featured: r.featured === true,
    query: typeof r.query === 'string' ? r.query : '',
  };
}

/** Whether anything narrows the list beyond the status tab. */
export function isFiltered(filter: ListFilter): boolean {
  return (
    filter.status !== 'all' ||
    filter.dialect !== 'all' ||
    filter.level !== 'all' ||
    filter.category !== 'all' ||
    filter.review !== 'all' ||
    filter.featured ||
    filter.query.trim() !== ''
  );
}

/** The query string for one page of the list, with only the parts that narrow it. */
export function listParams(filter: ListFilter, page = 0, pageSize = PAGE_SIZE): string {
  const p = new URLSearchParams();
  const q = filter.query.trim();
  if (q) p.set('q', q.slice(0, 80));
  if (filter.status !== 'all') p.set('status', filter.status);
  if (filter.dialect !== 'all') p.set('dialect', filter.dialect);
  if (filter.level !== 'all') p.set('level', String(filter.level));
  if (filter.category !== 'all') p.set('category', filter.category);
  if (filter.review !== 'all') p.set('review', filter.review);
  if (filter.featured) p.set('featured', '1');
  p.set('limit', String(pageSize));
  if (page > 0) p.set('offset', String(page * pageSize));
  return p.toString();
}

/**
 * Published stories per variety and length. A length with none cannot be
 * chosen in a game's setup, and a variety with none shows learners an empty
 * shelf, so a zero here is worth seeing.
 */
export function publishedCoverage(list: readonly AdminStorySummary[]): Record<StoryDialect, Record<StoryLength, number>> {
  const out = Object.fromEntries(
    STORY_DIALECTS.map((d) => [d, Object.fromEntries(STORY_LENGTHS.map((l) => [l, 0]))]),
  ) as Record<StoryDialect, Record<StoryLength, number>>;
  for (const s of list) if (s.status === 'published' && s.length) out[s.dialect][s.length] += 1;
  return out;
}

/** The problems column: what stands between a story and publishing, at a glance. */
export function problemLabel(story: Pick<AdminStorySummary, 'problems' | 'status'>): {
  text: string;
  tone: 'ok' | 'mid' | 'danger' | '';
} {
  const { errors, warnings } = story.problems;
  if (errors > 0) {
    return { text: `${errors} to fix${warnings > 0 ? ` · ${warnings} to check` : ''}`, tone: 'danger' };
  }
  if (warnings > 0) return { text: `${warnings} to check`, tone: 'mid' };
  return story.status === 'published' || story.status === 'archived' ? { text: 'None', tone: '' } : { text: 'Ready', tone: 'ok' };
}

/** "8 / 12" when a story has fewer questions than its length needs, else just the count. */
export function bankLabel(story: Pick<AdminStorySummary, 'length' | 'questionCount'>): { text: string; short: boolean } {
  const need = story.length ? MIN_QUESTION_BANK[story.length] : null;
  return need !== null && story.questionCount < need
    ? { text: `${story.questionCount} / ${need}`, short: true }
    : { text: String(story.questionCount), short: false };
}
