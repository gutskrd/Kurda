import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { jsonResponse, renderApp } from '../test/utils';
import { Bookcase, type BookcaseShelf } from './Bookcase';
import { listItem } from './testing';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const featured: BookcaseShelf = {
  key: 'featured',
  title: 'Featured',
  stories: [
    listItem({ id: 'a', slug: 'nane-germ', title: 'Nanê Germ' }),
    listItem({ id: 'b', slug: 'bajar', title: 'Bajar', level: 2, cefr: 'A2', readingMinutes: 4 }),
    listItem({ id: 'c', slug: 'bazar', title: 'بازاڕ', dialect: 'sorani' }),
  ],
};

function bookcase(shelves: BookcaseShelf[] = [featured]) {
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, {})));
  return renderApp(
    <Routes>
      <Route path="/" element={<Bookcase shelves={shelves} />} />
      <Route path="/app/learn/stories/:slug" element={<p>the story page</p>} />
    </Routes>,
  );
}

const books = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.story-book')];
const openBook = (): HTMLElement => document.querySelector<HTMLElement>('.story-book.is-open')!;

describe('the bookcase of stories not read yet', () => {
  it('stands each shelf’s books spine out with the first turned to its cover, and names the open one under the shelf', () => {
    bookcase();
    const shelf = screen.getByRole('region', { name: 'Featured' });
    expect(books()).toHaveLength(3);
    expect(openBook()).toHaveTextContent('Nanê Germ');
    // One stop for the Tab key per shelf: the open book.
    expect(books().map((b) => b.querySelector('button')!.tabIndex)).toEqual([0, -1, -1]);
    expect(within(shelf).getByRole('button', { name: 'Nanê Germ, Read' })).toBeInTheDocument();
    expect(within(shelf).getByRole('button', { name: 'Bajar, Beginner' })).toBeInTheDocument();
    // A Soranî title is written right to left on its spine and cover.
    expect(books()[2]!.querySelector('.story-book-spine-title')).toHaveAttribute('dir', 'rtl');
    expect(within(shelf).getByText('Starter · ~2 min')).toBeInTheDocument();
    expect(within(shelf).getByRole('link', { name: 'Nanê Germ, Read' })).toHaveAttribute('href', '/app/learn/stories/nane-germ');
    expect(within(shelf).queryByRole('button', { name: 'See all' })).toBeNull();
  });

  it('turns a pressed book out and the open one back in, and opens the open one', async () => {
    bookcase();
    await userEvent.click(screen.getByRole('button', { name: 'Bajar, Beginner' }));
    expect(openBook()).toHaveTextContent('Bajar');
    expect(books()[0]).toHaveClass('is-closing');
    expect(screen.getByText('Beginner · ~4 min')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bajar, Read' })).toHaveAttribute('href', '/app/learn/stories/bajar');
    expect(screen.queryByText('the story page')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Bajar, Read' }));
    expect(await screen.findByText('the story page')).toBeInTheDocument();
  });

  it('moves along the shelf with the arrow keys, Home and End, keeping the focus on the open book', () => {
    bookcase();
    const row = document.querySelector<HTMLElement>('.story-shelf-books')!;
    fireEvent.keyDown(row, { key: 'ArrowRight' });
    expect(openBook()).toHaveTextContent('Bajar');
    expect(document.activeElement).toBe(openBook().querySelector('button'));
    fireEvent.keyDown(row, { key: 'End' });
    expect(openBook()).toHaveTextContent('بازاڕ');
    fireEvent.keyDown(row, { key: 'ArrowRight' });
    expect(openBook()).toHaveTextContent('بازاڕ');
    fireEvent.keyDown(row, { key: 'Home' });
    expect(openBook()).toHaveTextContent('Nanê Germ');
    expect(books().map((b) => b.querySelector('button')!.tabIndex)).toEqual([0, -1, -1]);
  });

  it('offers the whole list behind a shelf when there is one', async () => {
    const seeAll = vi.fn();
    bookcase([featured, { key: 'recent', title: 'Recently added', stories: [listItem({ id: 'd', slug: 'roj', title: 'Roj' })], seeAll }]);
    const recent = screen.getByRole('region', { name: 'Recently added' });
    await userEvent.click(within(recent).getByRole('button', { name: 'See all' }));
    expect(seeAll).toHaveBeenCalledTimes(1);
    // Each shelf keeps its own open book.
    expect(document.querySelectorAll('.story-book.is-open')).toHaveLength(2);
  });

  it('shows nothing without shelves', () => {
    bookcase([]);
    expect(document.querySelector('.story-bookcase')).toBeNull();
  });
});
