// @vitest-environment jsdom
/*
 * The background of a chat, which everybody in it sees: put there with one tap, taken off again, at most three chats at
 * once, a photo of one's own, and what somebody without Hevalo+ can still do.
 */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAT_BACKGROUNDS, type ChatBackground, type ChatBackgroundLook, type OwnChatBackground } from '@kurda/shared';
import { en } from '../../i18n/catalogues/en';
import { fail, fakeClient, ok, testAuth } from '../../reports/testing/auth';
import { renderWithProviders } from '../../reports/testing/harness';

const phone = vi.hoisted(() => ({
  picked: null as string | null,
  allows: true,
  sent: [] as unknown[],
  upload: { ok: true, mediaKey: 'k1' } as object,
  said: [] as string[],
  sells: false,
  went: [] as unknown[],
}));
vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: async () => (phone.picked ? { canceled: false, assets: [{ uri: phone.picked, mimeType: 'image/jpeg', width: 900, height: 1600, fileSize: 9 }] } : { canceled: true }),
}));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
vi.mock('@react-navigation/native', async () => ({ ...(await import('../../play/testing/navigation')), useNavigation: () => ({ navigate: (...to: unknown[]) => void phone.went.push(to) }) }));
vi.mock('../../composer/upload', () => ({
  uploadPicture: async (_client: unknown, picture: unknown) => {
    phone.sent.push(picture);
    return phone.upload;
  },
}));
vi.mock('../../legal/pictureCheck', () => ({ allowsPictureCheck: async () => phone.allows }));
vi.mock('../../theme/notice', () => ({ showNotice: (text: string) => void phone.said.push(text) }));
vi.mock('../../checkout/CheckoutProvider', () => ({ useCanBuy: () => phone.sells }));
vi.mock('../../plus/open', () => ({ PLUS_PAGE_OPEN: true }));
vi.mock('../../gifts/nudges', async (real) => ({ ...(await real<typeof import('../../gifts/nudges')>()), plusOfferAllowed: () => phone.sells }));

const { ChatGroundSheet, useGroundOffered } = await import('./ChatGroundSheet');
const { ChatGround } = await import('./ChatGround');
const { closeGrounds, holdGround, readGround, useChatGround } = await import('./chatGrounds');

const HAMO = { chat: 'person' as const, id: 'hamo', name: 'Hamo', avatarUrl: null };
const own = (id: string, look: ChatBackgroundLook = 'made-mij', more: Partial<OwnChatBackground> = {}): OwnChatBackground => ({ chat: 'person', id, look, name: id, avatarUrl: null, ...more });
const mine = (look: ChatBackgroundLook, more: Partial<ChatBackground> = {}): ChatBackground => ({ id: `b-${look}`, look, photo: null, checking: false, by: { id: testAuth.user.id, name: 'Me' }, mayTakeOff: true, ...more });
const theirs = (look: ChatBackgroundLook, more: Partial<ChatBackground> = {}): ChatBackground => mine(look, { by: { id: 'hamo', name: 'Hamo' }, ...more });
const AHEAD = new Date(Date.now() + 5 * 86_400_000).toISOString();
const PAST = new Date(Date.now() - 5 * 86_400_000).toISOString();
const reported: ChatBackground[] = [];

function Chat(): React.JSX.Element {
  const ground = useChatGround(HAMO);
  return (
    <ChatGround ground={ground} foot={60}>
      <ChatGroundSheet visible onClose={() => undefined} chat={HAMO} ground={ground} onReport={(one) => void reported.push(one)} />
      <p data-testid="offered">{String(useGroundOffered(ground))}</p>
    </ChatGround>
  );
}

interface Server {
  /** The background Hamo's chat has, as it came with its messages. */
  here?: ChatBackground | null;
  others?: OwnChatBackground[];
  until?: string | null;
  adult?: boolean;
  refuse?: string;
  checking?: boolean;
}

/** A server that keeps what it is told. */
async function open({ here = null, others = [], until = AHEAD, adult = true, refuse, checking = false }: Server = {}): Promise<ReturnType<typeof fakeClient>> {
  let now = here;
  let rest = others;
  const list = (): OwnChatBackground[] => [...rest, ...(now?.by.id === testAuth.user.id ? [own('hamo', now.look)] : [])];
  const said = () => ok({ background: now, own: list() });
  const routes: Parameters<typeof fakeClient>[0] = {
    'GET /me/chat-backgrounds': () => ok({ own: list() }),
    'GET /chat-backgrounds/person/hamo': () => ok({ background: now }),
    'PUT /chat-backgrounds/person/hamo': (body) => {
      if (refuse) return fail({ code: refuse });
      if (rest.length >= 3) return fail({ code: 'CHAT_BACKGROUND_FULL' });
      const { look } = body as { look: ChatBackgroundLook };
      now = mine(look, look === 'photo' ? { photo: 'https://cdn.test/k1', checking } : {});
      return said();
    },
    'DELETE /chat-backgrounds/person/hamo': () => {
      now = null;
      return said();
    },
  };
  for (const one of others) {
    routes[`DELETE /chat-backgrounds/${one.chat}/${one.id}`] = () => {
      rest = rest.filter((x) => x.id !== one.id);
      return ok({ background: null, own: list() });
    };
  }
  const client = fakeClient(routes);
  testAuth.client = client;
  testAuth.user = { ...testAuth.user, premiumUntil: until, premium: until === AHEAD, knownAdult: adult };
  renderWithProviders(<Chat />);
  await waitFor(() => expect(client.calls.some((c) => c.path === '/me/chat-backgrounds')).toBe(true));
  act(() => holdGround(HAMO, here));
  return client;
}

const tile = (look: string): HTMLElement => screen.getByTestId(`chat-ground-${look}`);
const chosen = (): string[] => screen.getAllByRole('radio').filter((el) => el.getAttribute('aria-checked') === 'true').map((el) => el.dataset.testid!.replace('chat-ground-', ''));
const asked = (client: ReturnType<typeof fakeClient>): string[] => client.calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path.split('/').at(-1)}`);
const behind = (): string | null => screen.queryByTestId('chat-ground')?.querySelector('img')?.getAttribute('src') ?? null;

beforeEach(() => {
  Object.assign(phone, { picked: null, allows: true, sent: [], upload: { ok: true, mediaKey: 'k1' }, said: [], sells: false, went: [] });
  reported.length = 0;
  localStorage.clear();
  act(() => closeGrounds());
});
afterEach(cleanup);

describe('the background of a chat', () => {
  it('goes behind the chat with one tap, and off again', async () => {
    const client = await open();
    expect(chosen()).toEqual(['none']);
    expect(behind()).toBeNull();
    fireEvent.click(tile('card-hewraman'));
    expect(chosen()).toEqual(['card-hewraman']);
    expect(behind()).toBe('https://hevalo.app/cosmetics/chat/card-hewraman.webp');
    await waitFor(() => expect(tile('none').getAttribute('aria-disabled')).not.toBe('true'));
    fireEvent.click(tile('none'));
    expect(behind()).toBeNull();
    await waitFor(() => expect(asked(client)).toEqual(['PUT hamo', 'DELETE hamo']));
    expect(screen.getAllByRole('radio')).toHaveLength(CHAT_BACKGROUNDS.length + 2);
    expect(screen.getByText(en['chat.ground.note'].replace('{count}', '3'))).toBeTruthy();
  });

  it('is taken back when the server says no', async () => {
    await open({ here: theirs('made-mij'), refuse: 'NO_CHAT' });
    fireEvent.click(tile('made-bihar'));
    expect(chosen()).toEqual(['made-bihar']);
    await waitFor(() => expect(phone.said).toHaveLength(1));
    expect(chosen()).toEqual(['made-mij']);
  });

  it('says who chose it, and follows when they choose another', async () => {
    const client = await open({ here: theirs('made-mij'), until: null });
    expect(screen.getByText(en['chat.ground.by'].replace('{name}', 'Hamo'), { exact: false })).toBeTruthy();
    expect(screen.getByTestId('offered').textContent).toBe('true');
    // The one that is on when the sheet opens stands first among the ready-made ones.
    cleanup();
    renderWithProviders(<Chat />);
    expect(screen.getAllByRole('radio')[2]!.dataset.testid).toBe('chat-ground-made-mij');
    act(() => holdGround(HAMO, theirs('made-bihar')));
    expect(behind()).toContain('made-bihar');
    await act(() => readGround(client, HAMO));
    expect(behind()).toContain('made-mij');
    fireEvent.click(tile('none'));
    await waitFor(() => expect(asked(client)).toEqual(['DELETE hamo']));
  });

  it('cannot be taken off in a group by somebody it is not for', async () => {
    await open({ here: theirs('made-mij', { mayTakeOff: false }), until: null });
    expect(tile('none').getAttribute('aria-disabled')).toBe('true');
  });

  it('names the three chats that have one, and goes here once one of them is taken off', async () => {
    const client = await open({ others: [own('azad'), own('zelal'), own('g1', 'made-mij', { chat: 'group', name: 'Kobanê' })] });
    await act(async () => undefined);
    fireEvent.click(tile('made-bihar'));
    expect(screen.getByText(en['chat.ground.full'].replace('{count}', '3'))).toBeTruthy();
    expect(asked(client)).toEqual([]);
    fireEvent.click(within(screen.getByTestId('chat-ground-sheet')).getByRole('button', { name: en['chat.ground.takeOffWho'].replace('{name}', 'Kobanê') }));
    await waitFor(() => expect(asked(client)).toEqual(['DELETE g1', 'PUT hamo']));
    expect(chosen()).toEqual(['made-bihar']);
  });

  it('asks for room as well when another phone took the third', async () => {
    const others = [own('azad'), own('zelal'), own('narin')];
    const client = await open({ others });
    // This phone heard of two of them.
    cleanup();
    act(() => closeGrounds());
    let first = true;
    const get = client.get.bind(client);
    client.get = (async (path: string) => {
      if (path === '/me/chat-backgrounds' && first) {
        first = false;
        return ok({ own: others.slice(0, 2) });
      }
      return get(path);
    }) as typeof client.get;
    renderWithProviders(<Chat />);
    await act(async () => undefined);
    fireEvent.click(tile('made-bihar'));
    await waitFor(() => expect(screen.getByText(en['chat.ground.full'].replace('{count}', '3'))).toBeTruthy());
    expect(behind()).toBeNull();
    expect(phone.said).toEqual([]);
  });

  it('can be a photo, which is seen at once while it goes up and is checked', async () => {
    phone.picked = 'file:///mine.jpg';
    const client = await open({ checking: true });
    fireEvent.click(tile('photo'));
    await waitFor(() => expect(asked(client)).toEqual(['PUT hamo']));
    expect(phone.sent).toEqual([{ uri: 'file:///mine.jpg', contentType: 'image/jpeg', use: 'chat' }]);
    expect(client.calls.at(-1)!.body).toEqual({ look: 'photo', imageMediaId: 'k1' });
    expect(behind()).toBe('file:///mine.jpg');
    expect(await screen.findByText(en['chat.ground.checking'])).toBeTruthy();
    // Heard again from the server, the one on the phone stays.
    await act(() => readGround(client, HAMO));
    expect(behind()).toBe('file:///mine.jpg');
  });

  it('keeps a chosen photo until one of the three is taken off', async () => {
    phone.picked = 'file:///mine.jpg';
    const client = await open({ others: [own('azad'), own('zelal'), own('narin')] });
    await act(async () => undefined);
    fireEvent.click(tile('photo'));
    const off = await screen.findByRole('button', { name: en['chat.ground.takeOffWho'].replace('{name}', 'azad') });
    expect(phone.sent).toEqual([]);
    fireEvent.click(off);
    await waitFor(() => expect(asked(client)).toEqual(['DELETE azad', 'PUT hamo']));
    expect(behind()).toBe('file:///mine.jpg');
  });

  it('says why a photo was refused, and leaves what was there', async () => {
    phone.picked = 'file:///mine.jpg';
    phone.upload = { ok: false, error: 'Not this one.' };
    const client = await open({ here: mine('made-mij') });
    fireEvent.click(tile('photo'));
    await waitFor(() => expect(phone.said).toEqual(['Not this one.']));
    expect(asked(client)).toEqual([]);
    expect(chosen()).toEqual(['made-mij']);
  });

  it('offers a photo to grown-ups only, and to nobody who will not have it checked', async () => {
    phone.picked = 'file:///mine.jpg';
    phone.allows = false;
    await open();
    fireEvent.click(tile('photo'));
    await act(async () => undefined);
    expect(phone.sent).toEqual([]);
    cleanup();
    await open({ adult: false });
    expect(screen.queryByTestId('chat-ground-photo')).toBeNull();
    expect(screen.getAllByRole('radio')).toHaveLength(CHAT_BACKGROUNDS.length + 1);
  });

  it('lets somebody else’s photo be reported', async () => {
    const photo = theirs('photo', { photo: 'https://cdn.test/theirs' });
    await open({ here: photo });
    fireEvent.click(screen.getByTestId('chat-ground-report'));
    expect(reported).toEqual([photo]);
    act(() => holdGround(HAMO, theirs('made-mij')));
    expect(screen.queryByTestId('chat-ground-report')).toBeNull();
  });

  it('stays after the membership, when it can only be taken off', async () => {
    const client = await open({ here: mine('made-zozan'), until: PAST });
    expect(chosen()).toEqual(['made-zozan']);
    for (const { look } of CHAT_BACKGROUNDS) expect(tile(look).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(tile('none'));
    await waitFor(() => expect(asked(client)).toEqual(['DELETE hamo']));
    expect(screen.getByTestId('offered').textContent).toBe('false');
  });

  it('shows somebody who may be told of Hevalo+ the way there', async () => {
    phone.sells = true;
    const client = await open({ until: null });
    expect(screen.getByTestId('offered').textContent).toBe('true');
    fireEvent.click(tile('made-bihar'));
    expect(phone.went).toEqual([['Plus', { from: 'chat' }]]);
    expect(asked(client)).toEqual([]);
  });

  it('is there before the server answers, for the person this phone kept it for', async () => {
    await open({ here: theirs('made-mij') });
    cleanup();
    act(() => closeGrounds());
    testAuth.client = fakeClient({});
    renderWithProviders(<Chat />);
    await waitFor(() => expect(behind()).toContain('made-mij'));
    cleanup();
    act(() => closeGrounds());
    const was = testAuth.user;
    testAuth.user = { ...was, id: 'somebody-else' };
    renderWithProviders(<Chat />);
    await act(async () => undefined);
    expect(behind()).toBeNull();
    testAuth.user = was;
  });
});
