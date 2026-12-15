import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import type { StoryListItem } from '@kurda/shared';
import { jsonResponse, renderApp } from '../test/utils';
import { ReadingPile } from './ReadingPile';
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

/** Three stories begun, the latest read first: it leads, the second lies under it and the third above. */
const begun = [
  listItem({ id: 'a', slug: 'nane-germ', title: 'Nanê Germ', summary: 'Dayik nan dipêje.', readingMinutes: 5, me: reading({ paragraph: 3, share: 0.4 }) }),
  listItem({ id: 'b', slug: 'bajar', title: 'Bajar', summary: 'Em diçin bajêr.', me: reading({ paragraph: 2, share: 0.5 }) }),
  listItem({ id: 'c', slug: 'bazar', title: 'بازاڕ', dialect: 'sorani', summary: 'ئێمە دەچینە بازاڕ.', me: reading({ paragraph: 1, share: 0.1 }) }),
];

function pile(stories: StoryListItem[] = begun) {
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, {})));
  return renderApp(
    <Routes>
      <Route path="/" element={<ReadingPile stories={stories} />} />
      <Route path="/app/learn/stories/:slug" element={<p>the story page</p>} />
    </Routes>,
  );
}

const frontBook = (): HTMLElement => document.querySelector<HTMLElement>('.story-stack-book.is-front')!;
const spineOf = (index: number): HTMLElement => document.querySelector<HTMLElement>(`.story-stack-book[data-book="${index}"] .story-stack-spine`)!;

describe('the pile of stories being read', () => {
  it('leads with the latest story read, its spine showing its title and level, with the others hidden from assistive technology', () => {
    pile();
    expect(screen.getByRole('heading', { name: 'Continue reading', level: 2 })).toBeInTheDocument();
    const books = [...document.querySelectorAll<HTMLElement>('.story-stack-book')];
    expect(books.map((b) => b.querySelector('.story-stack-title')?.textContent)).toEqual(['بازاڕ', 'Nanê Germ', 'Bajar']);
    expect(frontBook()).toHaveTextContent('Nanê Germ');
    expect(frontBook()).toHaveTextContent('Starter');
    expect(books.filter((b) => b.getAttribute('aria-hidden') === 'true')).toHaveLength(2);
    // A Soranî title is written right to left on its spine.
    expect(books[0]!.querySelector('.story-stack-title')).toHaveAttribute('dir', 'rtl');

    expect(screen.getByText('Dayik nan dipêje.')).toBeInTheDocument();
    expect(screen.getByText('40% read · 3 min left')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nanê Germ, Continue' })).toHaveAttribute('href', '/app/learn/stories/nane-germ');
    expect(screen.getByRole('button', { name: 'Previous story' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Next story' })).toBeEnabled();
  });

  it('moves with the arrows and the keys, says which book is in front, and stops at either end', async () => {
    pile();
    await userEvent.click(screen.getByRole('button', { name: 'Next story' }));
    expect(frontBook()).toHaveTextContent('Bajar');
    expect(screen.getByRole('link', { name: 'Bajar, Continue' })).toBeInTheDocument();
    expect(screen.getByText('Em diçin bajêr.')).toBeInTheDocument();
    expect(screen.getByText('50% read · 1 min left')).toBeInTheDocument();
    expect(screen.getByText('3 of 3: Bajar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next story' })).toBeDisabled();

    const stack = screen.getByRole('group', { name: 'Continue reading' });
    fireEvent.keyDown(stack, { key: 'Home' });
    expect(frontBook()).toHaveTextContent('بازاڕ');
    expect(screen.getByRole('link', { name: 'بازاڕ, Continue' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous story' })).toBeDisabled();
    fireEvent.keyDown(stack, { key: 'ArrowUp' });
    expect(frontBook()).toHaveTextContent('بازاڕ');
    fireEvent.keyDown(stack, { key: 'ArrowDown' });
    expect(frontBook()).toHaveTextContent('Nanê Germ');
  });

  it('brings another book to the front when it is pressed, and opens the one in front', async () => {
    pile();
    await userEvent.click(spineOf(2));
    expect(frontBook()).toHaveTextContent('Bajar');
    expect(screen.queryByText('the story page')).toBeNull();
    await userEvent.click(spineOf(2));
    expect(await screen.findByText('the story page')).toBeInTheDocument();
  });

  it('draws only the books near the front, however many are begun', async () => {
    const many = Array.from({ length: 30 }, (_, i) => listItem({ id: `s${i}`, slug: `s-${i}`, title: `Story ${i}`, me: reading({ paragraph: 1, share: 0.2 }) }));
    pile(many);
    expect(document.querySelectorAll('.story-stack-book')).toHaveLength(9);
    fireEvent.keyDown(screen.getByRole('group', { name: 'Continue reading' }), { key: 'End' });
    expect(frontBook()).toBeInTheDocument();
    expect(document.querySelectorAll('.story-stack-book')).toHaveLength(5);
  });

  it('shows nothing when no story is begun', () => {
    pile([]);
    expect(screen.queryByRole('heading', { name: 'Continue reading' })).toBeNull();
    expect(document.querySelector('.story-stack')).toBeNull();
  });
});
