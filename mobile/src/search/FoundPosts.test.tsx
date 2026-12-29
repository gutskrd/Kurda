// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../theme/Pressable', () => import('../testing/reach'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { HELPLINE_URL, type HomePages } from '@kurda/shared';
import { Linking } from 'react-native';
import { accountChanged } from '../auth/accountReset';
import { useOpenGrid, type OpenGrid } from '../feed/community/open';
import { layOut, post } from '../feed/testing/home';
import type { FeedItem } from '../feed/types';
import { en } from '../i18n/catalogues/en';
import { navigation } from '../play/testing/navigation';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { forgetReach } from '../testing/reach';
import { SearchScreen } from './SearchScreen';

patchReactNativeWeb({ reduceMotion: true });
const signedIn = testAuth.user;
beforeEach(() => {
  navigation.navigate.mockReset();
  navigation.dispatch.mockReset();
});
afterEach(() => {
  cleanup();
  forgetReach();
  act(() => accountChanged());
  testAuth.user = signedIn;
  localStorage.clear();
  vi.restoreAllMocks();
});

type Page = HomePages<FeedItem>['pages'][number];
const FOUND = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((id) => post(id));
const answers = (term: string, pages: Page[], next: string | null = null) => ({
  'GET /friends/suggestions': ok({ suggestions: [] }),
  [`GET /users/search?q=${encodeURIComponent(term)}`]: ok({ results: [] }),
  [`GET /dictionary/search?q=${encodeURIComponent(term)}`]: ok({ results: [] }),
  [`GET /home/search?${new URLSearchParams({ words: term }).toString()}`]: ok({ pages, next }),
});
let grid: OpenGrid | null = null;
function Watch(): null {
  grid = useOpenGrid('found');
  return null;
}
function search(term: string, routes: Parameters<typeof fakeClient>[0]) {
  const client = fakeClient(routes);
  testAuth.client = client;
  renderWithProviders(
    <>
      <SearchScreen onExit={() => {}} />
      <Watch />
    </>,
  );
  fireEvent.change(screen.getByLabelText('Search'), { target: { value: term } });
  return client;
}
const shown = () => screen.queryAllByTestId(/^community-card-/).map((el) => el.getAttribute('data-testid')!.slice('community-card-'.length));
const asked = (client: ReturnType<typeof fakeClient>) => client.calls.map((c) => c.path).filter((path) => path.startsWith('/home/search'));

describe('Posts in Search', () => {
  it('shows a few of the posts found among everything else, and all of them on their own page without asking again', async () => {
    const client = search('newroz', answers('newroz', FOUND));
    await screen.findByTestId('community-card-p1');
    expect(shown()).toEqual(['p1', 'p2', 'p3', 'p4']);
    fireEvent.click(screen.getByRole('button', { name: 'See all, Posts' }));
    layOut('found-posts');
    await waitFor(() => expect(shown()).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6']));
    expect(within(screen.getByTestId('found-list')).getByTestId('page-end')).toBeTruthy();
    expect(asked(client)).toEqual(['/home/search?words=newroz']);
  });

  it('opens one on a page that goes on through all that were found, and remembers the search', async () => {
    search('newroz', answers('newroz', FOUND));
    fireEvent.click(await screen.findByTestId('community-card-p2'));
    expect(navigation.navigate).toHaveBeenCalledWith('CommunityPost', { postKey: 'library:p2', grid: 'found' });
    expect(grid?.posts.map((one) => one.id)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
    expect(localStorage.getItem('hevalo_search_recents_v1')).toContain('newroz');
  });

  it('goes on further down with the same words', async () => {
    const client = search('newroz', {
      ...answers('newroz', FOUND, 'more'),
      'GET /home/search?words=newroz&cursor=more': ok({ pages: [post('p7')], next: null }),
    });
    await screen.findByTestId('community-card-p1');
    await act(async () => grid?.loadMore());
    expect(grid?.posts.map((one) => one.id)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
    expect(asked(client)).toEqual(['/home/search?words=newroz', '/home/search?words=newroz&cursor=more']);
  });

  it('offers to write one where nothing was found, and says when it could not look', async () => {
    search('zinar', answers('zinar', [{ type: 'rest', key: 'rest:seen', why: 'seen' }]));
    expect(await screen.findByText('Nothing found for “zinar”')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'See all, Posts' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Posts' }));
    await screen.findByTestId('found-posts');
    layOut('found-posts');
    expect(await screen.findByText('Nothing found for “zinar”')).toBeTruthy();
    expect(screen.getByRole('button', { name: en['post.open'] })).toBeTruthy();
    cleanup();
    search('zinar', { ...answers('zinar', []), 'GET /home/search?words=zinar': fail({ kind: 'server', status: 503 }) });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByText('Nothing found for “zinar”')).toBeNull();
  });

  it('leads to a tag that is named', async () => {
    search('Newroz', answers('Newroz', []));
    fireEvent.click(await screen.findByRole('button', { name: en['postTag.newroz'] }));
    expect(navigation.dispatch).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Nothing found for “Newroz”')).toBeNull();
  });

  it('shows where help is to somebody who may want to hurt themselves, and neither sends nor keeps what they typed', async () => {
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const client = search('kill myself', answers('kill myself', FOUND));
    expect(await screen.findByText(en['report.help.title'])).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en['report.help.find'] }));
    expect(open).toHaveBeenCalledWith(HELPLINE_URL);
    fireEvent.submit(screen.getByLabelText('Search'));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 320));
    });
    expect(client.calls.some((c) => c.path.includes('search'))).toBe(false);
    expect(shown()).toEqual([]);
    expect(screen.queryByText('Nothing found for “kill myself”')).toBeNull();
    expect(localStorage.getItem('hevalo_search_recents_v1')).toBeNull();
  });

  it('has no posts where the country keeps the wall from their age', async () => {
    testAuth.user = {
      ...signedIn,
      here: {
        country: 'TR',
        subdivision: null,
        signupAge: 13,
        childProfileUntil: 13,
        social: { country: 'TR', subdivision: null, opensAt: 15, closes: ['chat', 'letters', 'posts', 'games', 'friends'], parentOpens: false, feedEnds: false },
      },
    };
    const client = search('newroz', answers('newroz', FOUND));
    await waitFor(() => expect(client.calls.some((c) => c.path.startsWith('/dictionary/search'))).toBe(true));
    expect(screen.queryByRole('button', { name: 'Posts' })).toBeNull();
    expect(asked(client)).toEqual([]);
  });
});
