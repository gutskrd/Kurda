import { describe, it, expect, vi, afterEach } from 'vitest';
import { preloadCatalogue } from '../i18n/catalogues';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { Civak, firstPage } from './Civak';
import { ComposeProvider } from '../feed/compose';
import { AppGate } from '../components/AppGate';
import { renderApp, jsonResponse } from '../test/utils';
import { fourDayView } from '../test/today';
import { SnackBar } from '../components/SnackBar';
import { onNotice } from '../lib/notice';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const signIn = () =>
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));

const engagement = (over = {}) => ({ likes: 0, bookmarks: 0, liked: false, bookmarked: false, ...over });

const item = (key: string, over: Record<string, unknown> = {}) => ({
  key,
  targetType: 'library',
  id: key.split(':')[1] ?? key,
  kind: 'story',
  author: { id: 'a1', username: 'dilan', avatarUrl: null },
  title: 'Çîroka min',
  excerpt: 'Rojeke em derketin rê.',
  imageUrl: null,
  href: '/app/library/s1',
  viewCount: 3,
  commentCount: 2,
  engagement: engagement(),
  at: '2026-09-01T10:00:00.000Z',
  ...over,
});

/** Serve /feed, remember every query it was asked with, and log writes. */
function feedFetch(items: unknown[], onToggle?: () => unknown) {
  const queries: string[] = [];
  const posts: string[] = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/feed')) {
      queries.push(url.slice(url.indexOf('/feed')));
      return jsonResponse(200, { items });
    }
    if (url.includes('/posts/')) {
      posts.push(`${init?.method ?? 'GET'} ${url.slice(url.indexOf('/posts'))}`);
      return jsonResponse(200, onToggle ? onToggle() : { on: true, engagement: engagement({ likes: 1, liked: true }) });
    }
    // an adult, whose wall opens on For you whether or not the session has been read yet
    if (url.includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'me', knownAdult: true } });
    return jsonResponse(200, {});
  });
  vi.stubGlobal('fetch', fetch);
  return { queries, posts };
}

describe('Civak', () => {
  it('shows one card per post, whatever kind it is', async () => {
    feedFetch([
      item('library:s1'),
      item('library:p1', { kind: 'poem', title: 'Dara Hinarê', href: '/app/library/p1' }),
      item('image:i1', {
        targetType: 'image',
        kind: 'image',
        title: null,
        imageUrl: 'https://cdn.test/a.webp',
        excerpt: 'Çiyayên welêt',
        href: '/app/dimen/i1',
      }),
    ]);
    renderApp(<Civak />, ['/app/civak']);

    expect(await screen.findByText('Çîroka min')).toBeInTheDocument();
    expect(screen.getByText('Dara Hinarê')).toBeInTheDocument();
    // A picture sits between the words rather than on its own page, and opens full size, so it is a button named for that.
    const picture = screen.getByRole('button', { name: 'Open picture 1 of 1' });
    expect(picture.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/a.webp');
    // One name over each post, and a picture's words above it rather than a caption under it.
    expect(screen.getAllByText('dilan')).toHaveLength(3);
    expect(document.querySelectorAll('.fcard-name')).toHaveLength(3);
    expect(screen.getByText('Çiyayên welêt').closest('.fcard-body')?.nextElementSibling).toHaveClass('fcard-media');
  });

  it('asks the server for the filter rather than filtering what it already has', async () => {
    const { queries } = feedFetch([item('library:s1')]);
    renderApp(<Civak />, ['/app/civak']);
    await screen.findByText('Çîroka min');
    expect(queries[0]).toContain('section=all');

    await userEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
    const writing = within(screen.getByRole('dialog', { name: 'Sort and filter' })).getByRole('group', { name: 'Writing' });
    await userEvent.click(within(writing).getByRole('radio', { name: 'Poem' }));
    await userEvent.click(screen.getByRole('button', { name: 'Show posts' }));

    await waitFor(() =>
      expect(queries.some((q) => q.includes('section=gotin') && q.includes('kind=helbest'))).toBe(true),
    );
  });

  it('starts on the half and kind the address asked for', async () => {
    const { queries } = feedFetch([item('library:p1')]);
    // So /app/poems can simply redirect here and land somewhere meaningful.
    renderApp(<Civak />, ['/app/civak?section=gotin&kind=helbest']);
    await waitFor(() => expect(queries[0]).toContain('kind=helbest'));
    expect(screen.getByRole('button', { name: 'Sort and filter: Writing · Poem' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Writing · Poem' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Writing · Poem' }));
    const writing = within(screen.getByRole('dialog', { name: 'Sort and filter' })).getByRole('group', { name: 'Writing' });
    expect(within(writing).getByRole('radio', { name: 'Poem' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Everything' })).toHaveAttribute('aria-checked', 'false');
  });

  it('drops a kind that does not belong to the half it is asked with', async () => {
    const { queries } = feedFetch([item('library:s1')]);
    // A helbest inside Dîmen is refused by the server, so the leftover kind is dropped rather than sent.
    renderApp(<Civak />, ['/app/civak?section=dimen&kind=helbest']);
    await waitFor(() => expect(queries).toHaveLength(1));
    expect(queries[0]).toContain('section=dimen');
    expect(queries[0]).not.toContain('kind=');
  });

  it('likes a post and keeps the new count, without reloading the wall', async () => {
    signIn();
    const { queries, posts } = feedFetch([item('library:s1')]);
    renderApp(<Civak />, ['/app/civak']);

    const card = (await screen.findByText('Çîroka min')).closest<HTMLElement>('.fcard')!;
    const like = within(card).getByRole('button', { name: /^Like/ });
    await waitFor(() => expect(like).toBeEnabled());
    await userEvent.click(like);

    await waitFor(() => expect(posts).toContain('POST /posts/library/s1/like'));
    // The server's answer replaces the card in place; a reload would lose the scroll position for one number.
    await waitFor(() => expect(within(card).getByRole('button', { name: 'Unlike (1)' })).toBeInTheDocument());
    expect(card.textContent).toContain('1');
    expect(queries).toHaveLength(1);
  });

  it('fills the heart and counts the like at the press, before the server has answered, and lets a save go meanwhile', async () => {
    signIn();
    // The like is held back until the test lets it go; everything else answers at once.
    let letGo: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (letGo = resolve));
    const posts: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/feed')) return jsonResponse(200, { items: [item('library:s1', { engagement: engagement({ likes: 2 }) })] });
        if (url.includes('/like')) {
          posts.push('like');
          await held;
          return jsonResponse(200, { on: true, engagement: engagement({ likes: 5, liked: true, bookmarks: 1, bookmarked: true }) });
        }
        if (url.includes('/bookmark')) {
          posts.push('bookmark');
          return jsonResponse(200, { on: true, engagement: engagement({ likes: 2, bookmarks: 1, bookmarked: true }) });
        }
        if (url.includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'me' } });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Civak />, ['/app/civak']);

    const card = (await screen.findByText('Çîroka min')).closest<HTMLElement>('.fcard')!;
    const like = within(card).getByRole('button', { name: /^Like/ });
    await waitFor(() => expect(like).toBeEnabled());
    await userEvent.click(like);

    // At once: the heart is on, the count has moved, and the filled heart pops in, with no sparks round it.
    expect(within(card).getByRole('button', { name: 'Unlike (3)' })).toHaveAttribute('aria-pressed', 'true');
    expect(card.querySelector('.fcard-like.just-on.is-on')).not.toBeNull();
    expect(card.querySelector('.fcard-burst')).toBeNull();
    // And the other two are not held while it is on its way.
    const save = within(card).getByRole('button', { name: 'Save' });
    expect(save).toBeEnabled();
    await userEvent.click(save);
    await waitFor(() => expect(within(card).getByRole('button', { name: 'Remove from saved' })).toBeInTheDocument());
    // A second press on the heart while the first is unanswered is let go: one like is sent, not two.
    await userEvent.click(within(card).getByRole('button', { name: /^Unlike/ }));
    expect(posts.filter((p) => p === 'like')).toHaveLength(1);

    // The server's totals have the last word: somebody else liked it meanwhile.
    letGo();
    await waitFor(() => expect(within(card).getByRole('button', { name: 'Unlike (5)' })).toBeInTheDocument());
  });

  it('takes a like back, and says why, when the server refuses it', async () => {
    signIn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/feed')) return jsonResponse(200, { items: [item('library:s1')] });
        if (url.includes('/posts/')) return jsonResponse(500, { code: 'INTERNAL', message: 'boom' });
        if (url.includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'me' } });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Civak />, ['/app/civak']);

    const card = (await screen.findByText('Çîroka min')).closest<HTMLElement>('.fcard')!;
    const like = within(card).getByRole('button', { name: /^Like/ });
    await waitFor(() => expect(like).toBeEnabled());
    await userEvent.click(like);

    // Back as it was: not liked, nothing left popping round an empty heart, and a line under the row.
    await waitFor(() => expect(within(card).getByRole('status')).toHaveTextContent('Something went wrong on our end'));
    expect(within(card).getByRole('button', { name: 'Like' })).toHaveAttribute('aria-pressed', 'false');
    expect(card.querySelector('.fcard-like.just-on')).toBeNull();
  });

  it('saves a post separately from liking it', async () => {
    signIn();
    const { posts } = feedFetch([item('library:s1')], () => ({
      on: true,
      engagement: engagement({ bookmarks: 1, bookmarked: true }),
    }));
    renderApp(<Civak />, ['/app/civak']);

    const card = (await screen.findByText('Çîroka min')).closest<HTMLElement>('.fcard')!;
    const save = within(card).getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save).toBeEnabled());
    await userEvent.click(save);

    await waitFor(() => expect(posts).toContain('POST /posts/library/s1/bookmark'));
    await waitFor(() =>
      expect(within(card).getByRole('button', { name: 'Remove from saved' })).toBeInTheDocument(),
    );
  });

  it('shows the counts to a guest but does not let them act', async () => {
    const { posts } = feedFetch([item('library:s1', { engagement: engagement({ likes: 4 }) })]);
    renderApp(<Civak />, ['/app/civak']);

    // The count is still readable, and the label says what it is with the whole count.
    const like = await screen.findByRole('button', { name: 'Sign in to like (4)' });
    expect(like).toBeDisabled();
    expect(like.textContent).toContain('4');
    await userEvent.click(like);
    expect(posts).toHaveLength(0);
  });

  it('takes a post away on Not interested, and every post of someone muted, each with Undo', async () => {
    signIn();
    const writes: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/feed')) {
          return jsonResponse(200, {
            items: [
              item('library:s1', { title: 'Şev' }),
              item('library:s2', { title: 'Roj' }),
              item('library:s3', { title: 'Bahar', author: { id: 'b1', username: 'baran', avatarUrl: null } }),
            ],
          });
        }
        if (url.includes('/not-interested') || url.includes('/me/mutes/')) {
          writes.push(`${init?.method} ${url.slice(url.indexOf(url.includes('/posts/') ? '/posts' : '/me'))} ${init?.body ?? ''}`);
          return jsonResponse(200, { ok: true });
        }
        if (url.includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'me' } });
        return jsonResponse(200, {});
      }),
    );
    renderApp(
      <>
        <Civak />
        <SnackBar />
      </>,
      ['/app/civak'],
    );
    const bahar = (await screen.findByText('Bahar')).closest<HTMLElement>('.fcard')!;
    await userEvent.click(within(bahar).getByRole('button', { name: 'More about this post' }));
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent?.trim())).toEqual([
      'Copy link',
      'Not interested',
      'View profile',
      'Mute baran',
      'Report',
      'Block baran',
    ]);
    expect(screen.getAllByRole('separator')).toHaveLength(3);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Not interested' }));
    expect(screen.queryByText('Bahar')).not.toBeInTheDocument();
    expect(await screen.findByText('Post hidden. You’ll see fewer like it.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Bahar')).toBeInTheDocument();

    const sev = screen.getByText('Şev').closest<HTMLElement>('.fcard')!;
    await userEvent.click(within(sev).getByRole('button', { name: 'More about this post' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mute dilan' }));
    expect(screen.queryByText('Şev')).not.toBeInTheDocument();
    expect(screen.queryByText('Roj')).not.toBeInTheDocument();
    expect(screen.getByText('Bahar')).toBeInTheDocument();
    expect(await screen.findByText('Muted dilan. Their posts won’t show on your wall.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Roj')).toBeInTheDocument();
    await waitFor(() =>
      expect(writes).toEqual([
        'POST /posts/library/s3/not-interested {"on":true}',
        'POST /posts/library/s3/not-interested {"on":false}',
        'PUT /me/mutes/a1 {}',
        'DELETE /me/mutes/a1 ',
      ]),
    );
  });

  it('puts a muted person’s posts back, and says why, when the server refuses', async () => {
    signIn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/feed')) return jsonResponse(200, { items: [item('library:s1', { title: 'Şev' })] });
        if (url.includes('/me/mutes/')) return jsonResponse(409, { code: 'LIMIT_REACHED', message: 'limit', details: { limit: 'mutes', max: 5000 } });
        if (url.includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'me' } });
        return jsonResponse(200, {});
      }),
    );
    const said: string[] = [];
    const stop = onNotice((text) => said.push(text));
    renderApp(<Civak />, ['/app/civak']);
    await userEvent.click(await screen.findByRole('button', { name: 'More about this post' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mute dilan' }));
    expect(await screen.findByText('Şev')).toBeInTheDocument();
    await waitFor(() => expect(said).toEqual([expect.stringMatching(/^You’ve muted 5,?000 accounts, the most you can\./)]));
    stop();
  });

  it('says so plainly when the wall is empty', async () => {
    signIn();
    feedFetch([]);
    renderApp(<Civak />, ['/app/civak']);
    expect(await screen.findByText('Nothing here yet.')).toBeInTheDocument();
    expect(screen.getByText(/with the \+ button/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find people' })).toHaveAttribute('href', '/app/search');
  });

  // A visitor has no + to post with, so the empty wall asks them in rather than pointing at it.
  it('asks a visitor in on an empty wall, without the advice meant for members', async () => {
    feedFetch([]);
    renderApp(<Civak />, ['/app/civak']);
    expect(await screen.findByText('Nothing here yet.')).toBeInTheDocument();
    expect(screen.queryByText(/with the \+ button/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register');
  });

  it('says only that the wall could not be read when it could not, not also that it is empty', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (url.includes('/feed') ? jsonResponse(500, { code: 'INTERNAL', message: 'boom' }) : jsonResponse(200, {}))),
    );
    renderApp(<Civak />, ['/app/civak']);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText('Nothing here yet.')).not.toBeInTheDocument();
  });

  it('badges a gotin, which has no title of its own', async () => {
    feedFetch([item('library:g1', { kind: 'gotin', title: null, excerpt: 'Jiyan bi kurdî xweştire.' })]);
    renderApp(<Civak />, ['/app/civak']);

    expect(await screen.findByText('Jiyan bi kurdî xweştire.')).toBeInTheDocument();
    // Scoped to the card: 'Saying' also names a filter chip above it.
    expect(within(screen.getByRole('article')).getByText('Saying')).toBeInTheDocument();
  });

  /**
   * The wall in another language, section names and all: the Kurdish section words are translated like everything else,
   * since Kurdish is one of the app's languages rather than a layer over them.
   */
  describe('in another language', () => {
    it('translates the sections, not only the words around them', async () => {
      localStorage.setItem('hevalo_locale', 'es');
      await preloadCatalogue();
      feedFetch([item('library:s1')]);
      renderApp(<Civak />, ['/app/civak']);

      expect(await screen.findByText('Relatos, poemas e imágenes de todo el mundo.')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Comunidad', level: 1 })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Ordenar y filtrar' }));
      const panel = screen.getByRole('dialog', { name: 'Ordenar y filtrar' });
      expect(within(panel).getByRole('radiogroup', { name: 'Ordenar por' })).toBeInTheDocument();
      expect(within(panel).getByRole('radio', { name: 'Más populares' })).toBeInTheDocument();
      expect(within(panel).getByRole('radio', { name: 'Todo' })).toBeInTheDocument();
      expect(within(panel).getByRole('group', { name: 'Textos' })).toBeInTheDocument();
      expect(within(panel).getByRole('radio', { name: 'Todas las imágenes' })).toBeInTheDocument();
      expect(within(panel).getByRole('button', { name: 'Mostrar publicaciones' })).toBeInTheDocument();
    });

    /** In Kurmancî those words are the translation, so they come back. */
    it('keeps the Kurdish words for someone reading in Kurdish', async () => {
      localStorage.setItem('hevalo_locale', 'ku');
      await preloadCatalogue();
      feedFetch([item('library:s1')]);
      renderApp(<Civak />, ['/app/civak']);

      expect(await screen.findByRole('heading', { name: 'Civak', level: 1 })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Rêz bike û parzûn bike' }));
      const panel = screen.getByRole('dialog', { name: 'Rêz bike û parzûn bike' });
      expect(within(panel).getByRole('radiogroup', { name: 'Nîşan bide' })).toBeInTheDocument();
      expect(within(panel).getByRole('group', { name: 'Nivîs' })).toBeInTheDocument();
      expect(within(panel).getByRole('group', { name: 'Wêne' })).toBeInTheDocument();
    });

    it('translates the badge on a card', async () => {
      localStorage.setItem('hevalo_locale', 'fr');
      await preloadCatalogue();
      feedFetch([item('library:p1', { kind: 'poem' })]);
      renderApp(<Civak />, ['/app/civak']);

      await screen.findByText('Çîroka min');
      expect(within(screen.getByRole('article')).getByText('Poème')).toBeInTheDocument();
    });

    it('translates the controls on a card', async () => {
      localStorage.setItem('hevalo_locale', 'de');
      await preloadCatalogue();
      signIn();
      feedFetch([item('library:s1')]);
      renderApp(<Civak />, ['/app/civak']);

      await screen.findByText('Çîroka min');
      expect(screen.getByTitle('Gefällt mir')).toBeInTheDocument();
      expect(screen.getByTitle('Speichern')).toBeInTheDocument();
    });

    it('opens the composer from the What’s new row, carrying its prompt as the placeholder, and shows no row to a visitor', async () => {
      localStorage.setItem('hevalo_locale', 'tr');
      await preloadCatalogue();
      signIn();
      feedFetch([]);
      const { unmount } = renderApp(
        <ComposeProvider>
          <Civak />
        </ComposeProvider>,
        ['/app/civak'],
      );
      await userEvent.click(await screen.findByRole('button', { name: 'Neler yeni?' }));
      const dialog = await screen.findByRole('dialog', { name: 'Yeni gönderi' });
      expect(within(dialog).getByPlaceholderText('Neler yeni?')).toBeInTheDocument();
      unmount();
      localStorage.removeItem('hevalo_tokens');
      feedFetch([]);
      renderApp(<Civak />, ['/app/civak']);
      await screen.findByRole('heading', { level: 1 });
      expect(screen.queryByRole('button', { name: 'Neler yeni?' })).toBeNull();
    });

    it('offers to post in your language, in one box for words and pictures', async () => {
      localStorage.setItem('hevalo_locale', 'tr');
      await preloadCatalogue();
      signIn();
      feedFetch([]);
      renderApp(
        <ComposeProvider>
          <Civak />
        </ComposeProvider>,
        ['/app/civak'],
      );

      await userEvent.click(await screen.findByRole('button', { name: 'Bir şey paylaş' }));
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Yaz' }));
      const dialog = await screen.findByRole('dialog', { name: 'Yeni gönderi' });
      expect(within(dialog).getByPlaceholderText('Neler yeni?')).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Resim ekle (0/10)' })).toBeInTheDocument();
      expect(within(dialog).queryByText('Ne paylaşıyorsun?')).not.toBeInTheDocument();
    });
  });

  describe('pictures on written posts', () => {
    const pic = (n: number, alt: string | null = null) => ({ url: `https://cdn.test/${n}.webp`, alt, width: 1200, height: 900 });

    it('shows a slideshow one picture at a time, each named by its description', async () => {
      feedFetch([
        item('library:g1', {
          kind: 'gotin',
          title: null,
          excerpt: 'Newroz li Amedê',
          images: [pic(1, 'Agirê Newrozê'), pic(2), pic(3)],
          imageUrl: 'https://cdn.test/1.webp',
        }),
      ]);
      renderApp(<Civak />, ['/app/civak']);

      const group = await screen.findByRole('group', { name: '3 pictures' });
      expect(within(group).getAllByRole('button', { name: /^Open picture/ })).toHaveLength(3);
      // The author's description, never the post's words, is what a reader hears.
      expect(within(group).getByRole('button', { name: 'Open picture 1 of 3: Agirê Newrozê' })).toBeInTheDocument();
      expect(within(group).getByRole('button', { name: 'Open picture 2 of 3' })).toBeInTheDocument();
      // On the wall they are swiped through, not tiled.
      expect(group).toHaveClass('pp-strip');
      expect(group.querySelector('.pp-counter')?.textContent).toBe('1/3');
    });

    it('badges a post marked as a meme as a meme, and one that is only pictures as a photo', async () => {
      feedFetch([
        item('library:m1', { kind: 'gotin', title: null, excerpt: 'Dema mamoste dibêje…', meme: true, images: [pic(1)] }),
        item('library:p2', { kind: 'gotin', title: null, excerpt: null, images: [pic(2)] }),
      ]);
      renderApp(<Civak />, ['/app/civak']);

      await screen.findByText('Dema mamoste dibêje…');
      expect(screen.getByText('Meme')).toBeInTheDocument();
      expect(screen.getByText('Photo')).toBeInTheDocument();
      expect(screen.queryByText('Saying')).not.toBeInTheDocument();
    });

    it('asks the server for photos or memes inside Pictures', async () => {
      const { queries } = feedFetch([item('library:s1')]);
      renderApp(<Civak />, ['/app/civak']);
      await screen.findByText('Çîroka min');

      await userEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
      await userEvent.click(screen.getByRole('radio', { name: 'Meme' }));
      await userEvent.click(screen.getByRole('button', { name: 'Show posts' }));
      await waitFor(() => expect(queries.some((q) => q.includes('section=dimen') && q.includes('kind=mim'))).toBe(true));

      await userEvent.click(screen.getByRole('button', { name: 'Sort and filter: Pictures · Meme' }));
      await userEvent.click(screen.getByRole('radio', { name: 'Photo' }));
      await userEvent.click(screen.getByRole('button', { name: 'Show posts' }));
      await waitFor(() => expect(queries.some((q) => q.includes('section=dimen') && q.includes('kind=wene'))).toBe(true));
    });

    it('still shows the one picture an older server sends', async () => {
      feedFetch([item('image:i1', { targetType: 'image', kind: 'image', title: null, excerpt: null, imageUrl: 'https://cdn.test/old.webp' })]);
      renderApp(<Civak />, ['/app/civak']);
      const open = await screen.findByRole('button', { name: 'Open picture 1 of 1' });
      expect(open.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/old.webp');
    });
  });

  /** Sort and filter behind one button: choices are a draft until "Show posts", and a chip shows what differs from the plain wall. */
  describe('sort and filter', () => {
    /** Where the router is, so a test can see a choice reach the address. */
    function Where(): React.JSX.Element {
      return <output data-testid="where">{useLocation().search}</output>;
    }
    const where = (): string | null => screen.getByTestId('where').textContent;
    const panel = (): HTMLElement => screen.getByRole('dialog', { name: 'Sort and filter' });
    const names = (group: HTMLElement): string[] => within(group).getAllByRole('radio').map((r) => r.getAttribute('aria-label') ?? r.textContent ?? '');

    async function wall(at = '/app/civak', items: unknown[] = [item('library:s1')]) {
      const fetched = feedFetch(items);
      renderApp(
        <>
          <Civak />
          <Where />
        </>,
        [at],
      );
      if (items.length > 0) await screen.findByText('Çîroka min');
      else await screen.findByText('Nothing here yet.');
      return fetched;
    }

    it('puts no toggles over the wall, only a button that opens one panel', async () => {
      await wall();
      expect(screen.queryByRole('button', { name: 'Writing' })).not.toBeInTheDocument();
      expect(document.querySelector('.seg')).toBeNull();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      const button = screen.getByRole('button', { name: 'Sort and filter' });
      expect(button).toHaveAttribute('aria-haspopup', 'dialog');
      expect(button).toHaveAttribute('aria-expanded', 'false');
      await userEvent.click(button);
      expect(button).toHaveAttribute('aria-expanded', 'true');

      const sortBy = within(panel()).getByRole('radiogroup', { name: 'Sort by' });
      expect(names(sortBy)).toEqual(['For you', 'Newest', 'Oldest', 'Most popular', 'Most discussed']);
      // What the weighed orders count is said under them.
      expect(within(sortBy).getByRole('radio', { name: 'For you' })).toHaveAccessibleDescription('Recent posts, lifted by hearts, comments and friends');
      expect(within(sortBy).getByRole('radio', { name: 'Most popular' })).toHaveAccessibleDescription('Hearts, reposts and comments');
      expect(within(sortBy).getByRole('radio', { name: 'Most discussed' })).toHaveAccessibleDescription('Most comments');
      // The order chosen now is ticked, and is where the keyboard starts.
      const forYou = within(sortBy).getByRole('radio', { name: 'For you' });
      expect(forYou).toHaveAttribute('aria-checked', 'true');
      expect(forYou).toHaveFocus();
      // For you looks back over the last days on its own, so there is no range to choose.
      expect(within(panel()).queryByRole('radiogroup', { name: 'From' })).not.toBeInTheDocument();

      expect(names(within(panel()).getByRole('radiogroup', { name: 'Show' }))).toEqual([
        'Everything',
        'All writing',
        'Saying',
        'Story',
        'Poem',
        'All pictures',
        'Photo',
        'Meme',
      ]);
      // Nothing to reset on the plain wall, and no chip while it is the plain wall.
      expect(within(panel()).getByRole('button', { name: 'Reset' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Back to For you' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Show everything' })).not.toBeInTheDocument();
    });

    it('sorts by the most popular this week once Show posts is pressed, and says so', async () => {
      const { queries } = await wall();
      await userEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
      await userEvent.click(within(panel()).getByRole('radio', { name: 'Most popular' }));

      // A ranked order looks back over a range, all of it until told otherwise.
      const from = within(panel()).getByRole('radiogroup', { name: 'From' });
      expect(names(from)).toEqual(['Today', 'This week', 'This month', 'This year', 'All time']);
      expect(within(from).getByRole('radio', { name: 'All time' })).toHaveAttribute('aria-checked', 'true');
      await userEvent.click(within(from).getByRole('radio', { name: 'This week' }));
      // A draft: nothing is asked for until it is shown.
      expect(queries).toHaveLength(1);

      await userEvent.click(within(panel()).getByRole('button', { name: 'Show posts' }));
      await waitFor(() => expect(queries.at(-1)).toContain('sort=popular'));
      expect(queries.at(-1)).toContain('period=week');
      // A fresh order starts at its top, with a small first page.
      expect(queries.at(-1)).toContain('limit=8');
      expect(queries.at(-1)).not.toContain('cursor=');
      expect(where()).toBe('?sort=popular&period=week');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      const button = screen.getByRole('button', { name: 'Sort and filter: Most popular, This week' });
      expect(button).toHaveFocus();
      expect(screen.getByRole('button', { name: 'Most popular · This week' })).toBeInTheDocument();
    });

    it('names every part that differs on the button, and gives each part a chip of its own', async () => {
      await wall('/app/civak?section=dimen&kind=mim&sort=discussed&period=month');
      expect(screen.getByRole('button', { name: 'Sort and filter: Most discussed, This month, Pictures · Meme' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Most discussed · This month' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Pictures · Meme' })).toBeInTheDocument();
    });

    it('goes back to For you from the order’s ✕, keeping the kinds', async () => {
      const { queries } = await wall('/app/civak?section=dimen&kind=mim&sort=popular&period=week');
      expect(queries[0]).toContain('sort=popular');

      await userEvent.click(screen.getByRole('button', { name: 'Back to For you' }));
      await waitFor(() => expect(queries.at(-1)).toContain('sort=foryou'));
      expect(queries.at(-1)).not.toContain('period=');
      expect(queries.at(-1)).toContain('kind=mim');
      expect(where()).toBe('?section=dimen&kind=mim');
      expect(screen.queryByRole('button', { name: 'Most popular · This week' })).not.toBeInTheDocument();
      // The chip went, so the keyboard lands on the funnel rather than nowhere.
      expect(screen.getByRole('button', { name: 'Sort and filter: Pictures · Meme' })).toHaveFocus();
    });

    it('shows everything again from the kinds’ ✕, keeping the order', async () => {
      const { queries } = await wall('/app/civak?section=dimen&kind=mim&sort=oldest');

      await userEvent.click(screen.getByRole('button', { name: 'Show everything' }));
      await waitFor(() => expect(queries.at(-1)).toContain('section=all'));
      expect(queries.at(-1)).not.toContain('kind=');
      expect(queries.at(-1)).toContain('sort=oldest');
      expect(where()).toBe('?sort=oldest');
      expect(screen.queryByRole('button', { name: 'Pictures · Meme' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sort and filter: Oldest' })).toHaveFocus();
    });

    it('changes nothing when it is closed without Show posts', async () => {
      const { queries } = await wall();
      const button = screen.getByRole('button', { name: 'Sort and filter' });

      for (const close of ['escape', 'cross', 'outside'] as const) {
        await userEvent.click(button);
        await userEvent.click(within(panel()).getByRole('radio', { name: 'Oldest' }));
        await userEvent.click(within(panel()).getByRole('radio', { name: 'Meme' }));
        if (close === 'escape') await userEvent.keyboard('{Escape}');
        if (close === 'cross') await userEvent.click(within(panel()).getByRole('button', { name: 'Close' }));
        if (close === 'outside') await userEvent.click(screen.getByRole('heading', { name: 'Community', level: 1 }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      }
      expect(queries).toHaveLength(1);
      expect(where()).toBe('');

      // And the draft went with it: the panel opens on what the wall shows.
      await userEvent.click(button);
      expect(within(panel()).getByRole('radio', { name: 'For you' })).toHaveAttribute('aria-checked', 'true');
      expect(within(panel()).getByRole('radio', { name: 'Everything' })).toHaveAttribute('aria-checked', 'true');
    });

    it('puts the draft back to the plain wall with Reset', async () => {
      const { queries } = await wall('/app/civak?section=gotin&sort=oldest');
      await userEvent.click(screen.getByRole('button', { name: 'Oldest' }));
      expect(within(panel()).getByRole('radio', { name: 'Oldest' })).toHaveAttribute('aria-checked', 'true');
      expect(within(panel()).getByRole('radio', { name: 'All writing' })).toHaveAttribute('aria-checked', 'true');

      const reset = within(panel()).getByRole('button', { name: 'Reset' });
      await userEvent.click(reset);
      expect(within(panel()).getByRole('radio', { name: 'For you' })).toHaveAttribute('aria-checked', 'true');
      expect(within(panel()).getByRole('radio', { name: 'Everything' })).toHaveAttribute('aria-checked', 'true');
      expect(reset).toBeDisabled();
      // Still a draft.
      expect(queries).toHaveLength(1);

      await userEvent.click(within(panel()).getByRole('button', { name: 'Show posts' }));
      await waitFor(() => expect(queries).toHaveLength(2));
      expect(queries[1]).toContain('section=all');
      expect(queries[1]).toContain('sort=foryou');
      expect(where()).toBe('');
    });

    it('keeps the range to the two orders that rank', async () => {
      const { queries } = await wall();
      await userEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
      const sortBy = within(panel()).getByRole('radiogroup', { name: 'Sort by' });

      await userEvent.click(within(sortBy).getByRole('radio', { name: 'Oldest' }));
      expect(within(panel()).queryByRole('radiogroup', { name: 'From' })).not.toBeInTheDocument();
      await userEvent.click(within(sortBy).getByRole('radio', { name: 'Most discussed' }));
      await userEvent.click(within(panel()).getByRole('radio', { name: 'Today' }));
      await userEvent.click(within(sortBy).getByRole('radio', { name: 'Oldest' }));
      expect(within(panel()).queryByRole('radiogroup', { name: 'From' })).not.toBeInTheDocument();

      await userEvent.click(within(panel()).getByRole('button', { name: 'Show posts' }));
      await waitFor(() => expect(queries.at(-1)).toContain('sort=oldest'));
      expect(queries.at(-1)).not.toContain('period=');
      expect(where()).toBe('?sort=oldest');
      expect(screen.getByRole('button', { name: 'Oldest' })).toBeInTheDocument();
    });

    it('reads the order back from the address, and passes over what it does not mean', async () => {
      const first = await wall('/app/civak?sort=discussed&period=month');
      expect(first.queries[0]).toContain('sort=discussed');
      expect(first.queries[0]).toContain('period=month');
      cleanup();

      const second = await wall('/app/civak?sort=random&period=decade');
      expect(second.queries[0]).toContain('sort=foryou');
      expect(second.queries[0]).not.toContain('period=');
      expect(screen.getByRole('button', { name: 'Sort and filter' })).toBeInTheDocument();
      cleanup();

      // A range means nothing to the oldest first, so it is not sent.
      const third = await wall('/app/civak?sort=oldest&period=week');
      expect(third.queries[0]).toContain('sort=oldest');
      expect(third.queries[0]).not.toContain('period=');
    });

    it('is worked by the keyboard: arrows choose within a group, Tab goes from group to group and stays inside', async () => {
      const { queries } = await wall();
      const button = screen.getByRole('button', { name: 'Sort and filter' });
      button.focus();
      await userEvent.keyboard('{Enter}');
      expect(within(panel()).getByRole('radio', { name: 'For you' })).toHaveFocus();

      await userEvent.keyboard('{ArrowDown}');
      const newest = within(panel()).getByRole('radio', { name: 'Newest' });
      expect(newest).toHaveFocus();
      expect(newest).toHaveAttribute('aria-checked', 'true');
      await userEvent.keyboard('{End}');
      expect(within(panel()).getByRole('radio', { name: 'Most discussed' })).toHaveFocus();
      await userEvent.keyboard('{ArrowDown}');
      expect(within(panel()).getByRole('radio', { name: 'For you' })).toHaveFocus();
      await userEvent.keyboard('{ArrowUp}');
      expect(within(panel()).getByRole('radio', { name: 'Most discussed' })).toHaveAttribute('aria-checked', 'true');

      // Tab to the range, where left goes back along the row.
      await userEvent.tab();
      expect(within(panel()).getByRole('radio', { name: 'All time' })).toHaveFocus();
      await userEvent.keyboard('{ArrowLeft}');
      expect(within(panel()).getByRole('radio', { name: 'This year' })).toHaveAttribute('aria-checked', 'true');
      // Then to the kinds.
      await userEvent.tab();
      expect(within(panel()).getByRole('radio', { name: 'Everything' })).toHaveFocus();
      await userEvent.keyboard('{ArrowDown}');
      expect(within(panel()).getByRole('radio', { name: 'All writing' })).toHaveAttribute('aria-checked', 'true');

      // Reset, Show posts, and round again to the ✕ at the top.
      await userEvent.tab();
      expect(within(panel()).getByRole('button', { name: 'Reset' })).toHaveFocus();
      await userEvent.tab();
      expect(within(panel()).getByRole('button', { name: 'Show posts' })).toHaveFocus();
      await userEvent.tab();
      expect(within(panel()).getByRole('button', { name: 'Close' })).toHaveFocus();
      await userEvent.tab({ shift: true });
      expect(within(panel()).getByRole('button', { name: 'Show posts' })).toHaveFocus();

      await userEvent.keyboard('{Enter}');
      await waitFor(() => expect(queries.at(-1)).toContain('sort=discussed'));
      expect(queries.at(-1)).toContain('period=year');
      expect(queries.at(-1)).toContain('section=gotin');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sort and filter: Most discussed, This year, Writing' })).toHaveFocus();
    });

    it('goes back to where it was opened from when it closes', async () => {
      await wall('/app/civak?section=dimen');
      const chip = screen.getByRole('button', { name: 'Pictures' });
      await userEvent.click(chip);
      expect(within(panel()).getByRole('radio', { name: 'All pictures' })).toHaveAttribute('aria-checked', 'true');
      await userEvent.keyboard('{Escape}');
      expect(chip).toHaveFocus();
    });

    it('shows a post only once when the next page repeats one', async () => {
      const page = (from: number) => Array.from({ length: 20 }, (_, i) => item(`library:p${from + i}`, { title: `Post ${from + i}` }));
      const queries: string[] = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          if (!url.includes('/feed')) return jsonResponse(200, {});
          queries.push(url.slice(url.indexOf('/feed')));
          // The second page has moved on by one: its first post was the last of the first page.
          if (!url.includes('cursor=')) return jsonResponse(200, { items: page(0), next: 'two' });
          return jsonResponse(200, url.includes('cursor=two') ? { items: page(19), next: 'three' } : { items: [], next: null });
        }),
      );
      renderApp(<Civak />, ['/app/civak?sort=popular']);
      await screen.findByText('Post 0');
      await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
      await screen.findByText('Post 38');
      expect(screen.getAllByText('Post 19')).toHaveLength(1);
      expect(screen.getAllByRole('article')).toHaveLength(39);
      // A later page is a little bigger than the first.
      expect(queries[1]).toContain('limit=10');
      // And the next page starts where the server's last one ended, not at the count shown.
      await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
      await waitFor(() => expect(queries.at(-1)).toContain('cursor=three'));
      // The server said that was the end, so there is nothing more to ask for.
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument());
    });

    it('offers the whole wall again when a filter or a range leaves it empty', async () => {
      const kinds = await wall('/app/civak?section=dimen&kind=mim', []);
      // The chip's ✕ and the empty wall's button say the same thing; the latter is the second.
      const [, fromEmpty] = screen.getAllByRole('button', { name: 'Show everything' });
      await userEvent.click(fromEmpty!);
      await waitFor(() => expect(kinds.queries.at(-1)).toContain('section=all'));
      cleanup();

      const ranged = await wall('/app/civak?sort=popular&period=day', []);
      // Not "find people" — the wall has posts, just none liked today.
      expect(screen.queryByRole('link', { name: 'Find people' })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Show everything' }));
      await waitFor(() => expect(ranged.queries.at(-1)).toContain('sort=foryou'));
      expect(where()).toBe('');
    });
  });

  it('shows an unfamiliar kind rather than an empty badge', async () => {
    // CARD_LABEL is open, so a kind the server ships before the web knows its name still renders.
    feedFetch([item('library:x1', { kind: 'axaftin', title: 'Something new' })]);
    renderApp(<Civak />, ['/app/civak']);

    expect(await screen.findByText('Something new')).toBeInTheDocument();
    expect(screen.getByText('axaftin')).toBeInTheDocument();
  });

  describe('the day over the wall', () => {
    const quests = (progress: number[]) => ({
      date: '2026-11-18',
      monthDone: 1,
      quests: progress.map((p, i) => ({ id: `q${i}`, kind: 'xp', target: 10, progress: p, chest: 'common', claimable: false, claimed: p >= 10 })),
    });
    const notFound = () => jsonResponse(404, { code: 'NOT_FOUND', message: 'not found' });

    /** Serve the wall, the day and today's quests, and who is signed in; a change to who that is is logged and kept. */
    function dayFetch({ view = fourDayView() as unknown, board = quests([10, 4, 0]) as unknown, user = {} as Record<string, unknown>, league = null as unknown } = {}) {
      const patches: Record<string, unknown>[] = [];
      const me: Record<string, unknown> = { id: 'me', username: 'me', knownAdult: true, ...user };
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init?: RequestInit) => {
          if (url.includes('/feed')) return jsonResponse(200, { items: [item('library:s1')] });
          if (url.includes('/me/today')) return view ? jsonResponse(200, view) : notFound();
          if (url.includes('/me/quests')) return board ? jsonResponse(200, board) : notFound();
          if (url.includes('/me/league')) return league ? jsonResponse(200, league) : notFound();
          if (/\/me\/./.test(url)) return notFound();
          if (url.includes('/me') && init?.method === 'PATCH') {
            const body = JSON.parse(String(init.body)) as Record<string, unknown>;
            patches.push(body);
            Object.assign(me, body);
            return jsonResponse(200, { user: me });
          }
          if (url.includes('/me')) return jsonResponse(200, { user: me });
          return jsonResponse(200, {});
        }),
      );
      return { patches };
    }
    const row = (): HTMLElement => screen.getByRole('region', { name: 'Today' });

    // The funnel and the + end the title's line; the day follows the page's line as one slim row, not a card.
    it('puts the funnel and the + on the title’s line, with the day’s row under the page’s line', async () => {
      signIn();
      dayFetch();
      renderApp(<Civak />, ['/app/civak']);
      const plus = await screen.findByRole('button', { name: 'Post something' });
      const head = screen.getByRole('heading', { level: 1, name: 'Community' }).parentElement!;
      expect(within(head).getByRole('button', { name: 'Sort and filter' })).toBeInTheDocument();
      expect(head).toContainElement(plus);
      await screen.findByRole('button', { name: '4-day streak. Today’s lesson is done' });
      expect(row()).toHaveClass('today-row');
      expect(screen.getByText('Stories, poems and pictures from everyone.').compareDocumentPosition(row()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('shows the streak, today’s quests read once, and the one next step as the page’s one accent button', async () => {
      signIn();
      dayFetch();
      renderApp(<Civak />, ['/app/civak']);
      const streak = await screen.findByRole('button', { name: '4-day streak. Today’s lesson is done' });
      const quests = await screen.findByRole('button', { name: 'Daily quests, 1 of 3 done' });
      expect(streak.compareDocumentPosition(quests) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(quests.querySelectorAll('.today-row-ring-fill')).toHaveLength(3);
      expect(quests).toHaveTextContent('1/3');
      // Today's Zêr waits, so the row's one button claims it, and it is the page's only accent.
      const claim = within(row()).getByRole('button', { name: 'Claim' });
      expect(screen.getByRole('button', { name: 'Post something' })).not.toHaveClass('btn-primary');
      await waitFor(() => expect(document.querySelectorAll('.btn-primary')).toHaveLength(1));
      expect(claim).toHaveClass('btn-primary');
      const asked = vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('/me/quests'));
      expect(asked).toHaveLength(1);
    });

    it('offers the lesson before it is done, with the fire unlit', async () => {
      signIn();
      const view = fourDayView({ days: { 6: { learned: true }, 7: { learned: true }, 8: { learned: true } }, streak: { current: 3, lastActiveOn: '2026-11-17', daysLearned: 20 }, daily: { canClaim: false, learnedToday: false } });
      dayFetch({ view });
      renderApp(<Civak />, ['/app/civak']);
      const streak = await screen.findByRole('button', { name: '3-day streak' });
      expect(streak).not.toHaveClass('is-lit');
      expect(within(row()).getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/app/learn/next');
    });

    it('shows someone new only the first lesson’s card, which a ✕ puts away for good', async () => {
      signIn();
      const view = fourDayView({ days: { 1: {}, 2: {}, 6: {}, 7: {}, 8: {}, 9: {} }, streak: { current: 0, longest: 0, lastActiveOn: null, daysLearned: 0 }, daily: { canClaim: false, learnedToday: false } });
      dayFetch({ view, board: quests([0, 0, 0]) });
      const { unmount } = renderApp(<Civak />, ['/app/civak']);
      const card = await screen.findByRole('region', { name: 'Your first Kurdish lesson' });
      expect(within(card).getByRole('link', { name: 'Start lesson' })).toHaveAttribute('href', '/app/learn/next');
      expect(screen.queryByRole('button', { name: /streak/ })).toBeNull();
      await userEvent.click(within(card).getByRole('button', { name: 'Hide' }));
      expect(screen.queryByRole('region', { name: 'Your first Kurdish lesson' })).toBeNull();
      unmount();
      dayFetch({ view, board: quests([0, 0, 0]) });
      renderApp(<Civak />, ['/app/civak']);
      await screen.findByRole('heading', { level: 1, name: 'Community' });
      await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes('/me/quests'))).toBe(true));
      expect(screen.queryByRole('region', { name: 'Your first Kurdish lesson' })).toBeNull();
    });

    it('keeps the fire by the title for someone new who took the row off Home, as the switch promises', async () => {
      signIn();
      const view = fourDayView({ days: { 1: {}, 2: {}, 6: {}, 7: {}, 8: {}, 9: {} }, streak: { current: 0, longest: 0, lastActiveOn: null, daysLearned: 0 }, daily: { canClaim: false, learnedToday: false } });
      dayFetch({ view, board: quests([0, 0, 0]), user: { homeToday: false } });
      renderApp(<Civak />, ['/app/civak']);
      const head = (await screen.findByRole('heading', { level: 1, name: 'Community' })).parentElement!;
      expect(await within(head).findByRole('button', { name: '0-day streak. Today' })).toHaveClass('today-title-fire');
      expect(screen.queryByRole('region', { name: 'Your first Kurdish lesson' })).toBeNull();
    });

    it('shows this week’s learned days rather than a count to anyone not shown one', async () => {
      signIn();
      dayFetch({ view: { ...fourDayView(), dailyStreak: false }, user: { knownAdult: false } });
      renderApp(<Civak />, ['/app/civak']);
      // The week runs from Monday the 16th: three of its days are learned, the 15th was last week's.
      const week = await screen.findByRole('button', { name: '3 days learned this week' });
      expect(week.querySelectorAll('.today-row-dot.is-on')).toHaveLength(3);
      expect(within(row()).queryByText('4')).toBeNull();
      await userEvent.click(week);
      const sheet = screen.getByRole('dialog', { name: 'Today' });
      expect(within(sheet).getAllByText('days learned this week').length).toBeGreaterThan(0);
      expect(within(sheet).queryByText(/day streak/)).toBeNull();
    });

    it('opens one sheet of the day from the streak, and at the quests from the bars, with the week’s league for an adult', async () => {
      signIn();
      const league = { joined: true, mode: 'league', optedOut: false, tier: 'kani', rank: 2, groupSize: 30, weeklyXp: 120, goalXp: 200, safe: false, goalMet: false };
      dayFetch({ league });
      renderApp(<Civak />, ['/app/civak']);
      await userEvent.click(await screen.findByRole('button', { name: '4-day streak. Today’s lesson is done' }));
      const sheet = screen.getByRole('dialog', { name: 'Today' });
      expect(within(sheet).getByRole('region', { name: 'Daily quests' })).toBeInTheDocument();
      expect(await within(sheet).findByText('Place 2 of 30 · 120/200 XP')).toBeInTheDocument();
      expect(within(sheet).getByText('Place 2 of 30 · 120/200 XP').closest('a')).toHaveAttribute('href', '/app/rankings');
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Today' })).toBeNull());

      const into = vi.spyOn(Element.prototype, 'scrollIntoView');
      await userEvent.click(screen.getByRole('button', { name: 'Daily quests, 1 of 3 done' }));
      const quests = within(screen.getByRole('dialog', { name: 'Today' })).getByRole('region', { name: 'Daily quests' });
      expect(into.mock.contexts).toContain(quests);
    });

    it('folds a finished day into a lit fire by the title at the first scroll, and keeps it folded for the day', async () => {
      signIn();
      const done = fourDayView({ daily: { canClaim: false, alreadyClaimedToday: true, learnedToday: true } });
      dayFetch({ view: done, board: quests([10, 10, 10]) });
      renderApp(<Civak />, ['/app/civak']);
      await screen.findByRole('button', { name: '4-day streak. Today’s lesson is done' });
      expect(within(row()).queryByRole('button', { name: 'Claim' })).toBeNull();
      window.dispatchEvent(new Event('scroll'));
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Today' })).toBeNull());
      const head = screen.getByRole('heading', { level: 1, name: 'Community' }).parentElement!;
      const fire = within(head).getByRole('button', { name: '4-day streak. Today’s lesson is done' });
      expect(fire).toHaveClass('today-title-fire', 'is-lit');
      await userEvent.click(fire);
      expect(screen.getByRole('dialog', { name: 'Today' })).toBeInTheDocument();
      cleanup();

      // Back on Home the same day, it is folded from the start.
      renderApp(<Civak />, ['/app/civak']);
      expect(await screen.findByRole('button', { name: '4-day streak. Today’s lesson is done' })).toHaveClass('today-title-fire');
      expect(screen.queryByRole('region', { name: 'Today' })).toBeNull();
    });

    it('hides the row from Home from the sheet, keeping the fire by the title, and shows it again', async () => {
      signIn();
      const { patches } = dayFetch();
      renderApp(<Civak />, ['/app/civak']);
      await userEvent.click(await screen.findByRole('button', { name: '4-day streak. Today’s lesson is done' }));
      await userEvent.click(within(screen.getByRole('dialog', { name: 'Today' })).getByRole('button', { name: 'Hide on Home' }));
      expect(patches).toEqual([{ homeToday: false }]);
      expect(screen.queryByRole('region', { name: 'Today' })).toBeNull();
      expect(within(screen.getByRole('dialog', { name: 'Today' })).getByText('For now only the fire at the top of Home shows your day.')).toBeInTheDocument();
      const head = screen.getByRole('heading', { level: 1, name: 'Community' }).parentElement!;
      expect(within(head).getByRole('button', { name: '4-day streak. Today’s lesson is done' })).toBeInTheDocument();

      await userEvent.click(within(screen.getByRole('dialog', { name: 'Today' })).getByRole('button', { name: 'Show on Home' }));
      expect(patches).toEqual([{ homeToday: false }, { homeToday: true }]);
      expect(await screen.findByRole('region', { name: 'Today' })).toBeInTheDocument();
    });

    it('keeps the row’s place, with a way to try again, when the day cannot be read', async () => {
      signIn();
      dayFetch({ view: null });
      renderApp(<Civak />, ['/app/civak']);
      const retry = await screen.findByRole('button', { name: /Try again/ });
      expect(row()).toContainElement(retry);
      expect(within(row()).getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/app/learn/next');
    });
  });

  describe('coming back to the wall', () => {
    it('rises in the first time it arrives, and is simply there, without waiting, the next time', async () => {
      // The wall answers at once the first time; the second time it is held back until the test lets it go.
      let asked = 0;
      let letGo: () => void = () => undefined;
      const held = new Promise<void>((resolve) => (letGo = resolve));
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          if (!url.includes('/feed')) return jsonResponse(200, {});
          asked += 1;
          if (asked > 1) await held;
          return jsonResponse(200, { items: [item('library:s1', asked > 1 ? { title: 'Çîroka min, ji nû ve' } : {})] });
        }),
      );
      // Inside the app's gate, as the page always is: it is drawn once it is known who is reading.
      const first = renderApp(<AppGate><Civak /></AppGate>, ['/app/civak']);
      await screen.findByText('Çîroka min');
      await waitFor(() => expect(document.querySelector('.feed')).toHaveClass('rise-in'));
      first.unmount();

      renderApp(<AppGate><Civak /></AppGate>, ['/app/civak']);
      // The wall it showed is there while the server has not answered yet, and it does not rise in again.
      expect(await screen.findByText('Çîroka min')).toBeInTheDocument();
      expect(asked).toBe(2);
      expect(document.querySelector('.feed')).not.toHaveClass('rise-in');
      // And what it was asked for behind that takes its place when it comes.
      letGo();
      expect(await screen.findByText('Çîroka min, ji nû ve')).toBeInTheDocument();
    });

    it('keeps what had been read further down, under the first page as it is now', () => {
      const page = (from: number, count: number) => Array.from({ length: count }, (_, i) => item(`library:p${from + i}`) as never);
      const showing = { key: 'k', items: page(0, 40), next: 'after-40', olderKey: 'library:p30' };
      // A post was made since: it leads, and nothing read before is lost or shown twice.
      const now = firstPage(showing, 'k', { items: [item('library:new') as never, ...page(0, 7)] });
      expect(now.items).toHaveLength(41);
      expect(now.items[0]).toMatchObject({ key: 'library:new' });
      // Paging goes on from where the reader had got to, and the caught-up line stays where it was read.
      expect(now.next).toBe('after-40');
      expect(now.olderKey).toBe('library:p30');
      // A post taken down from the first page is gone when nothing new pushed it out.
      const without = firstPage(showing, 'k', { items: page(1, 8) });
      expect(without.items.some((i) => i.key === 'library:p0')).toBe(false);
      expect(without.items).toHaveLength(39);
    });

    it('does not rise in a second time in the same tab, even when it has to be fetched again', async () => {
      feedFetch([item('library:s1')]);
      const first = renderApp(<Civak />, ['/app/civak']);
      await screen.findByText('Çîroka min');
      first.unmount();
      // Another filter is another wall to fetch, but the same list on the same screen.
      renderApp(<Civak />, ['/app/civak?section=dimen']);
      await screen.findByText('Çîroka min');
      expect(document.querySelector('.feed')).not.toHaveClass('rise-in');
    });

    it('loads the next page as the end of the wall comes near, and keeps the button', async () => {
      const page = (from: number) => Array.from({ length: 20 }, (_, i) => item(`library:p${from + i}`, { title: `Post ${from + i}` }));
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          if (!url.includes('/feed')) return jsonResponse(200, {});
          if (!url.includes('cursor=')) return jsonResponse(200, { items: page(0), next: 'two' });
          return jsonResponse(200, url.includes('cursor=two') ? { items: page(20), next: null } : { items: [], next: null });
        }),
      );
      // A browser that can watch for the end: jsdom cannot, so the test stands in for it.
      let seen: (entries: Array<{ isIntersecting: boolean }>) => void = () => undefined;
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
            seen = callback;
          }
          observe(): void {}
          disconnect(): void {}
        },
      );
      renderApp(<Civak />, ['/app/civak']);
      await screen.findByText('Post 0');
      expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument();
      // The wall may set up a fresh watcher as it settles, so the end comes into view for whichever is watching now.
      let told: typeof seen | null = null;
      await waitFor(
        () => {
          if (told !== seen) {
            told = seen;
            seen([{ isIntersecting: true }]);
          }
          expect(screen.getByText('Post 39')).toBeInTheDocument();
        },
        { timeout: 3000 },
      );
      // As jsdom had it, for whatever runs after this.
      vi.stubGlobal('IntersectionObserver', undefined);
    });
  });

  /** For you ranks the last days, then says so once before the older posts that follow, newest first. */
  describe('all caught up', () => {
    const titled = (keys: string[]) => keys.map((k) => item(`library:${k}`, { title: `Post ${k}` }));
    const caughtUp = (): HTMLElement[] => screen.queryAllByRole('heading', { name: 'You’re all caught up' });

    it('draws the line once, right above the first older post', async () => {
      vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('/feed') ? jsonResponse(200, { items: titled(['a', 'b', 'c']), next: null, olderFrom: 2 }) : jsonResponse(200, {}))));
      renderApp(<Civak />, ['/app/civak']);
      await screen.findByText('Post c');
      expect(caughtUp()).toHaveLength(1);
      expect(screen.getByText('You’ve seen the latest posts. Older ones follow below.')).toBeInTheDocument();
      // The line sits between the last recent post and the first older one.
      const line = caughtUp()[0]!.closest('.feed-caught-up')!;
      expect(line.previousElementSibling?.textContent).toContain('Post b');
      expect(line.nextElementSibling?.textContent).toContain('Post c');
    });

    it('draws it on the page where the last days end, and not again on later pages', async () => {
      const queries: string[] = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          if (!url.includes('/feed')) return jsonResponse(200, {});
          queries.push(url.slice(url.indexOf('/feed')));
          if (!url.includes('cursor=')) return jsonResponse(200, { items: titled(['a', 'b']), next: 'two', olderFrom: null });
          if (url.includes('cursor=two')) return jsonResponse(200, { items: titled(['c', 'd']), next: 'three', olderFrom: 1 });
          return jsonResponse(200, { items: titled(['e']), next: null, olderFrom: 0 });
        }),
      );
      renderApp(<Civak />, ['/app/civak']);
      await screen.findByText('Post b');
      expect(queries[0]).toContain('sort=foryou');
      expect(caughtUp()).toHaveLength(0);

      await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
      await screen.findByText('Post d');
      expect(caughtUp()).toHaveLength(1);
      expect(caughtUp()[0]!.closest('.feed-caught-up')!.nextElementSibling?.textContent).toContain('Post d');

      await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
      await screen.findByText('Post e');
      expect(caughtUp()).toHaveLength(1);
    });

    const due = fourDayView({ streak: { current: 3, lastActiveOn: '2026-11-17', daysLearned: 20 }, days: { 9: {} }, daily: { canClaim: false, learnedToday: false } });
    /** Serve a wall whose newest posts end before Post c, the given day, and an adult signed in. */
    const serveDay = (view: unknown) =>
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          if (url.includes('/feed')) return jsonResponse(200, { items: titled(['a', 'b', 'c']), next: null, olderFrom: 2 });
          if (url.includes('/me/today')) return jsonResponse(200, view);
          if (/\/me\/./.test(url)) return jsonResponse(404, { code: 'NOT_FOUND', message: 'not found' });
          if (url.includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'me', knownAdult: true } });
          return jsonResponse(200, {});
        }),
      );

    it('offers today’s lesson to an adult who has not had it yet', async () => {
      signIn();
      serveDay(due);
      renderApp(<Civak />, ['/app/civak']);
      expect(await screen.findByText('Older posts follow below. Today’s lesson is still waiting.')).toBeInTheDocument();
      const line = caughtUp()[0]!.closest('.feed-caught-up')!;
      expect(within(line as HTMLElement).getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/app/learn/next');
    });

    it('offers nothing more once today’s lesson is done', async () => {
      signIn();
      serveDay(fourDayView());
      renderApp(<Civak />, ['/app/civak']);
      await screen.findByText('Post c');
      await screen.findByRole('button', { name: '4-day streak. Today’s lesson is done' });
      expect(screen.getByText('You’ve seen the latest posts. Older ones follow below.')).toBeInTheDocument();
      expect(within(caughtUp()[0]!.closest('.feed-caught-up') as HTMLElement).queryByRole('link')).toBeNull();
    });

    it('tells anyone not known to be an adult it is a good place to stop, with the older posts behind a press', async () => {
      signIn();
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          if (url.includes('/feed')) return jsonResponse(200, { items: titled(['a', 'b', 'c']), next: 'more', olderFrom: 2 });
          if (url.includes('/me/today')) return jsonResponse(200, { ...fourDayView(), dailyStreak: false });
          if (/\/me\/./.test(url)) return jsonResponse(404, { code: 'NOT_FOUND', message: 'not found' });
          if (url.includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'me', knownAdult: false } });
          return jsonResponse(200, {});
        }),
      );
      renderApp(<Civak />, ['/app/civak']);
      expect(await screen.findByText('That’s everything new. Time for a break.')).toBeInTheDocument();
      expect(screen.getByText('Post b')).toBeInTheDocument();
      expect(screen.queryByText('Post c')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();

      await userEvent.click(screen.getByRole('button', { name: 'Show older posts' }));
      expect(await screen.findByText('Post c')).toBeInTheDocument();
      expect(screen.queryByText('That’s everything new. Time for a break.')).toBeNull();
      expect(screen.getByText('You’ve seen the latest posts. Older ones follow below.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument();
    });

    it('opens newest first for anyone not known to be an adult, with For you theirs to choose', async () => {
      signIn();
      const queries: string[] = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          if (url.includes('/feed')) {
            queries.push(url);
            return jsonResponse(200, { items: titled(['a', 'b', 'c']), next: null, olderFrom: 2 });
          }
          if (url.includes('/me/today')) return jsonResponse(200, { ...fourDayView(), dailyStreak: false });
          if (/\/me\/./.test(url)) return jsonResponse(404, { code: 'NOT_FOUND', message: 'not found' });
          if (url.includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'me', knownAdult: false } });
          return jsonResponse(200, {});
        }),
      );
      renderApp(<Civak />, ['/app/civak']);
      // the newest posts end before Post c, so the wall stops there for a rest
      expect(await screen.findByText('That’s everything new. Time for a break.')).toBeInTheDocument();
      expect(queries.at(-1)).toContain('sort=newest');
      expect(screen.getByRole('button', { name: 'Sort and filter' })).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Sort and filter' }));
      await userEvent.click(within(screen.getByRole('dialog', { name: 'Sort and filter' })).getByRole('radio', { name: /^For you/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Show posts' }));
      await waitFor(() => expect(queries.at(-1)).toContain('sort=foryou'));
      await userEvent.click(await screen.findByRole('button', { name: 'Back to Newest' }));
      await waitFor(() => expect(queries.at(-1)).toContain('sort=newest'));
      expect(screen.queryByRole('button', { name: 'Back to Newest' })).toBeNull();
    });

    it('draws no line on a wall in another order, or one with only older posts', async () => {
      vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('/feed') ? jsonResponse(200, { items: titled(['a', 'b']), next: null }) : jsonResponse(200, {}))));
      renderApp(<Civak />, ['/app/civak?sort=newest']);
      await screen.findByText('Post b');
      expect(caughtUp()).toHaveLength(0);
      cleanup();

      // A quiet week: nothing recent to rank, so the older posts simply are the wall.
      vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('/feed') ? jsonResponse(200, { items: titled(['a', 'b']), next: null, olderFrom: 0 }) : jsonResponse(200, {}))));
      renderApp(<Civak />, ['/app/civak']);
      await screen.findByText('Post b');
      expect(caughtUp()).toHaveLength(0);
    });
  });
});
