import { useState } from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, listItem, type Call } from '../stories/testing';
import { clearStoryLists, resetStoriesAvailable } from '../stories/catalogue';
import { InviteSheet, type InviteTarget } from './InviteSheet';
import { rememberFriends } from './playApi';
import { renderPlay, where } from './testing';

beforeEach(() => {
  clearStoryLists();
  resetStoriesAvailable();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** A device set to Reduce Motion. */
function stillDevice(): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

const tray = () => document.querySelector('.admit-tray');
const tickets = () => [...document.querySelectorAll('.admit-tray .admit')];

const friend = (userId: string, username: string, extra: Record<string, unknown> = {}) => ({
  userId,
  username,
  displayName: null,
  avatarUrl: null,
  online: false,
  lastSeenAt: null,
  ...extra,
});

const friends = [
  friend('u1', 'berfin', { displayName: 'Berfin' }),
  friend('u2', 'rojda', { displayName: 'Rojda', online: true }),
  friend('u3', 'zana', { displayName: 'Zana' }),
];

function api(over: Record<string, unknown> = {}): { calls: Call[] } {
  return fakeApi({
    'GET /play/invites': { incoming: [], outgoing: [] },
    'GET /friends': { friends },
    'GET /stories': { stories: [listItem()] },
    'POST /play/lobbies': (c: Call) => ({ game: (c.body as { game: string }).game, lobbyId: 'new-1', invited: 1 }),
    ...over,
  });
}

const open = (target: InviteTarget, lockGame = false) =>
  renderPlay(<InviteSheet open onClose={() => undefined} target={target} lockGame={lockGame} />);

const posted = (calls: Call[], path: string) => calls.find((c) => c.method === 'POST' && c.path === path)?.body;

describe('InviteSheet', () => {
  it('makes a game with a friend already chosen, asks them, and goes to its lobby', async () => {
    const { calls } = api();
    open({ kind: 'new', friend: { userId: 'u2', name: 'Rojda' } });

    const sheet = await screen.findByRole('dialog', { name: 'Play with Rojda' });
    expect(await within(sheet).findByRole('checkbox', { name: /Rojda/ })).toBeChecked();
    // The friend it was opened for comes first, whatever else is ticked later.
    await userEvent.click(within(sheet).getByRole('checkbox', { name: /Berfin/ }));
    expect(within(sheet).getAllByRole('checkbox')[0]).toHaveAccessibleName(/Rojda/);
    await userEvent.click(within(sheet).getByRole('checkbox', { name: /Berfin/ }));
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Hard' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Create and invite (1)' }));

    await waitFor(() =>
      expect(posted(calls, '/play/lobbies')).toEqual({ game: 'wordle-battle', settings: { difficulty: 'hard', access: 'friends' }, invite: ['u2'] }),
    );
    await waitFor(() => expect(where()).toBe('/app/games/peyvok-battle?id=new-1'));
  });

  it('lets any account open a game with no chat to anyone with the code, and keeps a guest’s to friends', async () => {
    const quiz = { 'GET /mp/quiz/availability': { dialects: [{ dialect: 'kmr', group: true, solo: false }] } };
    const me = api({ ...quiz, 'GET /me': { user: { id: 'me', username: 'ada', displayName: 'Ada', emailVerified: true } } });
    const first = open({ kind: 'new', game: 'quiz' }, true);
    const sheet = await screen.findByRole('dialog');
    const who = await within(sheet).findByRole('radiogroup', { name: 'Who can join' });
    await userEvent.click(within(who).getByRole('radio', { name: 'Anyone with the code' }));
    expect(within(sheet).getByText('Anyone can join with the code: Games › Join with a code. This game has no chat.')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: /^Create/ }));
    await waitFor(() => expect((posted(me.calls, '/play/lobbies') as { settings: { access: string } }).settings.access).toBe('open'));
    first.unmount();

    const other = api({ ...quiz, 'GET /me': { user: { id: 'g', username: 'guest', displayName: null, emailVerified: false, guest: true } } });
    open({ kind: 'new', game: 'quiz' }, true);
    const plain = await screen.findByRole('dialog');
    await within(plain).findByRole('radiogroup', { name: 'Questions' });
    expect(within(plain).queryByRole('radiogroup', { name: 'Who can join' })).toBeNull();
    await userEvent.click(within(plain).getByRole('button', { name: /^Create/ }));
    await waitFor(() => expect((posted(other.calls, '/play/lobbies') as { settings: { access: string } }).settings.access).toBe('friends'));
  });

  it('lets the host of a group game play along or only run it, a quiz night hosted by default', async () => {
    const quiz = { 'GET /mp/quiz/availability': { dialects: [{ dialect: 'kmr', group: true, solo: false }] } };
    const { calls } = api(quiz);
    open({ kind: 'new', game: 'quiz' }, true);
    const sheet = await screen.findByRole('dialog');
    const part = await within(sheet).findByRole('radiogroup', { name: 'Your part' });
    expect(within(part).getByRole('radio', { name: 'Just host' })).toBeChecked();
    expect(within(sheet).getByText('You start the game and follow it, without taking a turn.')).toBeInTheDocument();
    await userEvent.click(within(part).getByRole('radio', { name: 'Play along' }));
    expect(within(sheet).queryByText('You start the game and follow it, without taking a turn.')).toBeNull();
    await userEvent.click(within(sheet).getByRole('button', { name: /^Create/ }));
    await waitFor(() => expect(posted(calls, '/play/lobbies')).toMatchObject({ game: 'quiz', settings: { hostPlays: true } }));
  });

  it('asks nothing about the host’s part for a game for two', async () => {
    api();
    open({ kind: 'new', game: 'wordle-battle' }, true);
    const sheet = await screen.findByRole('dialog');
    await within(sheet).findByRole('radiogroup', { name: 'Who can join' });
    expect(within(sheet).queryByRole('radiogroup', { name: 'Your part' })).toBeNull();
  });

  it('lets a teen open a word battle to anyone with the code', async () => {
    const { calls } = api({ 'GET /me': { user: { id: 'me', username: 'roj', displayName: 'Roj', emailVerified: true, minor: true } } });
    open({ kind: 'new', game: 'wordle-battle' }, true);
    const sheet = await screen.findByRole('dialog');
    const who = await within(sheet).findByRole('radiogroup', { name: 'Who can join' });
    await userEvent.click(within(who).getByRole('radio', { name: 'Anyone with the code' }));
    expect(within(sheet).getByText('Anyone can join with the code: Games › Join with a code. This game has no chat.')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: /^Create/ }));
    await waitFor(() => expect(posted(calls, '/play/lobbies')).toMatchObject({ game: 'wordle-battle', settings: { access: 'open' } }));
  });

  it('offers no Rated or Friendly choice: every game is friendly', async () => {
    api();
    open({ kind: 'new', friend: { userId: 'u2', name: 'Rojda' } });
    const sheet = await screen.findByRole('dialog', { name: 'Play with Rojda' });
    expect(within(sheet).queryByRole('radio', { name: /Rated/ })).toBeNull();
    expect(within(sheet).queryByRole('radio', { name: /Friendly/ })).toBeNull();
  });

  it('offers each game’s own presets, and Stories once a story is published', async () => {
    const { calls } = api();
    open({ kind: 'new' });

    const games = await screen.findByRole('radiogroup', { name: 'Game' });
    await userEvent.click(await within(games).findByRole('radio', { name: 'Stories' }));
    expect(screen.getByRole('radiogroup', { name: 'Who’s playing' })).toBeInTheDocument();
    // Only the lengths that have a story, and the counts that length offers.
    const lengths = await screen.findByRole('radiogroup', { name: 'Length' });
    expect(within(lengths).getAllByRole('radio')).toHaveLength(1);
    expect(within(screen.getByRole('radiogroup', { name: 'Questions' })).getByRole('radio', { name: '3 questions' })).toBeChecked();

    await userEvent.click(screen.getByRole('checkbox', { name: /Zana/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Create and invite (1)' }));
    await waitFor(() =>
      expect(posted(calls, '/play/lobbies')).toMatchObject({
        game: 'stories',
        settings: { mode: 'duo', length: 'short', questionCount: 3, textDuring: 'visible', access: 'friends' },
        invite: ['u3'],
      }),
    );
  });

  it('offers a story game’s timer and text presets, as its own setup does', async () => {
    const { calls } = api();
    open({ kind: 'new', game: 'stories' }, true);

    const timer = await screen.findByRole('radiogroup', { name: 'Time per question' });
    // A game with friends is timed unless the host says otherwise.
    expect(within(timer).getByRole('radio', { name: '60 seconds' })).toBeChecked();
    await userEvent.click(within(timer).getByRole('radio', { name: '30 seconds' }));
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'The story during questions' })).getByRole('radio', { name: 'From memory' }));
    expect(screen.getByText(/The story is hidden while the questions are asked/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create game' }));
    await waitFor(() =>
      expect(posted(calls, '/play/lobbies')).toMatchObject({
        game: 'stories',
        settings: { mode: 'duo', timerSeconds: 30, textDuring: 'hidden' },
      }),
    );
  });

  it('keeps Stories out while no story is published', async () => {
    api({ 'GET /stories': { stories: [] } });
    open({ kind: 'new' });
    const games = await screen.findByRole('radiogroup', { name: 'Game' });
    await waitFor(() => expect(within(games).getAllByRole('radio')).toHaveLength(2));
  });

  it('asks only one friend for a game for two: choosing another swaps them', async () => {
    api();
    open({ kind: 'new', game: 'stories' }, true);

    const rojda = await screen.findByRole('checkbox', { name: /Rojda/ });
    const zana = screen.getByRole('checkbox', { name: /Zana/ });
    await userEvent.click(rojda);
    await userEvent.click(zana);
    expect(zana).toBeChecked();
    expect(rojda).not.toBeChecked();
  });

  it('finds a friend by name, puts the ones asked recently first, and says who is online', async () => {
    rememberFriends(['u3']);
    api();
    open({ kind: 'new', game: 'wordle-battle' }, true);

    const list = await screen.findByRole('group', { name: 'Who to invite' });
    const boxes = await within(list).findAllByRole('checkbox');
    // Asked recently first, then who is online, then the rest by name.
    expect(boxes.map((b) => b.closest('label')?.querySelector('.invite-friend-name')?.textContent)).toEqual(['Zana', 'Rojda', 'Berfin']);
    expect(within(list).getByText('Recent')).toBeInTheDocument();
    expect(within(list).getByText(/online/)).toBeInTheDocument();

    await userEvent.type(within(list).getByRole('searchbox', { name: 'Search your friends' }), 'ber');
    expect(within(list).getAllByRole('checkbox')).toHaveLength(1);
    await userEvent.type(within(list).getByRole('searchbox'), 'xyz');
    expect(within(list).getByText('No friend by that name.')).toBeInTheDocument();
  });

  it('makes a Rhyme Match only in a variety with enough prompts for one, whichever the learner chose', async () => {
    localStorage.setItem('hevalo.learn.courseDialect', 'sorani');
    const { calls } = api({
      'GET /rhyme/availability': { dialects: { kurmanci: { prompts: 150, available: true }, sorani: { prompts: 3, available: false } }, minimum: 40 },
    });
    open({ kind: 'new', game: 'rhyme-match' }, true);
    await screen.findByRole('checkbox', { name: /Berfin/ });
    await waitFor(() => expect(calls.some((c) => c.path === '/rhyme/availability')).toBe(true));
    expect(screen.queryByRole('radiogroup', { name: 'Dialect' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create game' }));
    await waitFor(() => expect(posted(calls, '/play/lobbies')).toEqual({ game: 'rhyme-match', settings: { dialect: 'kurmanci', access: 'friends' } }));
  });

  it('offers both varieties for a Rhyme Match once both have prompts, the learner’s own chosen first', async () => {
    localStorage.setItem('hevalo.learn.courseDialect', 'sorani');
    const { calls } = api({
      'GET /rhyme/availability': { dialects: { kurmanci: { prompts: 150, available: true }, sorani: { prompts: 80, available: true } }, minimum: 40 },
    });
    open({ kind: 'new', game: 'rhyme-match' }, true);
    expect(await screen.findByRole('radio', { name: 'Soranî' })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Create game' }));
    await waitFor(() => expect(posted(calls, '/play/lobbies')).toEqual({ game: 'rhyme-match', settings: { dialect: 'sorani', access: 'friends' } }));
  });

  it('points somewhere useful when there is nobody to ask yet', async () => {
    api({ 'GET /friends': { friends: [] } });
    open({ kind: 'new', game: 'rhyme-match' }, true);
    expect(await screen.findByText('No friends to invite yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find friends' })).toHaveAttribute('href', '/app/friends');
    // A game can still be made, and shared by its code.
    expect(screen.getByRole('button', { name: 'Create game' })).toBeEnabled();
  });

  it('posts a game to a group instead of asking anyone', async () => {
    const { calls } = api();
    open({ kind: 'group', groupId: 'g1', groupName: 'Hevalên Kurmancî' });

    expect(await screen.findByRole('dialog', { name: 'Play in Hevalên Kurmancî' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Who to invite' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Post to the group' }));
    await waitFor(() => expect(posted(calls, '/play/lobbies')).toEqual({ game: 'wordle-battle', settings: { difficulty: 'medium', access: 'friends' }, chat: { groupId: 'g1' } }));
  });

  it('asks friends into an open lobby, leaving out the ones already in or asked', async () => {
    const { calls } = api({ 'POST /play/invites': { ok: true, invited: 1 } });
    const done = vi.fn();
    renderPlay(
      <InviteSheet open onClose={done} target={{ kind: 'lobby', game: 'rhyme-match', lobbyId: 'r1', room: 3, exclude: ['u2'] }} />,
    );

    const sheet = await screen.findByRole('dialog', { name: 'Invite friends' });
    expect(within(sheet).queryByRole('radiogroup', { name: 'Game' })).not.toBeInTheDocument();
    expect(within(sheet).queryByRole('checkbox', { name: /Rojda/ })).not.toBeInTheDocument();
    const send = within(sheet).getByRole('button', { name: 'Send invites' });
    expect(send).toBeDisabled();
    await userEvent.click(await within(sheet).findByRole('checkbox', { name: /Berfin/ }));
    await userEvent.click(send);
    await waitFor(() => expect(posted(calls, '/play/invites')).toEqual({ game: 'rhyme-match', lobbyId: 'r1', userIds: ['u1'] }));
    await waitFor(() => expect(done).toHaveBeenCalled());
  });

  it('says why a game could not be made', async () => {
    api({ 'POST /play/lobbies': new Response(JSON.stringify({ code: 'EMPTY_POOL', message: 'x' }), { status: 503 }) });
    open({ kind: 'new', game: 'wordle-battle' }, true);
    await userEvent.click(await screen.findByRole('button', { name: 'Create game' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/no words/i);
  });

  it('says the server is not ready yet, not that the game is gone, when the API has no play routes', async () => {
    // An API older than playing with friends answers with its not-found handler.
    api({ 'POST /play/lobbies': new Response(JSON.stringify({ code: 'NOT_FOUND', message: 'route not found' }), { status: 404 }) });
    open({ kind: 'new', friend: { userId: 'u2', name: 'Rojda' } });
    const sheet = await screen.findByRole('dialog', { name: 'Play with Rojda' });
    await userEvent.click(await within(sheet).findByRole('button', { name: 'Create and invite (1)' }));
    const alert = await within(sheet).findByRole('alert');
    expect(alert).toHaveTextContent('Playing with friends isn’t ready yet.');
    expect(alert).not.toHaveTextContent(/isn’t available/);
  });

  it('keeps its submit to itself when it sits inside another form (the chat composer)', async () => {
    api();
    const outer = vi.fn((e: React.FormEvent) => e.preventDefault());
    renderPlay(
      <form onSubmit={outer}>
        <InviteSheet open onClose={() => undefined} target={{ kind: 'new', game: 'wordle-battle' }} lockGame />
      </form>,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Create game' }));
    await waitFor(() => expect(where()).toBe('/app/games/peyvok-battle?id=new-1'));
    expect(outer).not.toHaveBeenCalled();
  });

  it('writes out a ticket for each friend picked, in the game’s colour', async () => {
    api();
    open({ kind: 'new', game: 'rhyme-match' }, true);
    expect(tray()).toBeNull();
    await userEvent.click(await screen.findByRole('checkbox', { name: /Berfin/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Zana/ }));
    expect(tickets().map((t) => t.textContent)).toEqual(['Berfin', 'Zana']);
    expect(tickets()[0]).toHaveClass('ticket', 'ticket--rhyme-match');
    // A picture of the ticked boxes, which a screen reader already has.
    expect(tray()).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('checkbox', { name: /Berfin/ }).closest('label')?.querySelector('.invite-friend-ticket')).not.toBeNull();
    await userEvent.click(screen.getByRole('checkbox', { name: /Berfin/ }));
    expect(tickets().map((t) => t.textContent)).toEqual(['Zana']);
  });

  it('sends the tickets flying, says who they went to, and then opens the lobby', async () => {
    const { calls } = api();
    open({ kind: 'new', friend: { userId: 'u2', name: 'Rojda' } });
    const sheet = await screen.findByRole('dialog', { name: 'Play with Rojda' });
    await userEvent.click(await within(sheet).findByRole('checkbox', { name: /Berfin/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Create and invite (2)' }));

    expect(tickets().every((t) => t.classList.contains('is-flying'))).toBe(true);
    const sent = await within(sheet).findByRole('status');
    expect(sent).toHaveTextContent('Tickets sent');
    expect(sent).toHaveTextContent('Rojda and Berfin');
    expect(posted(calls, '/play/lobbies')).toMatchObject({ invite: ['u2', 'u1'] });
    // The moment first, then the lobby.
    expect(where()).toBe('/app/games');
    await waitFor(() => expect(where()).toBe('/app/games/peyvok-battle?id=new-1'));
  });

  it('says a single ticket went to that friend, and closes when asking into a lobby', async () => {
    api({ 'POST /play/invites': { ok: true, invited: 1 } });
    const done = vi.fn();
    renderPlay(<InviteSheet open onClose={done} target={{ kind: 'lobby', game: 'wordle-battle', lobbyId: 'b1', room: 3 }} />);
    await userEvent.click(await screen.findByRole('checkbox', { name: /Zana/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Send invites' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Ticket sent to Zana');
    expect(done).not.toHaveBeenCalled();
    await waitFor(() => expect(done).toHaveBeenCalled());
  });

  it('brings the tickets back when the invites are refused, with the reason', async () => {
    api({ 'POST /play/invites': new Response(JSON.stringify({ code: 'GAME_FULL', message: 'full' }), { status: 409 }) });
    renderPlay(<InviteSheet open onClose={() => undefined} target={{ kind: 'lobby', game: 'wordle-battle', lobbyId: 'b1', room: 3 }} />);
    await userEvent.click(await screen.findByRole('checkbox', { name: /Zana/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Send invites' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This game is full.');
    expect(tickets()[0]).toHaveClass('is-back');
    expect(tray()).toHaveClass('is-refused');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('pins one ticket to the group it posts the game in', async () => {
    api();
    open({ kind: 'group', groupId: 'g1', groupName: 'Hevalên Kurmancî' });
    await screen.findByRole('dialog', { name: 'Play in Hevalên Kurmancî' });
    expect(tickets().map((t) => t.textContent)).toEqual(['Hevalên Kurmancî']);
    await userEvent.click(screen.getByRole('button', { name: 'Post to the group' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Posted in Hevalên Kurmancî');
    expect(document.querySelector('.admit-pin')).not.toBeNull();
    await waitFor(() => expect(where()).toBe('/app/games/peyvok-battle?id=new-1'));
  });

  it('sends nothing flying under Reduce Motion, and still says the tickets went', async () => {
    stillDevice();
    api();
    open({ kind: 'new', friend: { userId: 'u2', name: 'Rojda' } });
    const sheet = await screen.findByRole('dialog', { name: 'Play with Rojda' });
    await userEvent.click(await within(sheet).findByRole('button', { name: 'Create and invite (1)' }));
    expect(document.querySelector('.is-flying')).toBeNull();
    expect(await within(sheet).findByRole('status')).toHaveTextContent('Ticket sent to Rojda');
    await waitFor(() => expect(where()).toBe('/app/games/peyvok-battle?id=new-1'));
  });

  it('still opens the lobby when the sheet is closed during the moment after sending', async () => {
    api();
    function Closable(): React.JSX.Element {
      const [shown, setShown] = useState(true);
      return <InviteSheet open={shown} onClose={() => setShown(false)} target={{ kind: 'new', friend: { userId: 'u2', name: 'Rojda' } }} />;
    }
    renderPlay(<Closable />);
    await userEvent.click(await screen.findByRole('button', { name: 'Create and invite (1)' }));
    await screen.findByRole('status');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(where()).toBe('/app/games/peyvok-battle?id=new-1');
  });
});
