// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { memoryStore } from '../keyboard/deviceStore';
import { CHAT_DRAFTS_KEY, dmDraft, forgetChatDrafts, groupDraft, resetChatDrafts, useChatDraft } from './drafts';

let store: ReturnType<typeof memoryStore>;
beforeEach(() => {
  store = memoryStore();
  resetChatDrafts(store);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** A conversation's field, as the chat screens hold it. */
function Field({ who, place }: { who: string | null; place: string }): React.JSX.Element {
  const [text, setText] = useChatDraft(who, place);
  return (
    <>
      <input aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} />
      <button onClick={() => setText('')}>Send</button>
    </>
  );
}

const settle = () => act(async () => new Promise((done) => setTimeout(done, 0)));

describe('words typed into a conversation', () => {
  it('are still there on coming back, until they are sent', async () => {
    render(<Field who="me" place={dmDraft('u2')} />);
    await settle();
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Ez ê sibê' } });
    cleanup();
    render(<Field who="me" place={dmDraft('u2')} />);
    expect((screen.getByLabelText('Message') as HTMLInputElement).value).toBe('Ez ê sibê');
    fireEvent.click(screen.getByText('Send'));
    cleanup();
    render(<Field who="me" place={dmDraft('u2')} />);
    expect((screen.getByLabelText('Message') as HTMLInputElement).value).toBe('');
  });

  it('are kept apart by conversation', async () => {
    render(<Field who="me" place={dmDraft('u2')} />);
    await settle();
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Silav' } });
    cleanup();
    render(<Field who="me" place={groupDraft('g1')} />);
    expect((screen.getByLabelText('Message') as HTMLInputElement).value).toBe('');
  });

  it('come back after the app was closed, for the account that typed them and no other', async () => {
    vi.useFakeTimers();
    render(<Field who="me" place={dmDraft('u2')} />);
    await act(async () => undefined);
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Şev baş' } });
    await act(async () => vi.advanceTimersByTime(1000));
    expect(JSON.parse(store.data.get(CHAT_DRAFTS_KEY)!).who).toBe('me');
    cleanup();
    vi.useRealTimers();

    // A fresh start of the app: nothing in memory, the phone's storage as it was left.
    resetChatDrafts(store);
    render(<Field who="me" place={dmDraft('u2')} />);
    await settle();
    expect((screen.getByLabelText('Message') as HTMLInputElement).value).toBe('Şev baş');
    cleanup();

    resetChatDrafts(store);
    render(<Field who="someone-else" place={dmDraft('u2')} />);
    await settle();
    expect((screen.getByLabelText('Message') as HTMLInputElement).value).toBe('');
  });

  it('are gone after signing out', async () => {
    render(<Field who="me" place={dmDraft('u2')} />);
    await settle();
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Silav' } });
    cleanup();
    await forgetChatDrafts();
    render(<Field who="me" place={dmDraft('u2')} />);
    await settle();
    expect((screen.getByLabelText('Message') as HTMLInputElement).value).toBe('');
    expect(store.data.has(CHAT_DRAFTS_KEY)).toBe(false);
  });
});
