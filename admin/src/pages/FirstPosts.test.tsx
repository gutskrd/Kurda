// @vitest-environment jsdom
/** First posts waiting for an answer: the list, starting from a warm word, and the answer that takes a row away. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import type { QuietFirstPost } from '@kurda/shared';
import { setToken } from '../api';
import { failure, fakeApi, json, on, type Route } from '../test/fetch';
import { renderUi } from '../test/render';
import { FirstPosts } from './FirstPosts';

const post = (over: Partial<QuietFirstPost> = {}): QuietFirstPost => ({
  id: '1a2b3c4d-0000-4000-8000-000000000001',
  author: { id: 'u-1', username: 'rojin', displayName: 'Rojîn', avatarUrl: null },
  kind: 'gotin',
  title: null,
  excerpt: 'Silav, ez nû me li vir.',
  pictures: 0,
  postedAt: new Date(Date.now() - 8 * 3_600_000).toISOString(),
  ...over,
});

function show(...routes: Route[]): ReturnType<typeof fakeApi> {
  setToken('tok');
  const api = fakeApi(...routes);
  renderUi(<FirstPosts />);
  return api;
}

afterEach(() => {
  setToken(null);
  vi.unstubAllGlobals();
});

describe('first posts', () => {
  it('answers one from a warm word, under this person’s own name, and takes it off the list', async () => {
    const { calls } = show(on('GET', '/admin/first-posts', json({ posts: [post()], total: 1 })), on('POST', /\/answer$/, json({ id: 'c-1' }, 201)));
    expect(await screen.findByText('Silav, ez nû me li vir.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Answer' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Bi xêr hatî!' }));
    await userEvent.type(screen.getByLabelText('Your answer to @rojin'), ' Tu ji ku yî?');
    await userEvent.click(screen.getByRole('button', { name: 'Answer' }));
    expect(await screen.findByText('Everyone has been answered')).toBeInTheDocument();
    const sent = calls.find((c) => c.method === 'POST');
    expect(sent?.path).toBe(`/admin/first-posts/${post().id}/answer`);
    expect(sent?.body).toEqual({ body: 'Bi xêr hatî! Tu ji ku yî?' });
  });

  it('keeps the row and what was written when the answer is refused', async () => {
    show(on('GET', '/admin/first-posts', json({ posts: [post({ excerpt: '', pictures: 2 })], total: 1 })), on('POST', /\/answer$/, failure(403, 'REPLIES_CLOSED', 'its author has closed replies since')));
    expect(await screen.findByText('Only pictures, no words.')).toBeInTheDocument();
    expect(screen.getByText('2 pictures')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Your answer to @rojin'), 'Bi xêr hatî!');
    await userEvent.click(screen.getByRole('button', { name: 'Answer' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Answer' })).toBeEnabled());
    expect(screen.getByLabelText('Your answer to @rojin')).toHaveValue('Bi xêr hatî!');
  });
});
