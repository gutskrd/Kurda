// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('../theme/Pressable', () => import('../testing/reach'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { PlusMembershipView } from '@kurda/shared';
import { beforeEach } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { forgetReach } from '../testing/reach';
import { readRoj, resetRoj } from '../roj/store';
import { PlusScreen } from './PlusScreen';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED } from '../checkout/checkout';
import type { StoreProduct } from '../checkout/store';

/** An open checkout whose store prices the plans in euros, with a free first week on each plan for one person unless told otherwise. */
function euroCheckout(intro: StoreProduct['intro'] = { price: null, lasts: { unit: 'day', count: 7 }, per: null }): CheckoutApi {
  const plan = (id: string, price: string, amount: number, start: StoreProduct['intro'] = null): StoreProduct => ({ id, price, amount, currency: 'EUR', kind: 'plan', intro: start, offerToken: null });
  const products = Object.fromEntries(
    [
      plan('app.hevalo.plus.monthly', '€5.99', 5.99, intro),
      plan('app.hevalo.plus.yearly', '€34.99', 34.99, intro),
      plan('app.hevalo.plus.halfyear', '€20.99', 20.99, intro),
      plan('app.hevalo.family.yearly', '€54.99', 54.99),
    ].map((p) => [p.id, p]),
  );
  const none = () => undefined;
  return {
    state: { ...CLOSED, availability: 'open', products, membership: { member: false, until: null, via: null, subscription: null }, platform: 'apple' },
    buy: vi.fn(),
    restore: none,
    manage: none,
    redeemCode: none,
    retry: none,
    wake: none,
    dismiss: none,
    refreshMembership: none,
    giftsTold: none,
  };
}

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  testAuth.user.knownAdult = true;
});
const firstClient = testAuth.client;
afterEach(() => {
  cleanup();
  forgetReach();
  testAuth.client = firstClient;
  testAuth.user.kind = undefined;
  testAuth.user.knownAdult = undefined;
  testAuth.user.road = undefined;
});

/** From what members get to the plans. */
const toPlans = () => fireEvent.click(screen.getByTestId('plus-see-plans'));

describe('the Hevalo+ page on the phone', () => {
  it('shows the reader as a member and sets everyone’s side beside a member’s, the reason that led here first of all', () => {
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout()}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    expect(screen.getByTestId('plus-face')).toBeTruthy();
    expect(screen.getByTestId('plus-name').textContent).toContain('rojda');
    expect(screen.getByRole('heading', { name: 'This is you with Hevalo+' })).toBeTruthy();
    const rows = () => within(screen.getByTestId('plus-compare')).getAllByLabelText(/./).map((row) => row.getAttribute('aria-label'));
    expect(rows()).toEqual([
      'Every lesson stays free for everyone. Members pay for the extras, and that keeps it free.',
      'Take 5 units with you on your phone, for the flight and the village',
      'Read the Hevalo book: your whole road as one story.',
      'Every game as often as you like, alone or as the host. Your friends join free.',
      'Host quiz nights for up to 50 players. Everyone joins free.',
      expect.stringMatching(/^Every month: a seasonal look to keep, a bouquet of roses to give and 100 Zêr/),
      'Stand out as a member: a gold badge by your name, a crown ring, velvet and a golden pigeon, worn while you’re with us',
      'Your own background in up to 3 chats. It stays when your membership ends.',
      'Support the development of Kurdish: members help us make new lessons, voices and stories',
    ]);
    // no plan is pressed on anyone before they ask to see them
    expect(screen.queryByRole('radio')).toBeNull();
    cleanup();
    renderWithProviders(<PlusScreen onClose={() => undefined} from="host" />);
    expect(rows()[1]).toBe('Host quiz nights for up to 50 players. Everyone joins free.');
  });

  it('names videos in one’s day only while they are the members’ alone, first of all for who came from the camera', async () => {
    const video = 'Share videos of up to 15 seconds in your day.';
    const named = () => within(screen.getByTestId('plus-compare')).getAllByLabelText(/./).map((row) => row.getAttribute('aria-label'));
    const says = async (videos: string) => {
      cleanup();
      resetRoj();
      await readRoj(fakeClient({ 'GET /roj': ok({ own: [], friends: [], videos }) }), testAuth.user.id);
    };
    await says('plus');
    renderWithProviders(<PlusScreen onClose={() => undefined} from="video" />);
    expect(named()[1]).toBe(video);
    await says('everyone');
    renderWithProviders(<PlusScreen onClose={() => undefined} from="video" />);
    expect(named()).not.toContain(video);
    resetRoj();
  });

  it('lays out the year with its saving, the family’s plan and a month, opens the one tapped and buys it from its own button', () => {
    const checkout = euroCheckout();
    renderWithProviders(
      <CheckoutContextProvider value={checkout}>
        <PlusScreen onClose={() => undefined} from="letters" />
      </CheckoutContextProvider>,
    );
    toPlans();
    expect(screen.getByRole('heading', { name: 'Choose a plan' })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('data-testid'))).toEqual(['plus-plan-yearly', 'plus-plan-family', 'plus-plan-monthly']);
    expect(screen.getByTestId('plus-plan-yearly').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('plus-plan-yearly').textContent).toBe('12 monthsfor the price of\u00A06€34.99€2.92 a month');
    expect(screen.getByText('Save 51%')).toBeTruthy();
    expect(screen.getByRole('radio', { name: '12 months, €34.99 a year, €2.92 a month, for the price of\u00A06, First week free, Save 51%' })).toBeTruthy();
    expect(screen.getByTestId('plus-plan-family').textContent).toBe('FamilyUp to 6 people€54.99 a year€0.76 a month each');
    expect(screen.getByTestId('plus-plan-monthly').textContent).toBe('1 month€5.99 a month');
    expect(screen.getByText('One plan for up to 6 of you, wherever they live: about €0.76 each a month')).toBeTruthy();
    expect(document.body.textContent).toContain('100 Zêr (≈ €1)');
    // opening a plan buys nothing; only the open one has a button, and it says what it costs
    fireEvent.click(screen.getByTestId('plus-plan-monthly'));
    expect(screen.getByTestId('plus-plan-monthly').getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByTestId('plus-buy-yearly')).toBeNull();
    expect(checkout.buy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start my free week. 1 month, €5.99 a month' }));
    expect(checkout.buy).toHaveBeenCalledWith('app.hevalo.plus.monthly', 'letters');
    // the page's opening is counted once, credited to where it was opened from
    const views = (testAuth.client as unknown as { calls: { method: string; path: string; body?: { from?: string } }[] }).calls.filter((c) => c.path === '/me/plus/views');
    expect(views.filter((c) => c.body?.from === 'letters')).toEqual([{ method: 'POST', path: '/me/plus/views', body: { platform: 'web', from: 'letters' } }]);
  });

  it('goes back from the plans to what members get, and closes from either', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout()}>
        <PlusScreen onClose={onClose} />
      </CheckoutContextProvider>,
    );
    expect(screen.queryByTestId('plus-back')).toBeNull();
    toPlans();
    fireEvent.click(screen.getByTestId('plus-back'));
    expect(screen.getByTestId('plus-see-plans')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    toPlans();
    fireEvent.click(screen.getByTestId('plus-close'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('says what a restore came to beside the link that asked for it, not under the plans', () => {
    const base = euroCheckout();
    renderWithProviders(
      <CheckoutContextProvider value={{ ...base, state: { ...base.state, status: { phase: 'restored', count: 0 } } }}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    toPlans();
    const note = screen.getByTestId('checkout-note');
    expect(note.textContent).toContain('There was nothing to restore.');
    expect(screen.getByTestId('plus-perks').compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note.parentElement!.contains(screen.getByRole('link', { name: 'Restore purchases' }))).toBe(true);
  });

  it('leads with learning together for someone learning with or for their family', () => {
    testAuth.user.road = { for: 'family' } as never;
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout()}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    toPlans();
    expect(screen.getByText('Learn Kurdish together, on one family plan')).toBeTruthy();
    const text = document.body.textContent ?? '';
    expect(text.indexOf('One plan for up to 6 of you')).toBeLessThan(text.indexOf('Take 5 units with you'));
  });

  it('promises the free week only where the store gives this account one, and says when it will remind', () => {
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout()}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    toPlans();
    expect(screen.getByTestId('plus-terms').textContent).toMatch(/^Free until .+, then €34\.99 a year\. Renews automatically until you cancel\. We’ll remind you on .+\.$/);
    cleanup();
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout(null)}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    toPlans();
    expect(screen.queryByText(/free week|week free/i)).toBeNull();
    expect(screen.getByTestId('plus-terms').textContent).toBe('Renews automatically at €34.99 a year until you cancel.');
    expect(screen.getByRole('button', { name: 'Get Hevalo+. 12 months, €34.99 a year' })).toBeTruthy();
  });

  it('dates a free week step by step, today, the reminder and the first charge, and shows no such steps without one', () => {
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout()}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    expect(screen.queryByTestId('plus-timeline')).toBeNull();
    toPlans();
    const timeline = within(screen.getByTestId('plus-timeline'));
    expect(timeline.getByText('How your free week works')).toBeTruthy();
    expect(timeline.getByText('Today')).toBeTruthy();
    expect(timeline.getByText('We remind you that your free week is ending.')).toBeTruthy();
    expect(timeline.getByText('Your plan starts at €34.99 a year. Cancel before then and you pay nothing.')).toBeTruthy();
    // the reminder day and the first paid day are the ones the terms under the plans name
    const terms = screen.getByTestId('plus-terms').textContent ?? '';
    const [, starts, remind] = /^Free until (.+), then .+ We’ll remind you on (.+)\.$/.exec(terms) ?? [];
    expect(timeline.getByText(remind!)).toBeTruthy();
    expect(timeline.getByText(starts!)).toBeTruthy();
    cleanup();
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout(null)}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    toPlans();
    expect(screen.queryByTestId('plus-timeline')).toBeNull();
  });

  it('keeps the renewal terms over the button and the legal links on the page', () => {
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout(null)}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    toPlans();
    fireEvent.click(screen.getByTestId('plus-plan-family'));
    expect(screen.getByTestId('plus-terms').textContent).toBe('Renews automatically at €54.99 a year until you cancel.');
    expect(screen.getByRole('link', { name: 'Terms of use' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toBeTruthy();
  });

  it('offers no plan and nothing to buy without a checkout of its own, keeps the legal links, and closes', () => {
    const onClose = vi.fn();
    renderWithProviders(<PlusScreen onClose={onClose} />);
    expect(screen.queryByTestId('plus-plan-yearly')).toBeNull();
    expect(screen.queryByTestId('plus-terms')).toBeNull();
    expect(screen.getByRole('link', { name: 'Terms of use' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toBeTruthy();
    expect(screen.queryByTestId('plus-see-plans')).toBeNull();
    fireEvent.click(screen.getByTestId('plus-close'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('never shows itself to anyone under 18 or of unknown age', () => {
    testAuth.user.knownAdult = false;
    const onClose = vi.fn();
    renderWithProviders(<PlusScreen onClose={onClose} />);
    expect(screen.queryByTestId('plus-compare')).toBeNull();
    expect(onClose).toHaveBeenCalled();
  });

  it('shows the Hevalo+ friends gave, from whom and when each runs, as GET /me/plus says it', () => {
    const base = euroCheckout();
    const azad = { userId: 'u-azad', username: 'azad', displayName: 'Azad', avatarUrl: null };
    const membership: PlusMembershipView = {
      member: true,
      until: '2027-02-01T00:00:00.000Z',
      via: 'gift',
      subscription: null,
      gifts: {
        bankedDays: 365,
        runningUntil: '2027-02-01T00:00:00.000Z',
        gifts: [
          { giftId: 'g1', gift: 'month', days: 30, from: azad, givenAt: '2026-12-02T10:00:00.000Z', state: 'running', startsAt: '2026-12-02T10:00:00.000Z', endsAt: '2027-01-01T10:00:00.000Z', daysLeft: 30 },
          { giftId: 'g2', gift: 'month', days: 30, from: azad, givenAt: '2026-12-02T11:00:00.000Z', state: 'waiting', startsAt: '2027-01-01T10:00:00.000Z', endsAt: '2027-02-01T10:00:00.000Z', daysLeft: 30 },
          { giftId: 'g3', gift: 'year', days: 365, from: null, givenAt: '2026-12-02T12:00:00.000Z', state: 'banked', startsAt: null, endsAt: null, daysLeft: 365 },
        ],
      },
    };
    renderWithProviders(
      <CheckoutContextProvider value={{ ...base, state: { ...base.state, membership } }}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    const gifted = screen.getByTestId('plus-gifted');
    expect(within(gifted).getByRole('heading', { name: 'Gifted to you' })).toBeTruthy();
    const rows = within(gifted)
      .getAllByLabelText(/^1 (month|year) from/)
      .map((row) => row.getAttribute('aria-label'));
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatch(/^1 month from @azad\. Running until .*January/);
    expect(rows[1]).toMatch(/^1 month from @azad\. Starts on .*January/);
    expect(rows[2]).toBe('1 year from a Hevalo learner. Starts when your subscription stops');
    // a member by gifted time is offered no plan
    expect(screen.queryByTestId('plus-plan-yearly')).toBeNull();
  });

  it('says nothing of gifted time to a member with none, or to an older server', () => {
    const base = euroCheckout();
    renderWithProviders(
      <CheckoutContextProvider value={{ ...base, state: { ...base.state, membership: { member: true, until: '2027-02-01T00:00:00.000Z', via: 'store', subscription: null } } }}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    expect(screen.queryByTestId('plus-gifted')).toBeNull();
  });

  it('leads a member from each perk to where it is used, and the family plan’s owner to their family', async () => {
    const base = euroCheckout();
    const box = { month: '2026-12', zer: 300, item: null, seen: false };
    testAuth.client = fakeClient({ 'GET /me/members-box': ok({ box, freeGifts: 3 }), 'POST /me/plus/views': ok({}) });
    const sub = { plan: 'family' as const, productId: 'app.hevalo.family.yearly', platform: 'apple' as const, state: 'active' as const, autoRenews: true, expiresAt: '2027-12-01T00:00:00.000Z' };
    const membership: PlusMembershipView = { member: true, until: sub.expiresAt, via: 'store', subscription: sub };
    const onGo = vi.fn();
    renderWithProviders(
      <CheckoutContextProvider value={{ ...base, state: { ...base.state, membership } }}>
        <PlusScreen onClose={() => undefined} onGo={onGo} from="host" />
      </CheckoutContextProvider>,
    );
    const perks = screen.getByTestId('plus-perks');
    expect(within(perks).getByRole('heading', { name: 'Make the most of it' })).toBeTruthy();
    // what brought them here leads, as for someone deciding
    expect(within(perks).getAllByRole('link')[0]?.getAttribute('aria-label')).toBe('Host a quiz night for up to 50 players');
    await waitFor(() => expect(screen.getByTestId('plus-use-box')).toBeTruthy());
    for (const place of ['offline', 'host', 'family', 'box', 'royal'] as const) fireEvent.click(screen.getByTestId(`plus-use-${place}`));
    expect(onGo.mock.calls.map(([place]) => place)).toEqual(['offline', 'host', 'family', 'box', 'royal']);
    expect(screen.getByText('This month’s members’ box is waiting in the shop')).toBeTruthy();
  });

  it('says when the box comes to a member without one this month, and offers no family link to a plan for one', async () => {
    const base = euroCheckout();
    const client = fakeClient({ 'GET /me/members-box': ok({ box: null, freeGifts: 3 }), 'POST /me/plus/views': ok({}) });
    testAuth.client = client;
    const sub = { plan: 'yearly' as const, productId: 'app.hevalo.plus.yearly', platform: 'apple' as const, state: 'active' as const, autoRenews: true, expiresAt: '2027-12-01T00:00:00.000Z' };
    renderWithProviders(
      <CheckoutContextProvider value={{ ...base, state: { ...base.state, membership: { member: true, until: sub.expiresAt, via: 'store', subscription: sub } } }}>
        <PlusScreen onClose={() => undefined} onGo={() => undefined} />
      </CheckoutContextProvider>,
    );
    await waitFor(() => expect(client.calls.some((c) => c.path === '/me/members-box')).toBe(true));
    expect(screen.getByText('Your members’ box comes on your first visit each month. A free week doesn’t bring one.')).toBeTruthy();
    expect(screen.queryByTestId('plus-use-box')).toBeNull();
    expect(screen.queryByTestId('plus-use-family')).toBeNull();
    expect(screen.getByTestId('plus-use-host')).toBeTruthy();
  });

  /** The road as the server sends it: one skill of four lessons, `done` of them finished. */
  const road = (done: number) => ({
    'GET /courses': ok({ courses: [{ id: 'kmr', slug: 'kmr', title: 'Kurmancî', dialect: 'kmr' }] }),
    'GET /courses/kmr/map': ok({
      course: { id: 'kmr', title: 'Kurmancî' },
      units: [
        {
          unitId: 'u1',
          title: 'Hello',
          skills: [
            { skillId: 's1', level: 1, title: 'Hello', state: done === 4 ? 'completed' : 'unlocked', strength: 0, hasGrammar: false, firstLessonId: 'l1', lessons: [1, 2, 3, 4].map((n) => ({ lessonId: `l${n}`, completed: n <= done })) },
          ],
        },
      ],
    }),
    'POST /me/plus/views': ok({}),
  });
  const lead = async (routes: Parameters<typeof fakeClient>[0]): Promise<string | null> => {
    const client = fakeClient(routes);
    testAuth.client = client;
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout()}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    await waitFor(() => expect(client.calls.some((c) => c.path.startsWith('/courses'))).toBe(true));
    await act(async () => undefined);
    const said = screen.getByTestId('plus-lead').textContent;
    cleanup();
    return said;
  };

  it('says how far along their own road the reader is, from their own count', async () => {
    expect(await lead(road(3))).toBe('You’ve finished 3 of 4 lessons.\nHevalo+ helps you reach the end.');
    expect(await lead(road(0))).toBe('4 lessons to go.\nHevalo+ helps you reach the end.');
  });

  it('says what members keep free at the road’s end, and where the road cannot be read', async () => {
    const kept = 'Members keep every lesson free for everyone.';
    expect(await lead(road(4))).toBe(kept);
    expect(await lead({ 'POST /me/plus/views': ok({}) })).toBe(kept);
  });

  it('asks nothing of the box and links nowhere for someone who is not a member', () => {
    const client = fakeClient({ 'POST /me/plus/views': ok({}) });
    testAuth.client = client;
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout()}>
        <PlusScreen onClose={() => undefined} onGo={() => undefined} />
      </CheckoutContextProvider>,
    );
    toPlans();
    expect(within(screen.getByTestId('plus-perks')).queryAllByRole('link')).toHaveLength(0);
    expect(screen.queryByText('Make the most of it')).toBeNull();
    expect(client.calls.some((c) => c.path === '/me/members-box')).toBe(false);
  });

  it('never shows itself to a child’s profile', () => {
    testAuth.user.kind = 'child';
    const onClose = vi.fn();
    renderWithProviders(<PlusScreen onClose={onClose} />);
    expect(screen.queryByTestId('plus-compare')).toBeNull();
    expect(onClose).toHaveBeenCalled();
  });
});
