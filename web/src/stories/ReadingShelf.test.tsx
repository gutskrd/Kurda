import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import type { StoryListItem } from '@kurda/shared';
import { jsonResponse, renderApp } from '../test/utils';
import { ReadingShelf } from './ReadingShelf';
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

function shelf(stories: StoryListItem[] = begun) {
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, {})));
  return renderApp(
    <Routes>
      <Route path="/" element={<ReadingShelf stories={stories} />} />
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
