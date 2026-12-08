import { beforeAll, describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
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
