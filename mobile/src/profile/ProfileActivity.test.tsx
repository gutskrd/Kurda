// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
const felt = vi.hoisted(() => [] as string[]);
vi.mock('../feedback/haptics', async (actual) => ({ ...(await actual<object>()), haptic: (event: string) => felt.push(event) }));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { DEFAULT_PAPER } from '@kurda/shared';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { ActivityGrid, ActivityTabs, useProfileActivity } from './ProfileActivity';
import type { ProfileSections } from './sections';

/*
 * The five icon tabs over somebody's activity and the grid under them: the chosen tab marked as where you are, a
 * section hidden from others still there for its owner and said to be hidden, posts as tiles of their picture or
 * words.
 */

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  navigation.navigate.mockReset();
  localStorage.removeItem('kurda_locale_v1');
});

const empty = ok({ entries: [], items: [] });

const post = (id: string, extra: Record<string, unknown> = {}) => ({
  key: `library:${id}`,
  targetType: 'library',
  id,
  kind: 'story',
  author: { id: 'u1', username: 'rojda', displayName: null, avatarUrl: null },
  title: 'Çîroka min',
  excerpt: 'Rojekê Hevalo û Xezo ber bi gund ve çûn.',
  imageUrl: null,
  href: `/app/library/${id}`,
  viewCount: 0,
  commentCount: 0,
  engagement: { likes: 0, bookmarks: 0, reposts: 0, liked: false, bookmarked: false, reposted: false },
  at: '2026-09-01T10:00:00.000Z',
  ...extra,
});

function Activity({ sections, own, onPost, onBrowse }: { sections?: ProfileSections | null; own?: boolean; onPost?: () => void; onBrowse?: () => void }): React.JSX.Element {
  const activity = useProfileActivity({ userId: 'u1', sections, own });
  return (
    <>
      <ActivityTabs activity={activity} width={390} />
      <ActivityGrid activity={activity} width={390} onPost={onPost} onBrowse={onBrowse} />
    </>
  );
}

/** What a profile asks for as it opens: its photos, or the notes of somebody without any. */
const OPENS = 'GET /users/u1/activity?kind=posts&half=first&limit=12';

function open(props: { sections?: ProfileSections | null; own?: boolean; onPost?: () => void; onBrowse?: () => void } = {}, routes: Record<string, unknown> = {}) {
  testAuth.client = fakeClient({
    [OPENS]: empty,
    'GET /users/u1/activity?kind=likes&limit=12': empty,
    'GET /users/u1/activity?kind=saved&limit=12': empty,
    'GET /users/u1/activity?kind=reposts&limit=12': empty,
    'GET /users/u1/activity?kind=posts&half=notes&limit=12': empty,
    ...routes,
  });
  renderWithProviders(<Activity {...props} />);
}

describe('the activity tabs', () => {
  it('marks the chosen section as the one you are in, and loads another when it is tapped', async () => {
    open({ own: true });
    await act(async () => undefined);
    expect(screen.getByRole('tab', { name: 'Photos' }).getAttribute('aria-selected')).toBe('true');
    felt.length = 0;
    fireEvent.click(screen.getByRole('tab', { name: 'Reactions' }));
    await act(async () => undefined);
    expect(screen.getByRole('tab', { name: 'Reactions' }).getAttribute('aria-selected')).toBe('true');
    expect(testAuth.client.get).toHaveBeenCalledWith('/users/u1/activity?kind=likes&limit=12');
    // Felt as the choice changes, as chips and segments are; the tab already open is not felt again.
    expect(felt).toEqual(['select']);
    fireEvent.click(screen.getByRole('tab', { name: 'Reactions' }));
    expect(felt).toEqual(['select']);
  });

  it('shows five icons, each named for a screen reader, with no words on screen', async () => {
    open({ own: true });
    await act(async () => undefined);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.getAttribute('aria-label'))).toEqual(['Photos', 'Notes', 'Reactions', 'Reposts', 'Saved']);
    expect(tabs.every((tab) => tab.textContent === '')).toBe(true);
  });

  it('opens on the notes of somebody without photos, in one answer, and asks for the photos only when they are tapped', async () => {
    open({ own: true }, { [OPENS]: ok({ items: [post('s1')], half: 'notes' }), 'GET /users/u1/activity?kind=posts&half=photos&limit=12': empty });
    expect(await screen.findByRole('button', { name: /^Story: Çîroka min/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Notes' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
    await act(async () => undefined);
    expect(testAuth.client.get).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('tab', { name: 'Photos' }));
    expect(await screen.findByText('No photos yet')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Photos' }).getAttribute('aria-selected')).toBe('true');
  });

  it('marks both halves of your posts when you hid Posts, and offers neither to anybody else', async () => {
    const sections = { posts: false, likes: true, reposts: true };
    open({ own: true, sections });
    await act(async () => undefined);
    expect(screen.getByRole('tab', { name: 'Photos, Hidden' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Notes, Hidden' })).toBeTruthy();
    cleanup();
    open({ sections });
    await act(async () => undefined);
    expect(screen.getAllByRole('tab').map((tab) => tab.getAttribute('aria-label'))).toEqual(['Reactions', 'Reposts']);
  });

  it('keeps a section you hid from others on your own profile, and says it is hidden', async () => {
    open({ own: true, sections: { posts: true, likes: true, saved: false } });
    await act(async () => undefined);
    expect(screen.getByRole('tab', { name: 'Saved, Hidden' })).toBeTruthy();
  });

  it('does not offer a hidden section to anybody else', async () => {
    open({ sections: { posts: true, likes: true, saved: false } });
    await act(async () => undefined);
    expect(screen.queryByRole('tab', { name: /Saved/ })).toBeNull();
  });

  it('shows nothing at all for a profile that is private', async () => {
    open({ sections: null });
    await act(async () => undefined);
    expect(screen.queryByRole('tab')).toBeNull();
    expect(testAuth.client.get).not.toHaveBeenCalled();
  });

  it('starts the row on the right in Soranî', async () => {
    localStorage.setItem('kurda_locale_v1', 'ckb');
    open({ own: true });
    await act(async () => undefined);
    const row = screen.getAllByRole('tab')[0]!.parentElement!;
    expect(getComputedStyle(row).flexDirection).toBe('row-reverse');
  });
});

describe('the grid', () => {
  it('paints a post of words with its title, or its opening words when it has none, and opens the post', async () => {
    open({ own: true }, { [OPENS]: ok({ items: [post('s1', { viewCount: 1240 }), post('s2', { title: null })] }) });
    const tile = await screen.findByRole('button', { name: 'Story: Çîroka min' });
    expect(tile.querySelector('svg')).not.toBeNull();
    // The title is typed on its paper, in letters of its own, and read as it was written.
    expect(within(tile).getByLabelText('Çîroka min')).toBeTruthy();
    expect(tile.textContent).toContain('1.2K');
    expect(within(screen.getByRole('button', { name: /^Story: Rojekê Hevalo/ })).getByLabelText(/^Rojekê Hevalo/)).toBeTruthy();
    fireEvent.click(tile);
    expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: 's1' });
  });

  it('draws a slideshow as its first picture with a small mark, and says how many pictures it has', async () => {
    const images = Array.from({ length: 12 }, (_, i) => ({ url: `https://cdn.test/${i}.webp`, alt: null, width: 1, height: 1 }));
    open({ own: true }, { [OPENS]: ok({ items: [post('m1', { imageUrl: images[0]!.url, images })] }) });
    const tile = await screen.findByRole('button', { name: 'Story: Çîroka min, 12 pictures' });
    expect(tile.querySelector('img')?.getAttribute('src')).toBe('https://cdn.test/0.webp');
    expect(within(tile).getByTestId('small-several')).toBeTruthy();
    expect(tile.querySelector('svg[data-xml="drawn"]')).toBeNull();
  });

  it('draws a post with two sides as the one its writer made large, with the other small in its corner', async () => {
    const images = [{ url: 'https://cdn.test/0.webp', alt: null, width: 1, height: 1 }];
    const decor = (front: 'picture' | 'words') => ({ paper: DEFAULT_PAPER, strokes: [], notes: [], sides: { front } });
    const two = (id: string, front: 'picture' | 'words') => post(id, { title: front, imageUrl: images[0]!.url, images, decor: decor(front) });
    open({ own: true }, { [OPENS]: ok({ items: [two('a', 'words'), two('b', 'picture')] }) });
    const words = await screen.findByRole('button', { name: 'Story: words' });
    expect(within(words).getByTestId('small-other').querySelector('img')?.getAttribute('src')).toBe('https://cdn.test/0.webp');
    expect(words.querySelectorAll('img')).toHaveLength(1);
    expect(words.textContent).toContain('words');
    const picture = screen.getByRole('button', { name: 'Story: picture' });
    expect(picture.querySelector('img')?.getAttribute('src')).toBe('https://cdn.test/0.webp');
    expect(within(picture).getByTestId('small-other').querySelector('img')).toBeNull();
  });

  it('draws the stickers stuck on a post’s first picture on its tile', async () => {
    const images = [1, 2].map((i) => ({ url: `https://cdn.test/${i}.webp`, alt: null, width: 1, height: 1 }));
    const star = { kind: 'star', x: 500, y: 500, size: 200, turn: 0 };
    const decor = { paper: { style: 'lined', tone: 'cream', ink: 'navy' }, strokes: [], notes: [], stickers: [{ ...star, on: 0 }, { ...star, on: 0 }, { ...star, on: 1 }] };
    open({ own: true }, { [OPENS]: ok({ items: [post('m1', { imageUrl: images[0]!.url, images, decor })] }) });
    const tile = await screen.findByRole('button', { name: 'Story: Çîroka min, 2 pictures' });
    expect(tile.querySelectorAll('img[src*="/stickers/"]')).toHaveLength(2);
  });

  it('gives each empty tab a scene and a line of its own, and offers a visitor no way to fill it', async () => {
    open({ own: true });
    const tabs = [
      ['Photos', 'No photos yet', 'The frame is up. Nearly straight.', 'ladybird'],
      ['Notes', 'Nothing written yet', 'So far, only the chick has typed.', 'typist'],
      ['Reactions', 'No reactions yet', 'So far, only the cat has pulled a face.', 'cat'],
      ['Reposts', 'No reposts yet', 'One is on its way. Slowly.', 'snail'],
      ['Saved', 'Nothing saved yet', 'So far, only a leaf has stuck.', 'hedgehog'],
    ] as const;
    for (const [tab, title, line, scene] of tabs) {
      fireEvent.click(await screen.findByRole('tab', { name: new RegExp(`^${tab}`) }));
      expect(await screen.findByText(title)).toBeTruthy();
      expect(screen.getByText(line)).toBeTruthy();
      expect(document.querySelector(`img[src*="/empty/${scene}-"]`)).toBeTruthy();
      expect(screen.queryByRole('button')).toBeNull();
    }
  });

  it('offers a first photo and a first text where your own posts are none', async () => {
    const onPost = vi.fn();
    open({ own: true, onPost });
    fireEvent.click(await screen.findByRole('button', { name: 'Take a photo' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Write something' }));
    expect(onPost).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('tab', { name: 'Reactions' }));
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
  });

  it('says how posts of others come here, with the way to them, where you have none yet', async () => {
    const onBrowse = vi.fn();
    open({ own: true, onBrowse });
    fireEvent.click(await screen.findByRole('tab', { name: 'Reposts' }));
    expect(await screen.findByText('Hold a post and choose Repost to show it here.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Browse posts' }));
    expect(onBrowse).toHaveBeenCalled();
  });

  /* Offline, somebody would otherwise look as though they had never posted. */
  it('says a section did not load, rather than that it is empty, and asks again', async () => {
    let calls = 0;
    open(
      { own: true },
      { [OPENS]: () => (++calls === 1 ? { ok: false, error: { kind: 'network', message: 'offline' } } : ok({ items: [post('p1')] })) },
    );
    expect(await screen.findByText('Couldn’t load this')).toBeTruthy();
    expect(screen.queryByText('No photos yet')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: /^Story: Çîroka min/ })).toBeTruthy();
    expect(screen.queryByTestId('profile-section-failed')).toBeNull();
  });
});
