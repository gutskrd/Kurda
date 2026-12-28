import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { jsonResponse, renderApp } from '../test/utils';
import { LibraryPostPage } from './LibraryPostPage';

const AUTHOR = { id: 'a1', username: 'dilan', avatarUrl: null };

const post = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  authorId: AUTHOR.id,
  author: AUTHOR,
  type: 'gotin',
  title: null,
  body: 'Dar bi berê xwe tê naskirin.',
  media: [],
  meme: false,
  sourceCredit: null,
  status: 'published',
  audioUrl: null,
  viewCount: 12,
  commentCount: 0,
  createdAt: '2026-10-01T10:00:00Z',
  publishedAt: '2026-10-01T10:00:00Z',
  ...over,
});

function serve(body: unknown, me: { id: string; username: string } | null = null): void {
  if (me) localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.endsWith('/me')) return me ? jsonResponse(200, { user: me }) : jsonResponse(401, {});
      if (url.includes('/comments')) return jsonResponse(200, { comments: [] });
      if (url.includes('/posts/library/p1/engagement'))
        return jsonResponse(200, { engagement: { likes: 5, bookmarks: 0, reposts: 0, liked: false, bookmarked: false, reposted: false } });
      if (url.includes('/library/posts/p1')) return jsonResponse(200, body);
      if (url.includes('/me/library/drafts')) return jsonResponse(200, { posts: [] });
      return jsonResponse(200, {});
    }),
  );
}

const show = () =>
  renderApp(
    <Routes>
      <Route path="/app/library/:id" element={<LibraryPostPage />} />
    </Routes>,
    ['/app/library/p1'],
  );

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('LibraryPostPage', () => {
  it('shows a post made together with everybody’s names and its photos as prints on the sheet, and nothing to edit', async () => {
    const paper = { style: 'dotted', tone: 'cream', ink: 'forest' };
    const media = [{ kind: 'image', url: 'https://cdn.test/a.webp', alt: null, altText: null, width: 1200, height: 900 }];
    const decor = { paper, strokes: [], notes: [], photos: [{ picture: 0, x: 400, y: 420, size: 520, turn: -4 }] };
    serve(post({ body: '', media, decor, makers: [{ id: 'a2', username: 'baran', displayName: null, avatarUrl: null }, { id: 'a3', username: 'zelal', displayName: 'Zelal', avatarUrl: null }] }), AUTHOR);
    const { container } = show();
    expect(await screen.findByRole('button', { name: /^dilan and 2 more/ })).toHaveAttribute('title', 'Made together: dilan, baran, Zelal');
    expect(container.querySelectorAll('.paper-print')).toHaveLength(1);
    expect(container.querySelector('.post-pictures')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('shows a saying without a title, badged as a saying, with the way back to the wall', async () => {
    serve(post());
    show();
    expect(await screen.findByText('Dar bi berê xwe tê naskirin.')).toHaveClass('post-body-saying');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.getByText('Saying')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Community' })).toHaveAttribute('href', '/app/civak');
  });

  it('counts a single read in the singular', async () => {
    serve(post({ viewCount: 1 }));
    show();
    expect(await screen.findByText('1 read')).toBeInTheDocument();
    expect(screen.queryByText('1 reads')).toBeNull();
  });

  it('shows the pictures in the grid, by their descriptions, and the source under the post', async () => {
    serve(
      post({
        body: '',
        media: [
          { mediaKey: 'k1', url: 'https://cdn.test/1.webp', altText: 'A tulip in snow', width: 800, height: 600 },
          { mediaKey: 'k2', url: 'https://cdn.test/2.webp', altText: null, width: 800, height: 600 },
        ],
        sourceCredit: 'Photo by Rojda',
      }),
    );
    show();
    const group = await screen.findByRole('group', { name: '2 pictures' });
    expect(within(group).getByRole('button', { name: 'Open picture 1 of 2: A tulip in snow' })).toBeInTheDocument();
    expect(screen.getByText('Source: \u2068Photo by Rojda\u2069')).toBeInTheDocument();
  });

  it('badges a post marked as a meme as a meme only', async () => {
    serve(post({ meme: true, media: [{ mediaKey: 'k1', url: 'https://cdn.test/1.webp', altText: null, width: 1, height: 1 }] }));
    show();
    expect(await screen.findByText('Meme')).toBeInTheDocument();
    expect(screen.queryByText('Saying')).toBeNull();
  });

  it('offers Edit only to the author, and it opens the composer on this post', async () => {
    serve(post({ type: 'story', title: 'Rêwîtî' }), { id: AUTHOR.id, username: AUTHOR.username });
    show();
    expect(await screen.findByRole('heading', { level: 1, name: 'Rêwîtî' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit post' });
    expect(within(dialog).getByDisplayValue('Dar bi berê xwe tê naskirin.')).toBeInTheDocument();
  });

  it('carries the wall’s row of actions under the post, with the counts for whoever is reading', async () => {
    serve(post());
    show();
    const like = await screen.findByRole('button', { name: 'Sign in to like (5)' });
    expect(like.textContent).toContain('5');
    expect(screen.getByRole('button', { name: 'Share this post' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Reactions' })).toBeNull();
  });

  it('does not offer Edit to anybody else', async () => {
    serve(post(), { id: 'someone-else', username: 'rojda' });
    show();
    await screen.findByText('Dar bi berê xwe tê naskirin.');
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('gives somebody else’s post the wall’s ⋯: the link, the author, Report and Block', async () => {
    serve(post(), { id: 'someone-else', username: 'rojda' });
    show();
    await screen.findByText('Dar bi berê xwe tê naskirin.');
    await userEvent.click(screen.getByRole('button', { name: 'More about this post' }));
    const items = within(screen.getByRole('menu')).getAllByRole('menuitem').map((b) => b.textContent?.trim());
    expect(items).toEqual(['Copy link', 'View profile', 'Report', 'Block dilan']);
  });

  it('lets the author choose who may reply from the post’s ⋯, and saves it at once', async () => {
    serve(post(), { id: AUTHOR.id, username: AUTHOR.username });
    show();
    await screen.findByText('Dar bi berê xwe tê naskirin.');
    await userEvent.click(screen.getByRole('button', { name: 'More about this post' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Who can reply and quote' }));
    const sheet = screen.getByRole('dialog', { name: 'Who can reply and quote' });
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Only you' }));
    const patches = vi.mocked(globalThis.fetch).mock.calls.filter(([, init]) => init?.method === 'PATCH');
    expect(patches.map(([url, init]) => [String(url).replace(/^https?:\/\/[^/]+/, ''), JSON.parse(String(init!.body))])).toEqual([
      ['/library/posts/p1', { replyRule: 'author' }],
    ]);
  });

  it('shows the poll, the quoted post, and who may reply when this reader may not', async () => {
    serve(
      post({
        replyRule: 'author',
        canReply: false,
        poll: { choices: [{ text: 'Erê', votes: 4 }, { text: 'Na', votes: 1 }], voters: 5, endsAt: '2026-01-01T00:00:00Z', ended: true, mine: null, canVote: false },
        quoted: { gone: true, id: 'q1' },
      }),
      { id: 'someone-else', username: 'rojda' },
    );
    show();
    const poll = await screen.findByRole('group', { name: 'Poll' });
    expect(poll).toHaveTextContent('Final results');
    expect(screen.getByText('This post is unavailable.')).toBeInTheDocument();
    expect(await screen.findByText('Only the author can reply')).toHaveClass('replies-closed');
    expect(screen.queryByLabelText('Add a comment…')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Repost or quote' }));
    expect(screen.getByRole('menuitem', { name: 'Quote' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('tells the author a post whose picture is being checked is theirs alone for now, with nothing to share it by', async () => {
    const media = [{ mediaKey: 'image-post/h.webp', url: 'https://private.test/h.webp?sig=1', altText: null, width: 800, height: 600 }];
    serve(post({ media, review: 'held' }), { id: AUTHOR.id, username: AUTHOR.username });
    show();
    expect(await screen.findByText('Being checked')).toBeInTheDocument();
    expect(screen.getByText('Only you can see this until it’s checked. It usually takes a few hours.')).toBeInTheDocument();
    // Named “Like” until the counts arrive, then “Like (5)”: either way the author can like it.
    await screen.findByRole('button', { name: /^Like\b/ });
    expect(screen.queryByRole('button', { name: 'Share this post' })).toBeNull();
  });
});

describe('a post written on paper, on its own page', () => {
  const decor = {
    paper: { style: 'lined', tone: 'rose', ink: 'crimson', font: 'book' },
    strokes: [{ tool: 'crayon', color: 'sun', width: 20, points: [100, 200, 300, 260] }],
    notes: [{ text: 'Bijî!', x: 500, y: 300, size: 'm', color: 'crimson', turn: 3 }],
  };

  it('reads the whole post on its sheet, in its face, with the drawing and the notes', async () => {
    serve(post({ type: 'story', title: 'Çiya', body: 'Rojek ji rojan.\nEm derketin rê.', decor }));
    show();
    const words = await screen.findByText(/Rojek ji rojan/);
    expect(words).toHaveClass('paper-body');
    const sheet = words.closest<HTMLElement>('.paper-sheet')!;
    expect(sheet.closest('.post-sheet')).toHaveClass('is-page');
    expect(sheet.style.getPropertyValue('--writing-face')).toBe("'Lora-Regular', var(--font-sans)");
    expect(within(sheet).getByRole('img', { name: 'There’s a drawing on this post.' })).toBeInTheDocument();
    expect(within(within(sheet).getByRole('list', { name: 'Notes on the post' })).getByText('Bijî!')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Çiya' }).style.getPropertyValue('--writing-face')).toBe("'Lora-Regular', var(--font-sans)");
    expect(document.querySelector('.post-body')).toBeNull();
  });

  it('shows a text of several pages one sheet under another, each named by its number', async () => {
    const pages = [{ strokes: [], notes: [{ text: 'Wer!', x: 500, y: 300, size: 'm', color: 'crimson', turn: 0 }] }];
    serve(post({ body: 'Em derketin.\fEm hatin.', decor: { paper: { style: 'lined', tone: 'rose', ink: 'crimson' }, strokes: [], notes: [], pages } }));
    show();
    const second = await screen.findByRole('listitem', { name: 'Page 2 of 2' });
    expect(within(second).getByText('Em hatin.')).toHaveClass('paper-body');
    expect(within(second).getByText('Wer!')).toBeInTheDocument();
    expect(within(screen.getByRole('listitem', { name: 'Page 1 of 2' })).getByText('Em derketin.')).toBeInTheDocument();
  });

  it('shows pages of several kinds one under another, each picture and the poll on its own, and is not edited here', async () => {
    const bare = { strokes: [], notes: [] };
    serve(
      post({
        body: 'Silav!\fBaxçeyê min\fKîjan xweştir e?',
        media: [{ mediaKey: 'k1', url: 'https://cdn.test/1.webp', altText: 'Baxçe', width: 800, height: 600 }],
        poll: { choices: [{ text: 'Çay', votes: null }, { text: 'Qehwe', votes: null }], voters: 0, endsAt: '2099-01-01T00:00:00Z', ended: false, mine: null, canVote: true },
        decor: { paper: { style: 'lined', tone: 'rose', ink: 'crimson' }, ...bare, pages: [{ ...bare, picture: 0 }, { ...bare, poll: true }] },
      }),
      { id: 'a1', username: 'dilan' },
    );
    show();
    const page = async (n: number): Promise<HTMLElement> => screen.findByRole('listitem', { name: `Page ${n} of 3` });
    expect(within(await page(1)).getByText('Silav!')).toHaveClass('paper-body');
    expect(within(await page(2)).getByRole('button', { name: /Baxçe/ })).toBeInTheDocument();
    expect(within(await page(2)).getByText('Baxçeyê min')).toHaveClass('post-body');
    expect(within(await page(3)).getByRole('group', { name: 'Poll' })).toBeInTheDocument();
    expect(screen.getAllByRole('group', { name: 'Poll' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /: Baxçe|Baxçe$/ })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('shows a picture post’s words on a strip of its paper, in its face', async () => {
    serve(
      post({
        body: 'Berf barî.',
        media: [{ mediaKey: 'k1', url: 'https://cdn.test/1.webp', altText: null, width: 800, height: 600 }],
        decor: { paper: { style: 'plain', tone: 'rose', ink: 'navy', font: 'hand' }, strokes: [], notes: [] },
      }),
    );
    show();
    const strip = (await screen.findByText('Berf barî.')).closest<HTMLElement>('.post-strip')!;
    expect(strip).toHaveClass('post-body', 'post-body-saying');
    expect(strip.style.getPropertyValue('--writing-face')).toBe("'Caveat-Regular', var(--font-sans)");
    expect(document.querySelector('.paper-sheet')).toBeNull();
  });

  it('leaves a plain post as it always was', async () => {
    serve(post({ decor: { paper: { style: 'lined', tone: 'cream', ink: 'navy' }, strokes: [], notes: [] } }));
    show();
    const words = await screen.findByText('Dar bi berê xwe tê naskirin.');
    expect(words.className).toBe('post-body post-body-saying');
    expect(document.querySelector('.paper-sheet, .post-strip')).toBeNull();
  });
});
