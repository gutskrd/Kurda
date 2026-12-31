// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aboutPost, type PostQuoteView, type SharedDay } from '@kurda/shared';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { renderWithProviders } from '../reports/testing/harness';
import type { ChatMessage } from '../gifts/api';
import { MessageContent, hasControls, isCardMessage } from './MessageContent';
import { navigation } from '../play/testing/navigation';
import { messagePreview } from './preview';
import { TRANSLATIONS, type TranslationKey } from '../i18n/translations';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));

afterEach(cleanup);

const LOBBY = 'a1b2c3d4-0000-4000-8000-000000000001';
const message = (over: Partial<ChatMessage>): ChatMessage => ({ id: 'm1', senderId: 'u2', body: null, createdAt: '2026-05-01T10:00:00Z', ...over }) as ChatMessage;

function show(m: ChatMessage, mine = false, routes: Record<string, unknown> = {}): ReturnType<typeof fakeClient> {
  const client = fakeClient(routes as never);
  testAuth.client = client;
  renderWithProviders(<MessageContent message={m} mine={mine} senderName="Rojda" onOpenGift={() => undefined} onReport={mine ? undefined : () => undefined} />);
  return client;
}

/*
 * Invitations to retired games (Don't Say the Word!, Kurdish Bluff) still in a chat show a quiet line saying so,
 * with nothing to press and no room fetched.
 */
describe('an invitation to a game that has been retired, in a chat', () => {
  it('is one quiet line saying the game is no longer played, with nothing to press', () => {
    const client = show(message({ kind: 'game', game: { game: 'dont-say', lobbyId: LOBBY } } as never));
    expect(screen.getByText('This game is no longer played.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    // The room is not looked up: there is no such game to ask about.
    expect(client.calls).toEqual([]);
  });

  it('keeps the words sent beside an old invite link, and still shows no card', () => {
    const client = show(message({ kind: 'text', body: `Come and play! https://hevalo.app/app/games/bluff?id=${LOBBY}` }), true);
    expect(screen.getByText('Come and play!')).toBeTruthy();
    expect(screen.getByText('This game is no longer played.')).toBeTruthy();
    expect(screen.queryByText(/app\/games/)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(client.calls).toEqual([]);
  });

  it('is drawn without a bubble of its own, as a card is', () => {
    expect(isCardMessage(message({ kind: 'text', body: `/app/games/dont-say?id=${LOBBY}` }))).toBe(true);
    expect(hasControls(message({ kind: 'text', body: 'just words' }))).toBe(false);
  });
});

const POST = '0b6f6b1e-3a7c-4c55-9a51-6f1f3f2a9d10';

describe('a post sent to a friend from the wall', () => {
  const card = (over: Partial<Extract<PostQuoteView, { gone: false }>> = {}): PostQuoteView => ({
    gone: false,
    id: POST,
    author: { id: 'u9', username: 'zelal', displayName: 'Zelal', avatarUrl: null },
    kind: 'gotin',
    title: 'Which word do you like most?',
    excerpt: 'Mine is baran.',
    image: null,
    pictures: 0,
    poll: false,
    at: '2026-05-01T09:00:00Z',
    ...over,
  });
  const shared = (posts: PostQuoteView[], days: SharedDay[] = []) => ok({ posts, days });

  it('is the post as a card that opens it here, and its own first line is not said twice', async () => {
    navigation.navigate.mockClear();
    show(message({ kind: 'text', body: `Which word do you like most?\nhttps://hevalo.app/app/library/${POST}` }), false, { [`GET /chat/shared?posts=${POST}`]: shared([card()]) });
    expect(await screen.findByText('Zelal')).toBeTruthy();
    expect(screen.getAllByText('Which word do you like most?')).toHaveLength(1);
    expect(screen.queryByText(/hevalo\.app/)).toBeNull();
    fireEvent.click(screen.getByTestId('quote-card'));
    expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: POST });
  });

  it('has what the sender says of it under it', async () => {
    show(message({ kind: 'text', body: aboutPost(`https://hevalo.app/app/library/${POST}`, 'Ya min berf e!') }), false, { [`GET /chat/shared?posts=${POST}`]: shared([card()]) });
    expect(await screen.findByText('Ya min berf e!')).toBeTruthy();
    expect(screen.getByText('Mine is baran.')).toBeTruthy();
  });

  it('says that it is gone, and keeps a way to it where the card could not be read', async () => {
    show(message({ kind: 'text', body: `/app/library/${POST}` }), false, { [`GET /chat/shared?posts=${POST}`]: shared([{ gone: true, id: POST }]) });
    expect(await screen.findByText(TRANSLATIONS.en['quote.gone'])).toBeTruthy();
    cleanup();
    navigation.navigate.mockClear();
    show(message({ kind: 'text', body: `Look!\n/app/library/${POST}` }));
    fireEvent.click(await screen.findByTestId('post-card'));
    expect(screen.getByText('Look!')).toBeTruthy();
    expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: POST });
  });

  it('is asked for again by itself once there is a connection', async () => {
    let answer: ReturnType<typeof ok> = fail({ status: 0, kind: 'network' });
    goOffline();
    show(message({ kind: 'text', body: `Look!\n/app/library/${POST}` }), false, { [`GET /chat/shared?posts=${POST}`]: () => answer });
    expect(await screen.findByTestId('post-card')).toBeTruthy();
    answer = shared([{ gone: true, id: POST }]);
    act(() => goOnline());
    expect(await screen.findByText(TRANSLATIONS.en['quote.gone'], undefined, { timeout: 3000 })).toBeTruthy();
  });

  it('is somebody’s day too, which opens by itself, or says only that it cannot', async () => {
    navigation.navigate.mockClear();
    const by = { id: 'u9', username: 'zelal', displayName: 'Zelal', avatarUrl: null };
    const day: SharedDay = { id: POST, kind: 'words', picture: null, ground: 'meadow', card: null, open: true, memoryId: null, by };
    show(message({ kind: 'text', body: `https://hevalo.app/app/day/${POST}` }), false, { [`GET /chat/shared?days=${POST}`]: shared([], [day]) });
    fireEvent.click(await screen.findByRole('button', { name: 'Zelal’s day' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Roj', { userId: 'u9', itemId: POST });
    cleanup();
    show(message({ kind: 'text', body: `https://hevalo.app/app/day/${POST}` }), false, { [`GET /chat/shared?days=${POST}`]: shared([], [{ ...day, ground: null, kind: null, open: false, by: null }]) });
    expect(await screen.findByText('This day can’t be opened.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('opens a picture post on its own page, and says Open post when nothing was sent with it', () => {
    navigation.navigate.mockClear();
    show(message({ kind: 'text', body: `https://hevalo.app/app/dimen/${POST}` }), true);
    const card = screen.getByTestId('post-card');
    expect(card.getAttribute('aria-label')).toBe('Open post');
    fireEvent.click(card);
    expect(navigation.navigate).toHaveBeenCalledWith('MemeDetail', { postId: POST });
  });

  it('is drawn as a card the screen reader reaches on its own, and a look-alike link on another site stays words', () => {
    expect(isCardMessage(message({ kind: 'text', body: `/app/library/${POST}` }))).toBe(true);
    expect(hasControls(message({ kind: 'text', body: `/app/library/${POST}` }))).toBe(true);
    expect(isCardMessage(message({ kind: 'text', body: `https://elsewhere.example/app/library/${POST}` }))).toBe(false);
  });

  it('reads in the chat list as its words and Post', () => {
    const t = (key: TranslationKey): string => TRANSLATIONS.en[key];
    expect(messagePreview({ lastMessage: `Which word?\nhttps://hevalo.app/app/library/${POST}` }, t)).toBe('Which word? · Post');
    expect(messagePreview({ lastMessage: `https://hevalo.app/app/dimen/${POST}` }, t)).toBe('Post');
    expect(messagePreview({ lastMessage: `https://hevalo.app/app/day/${POST}` }, t)).toBe('A shared day');
  });
});
