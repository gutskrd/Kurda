// @vitest-environment jsdom
/** What someone under 13 sees instead of an account: how to ask a parent, and the way in with the parent’s code. */
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('expo-audio', () => import('../../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../../auth/guide/testing/navigation'));
const auth: { childSignIn: (code: string) => Promise<{ message: string; code?: string } | null> } = { childSignIn: async () => null };
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => auth }));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Share } from 'react-native';
import { TRANSLATIONS } from '../../i18n/translations';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { AgeStopScreen } from './AgeStopScreen';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const en = TRANSLATIONS.en;

describe('asking a parent', () => {
  it('says who accounts are for, how a parent makes a child profile, and that nothing was kept', () => {
    renderWithProviders(<AgeStopScreen kind="refused" />);
    expect(screen.getByText(en['age.parent.title'])).toBeTruthy();
    expect(screen.getByText(en['age.parent.lead'])).toBeTruthy();
    expect(screen.getByText(en['age.parent.step.signIn'])).toBeTruthy();
    // The menu names in the steps are the app’s own, so they match what the parent sees.
    expect(screen.getByText('They go to Settings, then Family, and tap Add a child.')).toBeTruthy();
    expect(screen.getByText(en['age.parent.nothingKept'])).toBeTruthy();
    // There is no way back to the age question to try a different year.
    expect(screen.queryByText(en['guide.register.age.question'])).toBeNull();
  });

  it('sends a parent a message with the steps and the page on child profiles', async () => {
    const share = vi.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    renderWithProviders(<AgeStopScreen kind="refused" />);
    fireEvent.click(screen.getByTestId('ask-parent-share'));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const { message } = share.mock.calls[0]![0] as { message: string };
    expect(message).toContain('go to Settings, then Family, and tap Add a child');
    expect(message).toContain('https://hevalo.app/privacy#children');
  });

  it('opens the code a parent gives, and comes back here rather than to sign-up', async () => {
    const childSignIn = vi.fn(async () => null);
    auth.childSignIn = childSignIn;
    renderWithProviders(<AgeStopScreen kind="refused" />);
    fireEvent.click(screen.getByTestId('ask-parent-code'));
    const input = screen.getByTestId('child-code-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '12345678' } });
    fireEvent.click(screen.getByTestId('child-code-go'));
    await waitFor(() => expect(childSignIn).toHaveBeenCalledWith('12345678'));
    fireEvent.click(screen.getByRole('button', { name: en['common.back'] }));
    expect(screen.getByText(en['age.parent.title'])).toBeTruthy();
  });

  it('says the account was closed when the birth month closed it', () => {
    renderWithProviders(<AgeStopScreen kind="closed" />);
    expect(screen.getByText(en['age.stop.closed'])).toBeTruthy();
    expect(screen.queryByText(en['age.parent.nothingKept'])).toBeNull();
    expect(screen.getByTestId('ask-parent-code')).toBeTruthy();
  });
});
