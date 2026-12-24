/** Home opened for a test on a phone of 390 by 800, its pages turned as a thumb turns them. */
import { act, fireEvent, screen } from '@testing-library/react';
import type { LearnPage } from '@kurda/shared';
import { UnreadProvider } from '../../messages/unread';
import { fakeClient, ok, testAuth } from '../../reports/testing/auth';
import { renderWithProviders } from '../../reports/testing/harness';
import { CivakScreen } from '../CivakScreen';
import type { HomePageItem } from '../page/useHomePages';
import type { FeedItem } from '../types';

export const SIZE = { width: 390, height: 800 };
/** Where Home's first pages are read: everybody's, and friends'. */
export const FIRST = '/home?scope=all&section=all';
export const FRIENDS = '/home?scope=friends&section=all';

/** A written post by somebody else, named by its id. */
export const written = (id: string, over: Partial<FeedItem> = {}): FeedItem => ({
  key: `library:${id}`,
  targetType: 'library',
  id,
  kind: 'poem',
  title: null,
  excerpt: `Words ${id}`,
  imageUrl: null,
  images: [],
  href: `/library/${id}`,
  viewCount: 0,
  at: '2026-10-19T10:00:00Z',
  author: { id: 'u1', username: 'rojda', displayName: null, avatarUrl: null },
  commentCount: 0,
  engagement: { liked: false, likes: 0, reposted: false, reposts: 0, bookmarked: false, bookmarks: 0 },
  ...over,
});

export const post = (id: string, over: Partial<FeedItem> = {}, goesOn = false): HomePageItem => {
  const item = written(id, over);
  return { type: 'post', key: item.key, post: { ...item, words: { text: item.excerpt ?? null, goesOn } } };
};
export const rest = (why: 'seen' | 'pause'): HomePageItem => ({ type: 'rest', key: `rest:${why}`, why });
export const learn = (page: LearnPage): HomePageItem => ({ type: 'learn', key: `learn:${page.slug}`, learn: page });

/** What a screen's frame asks for whatever Home shows. */
const FRAME = {
  'GET /chat/conversations': ok({ conversations: [] }),
  'GET /me/groups/unread': ok({ unread: [] }),
  'GET /friends/requests': ok({ requests: [] }),
  'GET /me/notifications/unread-count': ok({ count: 0 }),
  'GET /me/social': ok({ unread: { gifts: 0 } }),
  'GET /me/gifts/unseen': ok({ unseen: 0 }),
  'POST /home/seen': ok(null),
};

type Routes = Parameters<typeof fakeClient>[0];

/** react-native-web reports layout only through a ResizeObserver, which the test page lacks, so the handler is called as a phone would. */
function layOut(testID: string): void {
  const handler = (screen.getByTestId(testID) as unknown as { __reactLayoutHandler?: (e: unknown) => void }).__reactLayoutHandler;
  act(() => handler?.({ nativeEvent: { layout: { x: 0, y: 0, ...SIZE } } }));
}

export function openHome(pages: HomePageItem[] | null, routes: Routes = {}, { next = null as string | null, props = {} as React.ComponentProps<typeof CivakScreen> } = {}) {
  const client = fakeClient({ ...(pages ? { [`GET ${FIRST}`]: ok({ pages, next }) } : {}), ...FRAME, ...routes });
  testAuth.client = client;
  renderWithProviders(
    <UnreadProvider>
      <CivakScreen {...props} />
    </UnreadProvider>,
  );
  layOut('home');
  layOut('civak-list');
  return client;
}

/** Turns to page `to`, today being page 0. */
export function turnTo(to: number): void {
  const list = screen.getByTestId('civak-list');
  Object.defineProperty(list, 'scrollHeight', { configurable: true, value: SIZE.height * 40 });
  for (const side of ['clientHeight', 'offsetHeight']) Object.defineProperty(list, side, { configurable: true, value: SIZE.height });
  // A thumb passes everything on the way.
  list.scrollTop = (to - 0.5) * SIZE.height;
  fireEvent.scroll(list);
  list.scrollTop = to * SIZE.height;
  fireEvent.scroll(list);
}
