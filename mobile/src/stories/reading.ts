/** Where a reader is in a story's text, worked out from scrolling, what the reader is shown of it, and their record. */
import type { StoryDetail, StoryMe } from '@kurda/shared';
import type { ProgressInput } from './api';

/** How far down the screen a paragraph's top must be to count as the one being read. */
const READING_LINE = 0.6;

/**
 * The reader's place, from the scroll position: the last paragraph whose top has passed the reading line, the
 * share of paragraphs that is, and whether the end was reached (the last paragraph passing the line, or the foot).
 */
export function readingPosition(
  scrollY: number,
  viewportHeight: number,
  contentHeight: number,
  textTop: number,
  paragraphTops: ReadonlyMap<number, number>,
  paragraphs: number,
): ProgressInput {
  if (paragraphs === 0) return { paragraph: 0, share: 0, finished: false };
  const line = scrollY + viewportHeight * READING_LINE;
  let paragraph = 0;
  for (let p = 0; p < paragraphs; p += 1) {
    const top = paragraphTops.get(p);
    if (top !== undefined && textTop + top <= line) paragraph = p;
  }
  const atEnd = contentHeight > 0 && scrollY + viewportHeight >= contentHeight - 24;
  if (atEnd) paragraph = paragraphs - 1;
  const finished = paragraph >= paragraphs - 1;
  return { paragraph, share: finished ? 1 : Math.min(1, (paragraph + 1) / paragraphs), finished };
}

/** Minutes left at `share` of a story; never less than one while any remain. */
export function minutesLeft(readingMinutes: number, share: number): number {
  return Math.max(1, Math.ceil(readingMinutes * (1 - Math.max(0, Math.min(1, share)))));
}

/** The translation shown under the paragraphs: the reader's language, else English, else none. */
export function translationFor(story: Pick<StoryDetail, 'translations'>, locale: string): { paragraphs: string[]; lang: string } | null {
  const own = story.translations[locale];
  if (own && own.length > 0) return { paragraphs: own, lang: locale };
  const en = story.translations.en;
  if (en && en.length > 0) return { paragraphs: en, lang: 'en' };
  return null;
}

/** The reader's record with the bookmark as the server now keeps it; a reader with no record yet starts one. */
export function withBookmark(was: StoryMe | null, on: boolean): StoryMe {
  return {
    bookmarked: on,
    paragraph: was?.paragraph ?? 0,
    share: was?.share ?? 0,
    finishedAt: was?.finishedAt ?? null,
    bestCorrect: was?.bestCorrect ?? null,
    total: was?.total ?? null,
    attemptsToday: was?.attemptsToday ?? 0,
  };
}
