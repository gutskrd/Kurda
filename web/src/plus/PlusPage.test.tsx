import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import type { PlusMembershipView } from '@kurda/shared';
import { jsonResponse, renderApp } from '../test/utils';
import { PlusPage } from './PlusPage';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function open(): void {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
  renderApp(<PlusPage />, ['/app/plus']);
}

describe('the Hevalo+ page', () => {
  it('leads with taking Kurdish anywhere for someone learning on their own, each reason a result', () => {
    open();
    expect(screen.getByText('Take Kurdish with you, in your own style')).toBeTruthy();
    expect(screen.getByText('Every lesson stays free for everyone. Members pay for the extras, and that keeps it free.')).toBeTruthy();
    const perks = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(perks).toEqual([
      'Take 5 units with you on your phone, for the flight and the village',
      'Read the Hevalo book: your whole road as one story.',
      'Every game as often as you like, alone or as the host. Your friends join free.',
      'Host quiz nights for up to 50 players. Everyone joins free.',
      'Every month: a seasonal look to keep, a bouquet of roses to give and 100 Zêr (worth €1.00) for looks and gifts',
      'Stand out as a member: a gold badge by your name, a crown ring, velvet and a golden pigeon, worn while you’re with us',
      'Your own background in up to 3 chats. It stays when your membership ends.',
      'Your lessons earn Zêr for looks and gifts',
      'A busy week won’t break your streak: two freezes and a free restore each month',
      'One plan for up to 6 of you, wherever they live: about €0.76 each a month',
    ]);
    // Hevalo has no ads for anyone, so their absence is never a reason to pay
    expect(document.body.textContent).not.toMatch(/no ads|ad-free/i);
  });

  it('puts the reason that opened the page first', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
    renderApp(<PlusPage />, ['/app/plus?from=host']);
    expect(screen.getAllByRole('listitem')[0]!.textContent).toBe('Host quiz nights for up to 50 players. Everyone joins free.');
  });

  it('offers the year and the month, none chosen in advance, the year with its saving and its price named with its period, nothing struck through', () => {
    open();
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => r.getAttribute('aria-label'))).toEqual([
      '12 months, €34.99 a year, €2.92 a month, Save 51%',
      '1 month, €5.99 a month',
      'Family, €54.99 a year, €4.58 a month, Up to 6 people',
    ]);
    const yearly = radios[0]!;
    for (const radio of radios) expect(radio.getAttribute('aria-checked')).toBe('false');
    expect(yearly.textContent).toBe('12 monthsSave 51%€34.99 a year€2.92/mo');
    expect(yearly.querySelector('s')).toBeNull();
    expect(radios[1]!.textContent).toBe('1 month€5.99/mo');
    expect(screen.queryByRole('radio', { name: /^6 months/ })).toBeNull();
  });

  it('moves the choice to the plan tapped, the year keeping its saving as a pill', () => {
    open();
    fireEvent.click(screen.getByRole('radio', { name: /^12 months/ }));
    expect(screen.getByRole('radio', { name: /^12 months/ }).textContent).toBe('Save 51%12 months€34.99 a year€2.92/mo');
    const month = screen.getByRole('radio', { name: /^1 month/ });
    fireEvent.click(month);
    expect(month.getAttribute('aria-checked')).toBe('true');
    const yearly = screen.getByRole('radio', { name: /^12 months/ });
    expect(yearly.getAttribute('aria-checked')).toBe('false');
    expect(yearly.textContent).toBe('12 monthsSave 51%€34.99 a year€2.92/mo');
    expect(screen.getByRole('radio', { name: /^Family/ }).textContent).toContain('Up to 6 people');
  });

  it('pitches learning together to someone learning for their family, and still chooses no plan for them', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'rojda', displayName: 'Rojda', knownAdult: true, road: { for: 'family' } } });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<PlusPage />, ['/app/plus']);
    expect(await screen.findByText('Learn Kurdish together, on one family plan')).toBeTruthy();
    expect(screen.getAllByRole('listitem')[0]!.textContent).toBe('One plan for up to 6 of you, wherever they live: about €0.76 each a month');
    expect(screen.getByRole('radio', { name: /^Family/ }).getAttribute('aria-checked')).toBe('false');
  });

  it('keeps the terms under the button: renewal, restore, the terms and the privacy policy, and a way out', () => {
    open();
    expect(screen.getByText('Renews automatically. Cancel anytime in your phone’s app store.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore purchases' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Terms' }).getAttribute('href')).toBe('/terms');
    expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('/privacy');
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });

  it('says where Hevalo+ is bought, since the website sells nothing', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Get Hevalo+' }));
    expect(screen.getByRole('status').textContent).toBe('Hevalo+ is bought in the Hevalo app on your phone.');
  });

  it('shows Hevalo+ given to them first: from whom, and until when it runs or when it starts', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    const azad = { userId: 'u-azad', username: 'azad', displayName: 'Azad', avatarUrl: null };
    const plus: PlusMembershipView = {
      member: true,
      until: '2027-02-01T12:00:00.000Z',
      via: 'store',
      subscription: null,
      gifts: {
        bankedDays: 365,
        runningUntil: '2027-02-01T12:00:00.000Z',
        gifts: [
          { giftId: 'g1', gift: 'month', days: 30, from: azad, givenAt: '2026-12-01T12:00:00.000Z', state: 'running', startsAt: '2027-01-02T12:00:00.000Z', endsAt: '2027-02-01T12:00:00.000Z', daysLeft: 30 },
          { giftId: 'g2', gift: 'year', days: 365, from: null, givenAt: '2026-12-02T12:00:00.000Z', state: 'banked', startsAt: null, endsAt: null, daysLeft: 365 },
        ],
      },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'rojda', displayName: 'Rojda', knownAdult: true } });
        if (url.endsWith('/me/plus')) return jsonResponse(200, plus);
        return jsonResponse(200, {});
      }),
    );
    renderApp(<PlusPage />, ['/app/plus']);
    const gifted = (await screen.findByRole('heading', { name: 'Hevalo+ given to you' })).closest('section') as HTMLElement;
    const lines = within(gifted).getAllByRole('listitem').map((li) => li.textContent);
    expect(lines).toEqual([`1 month from @azadRunning until ${new Date('2027-02-01T12:00:00.000Z').toLocaleDateString('en', { dateStyle: 'medium' })}`, '1 year from a Hevalo learnerStarts when your subscription stops']);
    // before what members get, and with no price of its own
    expect(gifted.compareDocumentPosition(screen.getByText('Your lessons earn Zêr for looks and gifts')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(gifted.textContent).not.toMatch(/€/);
  });

  it('offers a member nothing to buy and leads their perks to where the website uses them', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    const plus: PlusMembershipView = { member: true, until: '2027-12-01T12:00:00.000Z', via: 'store', subscription: null };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'rojda', displayName: 'Rojda', knownAdult: true } });
        if (url.endsWith('/me/plus')) return jsonResponse(200, plus);
        if (url.endsWith('/me/members-box')) return jsonResponse(200, { box: { month: '2026-12', zer: 300, item: null, seen: true }, freeGifts: 3 });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<PlusPage />, ['/app/plus?from=host']);
    const card = (await screen.findByRole('heading', { name: 'You’re a Hevalo+ member' })).closest('section') as HTMLElement;
    expect(card.textContent).toContain(new Date('2027-12-01T12:00:00.000Z').toLocaleDateString('en', { dateStyle: 'medium' }));
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Get Hevalo+' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Restore purchases' })).toBeNull();
    const perks = screen.getByTestId('plus-perks');
    expect(within(perks).getByRole('heading', { name: 'Make the most of it' })).toBeTruthy();
    await screen.findByRole('link', { name: 'This month’s members’ box is waiting in the shop' });
    const links = within(perks).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')]);
    // what brought them here leads; offline and the family plan are the phone’s, so they stay words here
    expect(links).toEqual([
      ['Host a quiz night for up to 50 players', '/app/games/quiz'],
      ['Play and host every game as often as you like', '/app/games'],
      ['This month’s members’ box is waiting in the shop', '/app/shop'],
      ['Wear your crown ring and royal velvet', '/app/profile/edit'],
    ]);
  });

  it('tells a member without this month’s box when it comes', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'rojda', displayName: 'Rojda', knownAdult: true } });
        if (url.endsWith('/me/plus')) return jsonResponse(200, { member: true, until: '2027-12-01T12:00:00.000Z', via: 'store', subscription: null });
        if (url.endsWith('/me/members-box')) return jsonResponse(200, { box: null, freeGifts: 3 });
        return jsonResponse(200, {});
      }),
    );
    renderApp(<PlusPage />, ['/app/plus']);
    expect(await screen.findByText('Your members’ box comes on your first visit each month. A free week doesn’t bring one.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /members’ box/ })).toBeNull();
  });

  it('counts a signed-in adult’s visit once, credited to where the page was opened', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'rojda', displayName: 'Rojda', knownAdult: true } });
      return jsonResponse(200, {});
    });
    vi.stubGlobal('fetch', fetchMock);
    renderApp(<PlusPage />, ['/app/plus?from=vault']);
    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/me/plus/views'))).toBe(true));
    const views = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/me/plus/views'));
    expect(views).toHaveLength(1);
    expect(JSON.parse(String((views[0] as unknown as [string, RequestInit])[1].body))).toEqual({ platform: 'web', from: 'vault' });
  });

  it('counts nothing for a visitor who is not signed in', async () => {
    open();
    await Promise.resolve();
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).endsWith('/me/plus/views'))).toBe(false);
  });

  it('says nothing of gifted time when there is none', async () => {
    open();
    await Promise.resolve();
    expect(screen.queryByRole('heading', { name: 'Hevalo+ given to you' })).toBeNull();
  });
});
