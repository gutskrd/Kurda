import { beforeAll, describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { API_URL } from '../lib/config';
import { MessageList } from './MessageList';
import { I18nProvider } from '../i18n/I18nProvider';
import { preloadCatalogue } from '../i18n/catalogues';

/** Local-time ISO, so the test does not depend on the runner's timezone. */
const at = (h: number, m: number): string => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

const msg = (id: string, senderId: string, body: string, iso: string, extra = {}) => ({
  id,
  senderId,
  body,
  createdAt: iso,
  ...extra,
});

/** jsdom has no PointerEvent: a mouse event that says what kind of pointer it was, and how far it moved. */
class TestPointerEvent extends MouseEvent {
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    Object.defineProperty(this, 'pointerType', { value: init.pointerType ?? 'mouse', configurable: true, writable: true });
    Object.defineProperty(this, 'movementX', { value: init.movementX ?? 0, configurable: true, writable: true });
    Object.defineProperty(this, 'movementY', { value: init.movementY ?? 0, configurable: true, writable: true });
  }
}
beforeAll(() => {
  if (!('PointerEvent' in window)) Object.defineProperty(window, 'PointerEvent', { value: TestPointerEvent, configurable: true });
});

/** MessageBody renders game-invite links, which are react-router Links. */
const show = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('MessageList', () => {
  it('draws a one-tap thanks as a line across the thread, never in a bubble', () => {
    show(
      <MessageList
        messages={[
          msg('1', 'u2', 'hello', at(10, 0), { username: 'zana' }),
          msg('2', 'u2', 'Spas! 💛', at(10, 1), { username: 'zana', kind: 'thanks' }),
        ]}
        myId="me"
        renderEvent={(m) => <span>thanks line {m.id}</span>}
      />,
    );
    const line = screen.getByText('thanks line 2');
    expect(line.closest('.chat-event')).not.toBeNull();
    expect(line.closest('.bubble')).toBeNull();
    // its stored stand-in text is not shown as words someone wrote
    expect(screen.queryByText('Spas! 💛')).toBeNull();
  });

  it('shows a sticker from the phone app by itself, takes your own back, and names one it does not know', async () => {
    const onUnsend = vi.fn();
    show(
      <MessageList
        messages={[
          msg('1', 'me', null as never, at(10, 0), { kind: 'sticker', sticker: 'tulips' }),
          msg('2', 'u2', null as never, at(10, 5), { username: 'zana', kind: 'sticker', sticker: 'from-later' }),
          msg('3', 'u2', null as never, at(10, 6), { username: 'zana', kind: 'sticker', sticker: 'own:6f0a2f8e-3f1c-4a55-9d0c-0a4f8f3f2b11' }),
        ]}
        myId="me"
        onUnsend={onUnsend}
      />,
    );
    const picture = screen.getByRole('img', { name: 'Sticker: Tulips' });
    expect(picture.getAttribute('src')).toBe('/paper-stickers/tulips.webp');
    expect(picture.closest('.bubble')!.className).toContain('is-sticker');
    expect(screen.getByText('Sticker')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Sticker: Homemade sticker' }).getAttribute('src')).toBe(`${API_URL}/stickers/6f0a2f8e-3f1c-4a55-9d0c-0a4f8f3f2b11`);
    fireEvent.contextMenu(picture);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Unsend' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Unsend' }));
    expect(onUnsend).toHaveBeenCalledWith(expect.objectContaining({ id: '1' }));
  });

  it('names a group sender once per burst, not once per message, and prints the name', () => {
    show(
      <MessageList
        messages={[
          msg('1', 'u2', 'first', at(10, 0), { username: 'zana' }),
          msg('2', 'u2', 'second', at(10, 1), { username: 'zana' }),
          msg('3', 'u2', 'third', at(10, 2), { username: 'zana' }),
        ]}
        myId="me"
        named
      />,
    );
    expect(screen.getAllByText('zana')).toHaveLength(1);
    // in a group the side alone does not say who: the name is there to be read
    expect(screen.getByText('zana').className).not.toContain('sr-only');
    expect(screen.getByText('first')).toBeInTheDocument();
    expect(screen.getByText('third')).toBeInTheDocument();
  });

  it('prints the name a sender chose over their run, and opens their profile by their username', async () => {
    const onOpenProfile = vi.fn();
    show(
      <MessageList messages={[msg('1', 'u2', 'hi', at(10, 0), { username: 'zana', displayName: 'Zana Amed' })]} myId="me" named onOpenProfile={onOpenProfile} />,
    );
    expect(screen.getByText('Zana Amed').className).not.toContain('sr-only');
    expect(screen.queryByText('zana')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Zana Amed.s profile/i }));
    expect(onOpenProfile).toHaveBeenCalledWith('u2', 'zana');
  });

  it('says who wrote a run in a conversation of two, to a screen reader only', () => {
    // their side and colour say it to the eye; a reader who cannot see those still hears the name
    show(<MessageList messages={[msg('1', 'u2', 'hello', at(10, 0), { username: 'zana' })]} myId="me" />);
    expect(screen.getByText('zana').className).toContain('sr-only');
    expect(screen.getByText('hello')).toBeInTheDocument();
  });

  it('says a run is yours to a screen reader, and prints no label over it, in a group either', () => {
    show(<MessageList messages={[msg('1', 'me', 'mine', at(10, 0), { username: 'rojhat' })]} myId="me" named />);
    expect(screen.getByText('You').className).toContain('sr-only');
  });

  it('shows one avatar per burst, and none on your own', () => {
    const { container } = show(
      <MessageList
        messages={[
          msg('1', 'u2', 'a', at(10, 0), { username: 'zana', avatarUrl: 'https://img/z.png' }),
          msg('2', 'u2', 'b', at(10, 1), { username: 'zana', avatarUrl: 'https://img/z.png' }),
          msg('3', 'me', 'mine', at(10, 30), { username: 'rojhat' }),
        ]}
        myId="me"
      />,
    );
    // two bubbles from zana, one avatar — a face beside every line is noise
    expect(container.querySelectorAll('.chat-run-avatar')).toHaveLength(1);
    expect(container.querySelector('.chat-run-avatar img')?.getAttribute('src')).toBe('https://img/z.png');
  });

  it('opens a profile from the avatar', async () => {
    const onOpenProfile = vi.fn();
    show(
      <MessageList
        messages={[msg('1', 'u2', 'hi', at(10, 0), { username: 'zana' })]}
        myId="me"
        onOpenProfile={onOpenProfile}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /zana.s profile/i }));
    expect(onOpenProfile).toHaveBeenCalledWith('u2', 'zana');
  });

  it('marks your own run so it can be aligned and coloured differently', () => {
    const { container } = show(
      <MessageList messages={[msg('1', 'me', 'mine', at(10, 0)), msg('2', 'u2', 'theirs', at(10, 30))]} myId="me" />,
    );
    const runs = [...container.querySelectorAll('.chat-run')];
    expect(runs).toHaveLength(2);
    expect(runs[0]!.className).toContain('mine');
    expect(runs[1]!.className).not.toContain('mine');
  });

  it('gives only the last bubble of a burst a tail, and says which bubble is first and which last', () => {
    const { container } = show(
      <MessageList messages={[msg('1', 'u2', 'a', at(10, 0)), msg('2', 'u2', 'b', at(10, 1)), msg('3', 'u2', 'c', at(10, 2))]} myId="me" />,
    );
    const bubbles = [...container.querySelectorAll('.bubble')];
    expect(bubbles).toHaveLength(3);
    expect(bubbles[0]!.className).not.toContain('bubble-tail');
    expect(bubbles[2]!.className).toContain('bubble-tail');
    // the corners between two bubbles of a run are tightened by these
    expect(bubbles.map((b) => [b.classList.contains('is-first'), b.classList.contains('is-last')])).toEqual([[true, false], [false, false], [false, true]]);
  });

  it('prints the time where a moment of the conversation ends, and keeps every other run’s for a screen reader', () => {
    const { container } = show(
      <MessageList
        messages={[
          // a quick exchange, a pause of an hour, and one more
          msg('1', 'u2', 'a', at(10, 0)),
          msg('2', 'me', 'b', at(10, 1)),
          msg('3', 'u2', 'c', at(10, 2)),
          msg('4', 'me', 'd', at(11, 30)),
        ]}
        myId="me"
      />,
    );
    const metas = [...container.querySelectorAll('.chat-run-meta')];
    expect(metas).toHaveLength(4);
    // the last run before the pause, and the last of the day
    expect(metas.map((m) => !m.classList.contains('sr-only'))).toEqual([false, false, true, true]);
    expect([...container.querySelectorAll('.chat-run')].map((r) => r.classList.contains('has-meta'))).toEqual([false, false, true, true]);
    // a bubble says its own time to a pointer resting on it
    expect(container.querySelector('.bubble')?.getAttribute('title')).toBeTruthy();
  });

  it('shows one to three emoji on their own large, without a bubble', () => {
    const { container } = show(
      <MessageList messages={[msg('1', 'u2', '❤️', at(10, 0)), msg('2', 'u2', 'spas ❤️', at(10, 1)), msg('3', 'me', '👋🏽 😄', at(10, 30))]} myId="me" />,
    );
    const bubbles = [...container.querySelectorAll('.bubble')];
    expect(bubbles.map((b) => b.classList.contains('is-emoji'))).toEqual([true, false, true]);
  });

  it('shows one timestamp per burst rather than one per message', () => {
    const { container } = show(
      <MessageList
        messages={[msg('1', 'u2', 'a', at(10, 0)), msg('2', 'u2', 'b', at(10, 1)), msg('3', 'u2', 'c', at(10, 2))]}
        myId="me"
      />,
    );
    expect(container.querySelectorAll('.chat-run-meta')).toHaveLength(1);
    expect(container.querySelectorAll('time')).toHaveLength(1);
  });

  it('separates days', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(22, 0, 0, 0);
    show(
      <MessageList messages={[msg('1', 'u2', 'old', yesterday.toISOString()), msg('2', 'u2', 'new', at(9, 0))]} myId="me" />,
    );
    expect(screen.getByText('Yesterday')).toBeInTheDocument();
    expect(screen.getByText('Today')).toBeInTheDocument();
  });

  it('keeps each day and its date in a box of its own, so one day’s sticky date leaves with that day', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(22, 0, 0, 0);
    const { container } = show(
      <MessageList messages={[msg('1', 'u2', 'old', yesterday.toISOString()), msg('2', 'u2', 'new', at(9, 0))]} myId="me" />,
    );
    const days = [...container.querySelectorAll('.chat-day-group')];
    expect(days).toHaveLength(2);
    expect(days.map((d) => d.querySelector('.chat-day')?.textContent)).toEqual(['Yesterday', 'Today']);
    expect(days[0]).toHaveTextContent('old');
    expect(days[0]).not.toHaveTextContent('new');
  });

  /** Month and weekday names come from `toLocaleDateString`, which uses the browser language unless given a locale. */
  it('separates days in the reader’s language', async () => {
    localStorage.setItem('hevalo_locale', 'de');
    await preloadCatalogue();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(22, 0, 0, 0);
    render(
      <MemoryRouter>
        <I18nProvider>
          <MessageList
            messages={[msg('1', 'u2', 'alt', yesterday.toISOString()), msg('2', 'me', 'neu', at(9, 0))]}
            myId="me"
          />
        </I18nProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText('Gestern')).toBeInTheDocument();
    expect(screen.getByText('Heute')).toBeInTheDocument();
    // and the run label, which is the other word it owns
    expect(screen.getByText('Du')).toBeInTheDocument();
    localStorage.clear();
  });

  it('renders a deleted group message as a tombstone, not its body', () => {
    show(
      <MessageList
        messages={[msg('1', 'u2', 'the original text', at(10, 0), { username: 'zana', deleted: true })]}
        myId="me"
      />,
    );
    expect(screen.getByText('message deleted')).toBeInTheDocument();
    expect(screen.queryByText('the original text')).not.toBeInTheDocument();
  });

  it('renders a status only against your own run', () => {
    show(
      <MessageList
        messages={[msg('1', 'me', 'mine', at(10, 0)), msg('2', 'u2', 'theirs', at(10, 30))]}
        myId="me"
        renderStatus={() => <span data-testid="receipt">Read</span>}
      />,
    );
    expect(screen.getAllByTestId('receipt')).toHaveLength(1);
  });

  it('lets the thread draw a card, with no bubble of its own around it', () => {
    const { container } = show(
      <MessageList
        messages={[
          msg('1', 'u2', null as unknown as string, at(10, 0), { username: 'zana', kind: 'game', game: { game: 'wordle-battle', lobbyId: 'b1' } }),
          msg('2', 'u2', 'see you there', at(10, 1), { username: 'zana' }),
        ]}
        myId="me"
        renderBody={(m) => ((m as { kind?: string }).kind === 'game' ? <span>the game card</span> : undefined)}
      />,
    );
    expect(screen.getByText('the game card').closest('.bubble')).toHaveClass('is-card');
    // anything the thread does not draw is still text
    expect(screen.getByText('see you there').closest('.bubble')).not.toHaveClass('is-card');
    expect(container.querySelectorAll('.bubble')).toHaveLength(2);
  });

  it('renders nothing for an empty thread', () => {
    const { container } = show(<MessageList messages={[]} myId="me" />);
    expect(container.querySelectorAll('.chat-run')).toHaveLength(0);
    expect(container.querySelectorAll('.chat-day')).toHaveLength(0);
  });

  /** Reporting is in a message’s options, reached by keyboard through a button hidden until focused; never on your own. */
  it('offers Report among other people’s messages’ options, and only theirs', async () => {
    const onReport = vi.fn();
    show(
      <MessageList
        messages={[
          msg('1', 'u2', 'mean thing', at(10, 0), { username: 'zana' }),
          msg('2', 'me', 'my reply', at(10, 1), { username: 'me' }),
        ]}
        myId="me"
        onReport={onReport}
      />,
    );
    const menus = screen.getAllByRole('button', { name: /More about zana’s message/ });
    expect(menus).toHaveLength(1);
    await userEvent.click(menus[0]!);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Report' }));
    expect(onReport).toHaveBeenCalledWith(expect.objectContaining({ id: '1' }));
  });

  it('lets the thread draw a message that is more than text', () => {
    show(
      <MessageList
        messages={[{ id: '1', senderId: 'u2', body: null, createdAt: at(10, 0), username: 'zana', kind: 'gift' as const }]}
        myId="me"
        renderBody={(m) => (m.kind === 'gift' ? <span>a wrapped present</span> : undefined)}
      />,
    );
    expect(screen.getByText('a wrapped present').closest('.bubble')).toHaveClass('is-card');
  });

  /* A long press or right-click opens the options (Copy, and Report for others’ messages); a moving finger scrolls. */
  it('opens a message’s options when it is held, with Copy and Report', async () => {
    vi.useFakeTimers();
    try {
      const { container } = show(<MessageList messages={[msg('1', 'u2', 'silav', at(10, 0), { username: 'zana' })]} myId="me" onReport={vi.fn()} />);
      const line = container.querySelector('.bubble-line')!;
      // no visible ⋯ in the thread
      expect(container.querySelector('.msg-menu-btn')).toBeNull();
      fireEvent.pointerDown(line, { pointerType: 'touch' });
      expect(line).toHaveClass('is-pressing');
      act(() => vi.advanceTimersByTime(500));
      expect(screen.getByRole('menuitem', { name: 'Copy' })).toBeInTheDocument();
      expect(screen.getByRole('menuitem', { name: 'Report' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens nothing for a finger that scrolls', () => {
    vi.useFakeTimers();
    try {
      const { container } = show(<MessageList messages={[msg('1', 'u2', 'silav', at(10, 0), { username: 'zana' })]} myId="me" onReport={vi.fn()} />);
      const line = container.querySelector('.bubble-line')!;
      fireEvent.pointerDown(line, { pointerType: 'touch' });
      fireEvent.pointerMove(line, { pointerType: 'touch', movementY: 12 });
      act(() => vi.advanceTimersByTime(800));
      expect(screen.queryByRole('menu')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('copies your own message from a right click, and says it did', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { container } = show(<MessageList messages={[msg('1', 'me', 'my words', at(10, 0), { username: 'me' })]} myId="me" onReport={vi.fn()} />);
    fireEvent.contextMenu(container.querySelector('.bubble-line')!);
    // your own message: nothing to report, only its words to copy
    expect(screen.queryByRole('menuitem', { name: 'Report' })).toBeNull();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith('my words');
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('lets only messages that arrive while the thread is open rise in', () => {
    const opened = [msg('a', 'u2', 'Silav', at(9, 0)), msg('b', 'me', 'Silav!', at(9, 1))];
    const { container, rerender } = show(<MessageList messages={opened} myId="me" />);
    expect(container.querySelectorAll('.bubble.is-arriving')).toHaveLength(0);

    // older history above, a reply from her, and one of mine still on its way
    const later = [
      msg('z', 'u2', 'Older', at(8, 0)),
      ...opened,
      msg('c', 'u2', 'Çawa yî?', at(9, 2)),
      msg('local:1', 'me', 'Baş im', at(9, 3), { pending: 'sending' }),
    ];
    rerender(<MemoryRouter><MessageList messages={later} myId="me" /></MemoryRouter>);
    const arriving = [...container.querySelectorAll('.bubble.is-arriving')].map((b) => b.textContent);
    expect(arriving).toEqual(['Çawa yî?', 'Baş im']);

    // mine comes back confirmed under the server’s id: it is already on screen, so it does not rise again
    const confirmed = [...later.slice(0, 4), msg('d', 'me', 'Baş im', at(9, 3))];
    rerender(<MemoryRouter><MessageList messages={confirmed} myId="me" /></MemoryRouter>);
    expect([...container.querySelectorAll('.bubble.is-arriving')].map((b) => b.textContent)).toEqual(['Çawa yî?']);
  });
});

describe('MessageList answers', () => {
  const asked = { id: '1', open: true, senderId: 'u2', username: 'zana', displayName: 'Zana', kind: 'text' as const, body: 'Tu yê bêyî?', sticker: null };

  it('shows the message one answers over it, or that it is gone', () => {
    const { container } = show(
      <MessageList
        messages={[
          msg('2', 'me', 'Belê', at(10, 0), { replyTo: asked }),
          msg('3', 'u2', 'Baş e', at(10, 1), { username: 'zana', replyTo: { ...asked, id: '2', senderId: 'me', username: 'me', displayName: null, body: 'Belê' } }),
          msg('4', 'u2', 'Na', at(10, 2), { username: 'zana', replyTo: { ...asked, open: false, senderId: null, username: null, displayName: null, kind: null, body: null } }),
        ]}
        myId="me"
      />,
    );
    expect([...container.querySelectorAll('.bubble-quote')].map((q) => q.textContent)).toEqual(['ZanaTu yê bêyî?', 'YouBelê', 'This message is gone.']);
  });
});

describe('MessageList reactions and unsending', () => {
  const heart = [{ emoji: '❤️' as const, count: 2, mine: true }];

  it('puts a reaction on from a message’s options, the reader’s own marked in the row', async () => {
    const onReact = vi.fn();
    const { container } = show(
      <MessageList messages={[msg('1', 'u2', 'silav', at(10, 0), { username: 'zana', reactions: heart })]} myId="me" onReact={onReact} />,
    );
    fireEvent.contextMenu(container.querySelector('.bubble-line')!);
    const row = screen.getByRole('group', { name: 'React' });
    expect(row.querySelectorAll('[role="menuitemradio"]')).toHaveLength(9);
    expect(screen.getByRole('menuitemradio', { name: '❤️' })).toHaveAttribute('aria-checked', 'true');
    // the row opens on the reader’s own reaction
    expect(screen.getByRole('menuitemradio', { name: '❤️' })).toHaveFocus();
    await userEvent.click(screen.getByRole('menuitemradio', { name: '😂' }));
    expect(onReact).toHaveBeenLastCalledWith(expect.objectContaining({ id: '1' }), '😂');
    expect(screen.queryByRole('menu')).toBeNull();
    // the same one again takes it off
    fireEvent.contextMenu(container.querySelector('.bubble-line')!);
    await userEvent.click(screen.getByRole('menuitemradio', { name: '❤️' }));
    expect(onReact).toHaveBeenLastCalledWith(expect.objectContaining({ id: '1' }), null);
  });

  it('shows the reactions under a message, and a tap on a chip toggles the reader’s own', async () => {
    const onReact = vi.fn();
    show(
      <MessageList
        messages={[msg('1', 'u2', 'silav', at(10, 0), { username: 'zana', reactions: [...heart, { emoji: '😂', count: 1, mine: false }] })]}
        myId="me"
        onReact={onReact}
      />,
    );
    const chips = screen.getByRole('group', { name: 'Reactions' });
    expect(chips.textContent).toBe('❤️2😂');
    const mine = screen.getByRole('button', { name: '❤️ 2' });
    expect(mine).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(mine);
    expect(onReact).toHaveBeenLastCalledWith(expect.objectContaining({ id: '1' }), null);
    await userEvent.click(screen.getByRole('button', { name: '😂 1' }));
    expect(onReact).toHaveBeenLastCalledWith(expect.objectContaining({ id: '1' }), '😂');
  });

  it('only shows the reactions where the reader cannot react', () => {
    const { container } = show(<MessageList messages={[msg('1', 'u2', 'silav', at(10, 0), { username: 'zana', reactions: heart })]} myId="me" />);
    expect(screen.getByRole('img', { name: '❤️ 2' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '❤️ 2' })).toBeNull();
    fireEvent.contextMenu(container.querySelector('.bubble-line')!);
    expect(screen.queryByRole('group', { name: 'React' })).toBeNull();
  });

  it('unsends your own words after a confirming step, and never anyone else’s', async () => {
    const onUnsend = vi.fn();
    const { container } = show(
      <MessageList
        messages={[msg('1', 'u2', 'theirs', at(10, 0), { username: 'zana' }), msg('2', 'me', 'oops', at(10, 1), { username: 'me' })]}
        myId="me"
        onUnsend={onUnsend}
      />,
    );
    const [theirs, mine] = container.querySelectorAll('.bubble-line');
    fireEvent.contextMenu(theirs!);
    expect(screen.queryByRole('menuitem', { name: 'Unsend' })).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });

    fireEvent.contextMenu(mine!);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Unsend' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Unsend this message?' });
    expect(confirm).toHaveAccessibleDescription('It will disappear for everyone in this chat.');
    // the safe way out has focus, and leads back to the options
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onUnsend).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Unsend' }));
    await userEvent.click(screen.getByRole('button', { name: 'Unsend' }));
    expect(onUnsend).toHaveBeenCalledWith(expect.objectContaining({ id: '2' }));
  });

  it('offers no unsending for a card, which stays what it was', () => {
    const { container } = show(
      <MessageList
        messages={[{ id: '1', senderId: 'me', body: null, createdAt: at(10, 0), username: 'me', kind: 'gift' as const }]}
        myId="me"
        onUnsend={vi.fn()}
        onReact={vi.fn()}
        renderBody={() => <span>a wrapped present</span>}
      />,
    );
    fireEvent.contextMenu(container.querySelector('.bubble-line')!);
    expect(screen.getByRole('group', { name: 'React' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Unsend' })).toBeNull();
  });

  it('says quietly who took a message back, with no options and no reactions', () => {
    const { container } = show(
      <MessageList
        messages={[
          msg('1', 'u2', '', at(10, 0), { username: 'zana', deleted: true, unsent: true, reactions: heart }),
          msg('2', 'me', '', at(10, 1), { username: 'me', deleted: true, unsent: true }),
        ]}
        myId="me"
        onReact={vi.fn()}
        onUnsend={vi.fn()}
      />,
    );
    expect(screen.getByText('This message was unsent').closest('.bubble')).toHaveClass('is-removed');
    expect(screen.getByText('You unsent a message')).toBeInTheDocument();
    expect(container.querySelector('.bubble-line')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Reactions' })).toBeNull();
  });

  it('moves through the options with the arrow keys, and Escape gives focus back', async () => {
    show(<MessageList messages={[msg('1', 'u2', 'silav', at(10, 0), { username: 'zana' })]} myId="me" onReact={vi.fn()} onReport={vi.fn()} />);
    const options = screen.getByRole('button', { name: /More about zana’s message/ });
    await userEvent.click(options);
    expect(screen.getByRole('menuitemradio', { name: '😍' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('menuitemradio', { name: '✌️' })).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('menuitem', { name: 'Report' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitemradio', { name: '😍' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(options).toHaveFocus();
  });
});
