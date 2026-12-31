// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RoadView } from '@kurda/shared';
import { RoadSheet } from './RoadSheet';
import { renderApp, jsonResponse } from '../test/utils';
import { en } from '../i18n/en';

const road: RoadView = { name: 'Rojda', title: null, dialect: 'kmr', for: 'self', level: 'new', when: null, sealedAt: '2026-11-30T10:00:00Z' };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('RoadSheet', () => {
  it('lets a road sealed before the question choose when in the day, and saves it with the rest', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
    const puts: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith('/me/road') && init?.method === 'PUT') {
          const body = JSON.parse(String(init.body));
          puts.push(body);
          return jsonResponse(200, { road: { ...road, when: body.when }, goal: { goal: 20 } });
        }
        if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'u1', username: 'rojda', displayName: null, emailVerified: true, road } });
        return jsonResponse(200, {});
      }),
    );
    const onSaved = vi.fn();
    const onClose = vi.fn();
    renderApp(<RoadSheet road={road} goal={20} open onClose={onClose} onSaved={onSaved} />);
    const group = screen.getByRole('group', { name: en['start.when.title'] });
    expect(group.querySelectorAll('input:checked')).toHaveLength(0);
    await userEvent.click(screen.getByRole('radio', { name: en['road.when.bed'] }));
    await userEvent.click(screen.getByRole('button', { name: en['road.save'] }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(puts).toEqual([{ name: 'Rojda', title: null, dialect: 'kmr', for: 'self', level: 'new', goal: 20, when: 'bed' }]);
    expect(onSaved).toHaveBeenCalledWith({ goal: 20 });
  });
});
