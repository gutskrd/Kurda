import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { renderApp, jsonResponse } from '../test/utils';
import { RealtimeProvider } from '../realtime/RealtimeProvider';
import type { RealtimeClient } from '../realtime/RealtimeClient';
import type { RealtimeEventEnvelope, RealtimeState } from '../realtime/events';
import { en } from '../i18n/en';
import { DmThread } from './DmThread';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

function Where(): React.JSX.Element {
  const loc = useLocation();
  return <span data-testid="where">{loc.pathname + loc.search}</span>;
}

function stub(): void {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'baran' } });
      if (url.includes('/chat/u-rojda/messages')) {
        return jsonResponse(200, {
          messages: [
            { id: 'm1', senderId: 'u-rojda', username: 'Rojda', avatarUrl: null, body: 'something unkind', kind: 'text', createdAt: '2026-10-14T10:00:00Z', deliveredAt: null, readAt: null },
          ],
        });
      }
      if (url.endsWith('/reports')) return jsonResponse(201, { id: 'r1', deduped: false });
      return jsonResponse(200, {});
    }),
  );
}

/** Report Rojda's message from its ⋯, block her on the done screen (and say yes), and close the sheet. */
async function reportAndBlock(): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: 'More about Rojda’s message' }));
  await userEvent.click(screen.getByRole('menuitem', { name: 'Report' }));
  await userEvent.click(screen.getByRole('button', { name: /Bullying or harassment/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Block Rojda' }));
  await userEvent.click(screen.getByRole('button', { name: 'Block' }));
  expect(await screen.findByText('Rojda is blocked.')).toBeInTheDocument();
}

describe('DmThread, after blocking from a report', () => {
  it('stays to show the done screen, then closes the conversation with the sheet', async () => {
    stub();
    renderApp(
      <>
        <DmThread otherId="u-rojda" otherName="Rojda" onSent={() => undefined} />
        <Where />
      </>,
      ['/app/messages?to=u-rojda&name=Rojda'],
    );
    await reportAndBlock();
    // still here: what happens next is worth reading
    expect(screen.getByTestId('where')).toHaveTextContent('to=u-rojda');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Done' }));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/app\/messages$/);
  });

  it('closes a docked conversation instead', async () => {
    stub();
    const onClose = vi.fn();
    renderApp(<DmThread otherId="u-rojda" otherName="Rojda" onSent={() => undefined} onClose={onClose} />);
    await reportAndBlock();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});

/** The thread with Rojda, where a sent message is answered by whatever `onSend` returns; `me` is the reader's account. */
function threadWhere(onSend: () => Promise<Response> | Response, me: Record<string, unknown> = { id: 'me', username: 'baran' }): { sent: string[] } {
  const sent: string[] = [];
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/me')) return jsonResponse(200, { user: me });
      if (url.includes('/chat/u-rojda/messages') && init?.method === 'POST') {
        sent.push(String((JSON.parse(String(init.body)) as { body: string }).body));
        return onSend();
      }
      if (url.includes('/chat/u-rojda/messages')) return jsonResponse(200, { messages: [] });
      return jsonResponse(200, {});
    }),
  );
  renderApp(<DmThread otherId="u-rojda" otherName="Rojda" onSent={() => undefined} />);
  return { sent };
}

const delivered = (body: string): Response =>
  jsonResponse(201, { id: 'm9', senderId: 'me', username: 'baran', avatarUrl: null, body, kind: 'text', createdAt: new Date().toISOString(), deliveredAt: null, readAt: null });

describe('DmThread, sending', () => {
  it('shows the message at once and empties the box, before the server has answered', async () => {
    let letGo: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (letGo = resolve));
    threadWhere(async () => {
      await held;
      return delivered('Silav!');
    });
    const box = await screen.findByRole('textbox', { name: 'Message' });
    await userEvent.type(box, 'Silav!');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));

    // in the thread already, not sent yet: it says so, and carries no mark of having been sent
    const bubble = screen.getByText('Silav!').closest('.bubble')!;
    expect(bubble).toHaveClass('is-sending');
    expect(screen.getByText('Sending…')).toBeInTheDocument();
    expect(document.querySelector('.chat-receipt')).toBeNull();
    expect(box).toHaveValue('');

    letGo();
    await vi.waitFor(() => expect(screen.getByText('Silav!').closest('.bubble')).not.toHaveClass('is-sending'));
    expect(screen.getAllByText('Silav!')).toHaveLength(1);
  });

  it('marks a message the server could not be reached for as not sent, and sends it again on Try again', async () => {
    let online = false;
    const { sent } = threadWhere(() => (online ? delivered('Tu çawa yî?') : jsonResponse(500, { code: 'INTERNAL', message: 'down' })));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Message' }), 'Tu çawa yî?');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Not sent')).toBeInTheDocument();
    const bubble = screen.getByText('Tu çawa yî?').closest('.bubble')!;
    expect(bubble).toHaveClass('is-failed');
    // never shown as sent
    expect(document.querySelector('.chat-receipt')).toBeNull();

    online = true;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await vi.waitFor(() => expect(screen.queryByText('Not sent')).not.toBeInTheDocument());
    expect(sent).toEqual(['Tu çawa yî?', 'Tu çawa yî?']);
    expect(screen.getAllByText('Tu çawa yî?')).toHaveLength(1);
  });

  it('gives the words back to the box when a message that did not go is cancelled', async () => {
    threadWhere(() => jsonResponse(500, { code: 'INTERNAL', message: 'down' }));
    const box = await screen.findByRole('textbox', { name: 'Message' });
    await userEvent.type(box, 'Spas');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Not sent');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Not sent')).not.toBeInTheDocument();
    expect(box).toHaveValue('Spas');
  });

  it('takes a message the server refuses out of the thread, and says why as it always has', async () => {
    threadWhere(() => jsonResponse(422, { code: 'CONTENT_BLOCKED', message: 'blocked' }));
    const box = await screen.findByRole('textbox', { name: 'Message' });
    await userEvent.type(box, 'tiştekî nebaş');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('That message wasn’t sent, because it looks like it breaks our rules.')).toBeInTheDocument();
    // not left in the thread as if it might still go, and nothing to try again
    expect(document.querySelector('.bubble')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    // the words are back where they were typed
    expect(box).toHaveValue('tiştekî nebaş');
  });

  it('sends on Enter at a keyboard, and leaves Enter as a new line on a touch screen', async () => {
    const { sent } = threadWhere(() => delivered('Rojbaş'));
    const box = await screen.findByRole('textbox', { name: 'Message' });
    expect(box).toHaveAttribute('enterkeyhint', 'send');
    await userEvent.type(box, 'Rojbaş{Enter}');
    await vi.waitFor(() => expect(sent).toEqual(['Rojbaş']));
  });
});

describe('DmThread, with someone under 18', () => {
  const teen = { id: 'me', username: 'baran', minor: true };

  it('says once how to stay safe in chats, and keeps it put away for that account', async () => {
    threadWhere(() => delivered('Silav'), teen);
    expect(await screen.findByRole('heading', { name: en['chat.safety.title'] })).toBeInTheDocument();
    expect(screen.getByText(en['chat.safety.body'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: en['chat.safety.ok'] }));
    expect(screen.queryByRole('heading', { name: en['chat.safety.title'] })).not.toBeInTheDocument();
    expect(localStorage.getItem('hevalo.chatSafety.dm.seen')).toBe('me');
    cleanup();

    threadWhere(() => delivered('Silav'), teen);
    await screen.findByRole('textbox', { name: 'Message' });
    expect(screen.queryByRole('heading', { name: en['chat.safety.title'] })).not.toBeInTheDocument();
  });

  it('shows an adult no such note', async () => {
    threadWhere(() => delivered('Silav'));
    await screen.findByRole('textbox', { name: 'Message' });
    expect(screen.queryByRole('heading', { name: en['chat.safety.title'] })).not.toBeInTheDocument();
  });

  it('says plainly why contact details were held back', async () => {
    threadWhere(() => jsonResponse(422, { code: 'CHAT_CONTACT', message: 'held' }), teen);
    const box = await screen.findByRole('textbox', { name: 'Message' });
    await userEvent.type(box, 'hejmara min 0612345678 e');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(en['error.code.chatContact'])).toBeInTheDocument();
    expect(document.querySelector('.bubble')).toBeNull();
  });
});

describe('the message box on a touch screen', () => {
  it('keeps Enter for a new line, and says so on the key', async () => {
    // a finger is the main pointer
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('pointer: coarse'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const { sent } = threadWhere(() => delivered('yek'));
    const box = await screen.findByRole('textbox', { name: 'Message' });
    expect(box).toHaveAttribute('enterkeyhint', 'enter');
    await userEvent.type(box, 'yek{Enter}du');
    expect(box).toHaveValue('yek\ndu');
    expect(sent).toEqual([]);
    vi.stubGlobal('matchMedia', undefined);
  });
});

describe('DmThread, who it is with and a first hello', () => {
  /** A thread with Rojda that the way in knew only by her id, as a link from outside the list does. */
  function linked(messages: unknown[], conversations: unknown[]): { sent: string[] } {
    const sent: string[] = [];
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'baran' } });
        if (url.endsWith('/chat/conversations')) return jsonResponse(200, { conversations });
        if (url.includes('/chat/u-rojda/messages') && init?.method === 'POST') {
          const body = String((JSON.parse(String(init.body)) as { body: string }).body);
          sent.push(body);
          return delivered(body);
        }
        if (url.includes('/chat/u-rojda/messages')) return jsonResponse(200, { messages });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<DmThread otherId="u-rojda" onSent={() => undefined} />);
    return { sent };
  }

  it('heads the thread with their name and that they are online, from the conversation list', async () => {
    linked([], [{ userId: 'u-rojda', username: 'Rojda', avatarUrl: 'https://img/r.png', online: true, lastMessage: '', lastAt: '2026-10-14T10:00:00Z', lastFromMe: false, unread: 0 }]);
    // the name comes from the conversation list when the address carries none
    const head = await screen.findByRole('button', { name: /Rojda/ });
    expect(within(head).getByText('Online')).toBeInTheDocument();
    expect(head.querySelector('img')?.getAttribute('src')).toBe('https://img/r.png');
    expect(screen.queryByText('Conversation')).toBeNull();
  });

  it('names them from their own messages when the list does not have them', async () => {
    linked([{ id: 'm1', senderId: 'u-rojda', username: 'Rojda', avatarUrl: null, body: 'silav', kind: 'text', createdAt: '2026-10-14T10:00:00Z', deliveredAt: null, readAt: null }], []);
    expect(await screen.findByRole('button', { name: 'Rojda' })).toBeInTheDocument();
  });

  it('offers a first hello in Kurdish in a conversation nobody has written in, and sends the one tapped', async () => {
    const { sent } = linked([], [{ userId: 'u-rojda', username: 'Rojda', avatarUrl: null, online: false, lastMessage: '', lastAt: '2026-10-14T10:00:00Z', lastFromMe: false, unread: 0 }]);
    expect(await screen.findByText('This is the start of your conversation with Rojda.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send “Silav! 👋”' }));
    // it is in the thread at once, as anything sent is, and the welcome has made way for it
    expect(await screen.findByText('Silav! 👋')).toBeInTheDocument();
    expect(sent).toEqual(['Silav! 👋']);
    expect(screen.queryByText('This is the start of your conversation with Rojda.')).toBeNull();
  });
});

/** A live connection whose events a test sends. */
function fakeRealtime(): { client: RealtimeClient; emit: (env: RealtimeEventEnvelope) => void } {
  const listeners = new Set<(env: RealtimeEventEnvelope) => void>();
  const fake = {
    state: 'idle' as RealtimeState,
    on(type: string, handler: (arg: unknown) => void) {
      if (type !== 'event') return () => undefined;
      listeners.add(handler as (env: RealtimeEventEnvelope) => void);
      return () => listeners.delete(handler as (env: RealtimeEventEnvelope) => void);
    },
    connect() {},
    destroy() {},
    join() {},
    leave() {},
    sendTyping: () => false,
  };
  return { client: fake as unknown as RealtimeClient, emit: (env) => act(() => listeners.forEach((h) => h(env))) };
}

describe('DmThread, reactions and unsending', () => {
  type Call = { url: string; method: string; body: unknown };
  const line = (id: string, senderId: string, body: string, more: Record<string, unknown> = {}) => ({
    id,
    senderId,
    username: senderId === 'me' ? 'baran' : 'Rojda',
    avatarUrl: null,
    body,
    kind: 'text',
    createdAt: '2026-10-14T10:00:00Z',
    deliveredAt: null,
    readAt: null,
    ...more,
  });

  function open(messages: unknown[], answer: (call: Call) => Response = () => jsonResponse(200, { ok: true })): { calls: Call[]; rt: ReturnType<typeof fakeRealtime> } {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    const calls: Call[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const call = { url, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? JSON.parse(init.body) : null };
        calls.push(call);
        if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'baran' } });
        if (call.method === 'GET' && url.includes('/chat/u-rojda/messages')) return jsonResponse(200, { messages });
        if (call.method === 'PUT' || call.method === 'DELETE') return answer(call);
        return jsonResponse(200, {});
      }),
    );
    const rt = fakeRealtime();
    renderApp(
      <RealtimeProvider client={rt.client}>
        <DmThread otherId="u-rojda" otherName="Rojda" onSent={() => undefined} />
      </RealtimeProvider>,
    );
    return { calls, rt };
  }

  /** Opens the menu of the message saying `words`, as a right click does. */
  async function menuOf(words: string): Promise<void> {
    const bubble = await screen.findByText(words);
    act(() => {
      bubble.closest('.bubble-line')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
  }

  it('reacts through the conversation’s own route, and shows the server’s count', async () => {
    const { calls } = open([line('m1', 'u-rojda', 'Silav')], () => jsonResponse(200, { reactions: [{ emoji: '🙏', count: 1, mine: true }] }));
    await menuOf('Silav');
    await userEvent.click(screen.getByRole('menuitemradio', { name: '🙏' }));
    expect(await screen.findByRole('button', { name: '🙏 1' })).toHaveAttribute('aria-pressed', 'true');
    expect(calls.find((c) => c.method === 'PUT')).toMatchObject({ body: { emoji: '🙏' } });
    expect(calls.find((c) => c.method === 'PUT')!.url).toMatch(/\/chat\/u-rojda\/messages\/m1\/reaction$/);
    // One of the six with a face goes without it from here.
    await menuOf('Silav');
    await userEvent.click(screen.getByRole('menuitemradio', { name: '😂' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'PUT').at(-1)).toMatchObject({ body: { emoji: '😂', plain: true } }));
  });

  it('shows what the other side changes as it happens, and nothing from another chat', async () => {
    const { rt } = open([line('m1', 'me', 'Ez hatim'), line('m2', 'u-rojda', 'Baş e')]);
    // Live changes count only once the thread knows who is reading, which can come after the messages.
    await waitFor(() => expect(screen.getByText('Ez hatim').closest('.chat-run')).toHaveClass('mine'));
    // Its listener can still be a moment behind on a busy machine; a change passed over alters nothing, so the first
    // is sent again until it lands.
    const heart: RealtimeEventEnvelope = { room: 'user:me', event: { type: 'dm_reaction', from: 'u-rojda', to: 'me', messageId: 'm1', emoji: '❤️', was: null } };
    await waitFor(() => {
      if (!screen.queryByRole('button', { name: /❤️/ })) rt.emit(heart);
      expect(screen.getByRole('button', { name: '❤️ 1' })).toHaveAttribute('aria-pressed', 'false');
    });
    rt.emit({ room: 'user:me', event: { type: 'dm_reaction', from: 'u-azad', to: 'me', messageId: 'm1', emoji: '😂', was: null } });
    expect(screen.queryByRole('button', { name: /😂/ })).not.toBeInTheDocument();
    rt.emit({ room: 'user:me', event: { type: 'dm_unsent', from: 'u-rojda', to: 'me', messageId: 'm2' } });
    expect(screen.queryByText('Baş e')).not.toBeInTheDocument();
    expect(screen.getByText('This message was unsent')).toBeInTheDocument();
  });

  it('unsends your own message after asking, and brings it back when the server refuses', async () => {
    let refuse = false;
    const { calls } = open([line('m1', 'me', 'Bibore')], () => (refuse ? jsonResponse(404, { code: 'MESSAGE_NOT_FOUND', message: 'gone' }) : jsonResponse(200, { ok: true })));
    await menuOf('Bibore');
    // Your own: nothing to report.
    expect(screen.queryByRole('menuitem', { name: 'Report' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Unsend' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Bibore')).toBeInTheDocument();

    refuse = true;
    await menuOf('Bibore');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Unsend' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Unsend' }));
    expect(await screen.findByText('Bibore')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/chat/u-rojda/messages/m1'))).toBe(true);

    refuse = false;
    await menuOf('Bibore');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Unsend' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Unsend' }));
    expect(screen.getByText('You unsent a message')).toBeInTheDocument();
    expect(screen.queryByText('Bibore')).not.toBeInTheDocument();
  });
});
