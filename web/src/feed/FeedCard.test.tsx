import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { jsonResponse, renderApp } from '../test/utils';
import type { FeedItem } from '../lib/types';
import { FeedCard } from './FeedCard';
import { onNotice } from '../lib/notice';
import { preloadCatalogue } from '../i18n/catalogues';
import { DEFAULT_PAPER, type LetterDecor } from '@kurda/shared';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const ME = { id: 'me', username: 'baran' };
const signIn = (): void => localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));

const engagement = (over: Partial<FeedItem['engagement']> = {}): FeedItem['engagement'] => ({
  likes: 0,
  bookmarks: 0,
  reposts: 0,
  liked: false,
  bookmarked: false,
  reposted: false,
  ...over,
});

const item = (over: Partial<FeedItem> = {}): FeedItem => ({
  key: 'library:s1',
  targetType: 'library',
  id: 's1',
  kind: 'story',
  author: { id: 'a1', username: 'dilan', avatarUrl: null },
  title: 'Çîroka min',
  excerpt: 'Rojeke em derketin rê.',
  imageUrl: null,
  href: '/app/library/s1',
  viewCount: 3,
  commentCount: 0,
  engagement: engagement(),
  at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
  ...over,
});

const picture = (over: Partial<FeedItem> = {}): FeedItem =>
  item({
    key: 'image:i1',
    targetType: 'image',
    id: 'i1',
    kind: 'image',
    title: null,
    excerpt: 'Çiyayên welêt',
    imageUrl: 'https://cdn.test/a.webp',
    images: [{ url: 'https://cdn.test/a.webp', alt: null, width: 1200, height: 900 }],
    href: '/app/dimen/i1',
    ...over,
  });

/** Answers /me, logs every write to a post, and sets a like to the state asked for, as the server does. */
function serve(): { calls: string[] } {
  const calls: string[] = [];
  let liked = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (url.endsWith('/me')) return jsonResponse(200, { user: ME });
      const path = url.slice(url.indexOf('/', 8));
      // Only writes to posts; the app's presence heartbeat is not this card's.
      if (method !== 'GET' && !path.startsWith('/me')) calls.push(`${method} ${path}`);
      if (url.includes('/like')) {
        liked = (JSON.parse(String(init?.body)) as { on: boolean }).on;
        return jsonResponse(200, { on: liked, engagement: engagement({ likes: liked ? 1 : 0, liked }) });
      }
      return jsonResponse(200, {});
    }),
  );
  return { calls };
}

/** A card that keeps what the server answers, as the wall does. */
function Live({ start, onRemoved }: { start: FeedItem; onRemoved?: () => void }): React.JSX.Element {
  const [it, setIt] = useState(start);
  return <FeedCard item={it} onChanged={setIt} onRemoved={onRemoved} />;
}

describe('FeedCard', () => {
  it('reads as a list: one line of who, what and when, then the words, then the picture, then the actions', () => {
    renderApp(<FeedCard item={picture({ title: 'Zozan', commentCount: 5 })} />);
    const post = screen.getByRole('article');
    const order = [...post.querySelectorAll('.fcard-head, .fcard-body, .fcard-media, .fcard-actions')].map((el) => el.className.split(' ')[0]);
    expect(order).toEqual(['fcard-head', 'fcard-body', 'fcard-media', 'fcard-actions']);
    // The kind and age share the name's line in the header.
    const head = post.querySelector('.fcard-head')!;
    expect(within(head as HTMLElement).getByText('Photo')).toHaveClass('fcard-kind');
    const when = within(head as HTMLElement).getByText('2d ago');
    expect(when.tagName).toBe('TIME');
    expect(when).toHaveAttribute('dateTime');
    // A picture's words are above it as title and text, not a caption below.
    expect(within(post).getByRole('heading', { name: 'Zozan' })).toBeInTheDocument();
    expect(post.querySelector('.fcard-body')).toHaveAttribute('href', '/app/dimen/i1');
    expect(post.querySelector('.fcard-caption, .fcard-comments')).toBeNull();
    expect(post.querySelectorAll('time')).toHaveLength(1);
  });

  it('says how long ago briefly in the first week, and the date after it', () => {
    const { unmount } = renderApp(<FeedCard item={item({ at: new Date(Date.now() - 42 * 60 * 1000).toISOString() })} />);
    expect(screen.getByText('42m ago')).toBeInTheDocument();
    unmount();
    renderApp(<FeedCard item={item({ at: '2020-03-21T10:00:00Z' })} />);
    expect(document.querySelector('.fcard-when')?.textContent).toMatch(/2020/);
  });

  it('puts like, comment, repost and share at the start, and save alone at the end', () => {
    renderApp(<FeedCard item={item({ commentCount: 4, engagement: engagement({ likes: 18 }) })} />);
    const row = document.querySelector('.fcard-actions')!;
    const names = [...row.querySelectorAll('.fcard-act')].map((el) => el.getAttribute('aria-label'));
    expect(names).toEqual(['Sign in to like (18)', '4 comments', 'Sign in to repost', 'Share this post', 'Sign in to save']);
    // An unreposted post shows no repost count; share and save never have one.
    expect(screen.getByRole('button', { name: 'Sign in to repost' }).querySelector('.fcard-count')).toBeNull();
    // Save stands alone at the end of the row; share sits with the others.
    const end = row.querySelector('.fcard-actions-end')!;
    expect([...end.querySelectorAll('.fcard-act')].map((el) => el.className)).toEqual([expect.stringContaining('fcard-save')]);
    expect(end.contains(screen.getByRole('button', { name: 'Share this post' }))).toBe(false);
    expect(screen.getByRole('button', { name: 'Share this post' }).querySelector('.fcard-count')).toBeNull();
    // The comment pill links to the comments; there is no separate line for them.
    expect(screen.getByRole('link', { name: '4 comments' })).toHaveAttribute('href', '/app/library/s1');
    expect(screen.queryByText(/View/)).not.toBeInTheDocument();
  });

  it('invites a signed-out reader in each language’s own whole sentence, not a verb dropped into a frame', async () => {
    localStorage.setItem('hevalo_locale', 'es');
    await preloadCatalogue();
    renderApp(<FeedCard item={item({ commentCount: 4, engagement: engagement({ likes: 18 }) })} />);
    const row = document.querySelector('.fcard-actions')!;
    const names = [...row.querySelectorAll('.fcard-act')].map((el) => el.getAttribute('aria-label'));
    expect(names).toEqual([
      'Inicia sesión para dar me gusta (18)',
      'Comentarios: 4',
      'Inicia sesión para republicar',
      'Compartir esta publicación',
      'Inicia sesión para guardar',
    ]);
  });

  it.each([
    [300, '300', '300'],
    [3400, '3.4K', '3,400'],
    [5_600_000, '5.6M', '5,600,000'],
  ])('shows %i likes, comments and reposts short on the pills, and says them whole', (n, shown, said) => {
    renderApp(<FeedCard item={item({ commentCount: n, engagement: engagement({ likes: n, reposts: n }) })} />);
    const like = screen.getByRole('button', { name: `Sign in to like (${said})` });
    const comments = screen.getByRole('link', { name: `${said} comments` });
    const repost = screen.getByRole('button', { name: `Sign in to repost (${said})` });
    for (const pill of [like, comments, repost]) expect(pill.querySelector('.fcard-count')?.textContent).toBe(shown);
  });

  it('says a signed-in reader’s counts whole too', async () => {
    signIn();
    serve();
    renderApp(<FeedCard item={item({ engagement: engagement({ likes: 3400, reposts: 5_600_000, liked: true }) })} />);
    const like = await screen.findByRole('button', { name: 'Unlike (3,400)' });
    expect(like.querySelector('.fcard-count')?.textContent).toBe('3.4K');
    expect(screen.getByRole('button', { name: 'Repost or quote (5,600,000)' }).querySelector('.fcard-count')?.textContent).toBe('5.6M');
  });

  it('shortens counts in the reader’s language', () => {
    localStorage.setItem('hevalo_locale', 'de');
    renderApp(<FeedCard item={item({ engagement: engagement({ likes: 5_600_000 }) })} />);
    expect(document.querySelector('.fcard-like .fcard-count')?.textContent).toBe('5,6\u00a0Mio.');
  });

  it('shows what is yours: a red heart, a green repost, a filled bookmark', async () => {
    signIn();
    serve();
    renderApp(<FeedCard item={item({ engagement: engagement({ likes: 2, reposts: 1, liked: true, reposted: true, bookmarked: true }) })} />);
    const like = await screen.findByRole('button', { name: 'Unlike (2)' });
    expect(like).toHaveClass('fcard-like', 'is-on');
    const repost = screen.getByRole('button', { name: 'Repost or quote (1)' });
    expect(repost).toHaveClass('fcard-repost', 'is-on');
    expect(repost).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Remove from saved' })).toHaveClass('fcard-save', 'is-on');
  });

  it('draws the post whole on its own page, with no line under it', () => {
    renderApp(<FeedCard item={item()} onPage={{ onComment: () => {} }} />);
    const post = screen.getByRole('article');
    expect(post).toHaveClass('is-page');
    // The words do not link to the page the reader is already on.
    expect(post.querySelector('a.fcard-body')).toBeNull();
    expect(post.querySelector('.fcard-body')).not.toBeNull();
  });

  it('shows each count beside its icon', async () => {
    renderApp(<FeedCard item={item({ commentCount: 12, engagement: engagement({ likes: 1234, reposts: 3 }) })} />);
    const like = screen.getByRole('button', { name: 'Sign in to like (1,234)' });
    expect(like.querySelector('svg')).not.toBeNull();
    expect(like.querySelector('.fcard-count')?.textContent).toBe('1.2K');
    expect(screen.getByRole('link', { name: '12 comments' }).querySelector('.fcard-count')?.textContent).toBe('12');
    expect(screen.getByRole('button', { name: 'Sign in to repost (3)' }).querySelector('.fcard-count')?.textContent).toBe('3');
  });

  it('likes, then takes the like back', async () => {
    signIn();
    const { calls } = serve();
    renderApp(<Live start={item()} />);

    const like = await screen.findByRole('button', { name: 'Like' });
    await waitFor(() => expect(like).toBeEnabled());
    await userEvent.click(like);
    const unlike = await screen.findByRole('button', { name: 'Unlike (1)' });
    expect(unlike).toHaveAttribute('aria-pressed', 'true');
    expect(unlike).toHaveClass('is-on');

    await userEvent.click(unlike);
    expect(await screen.findByRole('button', { name: 'Like' })).toHaveAttribute('aria-pressed', 'false');
    expect(calls).toEqual(['POST /posts/library/s1/like', 'POST /posts/library/s1/like']);
  });

  it('likes at once, and takes the like back with the reason when the server refuses', async () => {
    signIn();
    let answer!: (res: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith('/me')) return jsonResponse(200, { user: ME });
        if (init?.method === 'POST' && url.includes('/like')) return new Promise<Response>((r) => (answer = r));
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Live start={item()} />);

    const like = await screen.findByRole('button', { name: 'Like' });
    await waitFor(() => expect(like).toBeEnabled());
    await userEvent.click(like);
    // Red, and counted, before the server has said anything.
    expect(screen.getByRole('button', { name: 'Unlike (1)' })).toHaveAttribute('aria-pressed', 'true');
    answer(jsonResponse(503, {}));
    expect(await screen.findByRole('button', { name: 'Like' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('status')).toHaveTextContent('Something went wrong on our end. Please try again shortly.');
  });

  it('ends quick presses on the heart in the last one, one request at a time', async () => {
    signIn();
    const sent: Array<{ on: boolean; answer: (res: Response) => void }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith('/me')) return jsonResponse(200, { user: ME });
        if (init?.method === 'POST' && url.includes('/like')) {
          const { on } = JSON.parse(String(init.body)) as { on: boolean };
          return new Promise<Response>((answer) => sent.push({ on, answer }));
        }
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Live start={item()} />);

    const like = await screen.findByRole('button', { name: 'Like' });
    await waitFor(() => expect(like).toBeEnabled());
    await userEvent.click(like);
    await userEvent.click(screen.getByRole('button', { name: 'Unlike (1)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Like' }));
    await userEvent.click(screen.getByRole('button', { name: 'Unlike (1)' }));
    expect(screen.getByRole('button', { name: 'Like' })).toHaveAttribute('aria-pressed', 'false');
    expect(sent.map((s) => s.on)).toEqual([true]);
    sent[0]!.answer(jsonResponse(200, { on: true, engagement: engagement({ likes: 1, liked: true }) }));
    await waitFor(() => expect(sent.map((s) => s.on)).toEqual([true, false]));
    sent[1]!.answer(jsonResponse(200, { on: false, engagement: engagement() }));
    expect(await screen.findByRole('button', { name: 'Like' })).toHaveAttribute('aria-pressed', 'false');
    expect(sent).toHaveLength(2);
  });

  it('likes a picture post on a double click, with a heart over the picture — and never unlikes it that way', async () => {
    signIn();
    const { calls } = serve();
    renderApp(<Live start={picture()} />);

    const open = await screen.findByRole('button', { name: 'Open picture 1 of 1' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Like' })).toBeEnabled());
    await userEvent.dblClick(open);
    expect(await screen.findByRole('button', { name: 'Unlike (1)' })).toBeInTheDocument();
    expect(document.querySelector('.fcard-heart-pop')).not.toBeNull();
    // A double click likes rather than opening the picture.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.dblClick(open);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByRole('button', { name: 'Unlike (1)' })).toBeInTheDocument();
    expect(calls).toEqual(['POST /posts/image/i1/like']);
  });

  it('still opens the picture on one click', async () => {
    renderApp(<FeedCard item={picture()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open picture 1 of 1' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('keeps Report in the ⋯ for somebody else’s post, out of the row of actions', async () => {
    signIn();
    serve();
    renderApp(<FeedCard item={item()} />);

    const more = await screen.findByRole('button', { name: 'More about this post' });
    expect(more.closest('.fcard-head')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    await userEvent.click(more);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Report' }));
    expect(screen.getByRole('dialog', { name: 'Report this post' })).toBeInTheDocument();
  });

  it('deletes your own post from the ⋯, asking once more first', async () => {
    signIn();
    const { calls } = serve();
    const removed = vi.fn();
    renderApp(<Live start={item({ author: { id: ME.id, username: ME.username, avatarUrl: null } })} onRemoved={removed} />);

    await userEvent.click(await screen.findByRole('button', { name: 'More about this post' }));
    expect(screen.queryByRole('menuitem', { name: 'Report' })).not.toBeInTheDocument();
    const del = screen.getByRole('menuitem', { name: 'Delete this post' });
    await userEvent.click(del);
    expect(calls).toEqual([]);
    expect(del.textContent).toBe('Delete?');
    await userEvent.click(del);
    await waitFor(() => expect(removed).toHaveBeenCalled());
    expect(calls).toEqual(['DELETE /library/posts/s1']);
  });

  it('takes your post away at once, and puts it back in its place if the server keeps it', async () => {
    signIn();
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    let answer!: (res: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith('/me')) return jsonResponse(200, { user: ME });
        if (init?.method === 'DELETE') return new Promise<Response>((r) => (answer = r));
        return jsonResponse(200, {});
      }),
    );
    const removed = vi.fn();
    renderApp(<Live start={item({ author: { id: ME.id, username: ME.username, avatarUrl: null } })} onRemoved={removed} />);

    await userEvent.click(await screen.findByRole('button', { name: 'More about this post' }));
    const del = screen.getByRole('menuitem', { name: 'Delete this post' });
    await userEvent.click(del);
    await userEvent.click(del);
    expect(screen.queryByText('Çîroka min')).not.toBeInTheDocument();
    answer(jsonResponse(503, {}));
    expect(await screen.findByText('Çîroka min')).toBeInTheDocument();
    expect(removed).not.toHaveBeenCalled();
    expect(notices).toHaveLength(1);
    stop();
  });

  it('gives a guest only the post’s link in the ⋯', async () => {
    renderApp(<FeedCard item={item()} />);
    await userEvent.click(screen.getByRole('button', { name: 'More about this post' }));
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent?.trim())).toEqual(['Copy link']);
  });

  it('offers the link, the author’s profile, Report and Block on somebody else’s post, in that order', async () => {
    signIn();
    serve();
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderApp(<FeedCard item={item()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'More about this post' }));
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent?.trim())).toEqual(['Copy link', 'View profile', 'Report', 'Block dilan']);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Copy link' }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/app/library/s1`);
    expect(await screen.findByRole('menuitem', { name: 'Copied' })).toBeInTheDocument();
  });

  it('blocks the author from the ⋯ only once asked, and takes the post off the wall at once', async () => {
    signIn();
    const { calls } = serve();
    renderApp(<FeedCard item={item()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'More about this post' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Block dilan' }));
    const ask = screen.getByRole('dialog', { name: 'Block dilan' });
    expect(within(ask).getByText('Block dilan?')).toBeInTheDocument();
    expect(calls).toEqual([]);
    await userEvent.click(within(ask).getByRole('button', { name: 'Block' }));
    expect(screen.queryByText('Çîroka min')).not.toBeInTheDocument();
    await waitFor(() => expect(calls).toEqual(['POST /friends/a1/block']));
  });

  it('puts the post back when the server refuses the block', async () => {
    signIn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith('/me')) return jsonResponse(200, { user: ME });
        if (init?.method === 'POST' && url.includes('/block')) return jsonResponse(409, { code: 'LIMIT_REACHED', message: 'too many blocks' });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<FeedCard item={item()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'More about this post' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Block dilan' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Block dilan' })).getByRole('button', { name: 'Block' }));
    expect(await screen.findByText('Çîroka min')).toBeInTheDocument();
  });

  it('has no row of emoji reactions: the heart is the only one', () => {
    renderApp(<FeedCard item={picture()} />);
    expect(screen.queryByRole('group', { name: 'Reactions' })).not.toBeInTheDocument();
    expect(document.querySelector('.reaction, .reactions')).toBeNull();
  });
});

describe('a post whose picture is still being checked', () => {
  const mine = { id: ME.id, username: ME.username, avatarUrl: null };

  it('tells its author calmly that only they can see it, and offers no way to pass it on', async () => {
    signIn();
    serve();
    renderApp(<FeedCard item={picture({ author: mine, review: 'held' })} />);

    expect(await screen.findByText('Being checked')).toBeInTheDocument();
    expect(screen.getByText('Only you can see this until it’s checked. It usually takes a few hours.')).toBeInTheDocument();
    // Nobody else can open it yet, so it is neither reposted nor shared.
    expect(screen.queryByRole('button', { name: 'Share this post' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /repost/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Like' })).toBeInTheDocument();
  });

  it('says nothing of it to anyone but the author', async () => {
    signIn();
    serve();
    renderApp(<FeedCard item={picture({ review: 'held' })} />);
    await userEvent.click(await screen.findByRole('button', { name: 'More about this post' }));
    // Nobody can open it yet, so its link is not offered either.
    expect(screen.queryByRole('menuitem', { name: 'Copy link' })).not.toBeInTheDocument();
    expect(screen.queryByText('Being checked')).not.toBeInTheDocument();
    expect(screen.queryByText(/Only you can see this/)).not.toBeInTheDocument();
  });

  it('shares as usual once it is clear', async () => {
    signIn();
    serve();
    renderApp(<FeedCard item={picture({ author: mine })} />);
    expect(await screen.findByRole('button', { name: 'Share this post' })).toBeInTheDocument();
    expect(screen.queryByText('Being checked')).not.toBeInTheDocument();
  });
});

describe('a post written on paper', () => {
  const written: LetterDecor = {
    paper: { style: 'margin', tone: 'rose', ink: 'crimson', font: 'typewriter' },
    strokes: [{ tool: 'pencil', color: 'navy', width: 4, points: [100, 200, 300, 260] }],
    notes: [{ text: 'Bijî!', x: 500, y: 300, size: 'l', color: 'crimson', turn: -5 }],
  };

  it('leaves a plain post exactly as it was, whatever the API says of its paper', () => {
    for (const decor of [undefined, null, { paper: DEFAULT_PAPER, strokes: [], notes: [] }]) {
      const { unmount } = renderApp(<FeedCard item={item({ decor })} />);
      const post = screen.getByRole('article');
      expect(post.querySelector('.paper-sheet, .post-strip')).toBeNull();
      const title = screen.getByRole('heading', { name: 'Çîroka min' });
      expect(title.className).toBe('fcard-title');
      expect(title).not.toHaveAttribute('style');
      expect(screen.getByText('Rojeke em derketin rê.')).toHaveClass('fcard-text');
      unmount();
    }
  });

  it('sets the words on the sheet in their writer’s face, with the drawing and the notes, under the title', () => {
    renderApp(<FeedCard item={item({ decor: written })} />);
    const link = screen.getByRole('article').querySelector<HTMLElement>('a.fcard-body')!;
    expect(link).toHaveAttribute('href', '/app/library/s1');
    const sheet = link.querySelector<HTMLElement>('.post-sheet.is-card .paper-sheet')!;
    expect(sheet.style.getPropertyValue('--sheet')).toBe('#fbeae6');
    expect(sheet.style.getPropertyValue('--writing-face')).toBe("'HevaloType-Regular', var(--font-sans)");
    expect(within(sheet).getByText('Rojeke em derketin rê.')).toHaveClass('paper-body');
    expect(within(link).getByRole('img', { name: 'There’s a drawing on this post.' })).toBeInTheDocument();
    expect(within(within(link).getByRole('list', { name: 'Notes on the post' })).getByText('Bijî!')).toBeInTheDocument();
    // the title is above the paper, in the same face
    const title = within(link).getByRole('heading', { name: 'Çîroka min' });
    expect(title).toHaveClass('is-written');
    expect(title.style.getPropertyValue('--writing-face')).toBe("'HevaloType-Regular', var(--font-sans)");
    expect(title.compareDocumentPosition(sheet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('holds a card’s sheet to whole lines, and cuts one that goes on past a square with a fade', () => {
    const { unmount } = renderApp(<FeedCard item={item({ decor: { ...written, notes: [] } })} />);
    const short = screen.getByRole('article').querySelector<HTMLElement>('.post-sheet')!;
    expect(short).not.toHaveClass('is-cut');
    // the top margin, three lines and the foot
    expect(short.querySelector<HTMLElement>('.paper-sheet')?.style.getPropertyValue('--length-u')).toBe('408');
    unmount();
    renderApp(<FeedCard item={item({ decor: { ...written, strokes: [{ tool: 'crayon', color: 'sun', width: 20, points: [100, 200, 300, 1300] }] } })} />);
    const long = screen.getByRole('article').querySelector<HTMLElement>('.post-sheet')!;
    expect(long).toHaveClass('is-cut');
    expect(long.querySelector<HTMLElement>('.paper-sheet')?.style.getPropertyValue('--length-u')).toBe('1000');
  });

  it('shows a drawing posted alone on its sheet, opening the post', () => {
    renderApp(<FeedCard item={item({ kind: 'gotin', title: null, excerpt: null, decor: { paper: DEFAULT_PAPER, strokes: written.strokes, notes: [] } })} />);
    const link = screen.getByRole('article').querySelector<HTMLElement>('a.fcard-body')!;
    expect(within(link).getByRole('img', { name: 'There’s a drawing on this post.' })).toBeInTheDocument();
    expect(link.querySelector('.paper-sheet')).not.toBeNull();
  });

  it('shows a post’s stickers where they were stuck: on its paper, or on its picture with no paper for them alone', () => {
    const tea = { kind: 'tea' as const, x: 500, y: 200, size: 170, turn: 6 };
    const { unmount } = renderApp(<FeedCard item={item({ decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [tea] } })} />);
    expect(screen.getByRole('article').querySelectorAll('.paper-sheet .stk-layer img[alt=""]')).toHaveLength(1);
    unmount();
    renderApp(<FeedCard item={picture({ targetType: 'library', kind: 'gotin', decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [{ ...tea, on: 0 }] } })} />);
    const post = screen.getByRole('article');
    expect(post.querySelector('.paper-sheet')).toBeNull();
    expect(post.querySelectorAll('.fcard-media .stk-over img[alt=""]')).toHaveLength(1);
  });

  it('puts a picture post’s words on a strip of its paper, in its face, above the picture', () => {
    const decor: LetterDecor = { paper: { ...DEFAULT_PAPER, tone: 'rose', font: 'hand' }, strokes: [], notes: [] };
    renderApp(<FeedCard item={picture({ targetType: 'library', kind: 'gotin', excerpt: 'سڵاو لە چیاکان', decor })} />);
    const post = screen.getByRole('article');
    expect(post.querySelector('.paper-sheet')).toBeNull();
    const strip = post.querySelector<HTMLElement>('.fcard-body .post-strip')!;
    expect(strip.style.getPropertyValue('--sheet')).toBe('#fbeae6');
    expect(strip.style.getPropertyValue('--writing-face')).toBe("'ArefRuqaa-Regular', var(--font-sans)");
    expect(within(strip).getByText('سڵاو لە چیاکان')).toHaveClass('fcard-text');
    expect(strip.compareDocumentPosition(post.querySelector('.fcard-media')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('the repost menu, a poll and a quoted post on a card', () => {
  it('offers reposting and quoting from the repost button, and reposts from it', async () => {
    signIn();
    const { calls } = serve();
    renderApp(<FeedCard item={item()} />);
    const button = await screen.findByRole('button', { name: 'Repost or quote' });
    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('menu', { name: 'Repost or quote' });
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Repost', 'Quote']);
    expect(within(menu).getByRole('menuitem', { name: 'Repost' })).toHaveFocus();

    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Repost' }));
    expect(screen.queryByRole('menu')).toBeNull();
    await waitFor(() => expect(calls).toEqual(['POST /posts/library/s1/repost']));
  });

  it('holds quoting back, with why, where the author has limited who may answer', async () => {
    signIn();
    serve();
    renderApp(<FeedCard item={item({ canReply: false, replyRule: 'friends' })} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Repost or quote' }));
    const quote = screen.getByRole('menuitem', { name: 'Quote' });
    expect(quote).toHaveAttribute('aria-disabled', 'true');
    expect(quote).toHaveAccessibleDescription('Only the author’s friends can quote this');
    // Focus starts on what can be pressed.
    expect(screen.getByRole('menuitem', { name: 'Repost' })).toHaveFocus();
    await userEvent.click(quote);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('button', { name: 'Repost or quote' })).toHaveFocus();
  });

  it('says only the author may quote a post closed to all but them', async () => {
    signIn();
    serve();
    renderApp(<FeedCard item={item({ canReply: false, replyRule: 'author' })} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Repost or quote' }));
    expect(screen.getByRole('menuitem', { name: 'Quote' })).toHaveAccessibleDescription('Only the author can quote this');
  });

  it('keeps the plain repost toggle on a photo and for a visitor', async () => {
    signIn();
    serve();
    const { unmount } = renderApp(<FeedCard item={picture()} />);
    const toggle = await screen.findByRole('button', { name: 'Repost' });
    expect(toggle).not.toHaveAttribute('aria-haspopup');
    unmount();
    localStorage.clear();
    renderApp(<FeedCard item={item()} />);
    expect(screen.getByRole('button', { name: 'Sign in to repost' })).not.toHaveAttribute('aria-haspopup');
  });

  it('plays its writer’s voice, on a post without a word as well, and fetches nothing before it is pressed', () => {
    const { container } = renderApp(<FeedCard item={item({ kind: 'gotin', title: null, excerpt: null, voice: { url: 'https://cdn.test/a.m4a', ms: 23_000, bars: '' } })} />);
    const player = screen.getByRole('group', { name: 'Voice' });
    expect(within(player).getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(player.textContent).toContain('0:00 / 0:23');
    expect(container.querySelector('audio')).toBeNull();
  });

  it('plays each maker’s voice under their name, on a post several people made', () => {
    const makers = [{ id: 'u-7', username: 'zelal', displayName: 'Zelal', avatarUrl: null }];
    const said = (by: string, ms: number) => ({ by, url: `https://cdn.test/${by}.m4a`, ms, bars: '' });
    const post = item({ kind: 'gotin', title: null, excerpt: null, makers });
    const voices = [said(post.author.id, 23_000), said('u-7', 9000), { ...said('u-9', 5000) }];
    renderApp(<FeedCard item={{ ...post, voices }} />);
    const players = screen.getAllByRole('group', { name: /: Voice$/ });
    expect(players.map((player) => player.textContent)).toEqual([expect.stringContaining('0:00 / 0:23'), expect.stringContaining('0:00 / 0:09')]);
    expect(screen.getByRole('group', { name: 'Zelal: Voice' })).toBe(players[1]);
  });

  it('draws a poll under the words and the quoted post under the pictures', () => {
    renderApp(
      <FeedCard
        item={picture({
          targetType: 'library',
          kind: 'gotin',
          excerpt: 'Kîjan?',
          poll: {
            choices: [
              { text: 'Erê', votes: null },
              { text: 'Na', votes: null },
            ],
            voters: 0,
            endsAt: new Date(Date.now() + 3 * 60 * 60 * 1000 + 60_000).toISOString(),
            ended: false,
            mine: null,
            canVote: false,
          },
          quoted: {
            gone: false,
            id: 'q1',
            author: { id: 'a2', username: 'zozan', displayName: null, avatarUrl: null },
            kind: 'gotin',
            title: null,
            excerpt: 'Silav li we',
            image: null,
            pictures: 0,
            poll: false,
            at: new Date().toISOString(),
          },
        })}
      />,
    );
    const post = screen.getByRole('article');
    const poll = within(post).getByRole('group', { name: 'Poll' });
    expect(within(poll).getByRole('button', { name: 'Vote for Erê' })).toBeInTheDocument();
    expect(poll).toHaveTextContent('3 hours left');
    const quoted = within(post).getByRole('link', { name: /Silav li we/ });
    expect(quoted).toHaveAttribute('href', '/app/library/q1');
    expect(post.querySelector('.fcard-media')!.compareDocumentPosition(quoted) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows a quoted post that is gone as gone', () => {
    renderApp(<FeedCard item={item({ quoted: { gone: true, id: 'q1' } })} />);
    expect(within(screen.getByRole('article')).getByText('This post is unavailable.')).toBeInTheDocument();
  });
});
