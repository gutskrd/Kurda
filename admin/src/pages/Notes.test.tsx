// @vitest-environment jsdom
/** The console's notes: each kind saved where its button says, changed only by its writer, and never lost by a slip. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import type { StaffNote } from '@kurda/shared';
import { setToken } from '../api';
import { failure, fakeApi, json, on, type Route } from '../test/fetch';
import { renderUi } from '../test/render';
import { NoteBoard, Notes } from './Notes';

const note = (over: Partial<StaffNote> = {}): StaffNote => ({
  id: 'n-1',
  kind: 'team',
  body: 'Answer store mail before noon',
  pinned: false,
  author: { id: 'u-1', username: 'dilan' },
  person: null,
  createdAt: new Date(Date.now() - 3_600_000).toISOString(),
  editedAt: null,
  mine: false,
  mayManage: false,
  ...over,
});
const answers = (team: StaffNote[], own: StaffNote[] = [], more = false): Route[] => [
  on('GET', /kind=team/, json({ notes: team, more })),
  on('GET', /kind=private/, json({ notes: own, more: false })),
];

function show(ui: React.JSX.Element, ...routes: Route[]): ReturnType<typeof fakeApi> {
  setToken('tok');
  const api = fakeApi(...routes);
  renderUi(ui);
  return api;
}
const menu = async (name: RegExp): Promise<void> => {
  await userEvent.click(screen.getByRole('button', { name: 'More for this note' }));
  await userEvent.click(await screen.findByRole('menuitem', { name }));
};

afterEach(() => {
  setToken(null);
  vi.unstubAllGlobals();
});

describe('notes', () => {
  it('saves a note for the team, and shows who wrote each', async () => {
    const { calls } = show(<Notes />, ...answers([note()]), on('POST', '/admin/notes', json(note(), 201)));
    expect(await screen.findByText('Answer store mail before noon')).toBeInTheDocument();
    expect(screen.getByText('@dilan')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More for this note' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save for the team' })).toBeNull();
    await userEvent.click(screen.getByLabelText('New note for the team'));
    expect(screen.getByRole('button', { name: 'Save for the team' })).toBeDisabled();
    await userEvent.type(screen.getByLabelText('New note for the team'), ' The voices are due Friday ');
    await userEvent.click(screen.getByRole('button', { name: 'Save for the team' }));
    await waitFor(() => expect(screen.getByLabelText('New note for the team')).toHaveValue(''));
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ kind: 'team', body: 'The voices are due Friday' });
  });

  it('keeps what was meant for oneself apart from the team’s', async () => {
    const { calls } = show(<Notes />, ...answers([]), on('POST', '/admin/notes', json(note(), 201)));
    expect(await screen.findByText('No notes for the team yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Only for me' }));
    await userEvent.type(await screen.findByLabelText('New note for yourself'), 'Ask about Friday');
    await userEvent.click(screen.getByRole('tab', { name: 'For the team' }));
    expect(await screen.findByLabelText('New note for the team')).toHaveValue('');
    await userEvent.click(screen.getByRole('tab', { name: 'Only for me' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Save for me' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ kind: 'private', body: 'Ask about Friday' }));
  });

  it('changes the words in place, pins, and asks before a note is shared or deleted', async () => {
    const mine = note({ kind: 'private', mine: true, mayManage: true, body: 'Ask about Friday' });
    const { calls } = show(<Notes />, ...answers([], [mine]), on('PATCH', '/admin/notes/n-1', json(mine)), on('DELETE', '/admin/notes/n-1', { status: 204 }));
    await userEvent.click(await screen.findByRole('tab', { name: 'Only for me' }));
    await screen.findByText('Ask about Friday');
    await menu(/Edit/);
    const field = screen.getByLabelText('Change the note');
    await userEvent.type(field, ' and Monday');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByLabelText('Change the note')).toBeNull());
    await menu(/Pin to the top/);
    await menu(/Share with the team/);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'PATCH').map((c) => c.body)).toEqual([{ body: 'Ask about Friday and Monday' }, { pinned: true }, { kind: 'team' }]));
    await menu(/Delete/);
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  });

  it('folds a long note, links an address, and brings the older ones when asked', async () => {
    const long = note({ body: `See (https://example.com/plan). ${'word '.repeat(200)}` });
    const { calls } = show(<Notes />, on('GET', /offset=1/, json({ notes: [note({ id: 'n-2', body: 'An older one' })], more: false })), on('GET', /kind=team$/, json({ notes: [long], more: true })));
    expect(await screen.findByRole('link', { name: 'https://example.com/plan' })).toHaveAttribute('rel', 'noreferrer noopener');
    const all = screen.getByRole('button', { name: 'Show all' });
    expect(all).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(all);
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('An older one')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    expect(calls).toHaveLength(2);
  });

  it('searches, and says when no note has the words', async () => {
    show(<Notes />, on('GET', /kind=team/, (c) => json({ notes: c.path.includes('q=') ? [] : [note()], more: false })));
    await userEvent.type(await screen.findByLabelText('Search the notes'), 'tulip');
    expect(await screen.findByText('No note says “tulip”')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear the search' }));
    expect(await screen.findByText('Answer store mail before noon')).toBeInTheDocument();
  });

  it('keeps the words when saving fails, and says so', async () => {
    show(<Notes />, ...answers([]), on('POST', '/admin/notes', failure(500, 'INTERNAL', 'boom')));
    await userEvent.type(await screen.findByLabelText('New note for the team'), 'Do not lose me');
    await userEvent.click(screen.getByRole('button', { name: 'Save for the team' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByLabelText('New note for the team')).toHaveValue('Do not lose me');
  });

  it('on an account’s page writes about that account, without naming it again', async () => {
    const about = note({ person: { id: 'u-9', username: 'baran' } });
    const { calls } = show(<NoteBoard personId="u-9" />, ...answers([about]), on('POST', '/admin/notes', json(about, 201)));
    await screen.findByText('Answer store mail before noon');
    expect(screen.queryByText('@baran')).toBeNull();
    expect(calls[0]?.path).toContain('person=u-9');
    await userEvent.type(screen.getByLabelText('New note for the team'), 'Wrote twice');
    await userEvent.click(screen.getByRole('button', { name: 'Save for the team' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ kind: 'team', body: 'Wrote twice', personId: 'u-9' }));
  });
});
