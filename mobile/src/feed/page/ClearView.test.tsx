// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('expo-audio', () => import('../../recording/testing/fakeMic'));
vi.mock('expo-file-system/legacy', () => import('../../recording/testing/fakeMic'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../../reports/testing/netinfo'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../../play/testing/navigation'));
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { onHaptic, resetHaptics } from '../../feedback/haptics';
import { fakeClient, testAuth } from '../../reports/testing/auth';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { drag, pinch, screenSize, touch } from '../../testing/finger';
import { chooseWay, waysOpen } from '../../testing/postSheet';
import { choosePetal, openMore, withWheel } from '../../testing/wheel';
import { resetWheel } from '../../theme/Wheel';
import { written } from '../testing/home';
import { ClearHost } from './ClearView';
import { PostPage, type PagePost } from './PostPage';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  testAuth.client = fakeClient();
  // The browser says a screen reader is always on.
  vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  resetWheel();
  resetHaptics();
  vi.restoreAllMocks();
});

const page = (over: Partial<PagePost> = {}): PagePost => {
  const item = written('p1', over);
  return { ...item, words: { text: item.excerpt ?? null, goesOn: false }, ...over };
};
const picture = (n: number) => ({ url: `https://cdn.test/${n}.webp`, alt: null, width: 1080, height: 1350 });
const pictured = page({ images: [picture(1), picture(2)], imageUrl: picture(1).url });

const open = (item: PagePost): void => {
  renderWithProviders(
    withWheel(
      <>
        <PostPage item={item} width={390} height={800} room={{ top: 100, bottom: 90 }} onComments={() => undefined} />
        <ClearHost />
      </>,
    ),
  );
};
const body = (): HTMLElement => screen.getByTestId('page-body');
const clear = (): HTMLElement | null => screen.queryByTestId('clear-view');
const ground = (): HTMLElement => clear()!.firstElementChild as HTMLElement;
const tap = (target: Element): void => {
  touch(target, 'touchstart', [[195, 400]]);
  touch(target, 'touchend', [], [[195, 400]]);
};
let plain = (): void => undefined;
beforeEach(() => {
  plain = screenSize();
});
afterEach(() => plain());

describe('a post with nothing over it', () => {
  it('opens as two fingers go apart on it, with one buzz, and a tap brings everything back', async () => {
    const felt: string[] = [];
    onHaptic((name) => void felt.push(name));
    open(pictured);
    expect(clear()).toBeNull();
    await pinch(body(), 100, 260);
    const view = clear()!;
    expect(view.style.pointerEvents).not.toBe('none');
    expect(within(view).getByTestId('page-pictures')).toBeTruthy();
    for (const id of ['page-rail', 'post-author', 'page-pictures-dots']) expect(within(view).queryByTestId(id)).toBeNull();
    expect(felt).toEqual(['tap']);
    tap(ground());
    await waitFor(() => expect(clear()).toBeNull());
    expect(screen.getByTestId('page-rail')).toBeTruthy();
  });

  it('goes away again when the fingers let go early', async () => {
    open(pictured);
    await pinch(body(), 100, 112);
    await waitFor(() => expect(clear()).toBeNull());
  });

  it('closes by two fingers coming together, and by a swipe up or down', async () => {
    open(pictured);
    await pinch(body(), 100, 260);
    await pinch(ground(), 200, 60);
    await waitFor(() => expect(clear()).toBeNull());
    await pinch(body(), 100, 260);
    await drag(ground(), [0, -120]);
    await waitFor(() => expect(clear()).toBeNull());
  });

  it('stays while two fingers look at it closer', async () => {
    open(pictured);
    await pinch(body(), 100, 260);
    await pinch(ground(), 100, 250);
    expect(clear()).toBeTruthy();
  });

  it('is behind the round menu’s More too, and shows a written post alone on its paper', async () => {
    open(page());
    await openMore();
    choosePetal('more');
    chooseWay('Clear view');
    await waitFor(() => expect(clear()).toBeTruthy());
    expect(within(clear()!).getByText('Words p1')).toBeTruthy();
    expect(within(clear()!).queryByRole('button')).toBeNull();
  });

  it('is not offered for a voice alone, which has nothing to look at, nor to a screen reader', async () => {
    const voice = { url: 'https://cdn.test/a.m4a', ms: 9000, bars: '0123456789'.repeat(4) };
    open(page({ excerpt: null, voice }));
    await openMore();
    choosePetal('more');
    expect(waysOpen()).not.toContain('Clear view');
    cleanup();
    resetWheel();
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    open(pictured);
    await openMore();
    choosePetal('more');
    expect(waysOpen()).not.toContain('Clear view');
  });
});
