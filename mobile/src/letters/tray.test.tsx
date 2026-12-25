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
vi.mock('../keyboard/deviceStore', async (original) => {
  const { memoryStore } = await original<typeof import('../keyboard/deviceStore')>();
  return { deviceStore: memoryStore() };
});
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { PAPER_FEELS, STICKER_TRAYS, sendsAlone, type StickerKind } from '@kurda/shared';
import { forgetKept } from '../api/kept';
import type { ApiResult } from '../api/types';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { forgetReach, pressablePropsOf } from '../testing/reach';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { forgetLately } from './favouriteStickers';
import { PaperLayers } from './PaperLayers';
import { StickerSheet, type StickerPicking } from './StickerTray';

/** The sheet the stickers are picked from: its trays, the favourites, and those stuck on last; and what paper is painted with. */

patchReactNativeWeb({ reduceMotion: true });
beforeEach(async () => {
  testAuth.user = { ...testAuth.user, id: 'me', username: 'me', guest: false } as typeof testAuth.user;
  await forgetLately();
});
afterEach(() => {
  cleanup();
  forgetKept();
  forgetReach();
});

async function open(favourites: string[] | null, more: Partial<StickerPicking> = {}, routes: Record<string, unknown> = {}) {
  const client = fakeClient({ 'GET /me/stickers': favourites ? ok({ favourites }) : fail({ kind: 'server', status: 500, message: 'down' }), ...routes } as never);
  testAuth.client = client;
  const onPick = vi.fn<(kind: StickerKind) => void>();
  const onClose = vi.fn();
  renderWithProviders(<StickerSheet visible onClose={onClose} onPick={onPick} testID="s" {...more} />);
  await act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  const tab = (name: string) => fireEvent.click(screen.getByTestId(`s-tab-${name}`));
  return { client, onPick, onClose, tab };
}
const kinds = (within_: string): string[] => [...screen.getByTestId(within_).querySelectorAll('[role="button"]')].map((el) => el.getAttribute('data-testid')!.replace(/^s-(lately-)?/, ''));
const hold = (testID: string): void => act(() => pressablePropsOf(testID).onLongPress?.({} as never));

describe('the sheet of stickers', () => {
  it('picks one with a tap, closing itself, and remembers it for next time', async () => {
    const first = await open(['tea']);
    first.tab('flowers');
    fireEvent.click(screen.getByTestId('s-tulips'));
    expect(first.onClose).toHaveBeenCalledTimes(1);
    expect(first.onPick).toHaveBeenCalledWith('tulips');
    cleanup();

    const again = await open(['tea']);
    // It opens on the tray left open, and the favourites have the last ones under them.
    expect(screen.getByTestId('s-tulips')).toBeTruthy();
    again.tab('favourites');
    await waitFor(() => expect(kinds('s-lately-tiles')).toEqual(['tulips']));
    expect(kinds('s-tiles')).toEqual(['tea']);
  });

  it('keeps the one held as a favourite at once, with a heart on it, and lets it go the same way', async () => {
    const kept: string[] = [];
    const { client, onPick, tab } = await open(['tea'], {}, {
      'PUT /me/stickers/favourites/goose': () => (kept.push('goose'), ok({ on: true })) as ApiResult<unknown>,
      'DELETE /me/stickers/favourites/goose': () => (kept.pop(), ok({ on: false })) as ApiResult<unknown>,
    });
    tab('animals');
    expect(screen.queryByTestId('s-goose-kept')).toBeNull();
    hold('s-goose');
    expect(screen.getByTestId('s-goose-kept')).toBeTruthy();
    expect(onPick).not.toHaveBeenCalled();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'PUT')).toBe(true));
    tab('favourites');
    expect(kinds('s-tiles')).toEqual(['goose', 'tea']);
    hold('s-goose');
    await waitFor(() => expect(kinds('s-tiles')).toEqual(['tea']));
    expect(client.calls.some((c) => c.method === 'DELETE')).toBe(true);
  });

  it('shows how a favourite is kept while there are none, and a way to try again when they did not come', async () => {
    const none = await open([]);
    none.tab('favourites');
    expect(within(screen.getByTestId('s-none')).getByText('Hold a sticker to keep it here.')).toBeTruthy();
    cleanup();
    forgetKept();

    const lost = await open(null);
    lost.tab('favourites');
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(lost.client.calls.filter((c) => c.path === '/me/stickers')).toHaveLength(2));
  });

  it('leaves out what is made for laying on a page where the one picked is sent by itself, from the favourites too', async () => {
    const { tab } = await open(['tape', 'tea'], { alone: true });
    tab('hevalo');
    expect(kinds('s-tiles')).toEqual(STICKER_TRAYS.hevalo.filter(sendsAlone));
    expect(screen.queryByTestId('s-peek')).toBeNull();
    tab('favourites');
    expect(kinds('s-tiles')).toEqual(['tea']);
  });

  it('says why no more fit, and picks none', async () => {
    const { onPick, tab } = await open([], { full: true, fullSaid: 'That is as many as fit.' });
    tab('kurdish');
    expect(screen.getByTestId('s-hint').textContent).toBe('That is as many as fit.');
    fireEvent.click(screen.getByTestId('s-tea'));
    expect(onPick).not.toHaveBeenCalled();
  });
});

describe('what a sheet of paper is painted with', () => {
  it('lays a painting for every feel over the whole sheet, however long, and nothing on smooth paper', () => {
    for (const feel of PAPER_FEELS) {
      renderWithProviders(<PaperLayers paper={{ tone: 'cream', feel }} width={300} height={2000} />);
      const painted = screen.getByTestId(`paper-feel-${feel}`);
      expect(painted.style.height).toBe('2000px');
      expect(painted.querySelectorAll('img, [style*="background-image"]').length).toBeGreaterThan(0);
      cleanup();
    }
    const { container } = renderWithProviders(<PaperLayers paper={{ tone: 'cream' }} width={300} height={400} />);
    expect(container.querySelector('[data-testid^="paper-feel"]')).toBeNull();
  });
});
