// @vitest-environment jsdom
/** The page in place of a significant change a parent has not approved yet: what it says, and the one step it offers. */
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Text } from 'react-native';
import { TRANSLATIONS } from '../i18n/translations';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';

const keychain = vi.hoisted(() => new Map<string, string>());
const age = vi.hoisted(() => ({ module: null as unknown, range: null as unknown }));
const ask = vi.hoisted(() => ({ listeners: [] as ((a: { questionId: string; approved: boolean }) => void)[], sends: true }));
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => keychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    keychain.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    keychain.delete(key);
  },
}));
vi.mock('../auth/storeAge', () => ({
  ageRangeModule: () => age.module,
  storeAgeRange: async () => age.range,
  refreshStoreAgeRange: async () => age.range,
}));
vi.mock('../../modules/hevalo-parent-ask', () => ({
  parentAsk: {
    isAvailable: () => true,
    askAsync: vi.fn(async () => {
      if (!ask.sends) throw new Error('not sent');
      return 'question-1';
    }),
    addListener: (_: string, listener: (a: { questionId: string; approved: boolean }) => void) => {
      ask.listeners.push(listener);
      return { remove: () => undefined };
    },
  },
}));
vi.mock('./changes', () => ({
  SIGNIFICANT_CHANGES: [{ id: 'voice', version: '9.0.0', effective: '2027-03-01', features: ['voice'], description: 'storeConsent.ask.body' }],
}));

import { parentAsk } from '../../modules/hevalo-parent-ask';
import { resetStoreConsent, startStoreConsent } from './storeConsent';
import { StoreConsentWall } from './StoreConsentWall';

patchReactNativeWeb({ reduceMotion: true });

const en = TRANSLATIONS.en;
const MARCH_FIRST = Date.parse('2027-03-01T00:00:00Z');
const consentRules = {
  isEligibleForAgeFeaturesAsync: async () => true,
  requestAgeSignalsAccessAsync: async () => 'SHARED',
  requestAgeRangeAsync: async () => ({ lowerBound: 13, upperBound: 15 }),
  getRequiredRegulatoryFeaturesAsync: async () => ['significantAppChangeRequiresParentalConsent'],
};

function place(feature: string, os: string) {
  return renderWithProviders(
    <StoreConsentWall feature={feature} os={os} onBack={() => undefined}>
      <Text>voice rooms</Text>
    </StoreConsentWall>,
  );
}

beforeEach(() => {
  keychain.clear();
  resetStoreConsent();
  ask.listeners = [];
  ask.sends = true;
  age.module = consentRules;
  age.range = { lower: 13, upper: 15 };
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('a feature no change lists', () => {
  it('opens at once, with nothing read', () => {
    place('lessons', 'ios');
    expect(screen.getByText('voice rooms')).toBeTruthy();
    expect(keychain.size).toBe(0);
  });
});

describe('on iPhone, a minor where the rules ask for a parent', () => {
  it('asks the parent, waits, and opens on their yes', async () => {
    startStoreConsent('ios');
    place('voice', 'ios');
    expect(await screen.findByText(en['storeConsent.ask.title'])).toBeTruthy();
    expect(screen.queryByText('voice rooms')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en['storeConsent.ask.button'] }));
    expect(await screen.findByText(en['storeConsent.waiting.title'])).toBeTruthy();
    expect(parentAsk?.askAsync).toHaveBeenCalledWith(en['storeConsent.ask.body']);
    await act(async () => {
      ask.listeners.forEach((l) => l({ questionId: 'question-1', approved: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(await screen.findByText('voice rooms')).toBeTruthy();
  });

  it('says so calmly when the parent says no, and lets the learner ask again', async () => {
    startStoreConsent('ios');
    place('voice', 'ios');
    fireEvent.click(await screen.findByRole('button', { name: en['storeConsent.ask.button'] }));
    await screen.findByText(en['storeConsent.waiting.title']);
    await act(async () => {
      ask.listeners.forEach((l) => l({ questionId: 'question-1', approved: false }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(await screen.findByText(en['storeConsent.declined.title'])).toBeTruthy();
    expect(screen.getByText(en['storeConsent.declined.body'])).toBeTruthy();
    expect(screen.getByRole('button', { name: en['storeConsent.askAgain'] })).toBeTruthy();
  });

  it('keeps the page and says the request did not go through', async () => {
    ask.sends = false;
    place('voice', 'ios');
    fireEvent.click(await screen.findByRole('button', { name: en['storeConsent.ask.button'] }));
    expect(await screen.findByText(en['storeConsent.failed'])).toBeTruthy();
    expect(screen.getByText(en['storeConsent.ask.title'])).toBeTruthy();
  });

  it('opens for an adult', async () => {
    age.range = { lower: 18, upper: null };
    place('voice', 'ios');
    expect(await screen.findByText('voice rooms')).toBeTruthy();
  });
});

describe('on Android, where the store asks the parent itself', () => {
  it('waits with a way to look again, and opens once the approval covers the change', async () => {
    age.range = { lower: 13, upper: 15, play: { status: 'PENDING', through: null } };
    place('voice', 'android');
    expect(await screen.findByText(en['storeConsent.waiting.title'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: en['storeConsent.ask.button'] })).toBeNull();
    age.range = { lower: 13, upper: 15, play: { status: 'APPROVED', through: MARCH_FIRST } };
    fireEvent.click(screen.getByRole('button', { name: en['storeConsent.check'] }));
    await waitFor(() => expect(screen.getByText('voice rooms')).toBeTruthy());
    expect(keychain.size).toBe(0);
  });

  it('says when the parent refused', async () => {
    age.range = { lower: 13, upper: 15, play: { status: 'DECLINED', through: null } };
    place('voice', 'android');
    expect(await screen.findByText(en['storeConsent.declined.title'])).toBeTruthy();
    expect(screen.getByRole('button', { name: en['storeConsent.check'] })).toBeTruthy();
  });
});
