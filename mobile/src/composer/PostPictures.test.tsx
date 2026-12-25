// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { DEFAULT_PAPER, type FeedImage, type PaperSticker } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { NO_ENGAGEMENT, feedImages, type FeedItem } from '../feed/types';
import { FeedCard } from '../feed/FeedCard';
import { PostPictures, singleRatio } from './PostPictures';
import { PostHeader, SourceCredit, postImages } from './PostExtras';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { watchDialogs } from '../testing/dialogs';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

/** What a screen reader calls each picture: a button on a slideshow, an image where it opens nothing. */
const named = () =>
  [...screen.queryAllByRole('img'), ...screen.queryAllByRole('button')].map((e) => e.getAttribute('aria-label')).filter((l): l is string => !!l && /Picture|Çiya/.test(l));

const img = (n: number, alt: string | null = null): FeedImage => ({ url: `https://cdn.test/${n}.webp`, alt, width: 800, height: 600 });
const heart: PaperSticker = { kind: 'heart', x: 500, y: 375, size: 200, turn: 8 };
const many = (count: number) => Array.from({ length: count }, (_, i) => img(i + 1));

/** A phone 390pt wide: the pictures sit inside its 16pt margins, 358pt across. */
function onAPhone(): () => void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 390 });
  window.dispatchEvent(new Event('resize'));
  return () => Reflect.deleteProperty(document.documentElement, 'clientWidth');
}

/** Swipes a slideshow on to the picture at `index`, as a finger would scroll its pages. */
function swipeTo(anyPicture: HTMLElement, index: number, width = 358): void {
  const strip = anyPicture.closest('[class*="overflowX"]') as HTMLElement;
  Object.defineProperty(strip, 'scrollLeft', { configurable: true, value: index * width });
  fireEvent.scroll(strip);
}

describe('PostPictures', () => {
  it('keeps one picture’s own shape within limits, named by its description', () => {
    expect(singleRatio({ width: 1000, height: 500 })).toBe(1.91);
    expect(singleRatio({ width: 300, height: 1000 })).toBe(0.8);
    expect(singleRatio({ width: 800, height: 600 })).toBeCloseTo(4 / 3);
    expect(singleRatio({ width: null, height: null })).toBeCloseTo(4 / 3);
    renderWithProviders(<PostPictures images={[img(1, 'Çiyayên Zagrosê')]} />);
    expect(named()).toEqual(['Çiyayên Zagrosê']);
    expect(screen.queryByText('1/1')).toBeNull();
  });

  it('shows several as a slideshow, every one in the order posted, each saying which it is', () => {
    const done = onAPhone();
    renderWithProviders(<PostPictures images={[img(1, 'Çiyayên Zagrosê'), ...many(11).map((m, i) => img(i + 2))]} wall onPress={() => undefined} />);
    expect(named().slice(0, 3)).toEqual(['Picture 1 of 12: Çiyayên Zagrosê', 'Picture 2 of 12']);
    expect(screen.getByText('1/12')).toBeTruthy();
    done();
  });

  it('counts where you are, and ticks as each new picture comes in', async () => {
    const done = onAPhone();
    resetHaptics();
    const felt: HapticEvent[] = [];
    const stop = onHaptic((e) => felt.push(e));
    renderWithProviders(<PostPictures images={many(12)} wall onPress={() => undefined} />);
    const first = screen.getByRole('button', { name: 'Picture 1 of 12' });
    // a page's scroll is read at most every 32ms, as on a phone
    const settle = () => new Promise((resolve) => setTimeout(resolve, 40));
    swipeTo(first, 1);
    expect(screen.getByText('2/12')).toBeTruthy();
    expect(felt).toEqual(['select']);
    await settle();
    // the same picture again is not a new one
    swipeTo(first, 1);
    expect(felt).toEqual(['select']);
    await settle();
    swipeTo(first, 8);
    expect(screen.getByText('9/12')).toBeTruthy();
    stop();
    done();
  });

  it('opens a picture full screen from the post, and comes back to the one last shown', async () => {
    const done = onAPhone();
    renderWithProviders(<PostPictures images={[img(1, 'Bajar'), img(2), img(3)]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Picture 2 of 3' }));
    const close = await screen.findByTestId('picture-viewer-close');
    expect(screen.getAllByText('2/3').length).toBeGreaterThan(0);
    fireEvent.click(close);
    await waitFor(() => expect(screen.queryByTestId('picture-viewer-close')).toBeNull());
    expect(screen.getByText('2/3')).toBeTruthy();
    done();
  });

  it('shows its author a picture still being checked, and a gap where one was taken down', () => {
    renderWithProviders(
      <PostPictures
        images={[
          { ...img(1), state: 'held' },
          { url: null, alt: null, width: null, height: null, state: 'removed' },
          { ...img(3), state: 'clear' },
        ]}
      />,
    );
    expect(screen.getByText('Being checked')).toBeTruthy();
    expect(screen.getByLabelText('Picture 2 of 3: Removed for breaking Hevalo’s rules. Only you can see it was here.')).toBeTruthy();
  });

  it('draws each picture’s stickers over it, in a slideshow, alone and full screen, fitted as the picture is', async () => {
    const done = onAPhone();
    Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 800 });
    window.dispatchEvent(new Event('resize'));
    try {
      const drawnIn = (el: Element | Document) => el.querySelectorAll('svg[data-xml="drawn"]');
      // One picture fills its frame, 358 points across its 1000 units: a sticker 200 units wide is 71.6 points.
      renderWithProviders(<PostPictures images={[{ ...img(1), stickers: [heart] }]} />);
      const alone = drawnIn(screen.getByTestId('post-picture-0-stickers'));
      expect(alone).toHaveLength(1);
      expect(parseFloat((alone[0]!.parentElement as HTMLElement).style.width)).toBeCloseTo(71.6);
      expect((alone[0]!.parentElement as HTMLElement).style.transform).toContain('rotate(8deg)');
      cleanup();

      renderWithProviders(<PostPictures images={[img(1), { ...img(2), stickers: [heart, { ...heart, kind: 'star' }] }, img(3)]} />);
      expect(screen.queryByTestId('post-picture-0-stickers')).toBeNull();
      expect(drawnIn(screen.getByTestId('post-picture-1-stickers'))).toHaveLength(2);
      const before = drawnIn(document).length;
      fireEvent.click(screen.getByRole('button', { name: 'Picture 2 of 3' }));
      await screen.findByTestId('picture-viewer-close');
      expect(drawnIn(document).length).toBe(before + 2);
      // Still only pictures to a screen reader.
      expect(named().every((l) => /^Picture \d of 3$/.test(l))).toBe(true);
    } finally {
      Reflect.deleteProperty(document.documentElement, 'clientHeight');
      done();
    }
  });

  it('draws nothing for a post without pictures', () => {
    const { container } = renderWithProviders(<PostPictures images={[]} />);
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('pictures on the wall and on a post', () => {
  const item = (over: Partial<FeedItem> = {}): FeedItem => ({
    key: 'library:1',
    targetType: 'library',
    id: '1',
    kind: 'gotin',
    author: { id: 'u1', username: 'azad', displayName: null, avatarUrl: null },
    title: null,
    excerpt: 'Li gund',
    imageUrl: 'https://cdn.test/1.webp',
    href: '/app/library/1',
    viewCount: 0,
    commentCount: 0,
    engagement: NO_ENGAGEMENT,
    at: '2026-10-14T10:00:00.000Z',
    ...over,
  });

  it('takes the list of pictures, or the one picture an older wall sends', () => {
    expect(feedImages(item({ images: [img(1), img(2)] }))).toHaveLength(2);
    expect(feedImages(item({ imageAlt: 'gund' }))).toEqual([{ url: 'https://cdn.test/1.webp', alt: 'gund', width: null, height: null }]);
    expect(feedImages(item({ imageUrl: null }))).toEqual([]);
  });

  it('puts every picture on the card, each one a way into the post', async () => {
    renderWithProviders(<FeedCard item={item({ images: [img(1, 'Mal'), img(2)] })} />);
    // A button named by what it shows, not an image: tapping it opens the post (once it is not a double tap).
    fireEvent.click(screen.getByRole('button', { name: 'Picture 1 of 2: Mal' }));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: '1' }));
    expect(screen.getByRole('button', { name: 'Picture 2 of 2' })).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'Picture 1 of 2: Mal' })).toBeNull();
  });

  it('reads a post’s pictures, leaving out one with no address unless its author is told it was taken down', () => {
    expect(
      postImages({
        media: [
          { mediaKey: 'a', url: 'https://cdn.test/a.webp', altText: 'a', width: 1, height: 2 },
          { mediaKey: 'b', url: null, altText: null, width: null, height: null },
        ],
      }),
    ).toEqual([{ url: 'https://cdn.test/a.webp', alt: 'a', width: 1, height: 2 }]);
    expect(
      postImages({
        media: [
          { mediaKey: 'a', url: 'https://cdn.test/a.webp', altText: null, width: 1, height: 2, state: 'clear' },
          { mediaKey: 'b', url: 'https://signed.test/b.webp', altText: null, width: 1, height: 2, state: 'held' },
          { mediaKey: 'c', url: null, altText: null, width: null, height: null, state: 'removed' },
        ],
      }).map((i) => i.state),
    ).toEqual([undefined, 'held', 'removed']);
  });

  it('gives each of a post’s pictures the stickers on it, by its place among those the post was sent with', () => {
    const images = postImages({
      media: [
        { mediaKey: 'a', url: 'https://cdn.test/a.webp', altText: null, width: 800, height: 600 },
        { mediaKey: 'b', url: null, altText: null, width: null, height: null },
        { mediaKey: 'c', url: 'https://cdn.test/c.webp', altText: null, width: 800, height: 600 },
      ],
      decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [{ ...heart, on: 2 }, { ...heart, kind: 'moon', on: 1 }, { ...heart, kind: 'star' }] },
    });
    expect(images.map((i) => i.stickers)).toEqual([undefined, [heart]]);
  });

  it('puts a picture’s stickers on it on the card, and no paper under the words for them', () => {
    renderWithProviders(
      <FeedCard item={item({ images: [img(1), img(2)], decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [{ ...heart, on: 1 }] } })} />,
    );
    expect(screen.getByTestId('post-picture-1-stickers').querySelectorAll('svg[data-xml="drawn"]')).toHaveLength(1);
    expect(screen.queryByTestId('post-picture-0-stickers')).toBeNull();
    expect(screen.queryByTestId('post-paper')).toBeNull();
  });

  it('credits the source under a post', () => {
    renderWithProviders(<SourceCredit text="Cegerxwîn" />);
    expect(screen.getByText('Source: Cegerxwîn')).toBeTruthy();
  });

  it('lets only the author edit, from the post’s menu', () => {
    testAuth.user = { ...testAuth.user, id: 'me' };
    const dialogs = watchDialogs();
    const { unmount } = renderWithProviders(<PostHeader title="Story" onExit={() => undefined} post={{ targetType: 'library', id: 'p1', authorId: 'someone' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    expect(dialogs.choices(0)).toEqual(['Save', 'Cancel']);
    unmount();
    renderWithProviders(<PostHeader title="Story" onExit={() => undefined} post={{ targetType: 'library', id: 'p1', authorId: 'me' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
    dialogs.press(1, 'Edit post');
    expect(navigation.navigate).toHaveBeenCalledWith('Compose', { postId: 'p1' });
  });
});
