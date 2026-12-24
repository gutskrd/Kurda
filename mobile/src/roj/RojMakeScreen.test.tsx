// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
/** The camera as this page sees it: what it was given last, whose `onShots` a test calls with the photos. */
const camera = vi.hoisted(() => ({ now: null as null | { done?: boolean; way: string; swapped: boolean; onSwapped: (swapped: boolean) => void; onCorner: (corner: string) => void; onWay: (way: string) => void; onClose: () => void; onShots: (view: unknown, face: unknown) => void } }));
vi.mock('./RojCamera', () => ({
  RojCamera: (props: NonNullable<typeof camera.now>) => {
    camera.now = props;
    return null;
  },
}));
const sent = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock('./sending', async (real) => ({ ...(await real<object>()), sendRoj: sent.run }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { backOut } from '../play/testing/navigation';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { RojMakeScreen } from './RojMakeScreen';
import type { Made, MadeCard } from './sending';

patchReactNativeWeb({ reduceMotion: true });
const VIEW = { uri: 'file:///view.jpg', contentType: 'image/jpeg', width: 1080, height: 1920 };
const FACE = { uri: 'file:///face.jpg', contentType: 'image/jpeg', width: 1080, height: 1920 };

function open(props: { start?: 'words'; made?: Made; card?: MadeCard } = {}) {
  const onExit = vi.fn();
  renderWithProviders(<RojMakeScreen {...props} onExit={onExit} />);
  return onExit;
}
const settle = () => act(async () => undefined);
beforeEach(() => {
  camera.now = null;
  sent.run.mockReset();
});
afterEach(cleanup);

describe('making a day', () => {
  it('shares and is gone at once, without waiting for anything to go up', async () => {
    const onExit = open();
    await settle();
    act(() => camera.now!.onShots(VIEW, FACE));
    fireEvent.click(screen.getByTestId('roj-swap'));
    fireEvent.click(screen.getByRole('button', { name: 'Share your day' }));
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(sent.run).toHaveBeenCalledTimes(1);
    expect(sent.run.mock.calls[0]![1]).toMatchObject({ kind: 'rubiru', view: VIEW, face: FACE, swapped: true, corner: 'top-left', things: [] });
  });

  it('opens on a card already made, with no camera, and shares that card', async () => {
    const card: MadeCard = { id: 'c1', card: { of: 'chapter', unit: 0, title: 'Silav', garden: null } };
    const onExit = open({ card });
    await settle();
    expect(camera.now).toBeNull();
    expect(screen.queryByTestId('roj-make-again')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Share your day' }));
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(sent.run.mock.calls[0]![1]).toMatchObject({ kind: 'card', card, view: null, face: null });
  });

  it('keeps the large one and the corner as they stood in the camera', async () => {
    open();
    await settle();
    act(() => camera.now!.onSwapped(true));
    expect(camera.now!.swapped).toBe(true);
    act(() => camera.now!.onCorner('bottom-right'));
    act(() => camera.now!.onShots(VIEW, FACE));
    fireEvent.click(screen.getByRole('button', { name: 'Share your day' }));
    expect(sent.run.mock.calls[0]![1]).toMatchObject({ swapped: true, corner: 'bottom-right' });
  });

  it('keeps the camera’s last sight under the picture until that is on the screen', async () => {
    open();
    await settle();
    act(() => camera.now!.onShots(VIEW, null));
    expect(camera.now!.done).toBe(true);
    expect(screen.getByTestId('roj-edit')).toBeTruthy();
  });

  it('asks before it throws away what was made, whichever way out was taken', async () => {
    const onExit = open();
    await settle();
    act(() => camera.now!.onShots(VIEW, null));
    act(() => backOut());
    fireEvent.click(await screen.findByRole('button', { name: 'Throw away' }));
    expect(sent.run).not.toHaveBeenCalled();
    expect(onExit).not.toHaveBeenCalled();
  });

  it('says so when there are no words to share yet', async () => {
    const onExit = open({ start: 'words' });
    await settle();
    // The writer has the whole screen until the words are done.
    expect(screen.queryByTestId('roj-make-share')).toBeNull();
    fireEvent.click(screen.getByTestId('roj-writing-done'));
    fireEvent.click(await screen.findByTestId('roj-make-share'));
    expect(screen.getByText('Write something first.')).toBeTruthy();
    expect(onExit).not.toHaveBeenCalled();
    expect(sent.run).not.toHaveBeenCalled();
  });

  it('tells someone under 18 who will see it before the camera opens, once', async () => {
    const adult = testAuth.user;
    testAuth.user = { ...adult, id: 'teen', minor: true } as never;
    open();
    fireEvent.click(await screen.findByTestId('roj-told-start'));
    expect(screen.queryByText('Your friends can see it for 24 hours.')).toBeNull();
    expect(camera.now).not.toBeNull();
    await settle();
    cleanup();
    camera.now = null;
    open();
    await waitFor(() => expect(camera.now).not.toBeNull());
    expect(screen.queryByTestId('roj-told-start')).toBeNull();
    testAuth.user = adult;
  });

  it('shares words written on the other side of a photo, large first when they were made so', async () => {
    open();
    await settle();
    act(() => camera.now!.onShots(VIEW, null));
    fireEvent.click(screen.getByTestId('roj-tool-page'));
    // The writer has the whole screen, so the way to share is away meanwhile.
    expect(screen.queryByTestId('roj-make-share')).toBeNull();
    fireEvent.change(screen.getByTestId('roj-page-field'), { target: { value: 'Roj baş' } });
    fireEvent.click(screen.getByTestId('roj-page-done'));
    fireEvent.click(screen.getByTestId('roj-swap'));
    fireEvent.click(screen.getByTestId('roj-make-share'));
    expect(sent.run.mock.calls[0]![1]).toMatchObject({ kind: 'photo', view: VIEW, face: null, page: { text: 'Roj baş', font: 'clean', first: true } });
  });

  it('puts a photo beside words written first, which stay the large side', async () => {
    open({ start: 'words' });
    await settle();
    fireEvent.change(screen.getByTestId('roj-writing-field'), { target: { value: 'Roj baş' } });
    fireEvent.click(screen.getByTestId('roj-writing-done'));
    fireEvent.click(screen.getByTestId('roj-ground-tea'));
    fireEvent.click(screen.getByRole('button', { name: 'Photo' }));
    expect(camera.now!.way).toBe('photo');
    // Thinking better of it gives the words back as they lay.
    act(() => camera.now!.onWay('words'));
    expect(screen.getAllByText('Roj baş')).toHaveLength(1);
    expect(screen.queryByTestId('roj-swap')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Photo' }));
    act(() => camera.now!.onShots(VIEW, null));
    expect(screen.getByRole('button', { name: 'Words: Roj baş' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('roj-make-share'));
    expect(sent.run.mock.calls[0]![1]).toMatchObject({ kind: 'photo', view: VIEW, things: [], page: { text: 'Roj baş', ground: 'tea', font: 'clean', first: true } });
  });

  it('asks before it throws away words that wait for their photo', async () => {
    const onExit = open({ start: 'words' });
    await settle();
    fireEvent.change(screen.getByTestId('roj-writing-field'), { target: { value: 'Roj baş' } });
    fireEvent.click(screen.getByTestId('roj-writing-done'));
    fireEvent.click(screen.getByRole('button', { name: 'Photo' }));
    act(() => camera.now!.onClose());
    expect(await screen.findByRole('button', { name: 'Throw away' })).toBeTruthy();
    expect(onExit).not.toHaveBeenCalled();
  });

  it('opens one that could not be shared as it was made', async () => {
    const made: Made = { kind: 'rubiru', view: VIEW, face: FACE, swapped: true, corner: 'bottom-left', ground: 'tea', things: [{ key: 3, kind: 'sticker', at: { kind: 'heart', x: 500, y: 900, size: 280, turn: 0 } }] };
    open({ made });
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Share your day' }));
    expect(sent.run.mock.calls[0]![1]).toEqual({ ...made, card: null, who: { audience: 'friends', answers: 'friends' } });
    cleanup();
    sent.run.mockReset();
    const page = { text: 'Roj baş', ground: 'sky', font: 'hand', first: true } as const;
    open({ made: { ...made, page } });
    await settle();
    expect(screen.getByRole('button', { name: 'Words: Roj baş' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Share your day' }));
    expect(sent.run.mock.calls[0]![1]).toMatchObject({ kind: 'rubiru', face: FACE, page });
  });
});

describe('who a day is for', () => {
  const adult = testAuth.user;
  const FRIENDS = { audience: 'friends', answers: 'friends' };
  const as = (over: object): void => {
    testAuth.user = { ...adult, id: `who-${Math.random()}`, ...over } as never;
  };
  const choice = (id: string) => screen.queryByTestId(id);
  /** Opens on a card, so nothing stands between here and Share. */
  const start = async (props: Parameters<typeof open>[0] = {}): Promise<void> => {
    open({ card: { card: { of: 'road', unit: 0, title: null, garden: null } }, ...props });
    await settle();
  };
  const shared = () => {
    fireEvent.click(screen.getByTestId('roj-make-share'));
    return (sent.run.mock.lastCall![1] as Made).who;
  };
  afterEach(() => {
    testAuth.user = adult;
  });

  it('is friends until an adult says otherwise, and starts as it was last chosen', async () => {
    as({ knownAdult: true });
    await start();
    expect(screen.getByTestId('roj-who').getAttribute('aria-label')).toBe('Who can see it? Friends. Who can react? Friends');
    fireEvent.click(screen.getByTestId('roj-who'));
    // nobody else sees it, so there is no everyone to react
    expect(choice('roj-answers-everyone')).toBeNull();
    expect(screen.getByText('Your friends can see it for 24 hours.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('roj-see-everyone'));
    expect(screen.getByText('Everyone on Hevalo can see it for 24 hours.')).toBeTruthy();
    expect(choice('roj-answers-everyone')!.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('roj-answers-nobody'));
    fireEvent.click(screen.getByTestId('roj-who-done'));
    expect(shared()).toEqual({ audience: 'everyone', answers: 'nobody' });
    cleanup();
    await start();
    expect(shared()).toEqual({ audience: 'everyone', answers: 'nobody' });
    cleanup();
    // One that waited goes out as it was made, whatever was chosen since.
    await start({ made: { kind: 'card', card: { card: { of: 'road', unit: 0, title: null, garden: null } }, view: null, face: null, swapped: false, corner: 'top-left', ground: 'tea', things: [], who: { audience: 'friends', answers: 'nobody' } } });
    expect(shared()).toEqual({ audience: 'friends', answers: 'nobody' });
  });

  it('keeps reactions closed when more people may see it, and to friends when fewer may', async () => {
    as({ knownAdult: true });
    await start();
    fireEvent.click(screen.getByTestId('roj-who'));
    fireEvent.click(screen.getByTestId('roj-answers-nobody'));
    fireEvent.click(screen.getByTestId('roj-see-everyone'));
    expect(choice('roj-answers-nobody')!.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('roj-answers-everyone'));
    fireEvent.click(screen.getByTestId('roj-see-friends'));
    expect(shared()).toEqual(FRIENDS);
  });

  it('is friends for anyone not known to be an adult, who chooses only who may react', async () => {
    as({ knownAdult: false });
    await start();
    fireEvent.click(screen.getByTestId('roj-who'));
    expect(choice('roj-see-everyone')).toBeNull();
    expect(choice('roj-answers-everyone')).toBeNull();
    fireEvent.click(screen.getByTestId('roj-answers-nobody'));
    expect(shared()).toEqual({ audience: 'friends', answers: 'nobody' });
  });
});
