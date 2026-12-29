// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const phone = vi.hoisted(() => ({ parent: new Set<string>(), picked: [] as unknown[], sent: [] as { path: string; uri: string }[], answer: { status: 201, body: '' }, cropped: [] as unknown[], allowed: true }));
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../theme/Pressable', () => import('../testing/reach'));
vi.mock('../parental/supervision', () => ({ useParentalOff: (part: string) => phone.parent.has(part) }));
vi.mock('../legal/pictureCheck', () => ({ allowsPictureCheck: async () => phone.allowed }));
vi.mock('../composer/useComposerPictures', () => ({ pickFromLibrary: async () => phone.picked }));
vi.mock('../composer/PostCamera', () => ({
  PostCamera: ({ onPicture, onDone }: { onPicture: (p: unknown) => void; onDone: () => void }) => (
    <button
      type="button"
      onClick={() => {
        onPicture(PHOTO);
        onDone();
      }}
    >
      shutter
    </button>
  ),
}));
vi.mock('../composer/readyToSend', () => ({ LONGEST_SENT: 2048, readyToSend: async (p: unknown) => p }));
vi.mock('../composer/upload', () => ({
  sendPicture: async (_: unknown, path: string, picture: { uri: string }) => {
    phone.sent.push({ path, uri: picture.uri });
    return phone.answer;
  },
}));
vi.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
  ImageManipulator: {
    manipulate: (uri: string) => {
      const work = {
        crop: (part: unknown) => {
          phone.cropped.push(part);
          return work;
        },
        resize: () => work,
        renderAsync: async () => ({ saveAsync: async () => ({ uri: `${uri}+`, width: 1200, height: 900 }), release: () => undefined }),
        release: () => undefined,
      };
      return work;
    },
  },
}));
vi.mock('../draw/Drawing', () => ({
  DrawPage: ({ onDrawing, onDone, onLeave, said }: { onDrawing: (d: unknown) => void; onDone: () => void; onLeave: () => void; said: string | null }) => (
    <div data-testid="draw">
      <button type="button" onClick={() => onDrawing({ strokes: [STROKE], pours: [] })}>
        stroke
      </button>
      <button type="button" onClick={onDone}>
        drawn
      </button>
      <button type="button" onClick={onLeave}>
        away
      </button>
      {said}
    </div>
  ),
}));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Alert } from 'react-native';
import type { AnySticker, MadeSticker } from '@kurda/shared';
import { forgetKept } from '../api/kept';
import { StickerSheet, type StickerPicking } from '../letters/StickerTray';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { laidOut } from '../testing/layout';
import { watchNotices } from '../testing/notices';
import { forgetReach, pressablePropsOf } from '../testing/reach';

/** The tray of stickers a person made, and making one: from a photo in a ready shape or along a finger's line, and drawn. */

const PHOTO = { uri: 'file:///photo.jpg', contentType: 'image/jpeg', width: 1200, height: 900 };
const STROKE = { tool: 'pen', color: 'navy', width: 6, points: [100, 100, 400, 400] };
const [A, B, NEW] = ['a', 'b', 'c'].map((c) => `own:${c.repeat(8)}-0000-4000-8000-000000000000` as const) as [`own:${string}`, `own:${string}`, `own:${string}`];
const made = (sticker: `own:${string}`, over: Partial<MadeSticker> = {}): MadeSticker => ({ sticker, url: null, checking: false, ...over });
const SIDE = 300;

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  testAuth.user = { ...testAuth.user, id: 'me', username: 'me', guest: false } as typeof testAuth.user;
  phone.parent.clear();
  phone.picked = [PHOTO];
  phone.sent = [];
  phone.cropped = [];
  phone.allowed = true;
  phone.answer = { status: 201, body: JSON.stringify(made(NEW)) };
});
afterEach(() => {
  cleanup();
  forgetKept();
  forgetReach();
  vi.restoreAllMocks();
});

const later = (): Promise<void> => act(async () => new Promise<void>((go) => setTimeout(go, 0)));
async function open(own: MadeSticker[], more: Partial<StickerPicking> = {}, routes: Record<string, unknown> = {}) {
  const client = fakeClient({ 'GET /me/stickers': ok({ favourites: [], own }), ...routes } as never);
  testAuth.client = client;
  const onPick = vi.fn<(kind: AnySticker) => void>();
  renderWithProviders(<StickerSheet visible onClose={() => undefined} onPick={onPick} testID="s" {...more} />);
  await later();
  const tab = screen.queryByTestId('s-tab-made');
  if (tab) fireEvent.click(tab);
  return { client, onPick };
}
const own = (): HTMLElement[] => screen.queryAllByTestId('s-own');
/** Opens the page to cut on with the photo in its square. */
async function cutting(from: 'photo' | 'camera' = 'photo'): Promise<void> {
  fireEvent.click(screen.getByTestId(`s-make-${from}`));
  const square = await screen.findByTestId('sticker-cut-frame', {}, { timeout: 4000 });
  if (from === 'camera') fireEvent.click(await screen.findByText('shutter'));
  laidOut(square.parentElement!, { width: SIDE + 32, height: 500 });
  await screen.findByTestId('sticker-cut-photo');
}
const done = (): void => void fireEvent.click(screen.getByTestId('sticker-cut-done'));
const isOff = (id: string): boolean => screen.getByTestId(id).getAttribute('aria-disabled') === 'true';
async function drawRound(x: number, y: number, r: number): Promise<void> {
  const photo = screen.getByTestId('sticker-cut-photo');
  const at = (i: number) => ({ clientX: x + r * Math.cos((i / 24) * Math.PI * 2), clientY: y + r * Math.sin((i / 24) * Math.PI * 2) });
  fireEvent.mouseDown(photo, at(0));
  for (let i = 1; i < 24; i += 1) fireEvent.mouseMove(photo, at(i));
  fireEvent.mouseUp(photo, at(23));
  // As a browser does after every press; the gesture takes it.
  fireEvent.click(photo);
  await later();
}

describe('the tray of stickers a person made', () => {
  it('is not there on a letter, nor where a family switched posting off', async () => {
    await open([made(A)], { made: false });
    expect(screen.queryByTestId('s-tab-made')).toBeNull();
    expect(screen.getByTestId('s-tab-favourites')).toBeTruthy();
    cleanup();
    phone.parent.add('posts');
    await open([made(A)]);
    expect(screen.queryByTestId('s-tab-made')).toBeNull();
  });

  it('uses one with a tap, and says of one still being checked that it is', async () => {
    const notices = watchNotices();
    const { onPick } = await open([made(A, { checking: true, url: 'https://x/a.webp' }), made(B)]);
    fireEvent.click(own()[0]!);
    expect(onPick).not.toHaveBeenCalled();
    expect(notices.mock.calls.at(-1)![0]).toMatch(/until it’s checked/);
    expect(own()[0]!.getAttribute('aria-label')).toMatch(/Being checked/);
    fireEvent.click(own()[1]!);
    expect(onPick).toHaveBeenCalledWith(B);
  });

  it('asks before one is deleted, and brings it back when that failed', async () => {
    const asked = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const { client } = await open([made(A)], {}, { [`DELETE /me/stickers/own/${A.slice(4)}`]: fail({ kind: 'server', status: 500, message: 'down' }) });
    act(() => pressablePropsOf('s-own').onLongPress?.({} as never));
    expect(asked.mock.calls[0]![1]).toMatch(/everywhere/);
    act(() => asked.mock.calls[0]![2]!.find((b) => b.style === 'destructive')!.onPress!());
    expect(own()).toHaveLength(0);
    await waitFor(() => expect(own()).toHaveLength(1));
    expect(client.calls.filter((c: { method: string }) => c.method === 'DELETE')).toHaveLength(1);
  });
});

describe('making a sticker', () => {
  it('cuts the middle of a photo in the shape chosen, and lays the new one first', async () => {
    await open([made(A)]);
    await cutting();
    fireEvent.click(screen.getByTestId('sticker-cut-heart'));
    done();
    await waitFor(() => expect(own()).toHaveLength(2));
    expect(phone.sent.map((s) => s.path)).toEqual(['/me/stickers/own?cut=heart']);
    expect(phone.cropped).toEqual([{ originX: 150, originY: 0, width: 900, height: 900 }]);
    expect(screen.queryByTestId('sticker-cut-done')).toBeNull();
  });

  it('cuts along the line a finger draws, once it goes round something', async () => {
    await open([]);
    await cutting('camera');
    fireEvent.click(screen.getByTestId('sticker-cut-hand'));
    expect(isOff('sticker-cut-done')).toBe(true);
    await drawRound(150, 150, 5);
    expect(screen.getByTestId('sticker-cut-hint').textContent).toBe('Go all the way round something.');
    expect(isOff('sticker-cut-done')).toBe(true);
    await drawRound(150, 150, 60);
    expect(isOff('sticker-cut-done')).toBe(false);
    done();
    await waitFor(() => expect(own()).toHaveLength(1));
    expect(decodeURIComponent(phone.sent[0]!.path)).toMatch(/^\/me\/stickers\/own\?cut=line:\d+(\.\d+){5,}$/);
  });

  it('says why one was not made, and keeps the photo for another try', async () => {
    await open([]);
    await cutting();
    phone.answer = { status: 429, body: JSON.stringify({ code: 'LIMIT_REACHED', message: 'x', details: { limit: 'own_stickers', max: 100, window: null } }) };
    done();
    expect((await screen.findByTestId('sticker-failed')).textContent).toMatch(/100/);
    phone.answer = { status: 422, body: JSON.stringify({ code: 'IMAGE_REJECTED', message: 'rejected', reason: 'violence', reviewId: 'rv1' }) };
    done();
    expect(await screen.findByTestId('sticker-refused')).toBeTruthy();
    expect(isOff('sticker-cut-done')).toBe(false);
  });

  it('closes when no photo is chosen, and opens nothing until the check is allowed', async () => {
    phone.picked = [];
    await open([]);
    fireEvent.click(screen.getByTestId('s-make-photo'));
    await screen.findByTestId('sticker-cut-frame');
    await waitFor(() => expect(screen.queryByTestId('sticker-cut-frame')).toBeNull());
    phone.allowed = false;
    fireEvent.click(screen.getByTestId('s-make-camera'));
    await later();
    expect(screen.queryByText('shutter')).toBeNull();
  });

  it('makes one of a drawing', async () => {
    const { client } = await open([], {}, { 'POST /me/stickers/own/drawing': ok(made(NEW)) });
    fireEvent.click(screen.getByTestId('s-make-drawing'));
    fireEvent.click(await screen.findByText('stroke'));
    fireEvent.click(screen.getByText('drawn'));
    await waitFor(() => expect(own()).toHaveLength(1));
    expect(client.calls.find((c: { method: string }) => c.method === 'POST')).toMatchObject({ path: '/me/stickers/own/drawing', body: { strokes: [STROKE] } });
  });

  it('leaves an empty sheet at once, and asks before a drawing is thrown away', async () => {
    const asked = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open([]);
    fireEvent.click(screen.getByTestId('s-make-drawing'));
    fireEvent.click(await screen.findByText('away'));
    expect(screen.queryByTestId('draw')).toBeNull();
    fireEvent.click(screen.getByTestId('s-make-drawing'));
    fireEvent.click(await screen.findByText('stroke'));
    fireEvent.click(screen.getByText('away'));
    expect(screen.getByTestId('draw')).toBeTruthy();
    act(() => asked.mock.calls[0]![2]!.find((b) => b.style === 'destructive')!.onPress!());
    expect(screen.queryByTestId('draw')).toBeNull();
  });
});
