/** Home opened for a test on a phone of 390 by 800, its pages turned as a thumb turns them. */
import { act, fireEvent, screen } from '@testing-library/react';
import { vi } from 'vitest';
import type { LearnPage } from '@kurda/shared';
import { UnreadProvider } from '../../messages/unread';
import { fakeClient, ok, testAuth } from '../../reports/testing/auth';
import { renderWithProviders } from '../../reports/testing/harness';
import { withWheel } from '../../testing/wheel';
import { CivakScreen } from '../CivakScreen';
import { BUILT_AFTER_TURN } from '../page/afterTurn';
import type { HomePageItem } from '../page/useHomePages';
import type { FeedItem } from '../types';
import { written } from './written';

export { written };

export const SIZE = { width: 390, height: 800 };
/** Where Home's first pages are read: everybody's, and friends'. */
export const FIRST = '/home?scope=all&section=all&days=1';
/** The question for the pages after `cursor`, on the side Home opens on. */
export const nextAfter = (cursor: string): string => `/home?scope=all&section=all&cursor=${cursor}&days=1`;
export const FOLLOWING = '/home?scope=following&section=all';
export const COMMUNITY = '/home?scope=community&section=all';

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
  'GET /me/followers/new': ok({ people: [], total: 0 }),
  'GET /me/notifications/unread-count': ok({ count: 0 }),
  'GET /me/social': ok({ unread: { gifts: 0 } }),
  'GET /me/gifts/unseen': ok({ unseen: 0 }),
  'POST /home/seen': ok(null),
};

type Routes = Parameters<typeof fakeClient>[0];

/** react-native-web reports layout only through a ResizeObserver, which the test page lacks, so the handler is called as a phone would. */
export function layOut(testID: string, size = SIZE): void {
  const handler = (screen.getByTestId(testID) as unknown as { __reactLayoutHandler?: (e: unknown) => void }).__reactLayoutHandler;
  act(() => handler?.({ nativeEvent: { layout: { x: 0, y: 0, ...size } } }));
}

/** `top` is how high today's own part is: by default it leaves no room for a post under it. `wait` is how long the pages further on wait to be built, in ms. */
export function openHome(pages: HomePageItem[] | null, routes: Routes = {}, { next = null as string | null, props = {} as React.ComponentProps<typeof CivakScreen>, top = 700, wait = 0 } = {}) {
  Object.assign(BUILT_AFTER_TURN, { updateCellsBatchingPeriod: wait });
  const client = fakeClient({ ...(pages ? { [`GET ${FIRST}`]: ok({ pages, next }) } : {}), ...FRAME, ...routes });
  testAuth.client = client;
  renderWithProviders(
    withWheel(
      <UnreadProvider>
        <CivakScreen {...props} />
      </UnreadProvider>,
    ),
  );
  layOut('home');
  layOut('civak-list');
  // Home may open on a post, with today not drawn yet.
  if (screen.queryByTestId('today-page-top')) todayIs(top);
  return client;
}

/** Today's own part is this high now. */
export const todayIs = (height: number): void => layOut('today-page-top', { ...SIZE, height });

/** Scrolls the list to `top` and tells of it. The stand-in list passes over a scroll within 16 ms of the last, which no thumb is quick enough for. */
function scrollTo(list: HTMLElement, top: number): void {
  const since = Date.now();
  while (Date.now() - since < 17) if (vi.isFakeTimers()) vi.advanceTimersByTime(17);
  list.scrollTop = top;
  fireEvent.scroll(list);
}

/** Turns to page `to`, today being page 0. */
export function turnTo(to: number): void {
  const list = screen.getByTestId('civak-list');
  Object.defineProperty(list, 'scrollHeight', { configurable: true, value: SIZE.height * 40 });
  for (const side of ['clientHeight', 'offsetHeight']) Object.defineProperty(list, side, { configurable: true, value: SIZE.height });
  // A thumb passes what lies between, whichever way it goes.
  scrollTo(list, (list.scrollTop + to * SIZE.height) / 2);
  scrollTo(list, to * SIZE.height);
}
