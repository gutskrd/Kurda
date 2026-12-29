// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-image-picker', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../realtime/RealtimeProvider', () => import('./testing/board'));
vi.mock('../legal/pictureCheck', () => ({ pictureCheckAllowed: () => true, allowsPictureCheck: async () => true }));
const picture = vi.hoisted(() => ({ uri: 'file:///xezo.jpg', contentType: 'image/jpeg', width: 800, height: 600 }));
vi.mock('../composer/PostCamera', () => import('./testing/camera'));
vi.mock('../composer/useComposerPictures', () => ({ pickFromLibrary: async () => [picture] }));
const upload = vi.hoisted(() => ({ answer: null as unknown }));
vi.mock('../composer/upload', () => ({ uploadPicture: async () => upload.answer }));
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));
vi.mock('expo-file-system/legacy', () => import('../recording/testing/fakeMic'));
const sent = vi.hoisted(() => ({ up: null as unknown }));
vi.mock('../library/voiceUpload', () => ({ uploadVoiceNote: async () => sent.up }));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { PAPER_H, PAPER_W, type JointChange } from '@kurda/shared';
import { drawLine, SCALE } from '../draw/testing/hand';
import { putToolsBack } from '../draw/useTools';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { mic } from '../recording/testing/fakeMic';
import { testAuth } from '../reports/testing/auth';
import { pressBack, resetHardwareBack } from '../navigation/testing/hardwareBack';
import { drag } from '../testing/finger';
import { laidOut } from '../testing/layout';
import { JointBoardPage } from './JointPage';
import { BOARD, P1, P2, POST, board, line, person, wire } from './testing/board';

patchReactNativeWeb({ reduceMotion: true });

const me = testAuth.user.id;
const news = { onExit: vi.fn(), onPosted: vi.fn(), onGone: vi.fn() };
const mine = (id: string, points?: number[], page = P1): JointChange => ({ put: { id, page, ...line(points) } });
const theirs = (id: string, page = P1): JointChange => ({ put: { id, page, ...line([100, 500, 400, 500], 'navy') } });
const note = (id: string, text: string): JointChange => ({ put: { id, page: P1, kind: 'note', note: { text, x: 400, y: 300, size: 'm', color: 'crimson', turn: 0 } } });
const drawn = (): number => screen.getByTestId('joint-stage').querySelectorAll('path').length;

async function open(over: Parameters<typeof board>[1] = {}) {
  const at = board(me, over);
  testAuth.client = at.client;
  renderWithProviders(<JointBoardPage boardId={BOARD} {...news} />);
  laidOut(await screen.findByTestId('joint-stage'), { width: PAPER_W * SCALE, height: PAPER_H * SCALE });
  return at;
}
const tap = (id: string): void => void fireEvent.click(screen.getByTestId(id));
/** A finger down and up again on something lying on the page. */
const touch = (on: Element): void => {
  fireEvent.mouseDown(on, { clientX: 100, clientY: 100 });
  fireEvent.mouseUp(on, { clientX: 100, clientY: 100 });
  fireEvent.click(on);
};

beforeEach(() => {
  mic.reset();
  sent.up = { ok: true, audioMediaId: 'voice-note/new', url: 'https://cdn.test/new' };
  wire.said = [];
  wire.state = 'open';
});
afterEach(() => {
  cleanup();
  putToolsBack();
  resetHardwareBack();
  localStorage.clear();
  vi.clearAllMocks();
});

describe('a page several people draw on', () => {
  it('shows what is drawn here at once, tells the others as it grows, and sends it', async () => {
    const at = await open();
    at.friend.live({ hello: true });
    expect(screen.getByTestId('joint-empty')).toBeTruthy();
    tap('letter-tool-draw');
    expect(screen.queryByTestId('joint-empty')).toBeNull();
    const before = drawn();
    await drawLine('joint', [[100, 200], [300, 260], [500, 200]], 'joint');
    expect(drawn()).toBeGreaterThan(before);
    await waitFor(() => expect(at.sent()).toHaveLength(1));
    const [change] = at.sent() as [Extract<JointChange, { put: unknown }>];
    expect(change.put).toMatchObject({ page: P1, kind: 'line' });
    // The line the others saw growing is the one that was then kept.
    await waitFor(() => expect(wire.said.find((live) => live.line)?.line).toMatchObject({ id: change.put.id, from: 0, look: { tool: 'pen' } }));
  });

  it('takes back only what this person did', async () => {
    const at = await open();
    tap('letter-tool-draw');
    await drawLine('joint', [[100, 200], [300, 260]], 'joint');
    await waitFor(() => expect(at.sent()).toHaveLength(1));
    at.friend.does([theirs('t-1')]);
    tap('joint-undo');
    await waitFor(() => expect(at.at.things.map((thing) => thing.id)).toEqual(['t-1']));
    expect(screen.getByTestId('joint-undo').getAttribute('aria-disabled')).toBe('true');
    tap('joint-redo');
    await waitFor(() => expect(at.at.things).toHaveLength(2));
  });

  it('shows a friend’s line as it grows and the friend at its end', async () => {
    const at = await open();
    const before = drawn();
    at.friend.live({ doing: 'line', at: [300, 100], line: { id: 'g-1', from: 0, points: [100, 100, 200, 90, 300, 100], look: { tool: 'marker', color: 'navy', width: 20 } } });
    expect(drawn()).toBeGreaterThan(before);
    expect(screen.getByTestId('joint-hand-rojda')).toBeTruthy();
    expect(within(screen.getByTestId('joint-page-0')).getByTestId('joint-page-0-rojda')).toBeTruthy();
    at.friend.live({ bye: true });
    expect(screen.queryByTestId('joint-hand-rojda')).toBeNull();
  });

  it('leaves what a friend made in sight once their hand rests', async () => {
    const at = await open();
    vi.useFakeTimers();
    try {
      at.friend.live({ at: [500, 700], doing: 'line' });
      const seen = (): string => getComputedStyle(screen.getByTestId('joint-hand-rojda')).opacity;
      expect(seen()).toBe('1');
      act(() => void vi.advanceTimersByTime(5_000));
      expect(seen()).toBe('0.5');
      act(() => void vi.advanceTimersByTime(5_000));
      expect(seen()).toBe('0');
    } finally {
      vi.useRealTimers();
    }
  });

  it('throws a face to whoever is here, from a row in the place of the pages', async () => {
    const at = await open();
    // Alone there is nobody to throw it to.
    expect(screen.queryByTestId('joint-faces')).toBeNull();
    at.friend.live({ at: [500, 700], doing: 'look' });
    tap('joint-faces');
    expect(screen.queryByTestId('joint-page-0')).toBeNull();
    tap('joint-face-5');
    await vi.waitFor(() => expect(wire.said).toContainEqual(expect.objectContaining({ face: '😂' })));
    tap('joint-faces-close');
    expect(screen.getByTestId('joint-page-0')).toBeTruthy();
  });

  it('goes to the page a friend is on from their name', async () => {
    const at = await open({ pages: [{ id: P1, by: me }, { id: P2, by: 'u-rojda' }] });
    at.friend.live({ page: P2, doing: 'line', at: [300, 300] });
    expect(screen.queryByTestId('joint-hand-rojda')).toBeNull();
    tap('joint-people');
    tap('joint-person-rojda');
    expect(screen.getByTestId('joint-page-1').getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByTestId('joint-hand-rojda')).toBeTruthy();
  });

  it('takes one’s own page away and brings it back, but not one a friend has used', async () => {
    const at = await open();
    expect(screen.queryByTestId('joint-page-take')).toBeNull();
    tap('joint-page-add');
    await waitFor(() => expect(at.at.pages).toHaveLength(2));
    tap('joint-page-take');
    expect(screen.queryByTestId('joint-page-1')).toBeNull();
    await waitFor(() => expect(at.at.pages).toHaveLength(1));
    tap('joint-undo');
    expect(screen.getByTestId('joint-page-1').getAttribute('aria-selected')).toBe('true');
    await waitFor(() => expect(at.at.pages).toHaveLength(2));
    at.friend.does([theirs('t-1', at.at.pages[1]!.id)]);
    expect(screen.queryByTestId('joint-page-take')).toBeNull();
  });
});

describe('writing on it', () => {
  it('sends the words once the keys rest, and takes them back in one', async () => {
    const at = await open();
    tap('letter-tool-text');
    fireEvent.change(screen.getByTestId('joint-note-input'), { target: { value: 'Sil' } });
    fireEvent.change(screen.getByTestId('joint-note-input'), { target: { value: 'Silav' } });
    expect(at.sent()).toEqual([]);
    await waitFor(() => expect(at.sent()).toHaveLength(1), { timeout: 2000 });
    fireEvent.change(screen.getByTestId('joint-note-input'), { target: { value: 'Silav Rojda' } });
    tap('joint-note-done');
    await waitFor(() => expect(at.at.things).toMatchObject([{ kind: 'note', note: { text: 'Silav Rojda' } }]));
    expect(at.at.things).toHaveLength(1);
    tap('joint-undo');
    await waitFor(() => expect(at.at.things).toEqual([]));
  });

  it('leaves nothing behind when nothing was written', async () => {
    const at = await open();
    tap('letter-tool-text');
    tap('joint-note-done');
    expect(screen.queryByTestId('joint-note-input')).toBeNull();
    expect(screen.getByTestId('joint-empty')).toBeTruthy();
    expect(at.sent()).toEqual([]);
  });

  it('opens one’s own words again, and never a friend’s', async () => {
    const at = await open();
    at.friend.does([note('n-2', 'Ez Rojda me')]);
    at.at.things.push({ ...(note('n-1', 'Ez Zelal im') as { put: object }).put, by: me, n: 1 } as (typeof at.at.things)[number]);
    act(() => [...wire.again].forEach((again) => again()));
    await screen.findByText('Ez Zelal im');
    touch(screen.getByTestId('joint-thing-n-1'));
    expect((screen.getByTestId('joint-note-input') as HTMLInputElement).value).toBe('Ez Zelal im');
    tap('joint-note-done');
    touch(screen.getByText('Ez Rojda me'));
    expect(screen.queryByTestId('joint-note-input')).toBeNull();
  });
});

describe('a sticker on it', () => {
  it('is moved by whose it is, and the others see it go', async () => {
    const at = await open();
    at.friend.live({ hello: true });
    at.at.things.push({ kind: 'sticker', sticker: { kind: 'tea', x: 400, y: 400, size: 200, turn: 0 }, id: 's-1', page: P1, by: me, n: 1 });
    act(() => [...wire.again].forEach((again) => again()));
    const letGo = await drag(await screen.findByTestId('joint-thing-s-1'), [80, 40], { lift: false });
    await waitFor(() => expect(wire.said.some((live) => live.held?.id === 's-1')).toBe(true));
    expect(at.sent()).toEqual([]);
    act(letGo);
    await waitFor(() => expect(at.sent()).toHaveLength(1));
    const [{ put }] = at.sent() as [Extract<JointChange, { put: unknown }>];
    expect(put).toMatchObject({ id: 's-1', kind: 'sticker', sticker: { kind: 'tea', size: 200 } });
    const { x, y } = (put as unknown as { sticker: { x: number; y: number } }).sticker;
    expect([x > 400, y > 400]).toEqual([true, true]);
    // The click a browser sends after a drag.
    fireEvent.click(screen.getByTestId('joint-thing-s-1'));
    // Its cross takes it off.
    tap('joint-held-remove');
    await waitFor(() => expect(at.at.things).toEqual([]));
  });

  it('of a friend stays where it is under a finger, and moves with theirs', async () => {
    const at = await open();
    at.friend.does([{ put: { id: 's-2', page: P1, kind: 'sticker', sticker: { kind: 'tea', x: 400, y: 400, size: 200, turn: 0 } } }]);
    expect(screen.queryByTestId('joint-thing-s-2')).toBeNull();
    const where = () => screen.getByTestId('joint-resting-s-2').parentElement!.parentElement!.getAttribute('style');
    const before = where();
    at.friend.live({ doing: 'sticker', at: [700, 300], held: { id: 's-2', x: 700, y: 400, size: 200, turn: 0 } });
    expect(where()).not.toBe(before);
    expect(at.sent()).toEqual([]);
  });
});

describe('a photo on it', () => {
  it('lies there while it goes up, and is kept once it has', async () => {
    let done: (answer: unknown) => void = () => undefined;
    upload.answer = new Promise((go) => (done = go));
    const at = await open();
    tap('letter-tool-photo');
    tap('camera-library');
    await waitFor(() => expect(screen.queryByTestId('joint-empty')).toBeNull());
    expect(at.sent()).toEqual([]);
    done({ ok: true, mediaKey: 'post/1.jpg', url: 'https://media.test/1.jpg', width: 800, height: 600, review: null });
    await waitFor(() => expect(at.at.things).toMatchObject([{ kind: 'photo', mediaKey: 'post/1.jpg' }]));
  });

  it('says why when it cannot be used, and takes it off', async () => {
    upload.answer = { ok: false, error: 'This photo can’t be used.' };
    const at = await open();
    tap('letter-tool-photo');
    tap('camera-library');
    expect((await screen.findByTestId('joint-said')).textContent).toBe('This photo can’t be used.');
    expect(at.sent()).toEqual([]);
  });
});

describe('what goes wrong', () => {
  it('takes off what could not be kept and says so', async () => {
    const at = await open();
    at.at.refuses = 'too-many-strokes';
    tap('letter-tool-draw');
    const before = drawn();
    await drawLine('joint', [[100, 200], [300, 260]], 'joint');
    expect((await screen.findByTestId('joint-said')).textContent).toBe('This page is full. Take a new one.');
    await waitFor(() => expect(drawn()).toBe(before));
    expect(screen.getByTestId('joint-undo').getAttribute('aria-disabled')).toBe('true');
  });

  it('goes on without a connection, says it once, and keeps a small clock until it is back', async () => {
    const at = await open();
    at.at.down = true;
    tap('letter-tool-draw');
    const before = drawn();
    await drawLine('joint', [[100, 200], [300, 260]], 'joint');
    expect(await screen.findByTestId('joint-cut-off', {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByTestId('joint-said').textContent).toBe('No connection. Keep going, it stays on your phone.');
    expect(drawn()).toBeGreaterThan(before);
    at.at.down = false;
    act(() => [...wire.again].forEach((again) => again()));
    await waitFor(() => expect(at.at.things).toHaveLength(1), { timeout: 4000 });
    await waitFor(() => expect(screen.queryByTestId('joint-cut-off')).toBeNull());
    expect(screen.queryByTestId('joint-said')).toBeNull();
  });

  it('ends when it is thrown away', async () => {
    const at = await open({ starter: 'u-rojda' });
    at.friend.ends();
    expect(news.onGone).toHaveBeenCalledTimes(1);
  });
});

describe('finishing it', () => {
  it('waits for whoever has something on it, then posts it as it was seen', async () => {
    const at = await open({ people: [person(me, 'Zelal'), person('u-rojda', 'Rojda'), person('u-baran', 'Baran')] });
    at.friend.does([theirs('t-1')]);
    tap('joint-post');
    // Baran laid nothing, so nobody waits for them.
    expect(screen.getByTestId('joint-waits').textContent).toBe('Waiting for Rojda');
    expect(screen.getByTestId('joint-post-go').getAttribute('aria-disabled')).toBe('true');
    at.friend.ready();
    expect(screen.queryByTestId('joint-waits')).toBeNull();
    tap('joint-post-go');
    await waitFor(() => expect(news.onPosted).toHaveBeenCalledWith(POST));
    expect(at.calls.at(-1)).toMatchObject({ path: `/joint/${BOARD}/post`, body: { seq: at.at.seq, tags: [] } });
  });

  it('reads what was laid a moment ago and tries again with it', async () => {
    const at = await open();
    tap('joint-post');
    at.at.things.push({ ...(mine('late') as { put: object }).put, by: me, n: 9 } as (typeof at.at.things)[number]);
    at.at.seq += 1;
    tap('joint-post-go');
    await waitFor(() => expect(news.onPosted).toHaveBeenCalledWith(POST));
    expect(at.calls.filter((call) => call.path.endsWith('/post'))).toHaveLength(2);
  });

  it('lets everybody else say they are ready, and go on after all', async () => {
    const at = await open({ starter: 'u-rojda' });
    expect(screen.queryByTestId('joint-post')).toBeNull();
    expect(screen.queryByTestId('letter-tool-paper')).toBeNull();
    tap('joint-ready');
    expect((await screen.findByTestId('joint-ready-panel')).textContent).toContain('You’re ready. Rojda posts it once everyone is.');
    expect(screen.queryByTestId('joint-page-add')).toBeNull();
    tap('joint-ready-back');
    await waitFor(() => expect(screen.getByTestId('joint-ready')).toBeTruthy());
    at.friend.posts();
    expect(news.onPosted).toHaveBeenCalledWith(POST);
  });
});

describe('what each of them says on it', () => {
  const LOUD = '9'.repeat(40);
  const said = { url: 'https://cdn.test/rojda.m4a', ms: 23_000, bars: LOUD };
  const speaks = (at: Awaited<ReturnType<typeof open>>): unknown[] => at.calls.filter((call) => call.path === `/joint/${BOARD}/voice`).map((call) => call.body);
  const record = async (): Promise<void> => {
    tap('letter-tool-voice');
    await screen.findByTestId('composer-recording');
    act(() => mic.recorder!.run(4000, -10));
    await act(async () => tap('composer-voice-stop'));
  };

  it('goes up as soon as it is taken, stands over the tools and can be taken off', async () => {
    const at = await open();
    expect(screen.queryByTestId('joint-voice')).toBeNull();
    await record();
    expect(await screen.findByTestId('joint-voice-remove')).toBeTruthy();
    expect(speaks(at)).toEqual([{ audioMediaId: 'voice-note/new' }]);
    expect(screen.getByTestId('letter-tool-voice')).toBeTruthy();
    await act(async () => tap('joint-voice-remove'));
    expect(speaks(at)).toEqual([{ audioMediaId: 'voice-note/new' }, { audioMediaId: null }]);
    expect(screen.queryByTestId('joint-voice')).toBeNull();
  });

  it('that could not go up says why, waits on the phone and goes again', async () => {
    sent.up = { ok: false, error: 'No connection.' };
    const at = await open();
    await record();
    expect((await screen.findByTestId('joint-said')).textContent).toBe('No connection.');
    expect(speaks(at)).toEqual([]);
    // The page is left and opened again with a connection.
    cleanup();
    sent.up = { ok: true, audioMediaId: 'voice-note/new', url: 'https://cdn.test/new' };
    testAuth.client = at.client;
    renderWithProviders(<JointBoardPage boardId={BOARD} {...news} />);
    expect(await screen.findByTestId('joint-voice-remove')).toBeTruthy();
    await waitFor(() => expect(speaks(at)).toEqual([{ audioMediaId: 'voice-note/new' }]));
    expect(screen.queryByTestId('joint-voice-again')).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('of a friend is seen on their face, heard from the people on it, and waited for', async () => {
    const at = await open();
    expect(screen.queryByTestId('joint-speaks-rojda')).toBeNull();
    at.friend.speaks(said);
    expect(screen.getByTestId('joint-speaks-rojda')).toBeTruthy();
    tap('joint-people');
    const face = await screen.findByTestId('joint-person-rojda-voice');
    expect(face.getAttribute('aria-label')).toBe('Listen to Rojda, 0:23');
    fireEvent.click(face);
    expect(mic.players.some((one) => one.asked.includes(`load ${said.url}`) && one.status.playing)).toBe(true);
    tap('joint-post');
    expect((await screen.findByTestId('joint-waits')).textContent).toContain('Rojda');
  });

  it('is stopped by the phone’s way back before the page is left', async () => {
    await open();
    tap('letter-tool-voice');
    await screen.findByTestId('composer-recording');
    expect(screen.queryByTestId('joint-post')).toBeNull();
    act(() => mic.recorder!.run(4000, -10));
    await act(async () => void pressBack());
    expect(news.onExit).not.toHaveBeenCalled();
    expect(await screen.findByTestId('joint-voice')).toBeTruthy();
  });
});
