// @vitest-environment jsdom
/**
 * Families and child mode on the phone: the family page for an adult with none and in one, a child's ask for Hevalo+
 * answered by the family plan, making a child's profile only with the consent ticked, child mode's home with nothing
 * social and the way back behind the PIN, and the header with no search or bell for a child.
 */
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FamilyRole } from '@kurda/shared';
import { describeError } from '../api/errors';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { navigation, refocus } from '../play/testing/navigation';
import { TRANSLATIONS } from '../i18n/translations';
import { interpolate } from '../i18n/format';
import { GlobalActions } from '../navigation/TopBar';
import { SettingsPageScreen } from '../settings/SettingsPageScreen';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED, type CheckoutState } from '../checkout/checkout';
import type { FamilyOverview, PurchaseRequest } from './api';
import { ChildHome } from './ChildHome';
import { ChildProfile } from './ChildProfile';
import { forgetFamily } from './overview';
import { OfflineContext, type OfflineValue } from '../offline/OfflineContext';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));

patchReactNativeWeb({ reduceMotion: true });

const t = (key: keyof typeof TRANSLATIONS.en, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS.en[key], vars);
const ME = { ...testAuth.user };
const page = (name: Parameters<typeof SettingsPageScreen>[0]['page'], teenId?: string) =>
  renderWithProviders(<SettingsPageScreen page={name} teenId={teenId} onExit={() => undefined} />);

const NO_FAMILY: FamilyOverview = { role: null, adult: true, family: null, children: [], teensToAdd: [], pinSet: false, asks: 0 };
const child = { userId: 'c1', name: 'Rojîn', avatarUrl: null, avatarKey: 'default-03', birthYear: 2018, birthMonth: 3, age: 8, inFamily: true, today: { minutes: 12, lessons: 2 }, canConvert: false };
const IN_FAMILY: FamilyOverview = {
  role: 'owner',
  adult: true,
  family: {
    id: 'f1',
    ownerId: 'me',
    size: 3,
    max: 6,
    plusUntil: null,
    members: [
      { userId: 'me', name: 'Rojda', avatarUrl: null, role: 'owner', joinedAt: '2026-11-01T00:00:00.000Z' },
      { userId: 'a2', name: 'Baran', avatarUrl: null, role: 'adult', joinedAt: '2026-11-02T00:00:00.000Z' },
      { userId: 'c1', name: 'Rojîn', avatarUrl: null, role: 'child', joinedAt: '2026-11-03T00:00:00.000Z', parentId: 'me' },
    ],
    board: [
      { userId: 'c1', name: 'Rojîn', avatarUrl: null, role: 'child', xp: 120 },
      { userId: 'me', name: 'Rojda', avatarUrl: null, role: 'owner', xp: 40 },
      { userId: 'a2', name: 'Baran', avatarUrl: null, role: 'adult', xp: 0 },
    ],
    invite: null,
  },
  children: [child],
  teensToAdd: [],
  pinSet: true,
  asks: 0,
};

beforeEach(() => {
  forgetFamily();
  navigation.navigate.mockClear();
  navigation.replace.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  testAuth.user = ME;
});

describe('the family page', () => {
  it('tells an adult with no family what one is, with the three ways in', async () => {
    testAuth.client = fakeClient({ 'GET /me/family': ok(NO_FAMILY) });
    page('family');
    expect(await screen.findByText(t('family.intro'))).toBeTruthy();
    fireEvent.click(screen.getByTestId('family-add-child'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'familyAddChild' });
    expect(screen.getByTestId('family-start')).toBeTruthy();
    expect(screen.getByTestId('family-join')).toBeTruthy();
  });

  it('tells a teen a family is an adult’s to start', async () => {
    testAuth.client = fakeClient({ 'GET /me/family': ok({ ...NO_FAMILY, adult: false, reason: 'minor' }) });
    page('family');
    expect(await screen.findByText(t('family.none.minor'))).toBeTruthy();
  });

  it('lists a parent’s children, the week’s board and everyone else in the family', async () => {
    testAuth.client = fakeClient({ 'GET /me/family': ok(IN_FAMILY) });
    page('family');
    expect(await screen.findByTestId('family-child-c1')).toBeTruthy();
    expect(screen.getByText(t('family.board.footer'))).toBeTruthy();
    expect(screen.getByTestId('family-board-0').textContent).toContain('Rojîn');
    expect(screen.getByTestId('family-member-a2')).toBeTruthy();
    // a child of the caller is listed once, with their own page, not again among the members
    expect(screen.queryByTestId('family-member-c1')).toBeNull();
    fireEvent.click(screen.getByTestId('family-child-c1'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'familyChild', teenId: 'c1' });
  });

  it('takes someone out once however often Remove is pressed, showing it at work meanwhile', async () => {
    let answer: (v: unknown) => void = () => undefined;
    const client = fakeClient({ 'GET /me/family': ok(IN_FAMILY), 'DELETE /me/family/members/a2': () => new Promise((go) => (answer = go)) as never });
    testAuth.client = client;
    page('family');
    fireEvent.click(await screen.findByTestId('family-member-a2'));
    const confirm = await screen.findByTestId('family-remove-confirm');
    fireEvent.click(confirm);
    expect(confirm.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(confirm);
    await act(async () => answer(ok({ removed: true })));
    expect(client.calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);
  });
});

describe('a child’s ask for Hevalo+', () => {
  const ASK: PurchaseRequest = {
    id: 'r1',
    childId: 'c1',
    childName: 'Rojîn',
    kind: 'plus',
    product: 'app.hevalo.family.monthly',
    status: 'pending',
    createdAt: '2026-12-01T00:00:00.000Z',
    decidedAt: null,
  };
  const ASKED: FamilyOverview = { ...IN_FAMILY, asks: 1 };
  const none = () => undefined;
  const checkout = (availability: CheckoutState['availability']): CheckoutApi => ({
    state: { ...CLOSED, availability, membership: { member: false, until: null, via: null, subscription: null } },
    buy: none,
    restore: none,
    manage: none,
    redeemCode: none,
    retry: none,
    wake: none,
    dismiss: none,
    refreshMembership: none,
    giftsTold: none,
  });
  const familyPage = (overview: FamilyOverview, availability: CheckoutState['availability'] = 'open') => {
    const client = fakeClient({
      'GET /me/family': ok(overview),
      'GET /me/family/purchase-requests': ok({ requests: [ASK] }),
      'POST /me/family/purchase-requests/r1/decline': ok({ request: { ...ASK, status: 'declined' } }),
    });
    testAuth.client = client;
    renderWithProviders(
      <CheckoutContextProvider value={checkout(availability)}>
        <SettingsPageScreen page="family" onExit={() => undefined} />
      </CheckoutContextProvider>,
    );
    return client;
  };
  /** The asks are read once the family is; whatever they show is drawn after that answer. */
  const asksRead = async (client: ReturnType<typeof fakeClient>) => {
    await waitFor(() => expect(client.calls.some((c) => c.path === '/me/family/purchase-requests')).toBe(true));
    await act(async () => undefined);
  };

  it('opens the family plan when the owner says yes, leaving the ask for the plan to answer, and declines with Not now', async () => {
    const client = familyPage(ASKED);
    expect(await screen.findByTestId('family-ask-r1')).toBeTruthy();
    expect(screen.getByText(t('family.asks'))).toBeTruthy();
    expect(screen.getByText(t('family.asks.footer'))).toBeTruthy();
    fireEvent.click(screen.getByTestId('family-ask-yes-r1'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Plus', { plan: 'family', from: 'family' });
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);
    fireEvent.click(screen.getByTestId('family-ask-no-r1'));
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST' && c.path === '/me/family/purchase-requests/r1/decline')).toBe(true));
  });

  it('keeps the asks waiting unseen while this phone cannot buy, and once the family plan is on', async () => {
    const closed = familyPage(ASKED, 'off');
    await asksRead(closed);
    expect(screen.queryByTestId('family-ask-r1')).toBeNull();
    cleanup();
    forgetFamily();
    const covered = familyPage({ ...ASKED, family: { ...ASKED.family!, plusUntil: '2099-01-01T00:00:00.000Z' } });
    await asksRead(covered);
    expect(screen.getByTestId('family-plan')).toBeTruthy();
    expect(screen.queryByTestId('family-ask-r1')).toBeNull();
  });

  it('lets a parent who did not start the family only say not now, and says who buys the plan', async () => {
    const roles: Record<string, FamilyRole> = { me: 'adult', a2: 'owner', c1: 'child' };
    const members = IN_FAMILY.family!.members.map((m) => ({ ...m, role: roles[m.userId]! }));
    familyPage({ ...ASKED, role: 'adult', family: { ...ASKED.family!, ownerId: 'a2', members } });
    expect(await screen.findByTestId('family-ask-no-r1')).toBeTruthy();
    expect(screen.queryByTestId('family-ask-yes-r1')).toBeNull();
    expect(screen.getByText(t('family.asks.ownerBuys', { name: 'Baran' }))).toBeTruthy();
  });
});

describe('making a child’s profile', () => {
  it('says what is kept before anything is asked, and makes the profile only once consent is ticked', async () => {
    const client = fakeClient({
      'GET /cosmetics/avatars': ok({ avatars: [{ key: 'default-03', requiresPremium: false }, { key: 'default-99', requiresPremium: true }] }),
      'POST /me/family/children': ok({ child }),
    });
    testAuth.client = client;
    page('familyAddChild');
    expect(screen.getByText(t('family.add.notice.kept'))).toBeTruthy();
    expect(screen.getByText(t('family.add.notice.use'))).toBeTruthy();
    fireEvent.change(screen.getByTestId('child-name'), { target: { value: 'Rojîn' } });
    fireEvent.click(screen.getByText(t('age.month.3')));
    const years = screen.getByTestId('child-years');
    fireEvent.click(years.firstElementChild!);
    fireEvent.click(await screen.findByTestId('child-avatar-default-03'));
    // a members' avatar is not offered to a child
    expect(screen.queryByTestId('child-avatar-default-99')).toBeNull();
    const create = screen.getByTestId('child-create');
    fireEvent.click(create);
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);
    fireEvent.click(screen.getByTestId('child-consent'));
    fireEvent.click(create);
    await waitFor(() => expect(client.calls.find((c) => c.method === 'POST')?.body).toMatchObject({ name: 'Rojîn', birthMonth: 3, avatar: 'default-03', consent: true }));
  });

  it('turns the server’s refusals into the parent’s words', () => {
    const said = (code: string, details?: unknown) => describeError({ kind: 'client', code, message: 'no', status: 403, details }, t);
    expect(said('CHILD_PROFILE')).toBe(t('family.error.child'));
    expect(said('FAMILY_PIN_WRONG', { triesLeft: 3 })).toBe(t('family.pin.wrong', { count: 3 }));
    expect(said('FAMILY_NOT_ADULT', { reason: 'email' })).toBe(t('family.none.email'));
    expect(said('PAIRING_CODE_INVALID')).toBe(t('child.code.invalid'));
  });
});

describe('child mode', () => {
  const kid = (returnable: boolean) => ({ ...ME, displayName: 'Rojîn', kind: 'child' as const, child: { parentName: 'Rojda', returnable, remindersAllowed: false } });

  it('greets the child, offers only learning, and asks a parent instead of selling anything', async () => {
    testAuth.user = kid(false);
    const client = fakeClient({
      'GET /me': ok({ user: { xp: 230, streak: { current: 4 } } }),
      'GET /me/family/purchase-requests': ok({ requests: [], selling: true }),
      'POST /me/family/purchase-requests': ok({ request: { id: 'r1' } }),
    });
    testAuth.client = client;
    renderWithProviders(<ChildHome />);
    expect(screen.getByText(t('child.hello', { name: 'Rojîn' }))).toBeTruthy();
    for (const place of ['PracticeHub', 'Stories', 'Alphabet', 'Dictionary', 'Riddles', 'Proverbs', 'Garden', 'Badges']) expect(screen.getByTestId(`child-tile-${place}`)).toBeTruthy();
    for (const social of ['Friends', 'Letters', 'Shop', 'Rankings', 'Search']) expect(screen.queryByTestId(`child-tile-${social}`)).toBeNull();
    // on the child's own phone there is no parent to give it back to
    expect(screen.queryByTestId('child-back')).toBeNull();
    fireEvent.click(await screen.findByTestId('child-ask-go'));
    expect(await screen.findByText(t('child.ask.done', { name: 'Rojda' }))).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'POST')?.body).toEqual({ kind: 'plus', product: 'app.hevalo.family.monthly' });
  });

  it('shows a waiting ask as asked when the child comes back, and lets a declined one be asked again', async () => {
    testAuth.user = kid(false);
    let requests: Array<{ kind: string; status: string }> = [];
    testAuth.client = fakeClient({
      'GET /me': ok({ user: { xp: 0, streak: null } }),
      'GET /me/family/purchase-requests': () => Promise.resolve(ok({ requests, selling: true })),
    });
    renderWithProviders(<ChildHome />);
    expect(await screen.findByTestId('child-ask-go')).toBeTruthy();
    requests = [{ kind: 'plus', status: 'pending' }];
    await act(async () => refocus());
    expect(await screen.findByText(t('child.ask.done', { name: 'Rojda' }))).toBeTruthy();
    expect(screen.queryByTestId('child-ask-go')).toBeNull();
    requests = [{ kind: 'plus', status: 'declined' }];
    await act(async () => refocus());
    expect(await screen.findByTestId('child-ask-go')).toBeTruthy();
  });

  it('offers no ask while Hevalo+ is not sold, nor when the server does not say', async () => {
    testAuth.user = kid(false);
    for (const answer of [{ requests: [], selling: false }, { requests: [] }]) {
      const client = fakeClient({ 'GET /me': ok({ user: { xp: 0, streak: null } }), 'GET /me/family/purchase-requests': ok(answer) });
      testAuth.client = client;
      renderWithProviders(<ChildHome />);
      await waitFor(() => expect(client.calls.some((c) => c.method === 'GET' && c.path === '/me/family/purchase-requests')).toBe(true));
      await act(async () => undefined);
      expect(screen.queryByTestId('child-ask')).toBeNull();
      cleanup();
    }
  });

  it('asks nothing of a child who is already a Hevalo+ member', () => {
    testAuth.user = kid(false);
    testAuth.client = fakeClient({ 'GET /me': ok({ user: { xp: 0, streak: null } }) });
    const offline = { supported: true, online: true, member: true, units: [], waiting: 0 } as unknown as OfflineValue;
    renderWithProviders(
      <OfflineContext.Provider value={offline}>
        <ChildHome />
      </OfflineContext.Provider>,
    );
    expect(screen.getByTestId('child-tile-Badges')).toBeTruthy();
    expect(screen.queryByTestId('child-ask')).toBeNull();
  });

  it('offers a child on a family’s Hevalo+ their downloads, and nobody else', () => {
    testAuth.user = kid(false);
    testAuth.client = fakeClient({ 'GET /me': ok({ user: { xp: 0, streak: null } }) });
    const offline = (member: boolean) => ({ supported: true, online: true, member, units: [], waiting: 0 }) as unknown as OfflineValue;
    renderWithProviders(
      <OfflineContext.Provider value={offline(true)}>
        <ChildHome />
      </OfflineContext.Provider>,
    );
    fireEvent.click(screen.getByTestId('child-tile-Downloads'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Downloads');
    cleanup();
    renderWithProviders(
      <OfflineContext.Provider value={offline(false)}>
        <ChildHome />
      </OfflineContext.Provider>,
    );
    expect(screen.queryByTestId('child-tile-Downloads')).toBeNull();
  });

  it('gives the parent’s phone back only with the PIN', async () => {
    testAuth.user = kid(true);
    testAuth.client = fakeClient({ 'GET /me': ok({ user: { xp: 0, streak: null } }) });
    const returnToParent = vi.fn(async () => ({ message: t('family.pin.wrong', { count: 4 }), code: 'FAMILY_PIN_WRONG' }));
    testAuth.returnToParent = returnToParent;
    renderWithProviders(<ChildHome />);
    fireEvent.click(screen.getByTestId('child-back'));
    const go = await screen.findByTestId('child-pin-go');
    fireEvent.change(screen.getByTestId('child-pin'), { target: { value: '12' } });
    fireEvent.click(go);
    expect(returnToParent).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('child-pin'), { target: { value: '1234' } });
    fireEvent.click(go);
    await waitFor(() => expect(returnToParent).toHaveBeenCalledWith('1234'));
    expect(await screen.findByText(t('family.pin.wrong', { count: 4 }))).toBeTruthy();
  });

  it('tells the child, on their own page, who made the profile and that nobody else sees them', () => {
    testAuth.user = kid(false);
    renderWithProviders(<ChildProfile onExit={() => undefined} />);
    expect(screen.getByTestId('child-note').textContent).toContain(t('child.note'));
  });

  it('shows a child no search and no bell', () => {
    testAuth.user = kid(false);
    renderWithProviders(<GlobalActions />);
    expect(screen.queryByTestId('top-search')).toBeNull();
    testAuth.user = ME;
    cleanup();
    testAuth.client = fakeClient({ 'GET /me/notifications/unread-count': fail({ status: 500 }) });
    renderWithProviders(<GlobalActions />);
    expect(screen.getByTestId('top-search')).toBeTruthy();
  });
});

describe('a child’s page', () => {
  it('keeps code games off until the parent turns them on, and says what they let the child do', async () => {
    const detail = (codeGamesAllowed: boolean) => ({
      child,
      remindersAllowed: false,
      purchasesAllowed: false,
      codeGamesAllowed,
      consentedAt: '2026-11-03T00:00:00.000Z',
      consentVersion: 'test',
      devices: [],
    });
    const client = fakeClient({
      'GET /me/family': ok(IN_FAMILY),
      'GET /me/family/children/c1': ok(detail(false)),
      'PATCH /me/family/children/c1': ok(detail(true)),
    });
    testAuth.client = client;
    page('familyChild', 'c1');
    const games = await screen.findByRole('switch', { name: t('family.codeGames') });
    expect(games.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText(t('family.codeGames.footer', { name: 'Rojîn' }))).toBeTruthy();
    fireEvent.click(games);
    await waitFor(() => expect(screen.getByRole('switch', { name: t('family.codeGames') }).getAttribute('aria-checked')).toBe('true'));
    expect(client.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ codeGamesAllowed: true });
  });
});
