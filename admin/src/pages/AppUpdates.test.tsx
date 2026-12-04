// @vitest-environment jsdom
/**
 * App updates, against a fake API: versions that are not versions are caught before sending, raising the oldest
 * allowed version is confirmed first, and lowering it or setting the newest is saved straight away.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { setToken } from '../api';
import { fakeApi, json, on, type Call } from '../test/fetch';
import { renderUi } from '../test/render';
import { AppUpdates } from './AppUpdates';

const empty = { minimum: null, latest: null };

function state(ios: object = empty, android: object = empty) {
  return { settings: { ios: { ...empty, ...ios }, android: { ...empty, ...android } }, updatedAt: new Date().toISOString(), updatedBy: 'rojda' };
}

const puts = (calls: Call[]) => calls.filter((c) => c.method === 'PUT' && c.path === '/admin/app-versions');

function show(current = state(), answer = current): ReturnType<typeof fakeApi> {
  setToken('tok');
  const api = fakeApi(on('GET', '/admin/app-versions', json(current)), on('PUT', '/admin/app-versions', json(answer)));
  renderUi(<AppUpdates />);
  return api;
}

/** The field in one store's section. */
async function field(store: 'iPhone' | 'Android', label: string): Promise<HTMLElement> {
  const section = (await screen.findByRole('heading', { name: store })).closest('section')!;
  return within(section).getByLabelText(label);
}

afterEach(() => {
  setToken(null);
  vi.unstubAllGlobals();
});

describe('app updates', () => {
  it('sets the newest version without asking, and sends empty fields as none', async () => {
    const user = userEvent.setup();
    const api = show();
    await user.type(await field('Android', 'Newest version'), '1.6');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(puts(api.calls)).toHaveLength(1));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(puts(api.calls)[0]!.body).toEqual({ ios: empty, android: { minimum: null, latest: '1.6' } });
  });

  it('catches a version that is not one, or an oldest newer than the newest, before sending', async () => {
    const user = userEvent.setup();
    const api = show();
    await user.type(await field('iPhone', 'Oldest allowed version'), '1.x');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/^iPhone: the oldest allowed version needs to look like/)).toBeInTheDocument();

    await user.clear(await field('iPhone', 'Oldest allowed version'));
    await user.type(await field('iPhone', 'Oldest allowed version'), '2.0');
    await user.type(await field('iPhone', 'Newest version'), '1.9');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('iPhone: the oldest allowed version cannot be newer than the newest.')).toBeInTheDocument();
    expect(puts(api.calls)).toHaveLength(0);
  });

  it('asks before raising the oldest allowed version, naming the store and version', async () => {
    const user = userEvent.setup();
    const api = show(state({ minimum: '1.2', latest: '1.5' }));
    const oldest = await field('iPhone', 'Oldest allowed version');
    await user.clear(oldest);
    await user.type(oldest, '1.4');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain('Everyone on iPhone with a version older than 1.4');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(puts(api.calls)).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ask them to update' }));
    await waitFor(() => expect(puts(api.calls)).toHaveLength(1));
    expect(puts(api.calls)[0]!.body).toMatchObject({ ios: { minimum: '1.4', latest: '1.5' } });
  });

  it('lowers the oldest allowed version without asking, since that shuts nobody out', async () => {
    const user = userEvent.setup();
    const api = show(state({ minimum: '1.4', latest: '1.5' }));
    await user.clear(await field('iPhone', 'Oldest allowed version'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(puts(api.calls)).toHaveLength(1));
    expect(puts(api.calls)[0]!.body).toMatchObject({ ios: { minimum: null, latest: '1.5' } });
  });
});
