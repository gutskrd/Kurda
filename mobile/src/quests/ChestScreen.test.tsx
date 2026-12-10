// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED } from '../checkout/checkout';
import { ChestScreen } from './ChestScreen';

/*
 * The chest screen: shut and waiting, the lid swings open on a tap, a column of light breathes out of it and the
 * contents rise as a tile with a count; under Reduce Motion it just stands open with the column still.
 */

// Full motion here, so the lid is seen going and the column breathing.
patchReactNativeWeb();
afterEach(cleanup);

const opening = ok({ questId: 'q:streak', tier: 'rare', currency: 'zer', amount: 40, balance: 1292, earnsZer: true });

describe('the chest screen', () => {
  it('waits shut with its lid on and its lock glinting, then swings open on a tap: the light breathes out of it and the count rises', async () => {
    testAuth.client = fakeClient({ 'POST /me/quests/q%3Astreak/claim': opening });
    renderWithProviders(<ChestScreen questId="q:streak" tier="rare" onDone={() => undefined} />);
    expect(screen.getByRole('heading', { name: 'Brass chest' })).toBeTruthy();
    expect(screen.getByTestId('chest-art-lid')).toBeTruthy();
    expect(screen.queryByTestId('chest-art-lid-open')).toBeNull();
    expect(screen.queryByTestId('chest-art-rays-breathing')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));
    expect(await screen.findByRole('heading', { name: '+40 Zêr' })).toBeTruthy();
    expect(screen.getByText('× 40')).toBeTruthy();
    expect(screen.getByLabelText('You have 1,292 Zêr')).toBeTruthy();
    // The shut lid is still there on its way out, the open one has landed, and the column is breathing.
    expect(screen.getByTestId('chest-art-lid')).toBeTruthy();
    expect(screen.getByTestId('chest-art-lid-open')).toBeTruthy();
    expect(screen.getByTestId('chest-art-rays-breathing')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  });

  describe('for someone who does not earn Zêr', () => {
    const empty = ok({ questId: 'q:streak', tier: 'rare', currency: 'zer', amount: 0, balance: 40, earnsZer: false });
    /** An open checkout, the one way the phone shows Hevalo+ to someone. */
    const openCheckout = (): CheckoutApi => {
      const none = () => undefined;
      return {
        state: { ...CLOSED, availability: 'open', products: {}, membership: { member: false, until: null, via: null, subscription: null }, platform: 'apple' },
        buy: none, restore: none, manage: none, redeemCode: none, retry: none, wake: none, dismiss: none, refreshMembership: none, giftsTold: none,
      };
    };
    const open = (knownAdult: boolean) => {
      testAuth.user = { ...testAuth.user, knownAdult };
      testAuth.client = fakeClient({ 'POST /me/quests/q%3Astreak/claim': empty });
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

    it('tells a known adult once that Zêr in chests is a members’ perk, and counts none', async () => {
      open(true);
      expect(await screen.findByRole('heading', { name: 'Zêr in chests comes with Hevalo+.' })).toBeTruthy();
      expect(screen.queryByText('× 0')).toBeNull();
      expect(screen.queryByLabelText('You have 40 Zêr')).toBeNull();
    });

    it('only says the quest is done to anyone whose age is not known, with no word of Hevalo+', async () => {
      open(false);
      expect(await screen.findByRole('heading', { name: 'Quest complete!' })).toBeTruthy();
      expect(screen.queryByText(/Hevalo\+/)).toBeNull();
      expect(screen.queryByText('× 0')).toBeNull();
    });
  });

  it('shows a potion found in the chest under its Zêr, with its picture, and says both', async () => {
    const said: string[] = [];
    const announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation((words) => void said.push(words));
    try {
      testAuth.client = fakeClient({ 'POST /me/quests/q%3Astreak/claim': ok({ ...(opening.ok ? opening.data : {}), potion: true }) });
      renderWithProviders(<ChestScreen questId="q:streak" tier="rare" onDone={() => undefined} />);
      fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));
      expect(await screen.findByRole('heading', { name: '+40 Zêr' })).toBeTruthy();
      const potion = screen.getByTestId('chest-potion');
      expect(potion.textContent).toBe('+1 potion');
      expect(potion.querySelector('svg')).toBeTruthy();
      await waitFor(() => expect(said).toContain('+40 Zêr +1 potion'));
    } finally {
      announce.mockRestore();
    }
  });

  it('holds no potion unless the server says so', async () => {
    testAuth.client = fakeClient({ 'POST /me/quests/q%3Astreak/claim': opening });
    renderWithProviders(<ChestScreen questId="q:streak" tier="rare" onDone={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));
    expect(await screen.findByRole('heading', { name: '+40 Zêr' })).toBeTruthy();
    expect(screen.queryByTestId('chest-potion')).toBeNull();
  });

  it('simply stands open under Reduce Motion, the column still, the gold fading in', async () => {
    patchReactNativeWeb({ reduceMotion: true });
    try {
      testAuth.client = fakeClient({ 'POST /me/quests/q%3Astreak/claim': opening });
      renderWithProviders(<ChestScreen questId="q:streak" tier="rare" onDone={() => undefined} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Open the chest' }));
      expect(await screen.findByRole('heading', { name: '+40 Zêr' })).toBeTruthy();
      await waitFor(() => expect(screen.queryByTestId('chest-art-lid')).toBeNull());
      expect(screen.getByTestId('chest-art-lid-open')).toBeTruthy();
      expect(screen.getByTestId('chest-art-rays')).toBeTruthy();
      expect(screen.queryByTestId('chest-art-rays-breathing')).toBeNull();
    } finally {
      patchReactNativeWeb();
    }
  });
});
