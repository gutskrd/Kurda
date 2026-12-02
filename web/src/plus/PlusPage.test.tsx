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
      '250 Zêr and 3 gifts in a box every month',
      'Earn Zêr from lessons, quests and streaks',
      'Two streak freezes and a free restore each month',
      'Icons and backgrounds only members wear',
      'One family plan for up to 6 people',
    ]);
    expect(document.body.textContent).not.toMatch(/offline|quiz room|no ads|ad-free/i);
  });

  it('chooses the yearly plan first, best value, with the price it bills largest and the saving worked out', () => {
    open();
    const yearly = screen.getByRole('radio', { name: /Yearly/ });
    expect(yearly.getAttribute('aria-checked')).toBe('true');
    expect(yearly.querySelector('.plus-plan-price')?.textContent).toBe('€29.99 a year');
    expect(yearly.textContent).toContain('€2.50 a month');
    expect(yearly.textContent).toContain('Best value');
    expect(yearly.textContent).toContain('Save 37%');
  });

  it('says what the monthly plan bills each month and what its first month costs, and how many a family covers', () => {
    open();
    const monthly = screen.getByRole('radio', { name: /Monthly/ });
    fireEvent.click(monthly);
    expect(monthly.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: /Yearly/ }).getAttribute('aria-checked')).toBe('false');
    expect(monthly.querySelector('.plus-plan-price')?.textContent).toBe('€3.99 a month');
    expect(monthly.textContent).toContain('First month €0.99');
    expect(screen.getByRole('radio', { name: /Family/ }).textContent).toContain('Up to 6 people');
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
    expect(lines).toEqual([`1 month from @azadRunning until ${new Date('2027-02-01T12:00:00.000Z').toLocaleDateString('en', { dateStyle: 'medium' })}`, '1 year from a Hevalo memberStarts when your subscription stops']);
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
