// @vitest-environment jsdom
/** A country’s rule on the phone: the note and the wall that name the age a part opens at or say none does, and the sentences for its refusals. */
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { Text } from 'react-native';
import type { SocialRuleState } from '@kurda/shared';
import { describeError } from '../api/errors';
import { fakeClient, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { navigation } from '../play/testing/navigation';
import { TRANSLATIONS } from '../i18n/translations';
import { interpolate } from '../i18n/format';
import { ParentalNote, ParentalWallBody } from './ParentalNote';
import { SupervisionProvider, useParentalOff } from './supervision';

patchReactNativeWeb({ reduceMotion: true });
const signedIn = testAuth.user;
afterEach(() => {
  cleanup();
  testAuth.user = signedIn;
  navigation.navigate.mockReset();
});

const t = (key: keyof typeof TRANSLATIONS.en, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS.en[key], vars);
const ALL: SocialRuleState['closes'] = ['chat', 'letters', 'posts', 'games', 'friends'];
const TR: SocialRuleState = { country: 'TR', subdivision: null, opensAt: 15, closes: ALL, parentOpens: false, feedEnds: false };
const KR: SocialRuleState = { country: 'KR', subdivision: null, opensAt: 14, closes: ALL, parentOpens: true, feedEnds: false };
const AU: SocialRuleState = { country: 'AU', subdivision: null, opensAt: 16, closes: ['letters'], parentOpens: false, feedEnds: true };
const TN: SocialRuleState = { country: 'US', subdivision: 'US-TN', opensAt: null, closes: ALL, parentOpens: false, feedEnds: false };
const under = (social: SocialRuleState) => {
  testAuth.user = { ...signedIn, here: { country: social.country, subdivision: social.subdivision, signupAge: 13, childProfileUntil: 13, social } };
  testAuth.client = fakeClient({});
};

function Composer({ part }: { part: 'chat' | 'letters' }): React.JSX.Element {
  return useParentalOff(part) ? <ParentalNote part={part} /> : <Text>composer</Text>;
}

describe('a part closed where the account is used', () => {
  it('says in its place that it opens at the country’s age, not that a parent turned it off', () => {
    under(TR);
    renderWithProviders(
      <SupervisionProvider>
        <Composer part="chat" />
      </SupervisionProvider>,
    );
    expect(screen.getByTestId('parental-note').textContent).toBe('Where you are, this part of Hevalo opens at 15.');
  });

  it('leaves open what the rule does not close', () => {
    under(AU);
    renderWithProviders(
      <SupervisionProvider>
        <Composer part="chat" />
      </SupervisionProvider>,
    );
    expect(screen.getByText('composer')).toBeTruthy();
    cleanup();
    renderWithProviders(
      <SupervisionProvider>
        <Composer part="letters" />
      </SupervisionProvider>,
    );
    expect(screen.getByTestId('parental-note').textContent).toBe('Where you are, this part of Hevalo opens at 16.');
  });

  it('offers to connect a parent on the wall only where a parent opens it', () => {
    under(KR);
    renderWithProviders(<ParentalWallBody part="chat" />);
    expect(screen.getByTestId('here-wall-chat')).toBeTruthy();
    expect(screen.getByText(t('here.closedParent', { age: 14 }))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Connect a parent' }));
    expect(navigation.navigate).toHaveBeenCalledWith('SettingsPage', { page: 'parental' });
    cleanup();
    under(TR);
    renderWithProviders(<ParentalWallBody part="chat" />);
    expect(screen.getByText(t('here.closed', { age: 15 }))).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says a learning-only state closes the part for everyone, with no age and no parent to offer', () => {
    under(TN);
    renderWithProviders(
      <SupervisionProvider>
        <Composer part="chat" />
      </SupervisionProvider>,
    );
    expect(screen.getByTestId('parental-note').textContent).toBe(t('here.learningOnly'));
    cleanup();
    renderWithProviders(<ParentalWallBody part="letters" />);
    expect(screen.getByText(t('here.learningOnly'))).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('the sentences for a country’s refusals', () => {
  const said = (code: string, details?: unknown) => describeError({ kind: 'client', code, message: 'refused', status: 403, details }, t);

  it('names the age a closed part opens at, and the parent where one opens it', () => {
    expect(said('CLOSED_HERE', { control: 'chat', country: 'TR', opensAt: 15, parentOpens: false })).toBe(t('here.closed', { age: 15 }));
    expect(said('CLOSED_HERE', { control: 'chat', country: 'KR', opensAt: 14, parentOpens: true })).toBe(t('here.closedParent', { age: 14 }));
    expect(said('CLOSED_HERE')).toBe(t('here.closedSoon'));
    expect(said('CLOSED_HERE', { control: 'chat', country: 'US', subdivision: 'US-MS', opensAt: null, parentOpens: false })).toBe(t('here.learningOnly'));
  });

  it('names a country’s higher sign-up age, and the child profile where it covers the years between', () => {
    expect(said('UNDER_MINIMUM_AGE', { minimumAge: 14, country: 'KR' })).toBe(t('age.here.refusedParent', { age: 14 }));
    expect(said('UNDER_MINIMUM_AGE', { minimumAge: 18, country: 'IN' })).toBe(t('age.here.refused', { age: 18 }));
    expect(said('UNDER_MINIMUM_AGE', { minimumAge: 13 })).toBe(t('error.code.underMinimumAge'));
    expect(said('UNDER_MINIMUM_AGE')).toBe(t('error.code.underMinimumAge'));
  });
});
