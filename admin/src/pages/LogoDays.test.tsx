// @vitest-environment jsdom
/** Logo days, against a fake API: each face with its days, moving them, showing one right away and trying one on one's own phone. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/dom';
import { fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LOGO_MOODS, type LogoDay } from '@kurda/shared';
import { setToken } from '../api';
import { failure, fakeApi, json, on, type Call } from '../test/fetch';
import { renderUi } from '../test/render';
import { LogoDays } from './LogoDays';

const DAYS: Partial<Record<string, Partial<LogoDay>>> = { newroz: { starts: '03-20', ends: '03-21', active: true }, ala: { starts: '12-17', ends: '12-17', active: false } };
const state = (more: Partial<Record<string, Partial<LogoDay>>> = {}, tried: string | null = null) => ({
  days: LOGO_MOODS.map((mood) => ({ mood, starts: null, ends: null, active: false, shownFrom: null, shownUntil: null, ...DAYS[mood], ...more[mood] })),
  tried,
});
const puts = (calls: Call[]) => calls.filter((c) => c.method === 'PUT').map((c) => [c.path, c.body]);

function show(current = state(), ...more: Parameters<typeof fakeApi>): ReturnType<typeof fakeApi> {
  setToken('tok');
  const paths = ['newroz', 'xew', 'shown', 'tried'].map((p) => on('PUT', `/admin/logo-days/${p}`, json(state())));
  const api = fakeApi(on('GET', '/admin/logo-days', json(current)), ...paths, ...more);
  renderUi(<LogoDays />);
  return api;
}
const open = async (name: RegExp): Promise<HTMLElement> => {
  await userEvent.click(await screen.findByRole('button', { name }));
  return screen.findByRole('dialog');
};

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-10T10:00:00Z') }));
afterEach(() => {
  setToken(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('logo days', () => {
  it('shows every face with its days, and what the app wears today', async () => {
    show();
    expect(await screen.findByRole('heading', { name: 'The usual logo' })).toBeInTheDocument();
    const names = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(names).toHaveLength(8);
    expect(names[0]).toMatch(/^Newroz.*20.*–.*21/);
    expect(names.find((n) => n!.startsWith('Flag Day'))).toMatch(/17.*, off$/);
    expect(names.find((n) => n!.startsWith('Asleep'))).toMatch(/Only by hand$/);
  });

  it('moves a face’s days', async () => {
    const api = show();
    const sheet = await open(/^Newroz/);
    expect(within(sheet).getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(within(sheet).getByLabelText('First day'), { target: { value: '2027-03-18' } });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(puts(api.calls)).toEqual([['/admin/logo-days/newroz', { starts: '03-18', ends: '03-21', active: true }]]));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says what the server refuses, and keeps the sheet open', async () => {
    show(state(), on('PUT', '/admin/logo-days/xew', failure(422, 'INVALID_LOGO_DAYS', 'Give its days first')));
    const sheet = await open(/^Asleep/);
    await userEvent.click(within(sheet).getByRole('switch'));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect((await within(sheet).findByRole('alert')).textContent).toMatch(/Give its days first/);
  });

  it('shows one to everyone until a day, and stops again', async () => {
    const api = show();
    const sheet = await open(/^Asleep/);
    fireEvent.change(within(sheet).getByLabelText('Until'), { target: { value: '2027-02-12' } });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Show everyone' }));
    await waitFor(() => expect(puts(api.calls)).toEqual([['/admin/logo-days/shown', { mood: 'xew', until: '2027-02-12' }]]));
  });

  it('names the one that is shown by hand, with the way back to its days', async () => {
    const api = show(state({ xew: { shownFrom: '2027-02-09', shownUntil: '2027-02-12' } }));
    expect(await screen.findByRole('heading', { name: 'Asleep' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Stop showing it' }));
    await waitFor(() => expect(puts(api.calls)).toEqual([['/admin/logo-days/shown', { mood: null, until: null }]]));
  });

  it('puts one on one’s own phone and takes it off', async () => {
    const api = show(state({}, 'newroz'));
    const sheet = await open(/^Newroz.*On your phone$/);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Take it off my phone' }));
    await waitFor(() => expect(puts(api.calls)).toEqual([['/admin/logo-days/tried', { mood: null }]]));
  });
});
