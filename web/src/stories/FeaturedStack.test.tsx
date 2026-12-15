import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import type { StoryListItem } from '@kurda/shared';
import { jsonResponse, renderApp } from '../test/utils';
import { FeaturedStack } from './FeaturedStack';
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

/** Three picks in the editors' order: the first leads, the second lies under it and the third above. */
const picks = [
  listItem({ id: 'a', slug: 'nane-germ', title: 'Nanê Germ', summary: 'Dayik nan dipêje.' }),
  listItem({ id: 'b', slug: 'bajar', title: 'Bajar', summary: 'Em diçin bajêr.', me: reading({ paragraph: 2, share: 0.5 }) }),
  listItem({ id: 'c', slug: 'bazar', title: 'بازاڕ', dialect: 'sorani', summary: 'ئێمە دەچینە بازاڕ.', me: reading({ finishedAt: '2026-10-01T00:00:00Z' }) }),
];

function pile(stories: StoryListItem[] = picks) {
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, {})));
  return renderApp(
    <Routes>
      <Route path="/" element={<FeaturedStack stories={stories} />} />
      <Route path="/app/learn/stories/:slug" element={<p>the story page</p>} />
    </Routes>,
  );
}

const frontBook = (): HTMLElement => document.querySelector<HTMLElement>('.story-stack-book.is-front')!;
const spineOf = (index: number): HTMLElement => document.querySelector<HTMLElement>(`.story-stack-book[data-book="${index}"] .story-stack-spine`)!;

describe('the featured pile of books', () => {
  it('leads with the first pick, its spine showing its title and level, with the others hidden from assistive technology', () => {
    pile();
    expect(screen.getByRole('heading', { name: 'Featured', level: 2 })).toBeInTheDocument();
    const books = [...document.querySelectorAll<HTMLElement>('.story-stack-book')];
    expect(books.map((b) => b.querySelector('.story-stack-title')?.textContent)).toEqual(['بازاڕ', 'Nanê Germ', 'Bajar']);
    expect(frontBook()).toHaveTextContent('Nanê Germ');
    expect(frontBook()).toHaveTextContent('Starter');
    expect(books.filter((b) => b.getAttribute('aria-hidden') === 'true')).toHaveLength(2);
    // A Soranî title is written right to left on its spine.
    expect(books[0]!.querySelector('.story-stack-title')).toHaveAttribute('dir', 'rtl');

    expect(screen.getByText('Dayik nan dipêje.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nanê Germ, Read' })).toHaveAttribute('href', '/app/learn/stories/nane-germ');
    expect(screen.getByRole('button', { name: 'Previous story' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Next story' })).toBeEnabled();
  });

  it('moves with the arrows and the keys, says which book is in front, and stops at either end', async () => {
    pile();
    await userEvent.click(screen.getByRole('button', { name: 'Next story' }));
    expect(frontBook()).toHaveTextContent('Bajar');
    expect(screen.getByRole('link', { name: 'Bajar, Continue' })).toBeInTheDocument();
    expect(screen.getByText('Em diçin bajêr.')).toBeInTheDocument();
    expect(screen.getByText('3 of 3: Bajar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next story' })).toBeDisabled();

    const stack = screen.getByRole('group', { name: 'Featured' });
    fireEvent.keyDown(stack, { key: 'Home' });
    expect(frontBook()).toHaveTextContent('بازاڕ');
    expect(screen.getByRole('link', { name: 'بازاڕ, Read again' })).toBeInTheDocument();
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

  it('shows nothing without picks', () => {
    pile([]);
    expect(screen.queryByRole('heading', { name: 'Featured' })).toBeNull();
    expect(document.querySelector('.story-stack')).toBeNull();
  });
});
