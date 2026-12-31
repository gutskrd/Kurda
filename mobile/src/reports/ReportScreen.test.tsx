// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('./testing/svg'));
vi.mock('expo-secure-store', () => import('./testing/stubs'));
vi.mock('expo-linear-gradient', () => import('./testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('./testing/stubs'));
vi.mock('../auth/AuthContext', () => import('./testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { useState } from 'react';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Alert, Linking } from 'react-native';
import { HELPLINE_URL, type ReportCategory, type ReportReceipt } from '@kurda/shared';
import { accountChanged } from '../auth/accountReset';
import { en } from '../i18n/catalogues/en';
import { navigation, refocus } from '../play/testing/navigation';
import { onSnack } from '../theme/snack';
import { fail, fakeClient, ok, testAuth } from './testing/auth';
import { renderWithProviders } from './testing/harness';
import { patchReactNativeWeb } from './testing/rnWebPatches';
import { requestFor, useReport, type ReportAsk } from './ask';
import { PlayerReportButton } from './PlayerReportButton';
import { ReportReasonScreen } from './ReportReasonScreen';
import { ReportScreen } from './ReportScreen';

patchReactNativeWeb();

const receipt = (over: Partial<ReportReceipt> = {}): ReportReceipt => ({
  report: {
    id: 'r1',
    targetType: 'dm_message',
    category: 'harassment',
    status: 'open',
    targetLabel: null,
    createdAt: '2026-10-13T10:00:00.000Z',
    closedAt: null,
    canAppeal: false,
    caseId: 'c1',
  },
  deduped: false,
  ...over,
});

const onExit = vi.fn();
const onDone = vi.fn();
const onMine = vi.fn();

/** Both pages, the second in place of the first once a reason is chosen, as the navigator pushes it. */
function Pages({ ask, id }: { ask: ReportAsk; id: string }): React.JSX.Element {
  const [why, setWhy] = useState<ReportCategory | null>(null);
  if (why === null) return <ReportScreen ask={ask} onExit={onExit} onWhy={setWhy} />;
  return <ReportReasonScreen id={id} ask={ask} why={why} onExit={() => setWhy(null)} onDone={onDone} onMine={onMine} />;
}
const show = (ask: ReportAsk, id = 'a1') => renderWithProviders(<Pages ask={ask} id={id} />);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const NOTE = en['report.noteLabel'];
const SPAM = en['report.category.spam'];
const HARASSMENT = en['report.category.harassment'];
const thanks = () => screen.findByText(en['report.done.title']);
/** Answers a question that is asked with its red button, or its way out. */
const answering = (style: 'destructive' | 'cancel') =>
  vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.find((b) => b.style === style)?.onPress?.());

beforeEach(() => {
  for (const spy of [onExit, onDone, onMine, navigation.navigate]) spy.mockReset();
});
afterEach(() => {
  cleanup();
  act(() => accountChanged());
  vi.restoreAllMocks();
});

describe('the report pages', () => {
  it('ask why, then for a note nobody has to write, then thank', async () => {
    const client = fakeClient({ 'POST /reports': ok(receipt()) });
    testAuth.client = client;
    show({ target: { type: 'dm_message', messageId: 'm1' } });
    expect(screen.getByText('Why are you reporting this?')).toBeTruthy();
    expect(screen.getByText(en['report.private'])).toBeTruthy();
    // The most urgent reasons come first, in plain words; a message is not a post, so not liking it is no answer.
    const reasons = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(reasons.indexOf(en['report.category.childSafety'])).toBeLessThan(reasons.indexOf(HARASSMENT));
    expect(reasons.indexOf(HARASSMENT)).toBeLessThan(reasons.indexOf(en['report.category.copyright']));
    expect(screen.queryByText(en['report.dislike'])).toBeNull();

    press(HARASSMENT);
    expect(screen.getByText(`You chose: ${HARASSMENT}`)).toBeTruthy();
    press('Send report');
    await thanks();
    expect(client.calls).toContainEqual({ method: 'POST', path: '/reports', body: { targetType: 'dm_message', targetId: 'm1', category: 'harassment' } });
    // Nobody to block or mute and nothing to leave, so none of it is offered.
    expect(screen.queryAllByRole('switch')).toHaveLength(0);
    press('My reports');
    expect(onMine).toHaveBeenCalledTimes(1);
    press('Done');
    press('Close');
    expect(onDone).toHaveBeenCalledTimes(2);
  });

  it('show where to find help first when someone may hurt themselves', async () => {
    const client = fakeClient({ 'POST /reports': ok(receipt({ help: { url: HELPLINE_URL } })) });
    testAuth.client = client;
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    show({ target: { type: 'user', userId: 'u2' }, name: 'Rojda' });
    expect(screen.getByText('Why are you reporting Rojda?')).toBeTruthy();
    press(en['report.category.selfHarm']);
    expect(screen.getByText(en['report.help.title'])).toBeTruthy();
    expect(screen.queryByText('Send report')).toBeNull();
    press('Find a helpline');
    expect(open).toHaveBeenCalledWith(HELPLINE_URL);
    press('Continue the report');
    fireEvent.change(screen.getByLabelText(NOTE), { target: { value: '  they said goodbye  ' } });
    press('Send report');
    await thanks();
    expect(client.calls[0]?.body).toEqual({ targetType: 'user', targetId: 'u2', category: 'self_harm', note: 'they said goodbye' });
    // And once more at the end.
    press('Find a helpline');
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('let a post just not be liked: nothing is filed, the page closes and the foot of the screen answers', async () => {
    const client = fakeClient({ 'POST /posts/library/p1/not-interested': ok({}) });
    testAuth.client = client;
    const snack = vi.fn();
    const stop = onSnack(snack);
    show({ target: { type: 'library_post', postId: 'p1' }, post: { targetType: 'library', id: 'p1', authorId: 'u3', authorName: 'Azad' } });
    press('I don’t like it');
    expect(onExit).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(snack).toHaveBeenCalledTimes(1));
    expect(snack.mock.calls[0]![0]).toMatchObject({ icon: 'check-circle-fill', action: { label: 'Undo' } });
    expect(client.calls.map((c) => c.path)).toEqual(['/posts/library/p1/not-interested']);
    stop();
  });

  it('offer to mute, block and leave at the end, and ask before they block', async () => {
    const client = fakeClient({
      'POST /reports': ok(receipt()),
      'PUT /me/mutes/u3': ok({}),
      'DELETE /me/mutes/u3': ok({}),
      'POST /friends/u3/block': ok({ blocked: true }),
      'DELETE /friends/u3/block': ok({ blocked: false }),
      'POST /groups/g1/leave': ok({ ok: true }),
    });
    testAuth.client = client;
    show({
      target: { type: 'library_post', postId: 'p1' },
      post: { targetType: 'library', id: 'p1', authorId: 'u3', authorName: 'Azad' },
      blockable: { userId: 'u3', name: 'Azad' },
      leavable: { groupId: 'g1', name: 'Newroz club' },
    });
    press(SPAM);
    press('Send report');
    await thanks();
    const block = () => screen.getByRole('switch', { name: 'Block Azad' });
    const mute = () => screen.getByRole('switch', { name: 'Mute Azad' });
    const sent = () => client.calls.slice(1).map((c) => `${c.method} ${c.path}`);

    const refused = answering('cancel');
    fireEvent.click(block());
    expect(refused).toHaveBeenCalledWith('Block Azad?', expect.any(String), expect.any(Array));
    expect(block().getAttribute('aria-checked')).toBe('false');
    refused.mockRestore();

    answering('destructive');
    fireEvent.click(block());
    expect(block().getAttribute('aria-checked')).toBe('true');
    fireEvent.click(mute());
    expect(mute().getAttribute('aria-checked')).toBe('true');
    await waitFor(() => expect(sent()).toEqual(['POST /friends/u3/block', 'PUT /me/mutes/u3']));
    // Taken back as easily.
    fireEvent.click(mute());
    await waitFor(() => expect(sent()).toContain('DELETE /me/mutes/u3'));

    press('Leave Newroz club');
    expect(screen.getByText('You left the group')).toBeTruthy();
    await waitFor(() => expect(sent()).toContain('POST /groups/g1/leave'));
  });

  it('take a block or a leave back, with the reason, when it is refused', async () => {
    let answerBlock: (res: unknown) => void = () => undefined;
    testAuth.client = fakeClient({
      'POST /reports': ok(receipt()),
      'POST /friends/u3/block': () => new Promise((resolve) => (answerBlock = resolve)) as never,
      'POST /groups/g1/leave': fail({ kind: 'client', status: 403, code: 'OWNER_CANNOT_LEAVE', message: 'owner' }),
    });
    show({ target: { type: 'group_message', messageId: 'm9' }, blockable: { userId: 'u3', name: 'Azad' }, leavable: { groupId: 'g1', name: 'Newroz club' } });
    press(SPAM);
    press('Send report');
    await thanks();
    answering('destructive');
    const block = () => screen.getByRole('switch', { name: 'Block Azad' });
    fireEvent.click(block());
    // Before the server has answered.
    expect(block().getAttribute('aria-checked')).toBe('true');
    answerBlock(fail({ kind: 'network', message: 'offline' }));
    await waitFor(() => expect(block().getAttribute('aria-checked')).toBe('false'));
    expect(screen.getByRole('alert')).toBeTruthy();
    press('Leave Newroz club');
    expect(await screen.findByRole('button', { name: 'Leave Newroz club' })).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('say plainly when the daily limit is reached, and keep the note', async () => {
    testAuth.client = fakeClient({ 'POST /reports': fail({ code: 'REPORT_LIMIT', status: 429, kind: 'rate_limited' }) });
    show({ target: { type: 'image_post', postId: 'p1' } });
    press('Something else');
    fireEvent.change(screen.getByLabelText(NOTE), { target: { value: 'odd' } });
    press('Send report');
    expect(await screen.findByText(en['report.error.limit'])).toBeTruthy();
    expect((screen.getByLabelText(NOTE) as HTMLTextAreaElement).value).toBe('odd');
  });

  it('keep the note where another reason is chosen after all', () => {
    show({ target: { type: 'image_post', postId: 'p1' } });
    press('Something else');
    fireEvent.change(screen.getByLabelText(NOTE), { target: { value: 'odd' } });
    press('Back');
    press(SPAM);
    expect((screen.getByLabelText(NOTE) as HTMLTextAreaElement).value).toBe('odd');
  });

  it('say in words, not the server’s, that your own cannot be reported', async () => {
    testAuth.client = fakeClient({ 'POST /reports': fail({ code: 'SELF_REPORT', status: 400, message: 'you cannot report yourself' }) });
    show({ target: { type: 'group', groupId: 'g1' } });
    press(SPAM);
    press('Send report');
    expect(await screen.findByText(en['report.error.self'])).toBeTruthy();
    expect(screen.queryByText('you cannot report yourself')).toBeNull();
  });

  it('say so when it was reported before', async () => {
    testAuth.client = fakeClient({ 'POST /reports': ok(receipt({ deduped: true })) });
    show({ target: { type: 'group', groupId: 'g1' } });
    press(SPAM);
    press('Send report');
    expect(await screen.findByText(en['report.done.deduped'])).toBeTruthy();
  });
});

describe('useReport', () => {
  const ASK: ReportAsk = { target: { type: 'user', userId: 'u3' }, name: 'Azad', blockable: { userId: 'u3', name: 'Azad' }, leavable: { groupId: 'g1', name: 'Newroz club' } };
  const onBlocked = vi.fn();
  const onLeftGroup = vi.fn();
  function Asking(): React.JSX.Element {
    const report = useReport({ onBlocked, onLeftGroup });
    return <button onClick={() => report(ASK)}>ask</button>;
  }
  /** Asks, answers on the pages with `end`, and comes back to the page it was asked from. */
  async function reported(end: () => void): Promise<void> {
    testAuth.client = fakeClient({ 'POST /reports': ok(receipt()), 'POST /friends/u3/block': ok({}), 'POST /groups/g1/leave': ok({}) });
    renderWithProviders(<Asking />);
    fireEvent.click(await screen.findByText('ask'));
    const [page, params] = navigation.navigate.mock.lastCall as [string, { id: string; ask: ReportAsk }];
    expect(page).toBe('Report');
    expect(params.ask).toEqual(ASK);
    const pages = show(params.ask, params.id);
    press(SPAM);
    press('Send report');
    await thanks();
    end();
    pages.unmount();
    expect(onBlocked).not.toHaveBeenCalled();
    expect(onLeftGroup).not.toHaveBeenCalled();
    act(() => refocus());
  }
  beforeEach(() => {
    onBlocked.mockReset();
    onLeftGroup.mockReset();
  });

  it('tells the asking page of a block once it is in front again, and only once', async () => {
    answering('destructive');
    await reported(() => fireEvent.click(screen.getByRole('switch', { name: 'Block Azad' })));
    expect(onBlocked).toHaveBeenCalledTimes(1);
    act(() => refocus());
    expect(onBlocked).toHaveBeenCalledTimes(1);
    expect(onLeftGroup).not.toHaveBeenCalled();
  });

  it('tells it of a group that was left', async () => {
    await reported(() => press('Leave Newroz club'));
    expect(onLeftGroup).toHaveBeenCalledTimes(1);
  });

  it('says nothing when neither was done', async () => {
    await reported(() => undefined);
    expect(onBlocked).not.toHaveBeenCalled();
    expect(onLeftGroup).not.toHaveBeenCalled();
  });
});

describe('PlayerReportButton', () => {
  it('reports a player of a finished game by seat, with no block for an account it never knew', () => {
    testAuth.client = fakeClient();
    renderWithProviders(<PlayerReportButton game="rhyme-match" gameId="m1" seat={2} name={null} />);
    press('Report Player 2');
    expect(navigation.navigate).toHaveBeenCalledWith('Report', {
      id: expect.any(String),
      ask: { target: { type: 'game_player', game: 'rhyme-match', gameId: 'm1', seat: 2 }, name: 'Player 2' },
    });
  });
});

describe('requestFor', () => {
  it('names a game player by game and seat, never by account', () => {
    expect(requestFor({ type: 'game_player', game: 'wordle-battle', gameId: 'b1', seat: 2 }, 'harassment', '')).toEqual({
      targetType: 'game_player',
      targetId: 'b1',
      game: 'wordle-battle',
      seat: 2,
      category: 'harassment',
    });
  });

  it('maps each target to its type and id', () => {
    expect(requestFor({ type: 'image_comment', commentId: 'c1' }, 'spam', ' x ')).toEqual({ targetType: 'image_comment', targetId: 'c1', category: 'spam', note: 'x' });
    expect(requestFor({ type: 'group', groupId: 'g' }, 'hate', '').targetType).toBe('group');
  });
});
