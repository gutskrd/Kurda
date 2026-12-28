import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PostQuoteView } from '@kurda/shared';
import { renderApp } from '../test/utils';
import { QuoteCard } from './QuoteCard';

const quote = (over: Partial<Extract<PostQuoteView, { gone: false }>> = {}): PostQuoteView => ({
  gone: false,
  id: 'q1',
  author: { id: 'a1', username: 'dilan', displayName: 'Dîlan', avatarUrl: null },
  kind: 'story',
  title: 'Çiyayê Agirî',
  excerpt: 'Rojeke em derketin rê.',
  image: { url: 'https://cdn.test/a.webp', alt: 'Çiya', width: 1200, height: 900 },
  pictures: 3,
  poll: true,
  at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
  ...over,
});

describe('a quoted post', () => {
  it('shows who wrote it and when, its title, opening lines, first picture and poll, and opens it', () => {
    renderApp(<QuoteCard quote={quote()} />);
    const card = screen.getByRole('link');
    expect(card).toHaveClass('qcard');
    expect(card).toHaveAttribute('href', '/app/library/q1');
    expect(card).toHaveTextContent('Dîlan');
    expect(card).toHaveTextContent('@dilan');
    expect(card.querySelector('time')).toHaveTextContent('2d ago');
    expect(card).toHaveTextContent('Çiyayê Agirî');
    expect(card).toHaveTextContent('Rojeke em derketin rê.');
    expect(screen.getByRole('img', { name: 'Çiya' })).toHaveAttribute('src', 'https://cdn.test/a.webp');
    expect(card.querySelector('.qcard-more')).toHaveTextContent('+2');
    expect(card.querySelector('.qcard-chip')).toHaveTextContent('Poll');
  });

  it('names two who made it together, without a handle', () => {
    renderApp(<QuoteCard quote={quote({ makers: [{ id: 'a2', username: 'baran', displayName: 'Baran', avatarUrl: null }] })} />);
    expect(screen.getByRole('link')).toHaveTextContent('Dîlan and Baran');
    expect(screen.getByRole('link')).not.toHaveTextContent('@dilan');
  });

  it('keeps an author who is gone out of view', () => {
    renderApp(<QuoteCard quote={quote({ author: { id: 'a1', username: 'dilan', displayName: 'Dîlan', avatarUrl: null, unavailable: true } })} />);
    expect(screen.getByRole('link')).not.toHaveTextContent('Dîlan');
    expect(screen.getByRole('link')).not.toHaveTextContent('@dilan');
  });

  it('keeps its frame and says so when the post is gone', () => {
    renderApp(<QuoteCard quote={{ gone: true, id: 'q1' }} />);
    expect(screen.queryByRole('link')).toBeNull();
    const frame = screen.getByText('This post is unavailable.').closest('.qcard');
    expect(frame).toHaveClass('is-gone');
  });

  it('stays in place in the composer, where it can be taken off', async () => {
    const onRemove = vi.fn();
    renderApp(<QuoteCard quote={quote()} linked={false} onRemove={onRemove} />);
    expect(screen.queryByRole('link')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Remove quote' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
