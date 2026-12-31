// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { pressBack, resetHardwareBack } from '../navigation/testing/hardwareBack';
import { navigation } from '../play/testing/navigation';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED } from '../checkout/checkout';
import { ChestScreen } from './ChestScreen';

/*
 * The chest screen: shut and waiting, the lid swings open on a tap, a column of light breathes out of it and the
 * contents rise as tiles with a count; under Reduce Motion it just stands open with the column still.
 */

// Full motion here, so the lid is seen going and the column breathing.
patchReactNativeWeb();
afterEach(() => {
  cleanup();
  resetHardwareBack();
});

const opening = ok({ questId: 'q:streak', tier: 'rare', currency: 'zer', amount: 40, balance: 1292, earnsZer: true, gewher: 35, gewherBalance: 85 });

describe('the chest screen', () => {
  it('waits shut with its lid on and its lock glinting, then swings open on a tap: the light breathes out of it and the counts rise', async () => {
    testAuth.client = fakeClient({ 'POST /me/quests/q%3Astreak/claim': opening });
    renderWithProviders(<ChestScreen questId="q:streak" tier="rare" onDone={() => undefined} />);
    expect(screen.getByRole('heading', { name: 'Brass chest' })).toBeTruthy();
    expect(screen.getByTestId('chest-art-lid')).toBeTruthy();
    expect(screen.queryByTestId('chest-art-lid-open')).toBeNull();
    expect(screen.queryByTestId('chest-art-rays-breathing')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));
    // The garden's gems beside a member's Zêr: a tile each over the lid, both said, both balances in the corner.
    expect(await screen.findByRole('heading', { name: '+35 gems +40 Zêr' })).toBeTruthy();
    expect(screen.getByText('× 35')).toBeTruthy();
    expect(screen.getByText('× 40')).toBeTruthy();
    expect(screen.getByLabelText('You have 85 gems')).toBeTruthy();
    expect(screen.getByLabelText('You have 1,292 Zêr')).toBeTruthy();
    // Only the first chest leads to the garden.
    expect(screen.queryByTestId('chest-first')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Plant something with them' })).toBeNull();
    // The shut lid is still there on its way out, the open one has landed, and the column is breathing.
    expect(screen.getByTestId('chest-art-lid')).toBeTruthy();
    expect(screen.getByTestId('chest-art-lid-open')).toBeTruthy();
    expect(screen.getByTestId('chest-art-rays-breathing')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  });

  it('closes with the phone’s own back as with Continue, but stays while it is being opened', async () => {
    let arrive!: (res: typeof opening) => void;
    testAuth.client = fakeClient({ 'POST /me/quests/q%3Astreak/claim': () => new Promise<typeof opening>((done) => (arrive = done)) });
    const onDone = vi.fn();
    renderWithProviders(<ChestScreen questId="q:streak" tier="rare" onDone={onDone} />);
    act(() => void pressBack());
    expect(onDone).toHaveBeenLastCalledWith(false);
    onDone.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));
    act(() => void pressBack());
    expect(onDone).not.toHaveBeenCalled();
    await act(async () => arrive(opening));
    await screen.findByRole('heading', { name: '+35 gems +40 Zêr' });
    act(() => void pressBack());
    expect(onDone).toHaveBeenCalledExactlyOnceWith(true);
  });

  describe('for someone who does not earn Zêr', () => {
    const gemsOnly = ok({ questId: 'q:streak', tier: 'rare', currency: 'zer', amount: 0, balance: 40, earnsZer: false, gewher: 20, gewherBalance: 60 });
    // The day's gems already earned in full, so the chest has nothing to count.
    const empty = ok({ questId: 'q:streak', tier: 'rare', currency: 'zer', amount: 0, balance: 40, earnsZer: false, gewher: 0, gewherBalance: 3000 });
    /** An open checkout, the one way the phone shows Hevalo+ to someone. */
    const openCheckout = (): CheckoutApi => {
      const none = () => undefined;
      return {
        state: { ...CLOSED, availability: 'open', products: {}, membership: { member: false, until: null, via: null, subscription: null }, platform: 'apple' },
        buy: none, restore: none, manage: none, redeemCode: none, retry: none, wake: none, dismiss: none, refreshMembership: none, giftsTold: none,
      };
    };
    const open = (knownAdult: boolean, answer = gemsOnly) => {
      testAuth.user = { ...testAuth.user, knownAdult };
      testAuth.client = fakeClient({ 'POST /me/quests/q%3Astreak/claim': answer });
      renderWithProviders(
        <CheckoutContextProvider value={openCheckout()}>
          <ChestScreen questId="q:streak" tier="rare" onDone={() => undefined} />
        </CheckoutContextProvider>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));
    };
    afterEach(() => {
      testAuth.user = { ...testAuth.user, knownAdult: undefined };
    });

    it('gives the garden’s gems, and tells a known adult once, quietly, that Zêr in chests is a members’ perk, counting none', async () => {
      open(true);
      expect(await screen.findByRole('heading', { name: '+20 gems' })).toBeTruthy();
      expect(screen.getByText('× 20')).toBeTruthy();
      expect(screen.getByLabelText('You have 60 gems')).toBeTruthy();
      expect(screen.getByTestId('chest-members').textContent).toBe('Zêr in chests comes with Hevalo+.');
      expect(screen.queryByText('× 0')).toBeNull();
      expect(screen.queryByLabelText('You have 40 Zêr')).toBeNull();
    });

    it('gives anyone whose age is not known the gems with no word of Hevalo+', async () => {
      open(false);
      expect(await screen.findByRole('heading', { name: '+20 gems' })).toBeTruthy();
      expect(screen.queryByText(/Hevalo\+/)).toBeNull();
      expect(screen.queryByText(/Zêr/)).toBeNull();
    });

    it('only says the quest is done when the chest has nothing to count', async () => {
      open(false, empty);
      expect(await screen.findByRole('heading', { name: 'Quest complete!' })).toBeTruthy();
      expect(screen.queryByText(/Hevalo\+/)).toBeNull();
      expect(screen.queryByText('× 0')).toBeNull();
      expect(screen.getByLabelText('You have 3,000 gems')).toBeTruthy();
    });
  });

  it('shows a potion found in the chest under its Zêr, with its picture, and says both', async () => {
    const said: string[] = [];
    const announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation((words) => void said.push(words));
    try {
      testAuth.client = fakeClient({ 'POST /me/quests/q%3Astreak/claim': ok({ ...(opening.ok ? opening.data : {}), potion: true }) });
      renderWithProviders(<ChestScreen questId="q:streak" tier="rare" onDone={() => undefined} />);
      fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));
      expect(await screen.findByRole('heading', { name: '+35 gems +40 Zêr' })).toBeTruthy();
      const potion = screen.getByTestId('chest-potion');
      expect(potion.textContent).toBe('+1 potion');
      expect(potion.querySelector('svg')).toBeTruthy();
      await waitFor(() => expect(said).toContain('+35 gems +40 Zêr +1 potion'));
    } finally {
      announce.mockRestore();
    }
  });

  it('holds no potion unless the server says so', async () => {
    testAuth.client = fakeClient({ 'POST /me/quests/q%3Astreak/claim': opening });
    renderWithProviders(<ChestScreen questId="q:streak" tier="rare" onDone={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));
    expect(await screen.findByRole('heading', { name: '+35 gems +40 Zêr' })).toBeTruthy();
    expect(screen.queryByTestId('chest-potion')).toBeNull();
  });

  it('says what the first chest’s extra gems are for, and leads them to the seed shop once the chest is done with', async () => {
    const said: string[] = [];
    const announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation((words) => void said.push(words));
    navigation.navigate.mockClear();
    try {
      const first = { questId: 'q:streak', tier: 'common', currency: 'zer', amount: 0, balance: 0, earnsZer: false, gewher: 170, gewherBalance: 170, firstGewher: 150 };
      testAuth.client = fakeClient({ 'POST /me/quests/q%3Astreak/claim': ok(first) });
      const onDone = vi.fn();
      renderWithProviders(<ChestScreen questId="q:streak" tier="common" onDone={onDone} />);
      fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));
      expect(await screen.findByRole('heading', { name: '+170 gems' })).toBeTruthy();
      expect(screen.getByTestId('chest-first').textContent).toBe('Your first chest holds 150 extra gems for your garden.');
      await waitFor(() => expect(said).toContain('+170 gems Your first chest holds 150 extra gems for your garden.'));

      fireEvent.click(screen.getByRole('button', { name: 'Plant something with them' }));
      expect(onDone).toHaveBeenCalledWith(true);
      expect(navigation.navigate).toHaveBeenCalledWith('Garden', { seeds: true });
      // Opened first, so the way on is in place behind the garden.
      expect(onDone.mock.invocationCallOrder[0]).toBeLessThan(navigation.navigate.mock.invocationCallOrder[0]!);
    } finally {
      announce.mockRestore();
    }
  });

  it('simply stands open under Reduce Motion, the column still, the gold fading in', async () => {
    patchReactNativeWeb({ reduceMotion: true });
    try {
      testAuth.client = fakeClient({ 'POST /me/quests/q%3Astreak/claim': opening });
      renderWithProviders(<ChestScreen questId="q:streak" tier="rare" onDone={() => undefined} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Open the chest' }));
      expect(await screen.findByRole('heading', { name: '+35 gems +40 Zêr' })).toBeTruthy();
      await waitFor(() => expect(screen.queryByTestId('chest-art-lid')).toBeNull());
      expect(screen.getByTestId('chest-art-lid-open')).toBeTruthy();
      expect(screen.getByTestId('chest-art-rays')).toBeTruthy();
      expect(screen.queryByTestId('chest-art-rays-breathing')).toBeNull();
    } finally {
      patchReactNativeWeb();
    }
  });
});
