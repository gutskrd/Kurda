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
  it('names only what members get in this build, the most valuable first', () => {
    open();
    const perks = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(perks).toEqual([
      'A box every month: 1,000 Zêr and 3 bouquets of roses to give',
      'Earn Zêr from lessons, quests and streaks',
      'Two streak freezes and a free restore each month',
      'A crown, a royal frame, a gold Hevalo+ tag and a golden pigeon, only for members',
      'Every game, as often as you like',
      'One family plan for up to 6 people',
    ]);
    expect(document.body.textContent).not.toMatch(/offline|quiz room|no ads|ad-free/i);
  });

  it('lists one month, twelve and six with the year chosen first, its price beside the monthly total struck through', () => {
    open();
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => r.getAttribute('aria-label'))).toEqual([
      '1 month, €12.49 a month',
      '12 months, €77.99 a year, €6.50 a month, €149.88 at the monthly price, Popular',
      '6 months, €46.99 every 6 months, €7.83 a month',
      'Family, €179.99 a year, €15.00 a month, Up to 6 people',
    ]);
    const yearly = radios[1]!;
    expect(yearly.getAttribute('aria-checked')).toBe('true');
    expect(yearly.textContent).toBe('Popular12 months€149.88€77.99€6.50/mo');
    expect(yearly.querySelector('s')?.textContent).toBe('€149.88');
    expect(radios[0]!.textContent).toBe('1 month€12.49/mo');
    expect(radios[2]!.textContent).toBe('6 months€46.99€7.83/mo');
  });

  it('moves the choice to the plan tapped, the year keeping its Popular mark', () => {
    open();
    const half = screen.getByRole('radio', { name: /^6 months/ });
    fireEvent.click(half);
    expect(half.getAttribute('aria-checked')).toBe('true');
    const yearly = screen.getByRole('radio', { name: /^12 months/ });
    expect(yearly.getAttribute('aria-checked')).toBe('false');
    expect(yearly.textContent).toBe('12 monthsPopular€149.88€77.99€6.50/mo');
    expect(screen.getByRole('radio', { name: /^Family/ }).textContent).toContain('Up to 6 people');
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
    expect(gifted.compareDocumentPosition(screen.getByText('Earn Zêr from lessons, quests and streaks')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(gifted.textContent).not.toMatch(/€/);
  });

  it('says nothing of gifted time when there is none', async () => {
    open();
    await Promise.resolve();
    expect(screen.queryByRole('heading', { name: 'Hevalo+ given to you' })).toBeNull();
  });
});
