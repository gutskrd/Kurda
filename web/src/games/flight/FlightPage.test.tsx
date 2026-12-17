import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import type { FlightConfig, FlightHost } from '@kurda/shared';

/** The flight itself, replaced by a record of what the page handed it. */
const engine = vi.hoisted(() => ({
  mounts: [] as { config: FlightConfig; host: FlightHost }[],
  destroyed: 0,
}));
vi.mock('./engine', () => ({
  mountFlight: (_root: HTMLElement, config: FlightConfig, host: FlightHost) => {
    engine.mounts.push({ config, host });
    return { destroy: () => void engine.destroyed++ };
  },
}));

import { FlightPage } from './FlightPage';
import { jsonResponse, renderApp } from '../../test/utils';

type Reply = Response | Promise<Response>;

function server(games: () => Reply, letters: () => Reply = () => jsonResponse(200, { bird: 3 })): void {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'ada', displayName: 'Ada', emailVerified: true } });
      if (url.includes('/games/availability')) return games();
      if (url.includes('/letters')) return letters();
      return jsonResponse(200, {});
    }),
  );
}

const flight = (difficulties: string[]) =>
  jsonResponse(200, {
    dialect: 'kmr',
    games: [{ id: 'cloud-flight', available: difficulties.length > 0, difficulties, levels: {}, levelled: false, minimum: 20 }],
  });

beforeEach(() => {
  engine.mounts = [];
  engine.destroyed = 0;
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('Kevok on the website', () => {
  it('shows the deer loader until the flight is drawn, then hands it the learner’s pigeon and settings', async () => {
    let answer: (r: Response) => void = () => undefined;
    server(() => new Promise<Response>((done) => (answer = done)));
    renderApp(<FlightPage />, ['/app/games/flight']);
    expect(await screen.findByRole('status')).toBeInTheDocument();
    expect(engine.mounts).toHaveLength(0);

    answer(flight(['beginner', 'intermediate']));
    await waitFor(() => expect(engine.mounts).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    const { config } = engine.mounts[0]!;
    expect(config.bird).toBe(3);
    expect(config.difficulties).toEqual(['beginner', 'intermediate']);
    expect(config.locale).toBe('en');
    expect(config.reduceMotion).toBe(false);
    expect(Object.values(config.texts).every((text) => typeof text === 'string' && text.length > 0)).toBe(true);
  });

  it('flies with the grey pigeon when the learner has none of their own', async () => {
    server(
      () => flight(['beginner']),
      () => jsonResponse(403, { error: 'FORBIDDEN' }),
    );
    renderApp(<FlightPage />, ['/app/games/flight']);
    await waitFor(() => expect(engine.mounts).toHaveLength(1));
    expect(engine.mounts[0]!.config.bird).toBe(0);
  });

  it('lets the flight explain itself when a variety has no Kevok round yet', async () => {
    server(() => jsonResponse(200, { dialect: 'kmr', games: [] }));
    renderApp(<FlightPage />, ['/app/games/flight']);
    await waitFor(() => expect(engine.mounts).toHaveLength(1));
    expect(engine.mounts[0]!.config.difficulties).toEqual([]);
  });

  it('keeps the bests in this browser, and leaves for the games page', async () => {
    server(() => flight(['beginner']));
    renderApp(
      <Routes>
        <Route path="/app/games/flight" element={<FlightPage />} />
        <Route path="/app/games" element={<p>All games</p>} />
      </Routes>,
      ['/app/games/flight'],
    );
    await waitFor(() => expect(engine.mounts).toHaveLength(1));
    const { config, host } = engine.mounts[0]!;
    host.save({ ...config.saved, muted: true });
    expect(JSON.parse(localStorage.getItem('hevalo_flight_v1')!)).toMatchObject({ muted: true });
    act(() => host.exit());
    expect(await screen.findByText('All games')).toBeInTheDocument();
    expect(engine.destroyed).toBe(1);
  });

  it('offers a retry and a way back when Hevalo cannot be reached', async () => {
    let calls = 0;
    server(() => (++calls === 1 ? jsonResponse(503, { error: 'UNAVAILABLE' }) : flight(['beginner'])));
    renderApp(<FlightPage />, ['/app/games/flight']);
    expect(await screen.findByText('Can’t reach Hevalo right now. Check your connection and try again.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to games' })).toHaveAttribute('href', '/app/games');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(engine.mounts).toHaveLength(1));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
