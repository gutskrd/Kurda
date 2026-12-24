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
/** A phone, which can take a picture of the card. */
const picture = vi.hoisted(() => ({ of: vi.fn() }));
vi.mock('./cardPicture', () => ({ canPicture: true, pictureOf: picture.of }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Share } from 'react-native';
import type { ChapterDone } from '@kurda/shared';
import { navigation } from '../play/testing/navigation';
import { testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { ChapterMoment } from '../lesson/components/ChapterMoment';
import type { MadeCard } from '../roj/sending';
import { ShareCardWin } from './ShareCard';

patchReactNativeWeb({ reduceMotion: true });

const TEXT = 'Look, I just finished a Kurdish lesson!';
const LESSON: MadeCard = { id: 'l1', card: { of: 'lesson', unit: 2, title: 'Mala me', garden: null } };
const me = testAuth.user!;
let out: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  testAuth.user = me;
  navigation.navigate.mockReset();
  picture.of.mockReset();
  out = vi.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
});
afterEach(() => {
  cleanup();
  testAuth.user = me;
  vi.restoreAllMocks();
});

const share = (): void => void fireEvent.click(screen.getByRole('button', { name: 'Share' }));

describe('Share on a finished lesson', () => {
  it('shows its card with a way to your day, a post and other apps, and shares nothing by itself', async () => {
    renderWithProviders(<ShareCardWin text={TEXT} card={LESSON} />);
    share();
    expect((await screen.findByTestId('share-preview')).getAttribute('aria-label')).toBe('Mala me, Lesson finished');
    for (const name of ['My day', 'New post', 'Other apps']) expect(screen.getByRole('button', { name })).toBeTruthy();
    expect(out).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('opens your day with the card in it', async () => {
    renderWithProviders(<ShareCardWin text={TEXT} card={LESSON} />);
    share();
    fireEvent.click(await screen.findByRole('button', { name: 'My day' }));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('RojMake', { card: LESSON }));
  });

  it('opens a post with the card’s picture in it, named for people who cannot see it', async () => {
    const taken = { uri: 'file:///card.jpg', contentType: 'image/jpeg' };
    picture.of.mockResolvedValue(taken);
    renderWithProviders(<ShareCardWin text={TEXT} card={LESSON} />);
    share();
    fireEvent.click(await screen.findByRole('button', { name: 'New post' }));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('Compose', { pictures: [taken] }));
    expect(picture.of.mock.calls[0]![1]).toBe('Mala me, Lesson finished');
  });

  it('opens a post ready for words where the phone could not take the picture', async () => {
    picture.of.mockResolvedValue(null);
    renderWithProviders(<ShareCardWin text={TEXT} card={LESSON} />);
    share();
    fireEvent.click(await screen.findByRole('button', { name: 'New post' }));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('Compose', { start: 'write' }));
  });

  it('goes straight to the phone’s own sheet for a guest and for a child, who post nothing', () => {
    for (const user of [{ ...me, guest: true }, { ...me, kind: 'child' as const }]) {
      testAuth.user = user as typeof me;
      renderWithProviders(<ShareCardWin text={TEXT} card={LESSON} />);
      share();
      expect(out).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('share-preview')).toBeNull();
      cleanup();
      out.mockClear();
    }
  });
});

describe('a finished chapter', () => {
  const CHAPTER: ChapterDone = { id: 'c3', number: 3, title: 'Malbat', road: false };
  const show = (chapter: ChapterDone) => {
    const onContinue = vi.fn();
    renderWithProviders(<ChapterMoment chapter={chapter} text={TEXT} onContinue={onContinue} />);
    return onContinue;
  };

  it('shows its card, puts it on your day when asked, and goes on', async () => {
    const onContinue = show(CHAPTER);
    expect((await screen.findByTestId('share-preview')).getAttribute('aria-label')).toBe('Malbat, Chapter finished');
    fireEvent.click(screen.getByRole('button', { name: 'My day' }));
    expect(navigation.navigate).toHaveBeenCalledWith('RojMake', { card: { id: 'c3', card: { of: 'chapter', unit: 2, title: 'Malbat', garden: null } } });
    expect(onContinue).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('is the whole road where it was the last one', async () => {
    show({ ...CHAPTER, road: true });
    expect((await screen.findByTestId('share-preview')).getAttribute('aria-label')).toBe('Hemû rê qediya, The whole path finished');
    fireEvent.click(screen.getByRole('button', { name: 'My day' }));
    expect(navigation.navigate).toHaveBeenCalledWith('RojMake', { card: { card: { of: 'road', unit: 0, title: 'Hemû rê qediya', garden: null } } });
  });

  it('is shown to a guest without the ways to post', async () => {
    testAuth.user = { ...me, guest: true } as typeof me;
    show(CHAPTER);
    await act(async () => undefined);
    expect(screen.getByTestId('share-preview')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'My day' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  });
});
