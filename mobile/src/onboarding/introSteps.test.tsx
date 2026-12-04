// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../auth/guide/testing/navigation'));
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));
/* Hold each slide's exit timing until the test releases it; otherwise every animation ends as it starts and an exit is never seen. */
const held = vi.hoisted(() => ({ runs: [] as { to: number; finish: () => void }[] }));
vi.mock('../theme/animate', async (original) => ({
  ...(await original<typeof import('../theme/animate')>()),
  timing: (_value: unknown, to: number) => {
    const run = { to, finish: () => undefined as void };
    held.runs.push(run);
    return {
      start: (cb?: (r: { finished: boolean }) => void) => {
        run.finish = () => cb?.({ finished: true });
      },
      stop: () => undefined,
      reset: () => undefined,
    };
  },
}));

import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { TRANSLATIONS } from '../i18n/translations';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { StepFlow } from '../auth/guide/StepFlow';
import { useIntroSteps } from './introSteps';

/*
 * The intro as the first steps of the first-run flow: the language choice ticks when it changes; steps turn in the
 * reading direction (forward leaves to the start side, back to the end side) with the dots' capsule sliding along;
 * the welcome step shows Hevalo over one line at a time, in the language just chosen; and Skip goes on to the road.
 */

/** The intro followed by a stand-in for the road it leads to. */
function Intro({ initialStep }: { initialStep?: string }) {
  const steps = useIntroSteps({ skipTo: 'road' });
  return <StepFlow steps={[...steps, { key: 'road', question: 'The road', says: 'On to the road.', render: () => null }]} initialStep={initialStep} onFinish={() => undefined} />;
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
  held.runs = [];
});
afterEach(() => {
  stop();
  cleanup();
});

async function settle(): Promise<void> {
  await act(async () => undefined);
}

/** Every held animation runs to its end. */
function finishAll(): void {
  act(() => held.runs.splice(0).forEach((run) => run.finish()));
}

/** A device that has said whether it wants motion, known from the intro's first frame. */
async function device({ reduceMotion }: { reduceMotion: boolean }): Promise<void> {
  patchReactNativeWeb({ reduceMotion });
  renderWithProviders(<Intro />).unmount();
  await settle();
  felt = [];
  held.runs = [];
}

/** How far along the dots the capsule sits, in points. */
const capsuleAt = (): number => Number(/translateX\((-?[\d.e-]+)px\)/.exec(screen.getByTestId('page-dots-active').style.transform)?.[1] ?? 0);

const en = TRANSLATIONS.en;
const de = TRANSLATIONS.de;

describe('the intro steps', () => {
  it('offers the languages as a choice, ticks when it changes, and not when the chosen one is tapped again', async () => {
    renderWithProviders(<Intro />);
    await settle();
    expect(screen.getByText(en['onboarding.language.title'])).toBeTruthy();
    const german = screen.getByRole('radio', { name: 'Deutsch' });
    expect(german.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(german);
    await settle();
    expect(screen.getByRole('radio', { name: 'Deutsch' }).getAttribute('aria-checked')).toBe('true');
    expect(felt).toEqual(['select']);
    fireEvent.click(screen.getByRole('radio', { name: 'Deutsch' }));
    await settle();
    expect(felt).toEqual(['select']);
  });

  // The app is already speaking a language, and Continue keeps it: the list says which.
  it('shows the language the app is in as chosen before any is tapped', async () => {
    renderWithProviders(<Intro />);
    await settle();
    expect(screen.getByRole('radio', { name: 'English' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true')).toHaveLength(1);
  });

  it('lays the language rows, the dots and Skip, and the way on from the right in Soranî', async () => {
    localStorage.setItem('kurda_locale_v1', 'ckb');
    renderWithProviders(<Intro />);
    await settle();
    const sorani = screen.getByRole('radio', { name: 'کوردی (سۆرانی)' });
    expect(getComputedStyle(sorani).flexDirection).toBe('row-reverse');
    expect(getComputedStyle(screen.getByRole('radio', { name: 'English' }).firstElementChild as HTMLElement).textAlign).toBe('right');
    // The way on: its row starts from the right, so Continue closes it on the left.
    const onward = screen.getByRole('button', { name: TRANSLATIONS.ckb['common.continue'] });
    expect(getComputedStyle(onward.parentElement as HTMLElement).flexDirection).toBe('row-reverse');
  });

  it('turns on to Hevalo over his first line in the language chosen, the language slide leaving to the start side, and back again to the end side', async () => {
    await device({ reduceMotion: true });
    renderWithProviders(<Intro />);
    await settle();
    expect(capsuleAt()).toBe(0);
    fireEvent.click(screen.getByRole('radio', { name: 'Deutsch' }));
    await settle();
    fireEvent.click(screen.getByRole('button', { name: de['common.continue'] }));
    await settle();
    // The language list on its way out, a still of itself; Hevalo in, with the first of his lines.
    const leaving = screen.getByTestId('slide-out-start');
    expect(leaving.textContent).toContain(de['onboarding.language.title']);
    expect(screen.getByRole('img', { name: /Hevalo/ })).toBeTruthy();
    expect(screen.getByTestId('welcome-line').textContent).toBe(de['onboarding.prop.learn']);
    expect(capsuleAt()).toBeGreaterThan(0);
    const second = capsuleAt();
    // The cross-fade done, the list is gone.
    finishAll();
    expect(screen.queryByTestId('slide-out-start')).toBeNull();
    expect(screen.queryByText(de['onboarding.language.title'])).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: de['common.back'] }));
    await settle();
    expect(screen.getByTestId('slide-out-end').textContent).toContain(de['onboarding.prop.learn']);
    expect(screen.getByRole('radio', { name: 'Deutsch' }).getAttribute('aria-checked')).toBe('true');
    expect(capsuleAt()).toBe(0);
    finishAll();
    fireEvent.click(screen.getByRole('button', { name: de['common.continue'] }));
    await settle();
    finishAll();
    fireEvent.click(screen.getByRole('button', { name: de['common.continue'] }));
    await settle();
    // The last slide: the bell, and the capsule a slot further on.
    expect(screen.getByText(de['onboarding.notify.title'])).toBeTruthy();
    expect(capsuleAt()).toBeCloseTo(second * 2);
  });

  it('shows one line under his name at a time, the next after a few seconds, and gives a screen reader all of them at once', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      renderWithProviders(<Intro />);
      await settle();
      fireEvent.click(screen.getByRole('button', { name: en['common.continue'] }));
      await settle();
      finishAll();
      const lines = (['onboarding.prop.learn', 'onboarding.prop.play', 'onboarding.prop.read', 'onboarding.prop.streak'] as const).map((k) => en[k]);
      expect(screen.getByTestId('welcome-line').textContent).toBe(lines[0]);
      expect(screen.getByLabelText(lines.join('. '))).toBeTruthy();
      act(() => vi.advanceTimersByTime(3400));
      finishAll();
      expect(screen.getByTestId('welcome-line').textContent).toBe(lines[1]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('greets a tap on Hevalo with a knock', async () => {
    renderWithProviders(<Intro initialStep="welcome" />);
    await settle();
    fireEvent.click(screen.getByRole('img', { name: /Hevalo/ }));
    expect(felt).toEqual(['tap']);
  });

  it('skips from any of its steps straight on to the road', async () => {
    for (const step of ['language', 'welcome', 'notifications']) {
      renderWithProviders(<Intro initialStep={step} />);
      await settle();
      fireEvent.click(screen.getByTestId('step-skip'));
      await settle();
      finishAll();
      expect(screen.getByText('The road')).toBeTruthy();
      expect(screen.queryByTestId('step-skip')).toBeNull();
      cleanup();
    }
  });

  it('counts the road on the same dots, one past the reminders', async () => {
    renderWithProviders(<Intro initialStep="notifications" />);
    await settle();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('3');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuemax')).toBe('4');
    fireEvent.click(screen.getByRole('button', { name: en['common.continue'] }));
    await settle();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('4');
  });
});
