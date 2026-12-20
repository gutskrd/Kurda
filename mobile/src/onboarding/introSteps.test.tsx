// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../auth/guide/testing/navigation'));
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));

import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { TRANSLATIONS } from '../i18n/translations';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { plain } from '../welcome/Emphasis';
import { SkyFlow } from '../welcome/SkySheet';
import { WelcomeWorld } from '../welcome/world';
import { useIntroSteps } from './introSteps';

/*
 * The intro as the first steps of the first-run flow, on the evening sky: the opening waits for its swipe up (or a tap
 * on its knob), then the welcome leads on with Get started or to signing in, outside the bar; the language choice ticks
 * when it changes and turns every word after it; and Skip goes on to the road.
 */

const haveAccount = vi.fn();

/** The intro followed by a stand-in for the road it leads to, in a world still shut when it opens on the welcome, as on a first launch. */
function Intro({ initialStep }: { initialStep?: string }) {
  const steps = useIntroSteps({ skipTo: 'road', onHaveAccount: haveAccount });
  return (
    <WelcomeWorld opened={initialStep !== undefined && initialStep !== 'welcome'}>
      <SkyFlow steps={[...steps, { key: 'road', question: 'The road', says: 'On to the road.', render: () => null }]} initialStep={initialStep} onFinish={() => undefined} />
    </WelcomeWorld>
  );
}

let felt: HapticEvent[] = [];
let stop: () => void = () => undefined;

beforeEach(() => {
  patchReactNativeWeb({ reduceMotion: true });
  // A language chosen in one test is saved as the app's, and must not be the next test's.
  globalThis.localStorage?.clear();
  resetHaptics();
  felt = [];
  stop = onHaptic((e) => felt.push(e));
  haveAccount.mockReset();
});
afterEach(() => {
  stop();
  cleanup();
});

async function settle(): Promise<void> {
  await act(async () => undefined);
}

async function press(name: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

const en = TRANSLATIONS.en;
const de = TRANSLATIONS.de;
const question = (text: string) => screen.getByRole('heading', { name: plain(text) });

describe('the intro steps', () => {
  it('opens on the name and the way up, then the welcome: one heading, Get started and a way to sign in, with no bar, Skip or Back', async () => {
    renderWithProviders(<Intro />);
    await settle();
    expect(screen.getByRole('heading', { name: 'Hevalo' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: en['welcome.start'] })).toBeNull();
    await press(en['welcome.swipe']);
    expect(felt).toEqual(['tap']);
    expect(question(en['welcome.sky.title'])).toBeTruthy();
    // The name is only faded out once open, and not read out with the welcome.
    expect(screen.queryByRole('heading', { name: 'Hevalo' })).toBeNull();
    expect(screen.getByText(en['welcome.hero.lead'])).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByTestId('step-skip')).toBeNull();
    expect(screen.queryByTestId('step-back')).toBeNull();
    expect(screen.queryByTestId('step-continue')).toBeNull();
    await press(en['welcome.haveAccount']);
    expect(haveAccount).toHaveBeenCalledTimes(1);
  });

  it('goes on from Get started to the language, the first on the bar, whose Back comes back to the welcome already open', async () => {
    renderWithProviders(<Intro />);
    await settle();
    await press(en['welcome.swipe']);
    await press(en['welcome.start']);
    await waitFor(() => expect(question(en['welcome.ask.language'])).toBeTruthy());
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuemax')).toBe('2');
    await press(en['common.back']);
    await waitFor(() => expect(screen.getByRole('button', { name: en['welcome.start'] })).toBeTruthy());
    expect(screen.queryByRole('button', { name: en['welcome.swipe'] })).toBeNull();
    expect(haveAccount).not.toHaveBeenCalled();
  });

  it('offers the languages as a choice, ticks when it changes, and not when the chosen one is tapped again', async () => {
    renderWithProviders(<Intro initialStep="language" />);
    await settle();
    expect(question(en['welcome.ask.language'])).toBeTruthy();
    const german = screen.getByRole('radio', { name: 'Deutsch' });
    expect(german.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(german);
    await settle();
    expect(screen.getByRole('radio', { name: 'Deutsch' }).getAttribute('aria-checked')).toBe('true');
    expect(felt).toEqual(['select']);
    fireEvent.click(screen.getByRole('radio', { name: 'Deutsch' }));
    await settle();
    // Tapped again it is felt as a plain press at most (as pacing allows), never as a second tick.
    expect(felt.filter((e) => e !== 'press')).toEqual(['select']);
  });

  // The app is already speaking a language, and Continue keeps it: the list says which.
  it('shows the language the app is in as chosen before any is tapped', async () => {
    renderWithProviders(<Intro initialStep="language" />);
    await settle();
    expect(screen.getByRole('radio', { name: 'English' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true')).toHaveLength(1);
  });

  it('lays the language rows and the bar from the right in Soranî', async () => {
    localStorage.setItem('kurda_locale_v1', 'ckb');
    renderWithProviders(<Intro initialStep="language" />);
    await settle();
    const sorani = screen.getByRole('radio', { name: 'کوردی (سۆرانی)' });
    expect(getComputedStyle(sorani).flexDirection).toBe('row-reverse');
    // Back on the right, Skip on the left.
    expect(getComputedStyle(screen.getByTestId('step-back').parentElement as HTMLElement).flexDirection).toBe('row-reverse');
  });

  it('goes on to the road in the language chosen, and back again with it still chosen', async () => {
    renderWithProviders(<Intro initialStep="language" />);
    await settle();
    fireEvent.click(screen.getByRole('radio', { name: 'Deutsch' }));
    await settle();
    await press(de['common.continue']);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'The road' })).toBeTruthy());
    expect(screen.queryByRole('heading', { name: plain(de['welcome.ask.language']) })).toBeNull();
    await press(de['common.back']);
    await waitFor(() => expect(question(de['welcome.ask.language'])).toBeTruthy());
    expect(screen.getByRole('radio', { name: 'Deutsch' }).getAttribute('aria-checked')).toBe('true');
  });

  it('keeps the language shown as chosen when Continue is pressed without tapping one, so a sign-in does not swap it', async () => {
    renderWithProviders(<Intro initialStep="language" />);
    await settle();
    expect(screen.getByRole('radio', { name: 'English' }).getAttribute('aria-checked')).toBe('true');
    // Nothing was saved yet: the language only followed the device.
    expect(localStorage.getItem('kurda_locale_v1')).toBeNull();
    await press(en['common.continue']);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'The road' })).toBeTruthy());
    expect(localStorage.getItem('kurda_locale_v1')).toBe('en');
  });

  it('skips from the language straight on to the road', async () => {
    renderWithProviders(<Intro initialStep="language" />);
    await settle();
    fireEvent.click(screen.getByTestId('step-skip'));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'The road' })).toBeTruthy());
    expect(screen.queryByTestId('step-skip')).toBeNull();
  });

  it('counts the road on the same bar, one past the language', async () => {
    renderWithProviders(<Intro initialStep="language" />);
    await settle();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuemax')).toBe('2');
    await press(en['common.continue']);
    await waitFor(() => expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('2'));
  });
});
