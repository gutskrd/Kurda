// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { act, cleanup, waitFor } from '@testing-library/react';

vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('expo-audio', () => import('../../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../../recording/testing/fakeMic'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../../reports/testing/netinfo'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../../play/testing/navigation'));

import { forgetOpening, readOpening } from '../../api/opening';
import { APP_VERSION } from '../../feedback/appInfo';
import { fail, fakeClient, ok, testAuth } from '../../reports/testing/auth';
import { renderWithProviders } from '../../reports/testing/harness';
import { hideBlocked, unhideBlocked } from '../../social/blocks';
import { FIRST, nextAfter, post } from '../testing/home';
import { useHomePages, type HomePageItem, type HomePagesState } from './useHomePages';

afterEach(() => {
  cleanup();
  forgetOpening();
  localStorage.clear();
});

describe('the pages after those in front', () => {
  it('are asked for once, also by a page that comes to stand before they are drawn', async () => {
    const client = fakeClient({
      [`GET ${FIRST}`]: ok({ pages: [post('a'), post('b')], next: 'n1' }),
      [`GET ${nextAfter('n1')}`]: ok({ pages: [post('c')], next: null }),
      'POST /home/seen': ok(null),
    });
    testAuth.client = client;
    let home: HomePagesState | undefined;
    const Reader = (): null => {
      home = useHomePages({ scope: 'all', section: 'all' }, false);
      return null;
    };
    renderWithProviders(<Reader />);
    await waitFor(() => expect(home!.pages).toHaveLength(2));
    // Nothing is drawn before this act ends, though the answer comes inside it.
    await act(async () => {
      const { standing } = home!;
      for (let i = 0; i < 40; i++) {
        standing(1);
        await Promise.resolve();
      }
    });
    expect(home!.pages).toHaveLength(3);
    expect(client.calls.filter((c) => c.path === nextAfter('n1'))).toHaveLength(1);
  });
});

describe('the pages', () => {
  it('are the same list however often Home is drawn, until something in them changes', async () => {
    testAuth.client = fakeClient({ [`GET ${FIRST}`]: ok({ pages: [post('a'), post('b')], next: null }), 'POST /home/seen': ok(null) });
    let home: HomePagesState | undefined;
    let draw: () => void = () => undefined;
    const Reader = (): null => {
      const [, set] = useState(0);
      draw = () => set((n) => n + 1);
      home = useHomePages({ scope: 'all', section: 'all' }, false);
      return null;
    };
    renderWithProviders(<Reader />);
    await waitFor(() => expect(home!.pages).toHaveLength(2));
    const before = home!.pages;
    act(draw);
    expect(home!.pages).toBe(before);
    const writer = (before![0] as Extract<HomePageItem, { type: 'post' }>).post.author.id;
    act(() => hideBlocked(writer));
    expect(home!.pages).not.toBe(before);
    unhideBlocked(writer);
  });
});

describe('opening the app', () => {
  const DAY = 24 * 3_600_000;
  /** The posts that stood next when the app was last left, `ago` milliseconds back. */
  const left = async (pages: HomePageItem[], ago = 0): Promise<void> => {
    const seen = { at: Date.now() - ago, parts: { posts: pages } };
    localStorage.setItem('hevalo_opening_v1', JSON.stringify({ userId: testAuth.user!.id, app: APP_VERSION, seen }));
    expect(await readOpening(testAuth.user!.id)).toBe(true);
  };
  /** Home asking `client`, and every set of pages it drew. */
  const open = (routes: Parameters<typeof fakeClient>[0]) => {
    const client = fakeClient({ 'POST /home/seen': ok(null), ...routes });
    testAuth.client = client;
    const drawn: (string[] | null)[] = [];
    const now: { home?: HomePagesState } = {};
    const Reader = (): null => {
      now.home = useHomePages({ scope: 'all', section: 'all' }, false);
      drawn.push(now.home.pages?.map((page) => page.key) ?? null);
      return null;
    };
    renderWithProviders(<Reader />);
    return { client, drawn, home: () => now.home!, keys: () => now.home!.pages?.map((page) => page.key) };
  };
  const keyOf = (id: string): string => post(id).key;

  it('stands on the posts not seen last time, and takes the new ones in behind the one being looked at', async () => {
    await left([post('old1'), post('old2'), post('old3')]);
    let answer: (res: unknown) => void = () => undefined;
    const { home, keys, drawn, client } = open({
      [`GET ${FIRST}`]: () => new Promise((done) => (answer = done)) as never,
      'GET /posts/library/old1/engagement': ok({ engagement: { comments: 7 } }),
    });
    expect(drawn[0]).toEqual(['old1', 'old2', 'old3'].map(keyOf));
    expect(home().more).toBe('loading');
    act(() => home().standing(0));
    await act(async () => answer(ok({ pages: [post('new1'), post('old2'), post('new2')], next: 'n1' })));
    await waitFor(() => expect(keys()).toEqual(['old1', 'new1', 'old2', 'new2'].map(keyOf)));
    expect(home().more).toBe('more');
    // Its reactions are asked for alone, since the answer did not bring them.
    await waitFor(() => expect(home().pages![0]).toMatchObject({ post: { engagement: { comments: 7 } } }));
    expect(client.calls.filter((c) => c.path === FIRST)).toHaveLength(1);
  });

  it('takes the server’s order where no post is being looked at yet, and its word for one that is', async () => {
    await left([post('old1'), post('old2')]);
    const first = open({ [`GET ${FIRST}`]: ok({ pages: [post('new1')], next: null }) });
    await waitFor(() => expect(first.keys()).toEqual([keyOf('new1')]));
    cleanup();

    const { home, keys } = open({ [`GET ${FIRST}`]: ok({ pages: [post('new1'), post('old1', { title: 'Written anew' })], next: null }) });
    act(() => home().standing(0));
    await waitFor(() => expect(keys()).toEqual(['old1', 'new1'].map(keyOf)));
    expect(home().pages![0]).toMatchObject({ post: { title: 'Written anew' } });
  });

  it('takes away a post that has been deleted since', async () => {
    await left([post('old1')]);
    const { home, keys } = open({
      [`GET ${FIRST}`]: ok({ pages: [post('new1')], next: null }),
      'GET /posts/library/old1/engagement': fail({ status: 404 }),
    });
    act(() => home().standing(0));
    await waitFor(() => expect(keys()).toEqual([keyOf('new1')]));
  });

  it('waits for the day’s first pages, and shows the last ones where nobody answers', async () => {
    await left([post('old1')], DAY);
    let up = false;
    const { home, keys, drawn } = open({ [`GET ${FIRST}`]: () => (up ? ok({ pages: [post('new1')], next: null }) : fail({ kind: 'network', status: 0 })) as never });
    expect(drawn[0]).toBeNull();
    await waitFor(() => expect(keys()).toEqual([keyOf('old1')]));
    expect(home().more).toBe('failed');
    // Past their end, where the way on stands, what was read is still in front of what comes.
    up = true;
    act(() => home().standing(0));
    act(() => home().standing(1));
    act(() => home().loadMore(true));
    await waitFor(() => expect(keys()).toEqual(['old1', 'new1'].map(keyOf)));
    expect(home().more).toBe('end');
  });

  it('says so where the last posts are too old to show', async () => {
    await left([post('old1')], 3 * DAY);
    const { home } = open({ [`GET ${FIRST}`]: fail({ kind: 'network', status: 0 }) });
    await waitFor(() => expect(home().error).not.toBeNull());
    expect(home().pages).toBeNull();
  });
});
