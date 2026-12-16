import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NotificationPrefsCard } from './NotificationPrefsCard';
import { renderApp, jsonResponse } from '../test/utils';
import type { NotificationPrefs } from './prefs';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

const stored = (over: Partial<NotificationPrefs> = {}): NotificationPrefs => ({
  streak: true,
  friends: true,
  letters: true,
  messages: true,
  games: true,
  progress: true,
  garden: true,
  events: true,
  marketing: false,
  quietStartMin: null,
  quietEndMin: null,
  ...over,
});

/**
 * A server that remembers. The card trusts the response to its patch, so echoing a merge shows whether the control
 * ends where the server put it rather than where the click left it.
 */
function server(initial: NotificationPrefs, opts: { rejectPut?: boolean } = {}) {
  let state = initial;
  const puts: Array<Partial<NotificationPrefs>> = [];
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const patch = JSON.parse(String(init.body)) as Partial<NotificationPrefs>;
      puts.push(patch);
      if (opts.rejectPut) return jsonResponse(422, { code: 'INVALID', message: 'no' });
      state = { ...state, ...patch };
      return jsonResponse(200, state);
    }
    return jsonResponse(200, state);
  });
  return { fetch, puts, current: () => state };
}

/** Signs a reader in, known to be an adult or not, with `s` answering everything else. */
function signedIn(s: ReturnType<typeof server>, knownAdult: boolean): void {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) =>
      /\/me$/.test(url) ? jsonResponse(200, { user: { id: 'me', username: 'me', knownAdult } }) : s.fetch(url, init),
    ),
  );
}

describe('NotificationPrefsCard', () => {
  it('shows every category the server knows, set the way it has them', async () => {
    const s = server(stored({ games: false }));
    signedIn(s, true);
    renderApp(<NotificationPrefsCard />);

    expect(await screen.findByRole('checkbox', { name: 'Learning reminders' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Friend activity' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Game invites and results' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Events and quests' })).toBeChecked();
    // League and badge news has its own switch.
    expect(screen.getByRole('checkbox', { name: 'Leagues and badges' })).toBeChecked();
    // The opt-in category is off until chosen.
    expect(screen.getByRole('checkbox', { name: 'News and offers' })).not.toBeChecked();
  });

  it('names the streak switch for the day count as well to anyone not known to be an adult', async () => {
    const s = server(stored({ streak: false }));
    signedIn(s, false);
    renderApp(<NotificationPrefsCard />);

    const daily = await screen.findByRole('checkbox', { name: /^Daily streak/ });
    expect(daily).not.toBeChecked();
    expect(screen.getByText('Counts your days in a row on Home and reminds you to keep going.')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Learning reminders' })).toBeNull();
  });

  it('gives letters a switch of their own, beside friends', async () => {
    const s = server(stored({ letters: false }));
    vi.stubGlobal('fetch', s.fetch);
    renderApp(<NotificationPrefsCard />);

    const letters = await screen.findByRole('checkbox', { name: 'Letters' });
    expect(letters).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Friend activity' })).toBeChecked();
    await userEvent.click(letters);
    await waitFor(() => expect(s.puts).toHaveLength(1));
    expect(s.puts[0]).toEqual({ letters: true });
  });

  it('gives messages a switch of their own, apart from friends’ news', async () => {
    const s = server(stored({ friends: false }));
    vi.stubGlobal('fetch', s.fetch);
    renderApp(<NotificationPrefsCard />);

    const messages = await screen.findByRole('checkbox', { name: 'Messages' });
    expect(messages).toBeChecked();
    await userEvent.click(messages);
    await waitFor(() => expect(s.puts).toHaveLength(1));
    expect(s.puts[0]).toEqual({ messages: false });
  });

  it('patches only the category that was touched', async () => {
    const s = server(stored());
    vi.stubGlobal('fetch', s.fetch);
    renderApp(<NotificationPrefsCard />);

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Learning reminders' }));
    await waitFor(() => expect(s.puts).toHaveLength(1));
    expect(s.puts[0]).toEqual({ streak: false });
  });

  /** Consent for news and offers must be withdrawable here. */
  it('can turn news and offers on and off again', async () => {
    const s = server(stored());
    signedIn(s, true);
    renderApp(<NotificationPrefsCard />);

    const news = await screen.findByRole('checkbox', { name: 'News and offers' });
    await userEvent.click(news);
    await waitFor(() => expect(s.current().marketing).toBe(true));
    await userEvent.click(news);
    await waitFor(() => expect(s.current().marketing).toBe(false));
  });

  it('offers no news and offers to anyone not known to be an adult, and says when their nights stay silent', async () => {
    const s = server(stored({ night: { startMin: 21 * 60, endMin: 7 * 60 } }));
    signedIn(s, false);
    renderApp(<NotificationPrefsCard />);

    expect(await screen.findByText('Notifications always stay silent at night, from 21:00 to 07:00.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Letters' })).toBeChecked();
    expect(screen.queryByRole('checkbox', { name: 'News and offers' })).toBeNull();
  });

  it('says nothing of a night to an adult', async () => {
    signedIn(server(stored({ night: null })), true);
    renderApp(<NotificationPrefsCard />);

    expect(await screen.findByRole('checkbox', { name: 'News and offers' })).not.toBeChecked();
    expect(screen.queryByText(/silent at night/)).toBeNull();
  });

  describe('quiet hours', () => {
    it('offers no window until there is one', async () => {
      vi.stubGlobal('fetch', server(stored()).fetch);
      renderApp(<NotificationPrefsCard />);

      await screen.findByRole('checkbox', { name: 'Turn on quiet hours' });
      expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('To')).not.toBeInTheDocument();
    });

    /** The server refuses a half-set pair, so switching this on with nothing chosen must send both ends. */
    it('sends both ends when switched on with nothing chosen', async () => {
      const s = server(stored());
      vi.stubGlobal('fetch', s.fetch);
      renderApp(<NotificationPrefsCard />);

      await userEvent.click(await screen.findByRole('checkbox', { name: 'Turn on quiet hours' }));
      await waitFor(() => expect(s.puts).toHaveLength(1));
      expect(s.puts[0]).toEqual({ quietStartMin: 22 * 60, quietEndMin: 7 * 60 });
    });

    it('shows the stored window on both ends', async () => {
      vi.stubGlobal('fetch', server(stored({ quietStartMin: 22 * 60 + 30, quietEndMin: 6 * 60 })).fetch);
      renderApp(<NotificationPrefsCard />);

      expect(await screen.findByLabelText('From')).toHaveValue('22:30');
      expect(screen.getByLabelText('To')).toHaveValue('06:00');
    });

    it('clears both ends when switched off', async () => {
      const s = server(stored({ quietStartMin: 1320, quietEndMin: 420 }));
      vi.stubGlobal('fetch', s.fetch);
      renderApp(<NotificationPrefsCard />);

      await userEvent.click(await screen.findByRole('checkbox', { name: 'Turn on quiet hours' }));
      await waitFor(() => expect(s.puts).toHaveLength(1));
      expect(s.puts[0]).toEqual({ quietStartMin: null, quietEndMin: null });
    });
  });

  /** A refused change must not leave the control claiming a setting the server does not have. */
  it('says why the switches did not come, and fetches them again on Try again', async () => {
    let fail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => (fail ? jsonResponse(500, { code: 'INTERNAL', message: 'boom' }) : jsonResponse(200, stored()))),
    );
    renderApp(<NotificationPrefsCard />);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByRole('checkbox', { name: 'Learning reminders' })).not.toBeInTheDocument();
    fail = false;
    await userEvent.click(retry);
    expect(await screen.findByRole('checkbox', { name: 'Learning reminders' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('puts the switch back when the server refuses', async () => {
    const s = server(stored(), { rejectPut: true });
    vi.stubGlobal('fetch', s.fetch);
    renderApp(<NotificationPrefsCard />);

    const streak = await screen.findByRole('checkbox', { name: 'Learning reminders' });
    await userEvent.click(streak);

    expect(await screen.findByRole('status')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Learning reminders' })).toBeChecked());
  });

  it('moves every switch at once, and sends what changed meanwhile when the first answer comes', async () => {
    const puts: Array<{ patch: Partial<NotificationPrefs>; answer: (res: Response) => void }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'PUT') return new Promise<Response>((answer) => puts.push({ patch: JSON.parse(String(init.body)), answer }));
        return jsonResponse(200, stored());
      }),
    );
    renderApp(<NotificationPrefsCard />);

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Learning reminders' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Game invites and results' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Learning reminders' }));
    // Both moved on screen; only the first change is out.
    expect(screen.getByRole('checkbox', { name: 'Learning reminders' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Game invites and results' })).not.toBeChecked();
    expect(puts.map((p) => p.patch)).toEqual([{ streak: false }]);
    puts[0]!.answer(jsonResponse(200, stored({ streak: false })));
    // Next, everything that now differs from what the server holds, and nothing it already has.
    await waitFor(() => expect(puts.map((p) => p.patch)).toEqual([{ streak: false }, { streak: true, games: false }]));
    puts[1]!.answer(jsonResponse(200, stored({ games: false })));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Game invites and results' })).not.toBeChecked());
    expect(screen.getByRole('checkbox', { name: 'Learning reminders' })).toBeChecked();
  });

  it('reads in the chosen language', async () => {
    localStorage.setItem('hevalo_locale', 'tr');
    vi.stubGlobal('fetch', server(stored({ quietStartMin: 1320, quietEndMin: 420 })).fetch);
    renderApp(<NotificationPrefsCard />);

    expect(await screen.findByRole('heading', { name: 'Bildirimler' })).toBeInTheDocument();
    // The heading shows before the saved preferences arrive; the switches come with them.
    expect(await screen.findByRole('checkbox', { name: 'Öğrenme hatırlatmaları' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Sessiz saatleri aç' })).toBeInTheDocument();
    // The two ends are labelled start and finish rather than from and to.
    expect(screen.getByLabelText('Başlangıç')).toHaveValue('22:00');
    expect(screen.getByLabelText('Bitiş')).toHaveValue('07:00');
  });
});
