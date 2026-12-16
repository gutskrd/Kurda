import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import type { StoryListItem } from '@kurda/shared';
import { jsonResponse, renderApp } from '../test/utils';
import { DisplayShelf, type DisplayShelfProps } from './DisplayShelf';
import { listItem } from './testing';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const reading = (over: Partial<NonNullable<StoryListItem['me']>>): StoryListItem['me'] => ({
  bookmarked: false,
  paragraph: 0,
  share: 0,
  finishedAt: null,
  bestCorrect: null,
  total: null,
  attemptsToday: 0,
  ...over,
});

/** Three stories begun, the latest read first: it stands on the plinth and the others follow it in reading order. */
const begun = [
  listItem({ id: 'a', slug: 'nane-germ', title: 'Nanê Germ', summary: 'Dayik nan dipêje.', readingMinutes: 5, me: reading({ paragraph: 3, share: 0.4 }) }),
  listItem({ id: 'b', slug: 'bajar', title: 'Bajar', summary: 'Em diçin bajêr.', me: reading({ paragraph: 2, share: 0.5 }) }),
  listItem({ id: 'c', slug: 'bazar', title: 'بازاڕ', dialect: 'sorani', summary: 'ئێمە دەچینە بازاڕ.', me: reading({ paragraph: 1, share: 0.1 }) }),
];

/** The stories begun on their shelf, or `shelves` of any kind one under another. */
function shelf(stories: StoryListItem[] = begun, shelves: DisplayShelfProps[] = [{ shelf: 'reading', title: 'Continue reading', stories }]) {
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, {})));
  return renderApp(
    <Routes>
      <Route
        path="/"
        element={
          <>
            {shelves.map((d) => (
              <DisplayShelf key={d.shelf} {...d} />
            ))}
          </>
        }
      />
      <Route path="/app/learn/stories/:slug" element={<p>the story page</p>} />
    </Routes>,
  );
}

const onPlinth = (): HTMLElement => document.querySelector<HTMLElement>('.story-display-book.is-front')!;
const bookAt = (index: number): HTMLElement => document.querySelector<HTMLElement>(`.story-display-book[data-book="${index}"] .story-display-cover`)!;

describe('the display shelf of stories being read', () => {
  it('stands the latest story read on the plinth with its cover and title, the others hidden from assistive technology', () => {
    shelf();
    expect(screen.getByRole('heading', { name: 'Continue reading', level: 2 })).toBeInTheDocument();
    const books = [...document.querySelectorAll<HTMLElement>('.story-display-book')];
    expect(books.map((b) => b.querySelector('.story-display-title')?.textContent)).toEqual(['Nanê Germ', 'Bajar', 'بازاڕ']);
    expect(onPlinth()).toHaveTextContent('Nanê Germ');
    expect(onPlinth().querySelector('img')).not.toBeNull();
    expect(books.filter((b) => b.getAttribute('aria-hidden') === 'true')).toHaveLength(2);
    // A Soranî title is written right to left on its cover.
    expect(books[2]!.querySelector('.story-display-title')).toHaveAttribute('dir', 'rtl');

    expect(screen.getByText('Dayik nan dipêje.')).toBeInTheDocument();
    expect(screen.getByText('40% read · 3 min left')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nanê Germ, Continue' })).toHaveAttribute('href', '/app/learn/stories/nane-germ');
    expect(screen.getByRole('button', { name: 'Previous story' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next story' })).toBeEnabled();
  });

  it('moves with the arrows and the keys, says which book is on the plinth, and stops at either end', async () => {
    shelf();
    await userEvent.click(screen.getByRole('button', { name: 'Next story' }));
    expect(onPlinth()).toHaveTextContent('Bajar');
    expect(screen.getByRole('link', { name: 'Bajar, Continue' })).toBeInTheDocument();
    expect(screen.getByText('Em diçin bajêr.')).toBeInTheDocument();
    expect(screen.getByText('50% read · 1 min left')).toBeInTheDocument();
    expect(screen.getByText('2 of 3: Bajar')).toBeInTheDocument();

    const row = screen.getByRole('group', { name: 'Continue reading' });
    fireEvent.keyDown(row, { key: 'End' });
    expect(onPlinth()).toHaveTextContent('بازاڕ');
    expect(screen.getByRole('button', { name: 'Next story' })).toBeDisabled();
    fireEvent.keyDown(row, { key: 'ArrowRight' });
    expect(onPlinth()).toHaveTextContent('بازاڕ');
    fireEvent.keyDown(row, { key: 'ArrowLeft' });
    expect(onPlinth()).toHaveTextContent('Bajar');
    fireEvent.keyDown(row, { key: 'Home' });
    expect(onPlinth()).toHaveTextContent('Nanê Germ');
    expect(screen.getByRole('button', { name: 'Previous story' })).toBeDisabled();
  });

  it('follows a right-to-left page: the next book stands to the left, and the left arrow key brings it', () => {
    localStorage.setItem('hevalo_locale', 'ckb');
    shelf();
    const row = document.querySelector<HTMLElement>('.story-display')!;
    fireEvent.keyDown(row, { key: 'ArrowLeft' });
    expect(onPlinth()).toHaveTextContent('Bajar');
    // Drawn to the left of the plinth, a book's length along.
    const next = document.querySelector<HTMLElement>('.story-display-book[data-book="2"]')!;
    expect(next.style.transform).toMatch(/^translateX\(-\d/);
    fireEvent.keyDown(row, { key: 'ArrowRight' });
    expect(onPlinth()).toHaveTextContent('Nanê Germ');
  });

  it('brings a book beside the plinth onto it when it is pressed, and opens the one on it', async () => {
    shelf();
    await userEvent.click(bookAt(1));
    expect(onPlinth()).toHaveTextContent('Bajar');
    expect(screen.queryByText('the story page')).toBeNull();
    await userEvent.click(bookAt(1));
    expect(await screen.findByText('the story page')).toBeInTheDocument();
  });

  it('draws only the books near the plinth, however many are begun', () => {
    const many = Array.from({ length: 30 }, (_, i) => listItem({ id: `s${i}`, slug: `s-${i}`, title: `Story ${i}`, me: reading({ paragraph: 1, share: 0.2 }) }));
    shelf(many);
    expect(document.querySelectorAll('.story-display-book')).toHaveLength(4);
    fireEvent.keyDown(screen.getByRole('group', { name: 'Continue reading' }), { key: 'End' });
    expect(onPlinth()).toHaveTextContent('Story 29');
    expect(document.querySelectorAll('.story-display-book')).toHaveLength(4);
    fireEvent.keyDown(screen.getByRole('group', { name: 'Continue reading' }), { key: 'ArrowLeft' });
    expect(document.querySelectorAll('.story-display-book')).toHaveLength(5);
  });

  it('shows nothing when no story is begun', () => {
    shelf([]);
    expect(screen.queryByRole('heading', { name: 'Continue reading' })).toBeNull();
    expect(document.querySelector('.story-display')).toBeNull();
  });
});

/** Stories not begun, as the editors' picks hold them. */
const fresh = [
  listItem({ id: 'd', slug: 'roj', title: 'Roj', summary: 'Roj hiltê.' }),
  listItem({ id: 'e', slug: 'baran', title: 'Baran', level: 2, cefr: 'A2', readingMinutes: 4 }),
];

describe('a display shelf of stories not begun', () => {
  it('shows a new story’s level and length under the shelf and starts it from Read', async () => {
    shelf([], [{ shelf: 'featured', title: 'Featured', stories: fresh }]);
    const featured = screen.getByRole('region', { name: 'Featured' });
    expect(within(featured).getByText('Roj hiltê.')).toBeInTheDocument();
    expect(within(featured).getByText('Starter · ~2 min')).toBeInTheDocument();
    expect(featured.querySelector('.story-display-progress')).toBeNull();
    // Readers see a level's plain name, never the CEFR letter.
    await userEvent.click(within(featured).getByRole('button', { name: 'Next story' }));
    expect(within(featured).getByText('Beginner · ~4 min')).toBeInTheDocument();
    expect(within(featured).queryByText(/A2/)).toBeNull();
    await userEvent.click(within(featured).getByRole('link', { name: 'Baran, Read' }));
    expect(await screen.findByText('the story page')).toBeInTheDocument();
  });

  it('goes on with a bookmarked story the reader has begun, and starts one they have not', async () => {
    const marked = [
      listItem({ id: 'f', slug: 'kew', title: 'Kew', readingMinutes: 6, me: reading({ bookmarked: true, paragraph: 4, share: 0.5 }) }),
      listItem({ id: 'g', slug: 'gul', title: 'Gul', me: reading({ bookmarked: true, finishedAt: '2026-12-01T10:00:00Z', share: 1 }) }),
    ];
    shelf([], [{ shelf: 'bookmarks', title: 'Bookmarks', stories: marked }]);
    const bookmarks = screen.getByRole('region', { name: 'Bookmarks' });
    expect(within(bookmarks).getByRole('link', { name: 'Kew, Continue' })).toBeInTheDocument();
    expect(within(bookmarks).getByText('50% read · 3 min left')).toBeInTheDocument();
    await userEvent.click(within(bookmarks).getByRole('button', { name: 'Next story' }));
    // A story read to its end is begun no longer: it is marked finished and read again from its start.
    expect(within(bookmarks).getByRole('link', { name: 'Gul, Read again' })).toBeInTheDocument();
    expect(bookmarks.querySelector('.story-display-done')).toHaveTextContent('Finished');
    expect(within(bookmarks).queryByText(/% read/)).toBeNull();
  });

  it('offers the whole list behind a shelf, and each shelf keeps its own book on the plinth', async () => {
    const seeAll = vi.fn();
    shelf([], [
      { shelf: 'featured', title: 'Featured', stories: fresh },
      { shelf: 'recent', title: 'Recently added', stories: [listItem({ id: 'h', slug: 'befr', title: 'Befr' }), listItem({ id: 'i', slug: 'ba', title: 'Ba' })], seeAll },
    ]);
    expect(within(screen.getByRole('region', { name: 'Featured' })).queryByRole('button', { name: 'See all' })).toBeNull();
    const recent = screen.getByRole('region', { name: 'Recently added' });
    await userEvent.click(within(recent).getByRole('button', { name: 'See all' }));
    expect(seeAll).toHaveBeenCalledTimes(1);

    await userEvent.click(within(recent).getByRole('button', { name: 'Next story' }));
    const plinths = [...document.querySelectorAll<HTMLElement>('.story-display-book.is-front')].map((b) => b.textContent);
    expect(plinths).toEqual(['Roj', 'Ba']);
  });
});
