// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
/** The connection, online unless a test says otherwise. */
const net = vi.hoisted(() => {
  const listeners = new Set<(state: { isConnected: boolean | null }) => void>();
  let connected = true;
  return {
    set(next: boolean) {
      connected = next;
      listeners.forEach((l) => l({ isConnected: next }));
    },
    reset() {
      connected = true;
      listeners.clear();
    },
    module: {
      default: {
        addEventListener(listener: (state: { isConnected: boolean | null }) => void) {
          listeners.add(listener);
          listener({ isConnected: connected });
          return () => listeners.delete(listener);
        },
        async fetch() {
          return { isConnected: connected };
        },
      },
    },
  };
});
vi.mock('@react-native-community/netinfo', () => net.module);
/*
 * The springs and timings things arrive on, held where they start: under test every animation otherwise ends the moment
 * it begins, and the first frame would never be seen.
 */
const asked = vi.hoisted(() => ({
  springs: [] as { to: number; kind: string; delay: number }[],
  timings: [] as { to: number; ms: number; delay: number }[],
  /** Ends the timing begun last. */
  end: () => undefined as void,
}));
vi.mock('../theme/animate', async (original) => ({
  ...(await original<typeof import('../theme/animate')>()),
  springTo: (_value: unknown, to: number, kind = 'standard', delay = 0) => {
    asked.springs.push({ to, kind, delay });
    return { start: () => undefined, stop: () => undefined, reset: () => undefined };
  },
  timing: (_value: unknown, to: number, ms: number, opts: { delay?: number } = {}) => {
    asked.timings.push({ to, ms, delay: opts.delay ?? 0 });
    return { start: (done?: (result: { finished: boolean }) => void) => void (asked.end = () => done?.({ finished: true })), stop: () => undefined, reset: () => undefined };
  },
}));

import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { ACCENT } from '@kurda/shared';
import { Text } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { LOGO_GROUND } from '@kurda/shared';
import { forgetLogoTimes, noteLogoTimes } from '../theme/dayLogo';
import { duration } from '../theme/motion';
import { DARK, LIGHT } from '../theme/palette';
import config from '../../app.json';
import { Entrance, LaunchScreen } from './LaunchScreen';
import { LAUNCH, SPLASH_BACKGROUND, SPLASH_IMAGE_WIDTH } from './launch/splash';

/*
 * The launch opens on what the native splash showed and comes alive from there, still under Reduce Motion, and fades its
 * own ground off the app; the native splash in app.json uses the same colours.
 */

beforeEach(() => {
  patchReactNativeWeb({ reduceMotion: false });
  asked.springs = [];
  asked.timings = [];
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  net.reset();
});

async function settle(): Promise<void> {
  await act(async () => undefined);
}

const noop = (): void => undefined;
const launch = (props: Partial<Parameters<typeof LaunchScreen>[0]> = {}): React.JSX.Element => <LaunchScreen phase="showing" plays onSkip={noop} onGone={noop} {...props} />;

/** A device that has said whether it wants motion, known from the launch's first frame. */
async function device({ reduceMotion }: { reduceMotion: boolean }): Promise<void> {
  patchReactNativeWeb({ reduceMotion });
  renderWithProviders(launch()).unmount();
  await settle();
  asked.springs = [];
  asked.timings = [];
}

interface Fiber {
  memoizedProps?: Record<string, unknown>;
  return?: Fiber;
}
/** Whether a phone's screen readers skip an element: it, or something it sits in, is hidden with all it holds. */
function unread(el: HTMLElement): boolean {
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'))!;
  for (let fiber = (el as unknown as Record<string, Fiber | undefined>)[key]; fiber; fiber = fiber.return) {
    const props = fiber.memoizedProps;
    if (props?.importantForAccessibility === 'no-hide-descendants' && props.accessibilityElementsHidden === true) return true;
  }
  return false;
}

/** A colour as the browser reports it. */
const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
/** How much of an element shows; one when nothing says otherwise. */
const shown = (el: Element): number => Number(getComputedStyle(el).opacity || 1);

describe('LaunchScreen', () => {
  it('opens on the splash: its colour under everything, its picture as wide as the splash drew it, the gradient not yet come in', async () => {
    await device({ reduceMotion: false });
    renderWithProviders(launch({ plays: false }));
    await settle();
    // The screen is dark unless asked otherwise, so the splash's dark colour.
    const ground = screen.getByTestId('launch-first-frame');
    expect(getComputedStyle(ground).backgroundColor).toBe(rgb(SPLASH_BACKGROUND.dark));
    expect(shown(ground)).toBe(1);
    const picture = screen.getByTestId('launch-picture');
    expect(shown(picture)).toBe(1);
    expect(getComputedStyle(picture).width).toBe(`${SPLASH_IMAGE_WIDTH}px`);
    expect(shown(screen.getByTestId('launch-ground'))).toBe(0);
    // Only the gradient comes in while the picture waits for the app.
    expect(asked.timings).toEqual([{ to: 1, ms: duration.slow + 180, delay: LAUNCH.groundMs }]);
  });

  it('makes nothing of the scene before it plays, so an opening that gives way at once does not pay for it', async () => {
    await device({ reduceMotion: false });
    const view = renderWithProviders(launch({ plays: false }));
    await settle();
    for (const part of ['launch-scene', 'launch-hero', 'launch-bough', 'launch-name']) expect(screen.queryByTestId(part)).toBeNull();
    view.rerender(launch());
    await settle();
    for (const part of ['launch-picture', 'launch-scene', 'launch-hero', 'launch-bough', 'launch-name']) expect(screen.getByTestId(part)).toBeTruthy();
  });

  it('opens on the usual splash on one of the logo’s own days too, takes on that day’s face as the scene plays, and keeps it although another is heard of', async () => {
    await device({ reduceMotion: false });
    noteLogoTimes([{ mood: 'yelda', from: '2000-01-01', until: '2999-12-31' }]);
    const view = renderWithProviders(launch({ plays: false }));
    await settle();
    expect(shown(screen.getByTestId('launch-picture'))).toBe(1);
    const tile = (): string => getComputedStyle(screen.getByTestId('launch-icon')).backgroundColor;
    expect(tile()).toBe(rgb(LOGO_GROUND.yelda));
    asked.timings = [];
    view.rerender(launch());
    await settle();
    expect(asked.timings).toContainEqual(expect.objectContaining({ to: 1, ms: LAUNCH.faceInMs }));
    expect(asked.timings).toContainEqual({ to: 1, ms: duration.slow, delay: LAUNCH.loaderMs + LAUNCH.faceMs });
    act(() => noteLogoTimes([]));
    expect(tile()).toBe(rgb(LOGO_GROUND.yelda));
    forgetLogoTimes();
  });

  it('shows the loader for a launch that takes a while, where the line under the name was', async () => {
    await device({ reduceMotion: false });
    renderWithProviders(launch());
    await settle();
    const loader = screen.getByTestId('launch-loader');
    expect(shown(loader)).toBe(0);
    expect(asked.timings).toContainEqual({ to: 1, ms: duration.slow, delay: LAUNCH.loaderMs });
    expect(within(loader).getByTestId('deer-loader')).toBeTruthy();
    expect(getComputedStyle(loader).top).toBe(getComputedStyle(screen.getByTestId('launch-slogan')).top);
  });

  it('leaves the loader and the line out while offline, where the offline banner stands, and waits again once the connection returns', async () => {
    net.set(false);
    renderWithProviders(launch());
    await settle();
    expect(screen.queryByTestId('launch-loader')).toBeNull();
    expect(shown(screen.getByTestId('launch-slogan').parentElement!)).toBe(0);
    act(() => net.set(true));
    expect(screen.getByTestId('launch-loader')).toBeTruthy();
  });

  it('says it is still trying under the loader once Hevalo has not answered, and nothing of it before', async () => {
    renderWithProviders(launch());
    await settle();
    expect(screen.queryByTestId('launch-reaching')).toBeNull();
    cleanup();
    renderWithProviders(launch({ reaching: true }));
    await settle();
    expect(within(screen.getByTestId('launch-loader')).getByTestId('launch-reaching').textContent).toBe('Taking longer than usual. Still trying…');
  });

  it('leaves only the pictures out for screen readers', async () => {
    renderWithProviders(launch());
    await settle();
    for (const picture of ['launch-picture', 'launch-hero', 'launch-bough']) expect(unread(screen.getByTestId(picture))).toBe(true);
    expect(unread(screen.getByTestId('launch-loader'))).toBe(false);
    expect(unread(screen.getByText('Hevalo'))).toBe(false);
    expect(unread(screen.getByText('Jiyan bi kurdî xweştire'))).toBe(false);
  });

  it('goes at a touch, and is gone once it has left', async () => {
    await device({ reduceMotion: false });
    const onSkip = vi.fn();
    const onGone = vi.fn();
    const { rerender } = renderWithProviders(launch({ onSkip, onGone }));
    await settle();
    fireEvent.mouseDown(screen.getByTestId('launch'), { button: 0 });
    expect(onSkip).toHaveBeenCalledTimes(1);
    asked.timings = [];
    rerender(launch({ phase: 'leaving', onSkip, onGone }));
    expect(asked.timings).toEqual([expect.objectContaining({ to: 1, ms: LAUNCH.leaveMs })]);
    expect(onGone).not.toHaveBeenCalled();
    act(() => asked.end());
    expect(onGone).toHaveBeenCalledTimes(1);
  });

  it('is still under Reduce Motion: the scene as it ends fades in over the splash’s picture, with nothing travelling', async () => {
    await device({ reduceMotion: true });
    renderWithProviders(launch());
    await settle();
    expect(shown(screen.getByTestId('launch-scene'))).toBe(0);
    expect(shown(screen.getByTestId('launch-picture'))).toBe(1);
    expect(screen.queryByTestId('launch-icon')).toBeNull();
    expect(asked.timings).toContainEqual({ to: 1, ms: duration.slow, delay: 0 });
    expect(asked.springs).toEqual([]);
  });
});

describe('Entrance', () => {
  const arrive = () =>
    renderWithProviders(
      <Entrance>
        <Text>next</Text>
      </Entrance>,
    );

  it('fades the launch’s own colour off the next screen, then takes it away', async () => {
    await device({ reduceMotion: false });
    arrive();
    expect(getComputedStyle(screen.getByTestId('entrance-cover')).backgroundColor).toBe(rgb(SPLASH_BACKGROUND.dark));
    expect(asked.timings).toEqual([expect.objectContaining({ to: 0 })]);
    act(() => asked.end());
    expect(screen.queryByTestId('entrance-cover')).toBeNull();
  });

  it('never makes the next screen see-through or smaller, which would cost the iPhone’s bottom bar its glass', async () => {
    await device({ reduceMotion: false });
    arrive();
    for (let at = screen.getByText('next').parentElement; at; at = at.parentElement) {
      const { opacity, transform } = getComputedStyle(at);
      expect(['', '1']).toContain(opacity);
      expect(['', 'none']).toContain(transform);
    }
    await settle();
  });

  it('has it simply there under Reduce Motion', async () => {
    await device({ reduceMotion: true });
    arrive();
    await settle();
    expect(asked.timings).toEqual([]);
    expect(screen.queryByTestId('entrance-cover')).toBeNull();
    expect(screen.getByText('next')).toBeTruthy();
  });
});

describe('the native splash', () => {
  it('is the first stop of the page’s gradient, light and dark, so the gradient can come in over it', () => {
    expect(SPLASH_BACKGROUND).toEqual({ light: LIGHT.gradient[0], dark: DARK.gradient[0] });
  });

  it('is set to the launch screen’s dark colour in app.json, on both platforms and in both modes, with the same picture', () => {
    const { splash, ios, android } = config.expo;
    // The app opens dark unless asked otherwise, so a phone in light mode must not flash a light splash before it.
    for (const each of [splash, ios.splash, android.splash, ios.splash.dark, android.splash.dark]) expect(each.backgroundColor).toBe(SPLASH_BACKGROUND.dark);
    for (const each of [splash, ios.splash, android.splash, ios.splash.dark, android.splash.dark]) expect(each.image).toBe(splash.image);
    // What Android shows between the splash and the app's first frame.
    expect(android.backgroundColor).toBe(SPLASH_BACKGROUND.dark);
  });

  // The notification's small icon is tinted by the system, outside the app's palette, so app.json names the colour.
  it('tints a notification in the accent', () => {
    const notifications = config.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-notifications') as [string, { color: string }] | undefined;
    expect(notifications?.[1].color).toBe(ACCENT.light.fill);
  });
});
