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

import { act, cleanup, screen, within } from '@testing-library/react';
import { PEEK_VIEW } from '@kurda/shared';
import { Animated, Text } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { characterLayers } from '../characters/layers';
import { duration } from '../theme/motion';
import { DARK, LIGHT } from '../theme/palette';
import { ACCENT } from '@kurda/shared';
import config from '../../app.json';
import { Entrance, LaunchScreen } from './LaunchScreen';
import { LAUNCH, SPLASH_BACKGROUND, SPLASH_DEER, SPLASH_IMAGE_WIDTH, heroPlace } from './launch/splash';

/*
 * The launch opens on what the native splash showed and comes alive from there, all of it still under Reduce Motion;
 * the native splash in app.json uses the same colours.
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

/** A device that has said whether it wants motion, known from the launch's first frame. */
async function device({ reduceMotion }: { reduceMotion: boolean }): Promise<void> {
  patchReactNativeWeb({ reduceMotion });
  renderWithProviders(<LaunchScreen />).unmount();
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

/** How many loops were started: the drifting light and the waiting deer. */
function loops(): { started: number } {
  const seen = { started: 0 };
  const real = Animated.loop;
  vi.spyOn(Animated, 'loop').mockImplementation((animation, config) => {
    const loop = real(animation, config);
    return {
      ...loop,
      start: (cb) => {
        seen.started += 1;
        loop.start(cb);
      },
    };
  });
  return seen;
}

/** A colour as the browser reports it. */
const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
/** How much of an element shows; one when nothing says otherwise. */
const shown = (el: Element): number => Number(getComputedStyle(el).opacity || 1);

describe('LaunchScreen', () => {
  it('opens on the splash: its colour under everything, the picture’s deer whole in its box, the gradient not yet come in', async () => {
    renderWithProviders(<LaunchScreen />);
    await settle();
    // The screen is dark unless asked otherwise, so the splash's dark colour.
    expect(getComputedStyle(screen.getByTestId('launch-first-frame')).backgroundColor).toBe(rgb(SPLASH_BACKGROUND.dark));
    const picture = screen.getByTestId('launch-picture');
    expect(shown(picture)).toBe(1);
    // The picture is as wide as the splash drew it, not as wide as the file.
    expect(getComputedStyle(picture).width).toBe(`${SPLASH_IMAGE_WIDTH}px`);
    expect(getComputedStyle(picture.parentElement as HTMLElement).width).toBe(`${SPLASH_IMAGE_WIDTH}px`);
    expect(shown(screen.getByTestId('launch-ground'))).toBe(0);
    expect(screen.getByText('Hevalo')).toBeTruthy();
    expect(screen.getByText('Jiyan bi kurdî xweştire')).toBeTruthy();
    // Then the gradient comes in and the picture gives way, each in its own time.
    expect(asked.timings).toContainEqual({ to: 1, ms: duration.slow + 180, delay: LAUNCH.groundMs });
    expect(asked.timings).toContainEqual({ to: 0, ms: LAUNCH.pictureMs, delay: LAUNCH.heroMs });
  });

  it('brings Hevalo in on a spring where the picture’s deer was, and the words after him on the standard one', async () => {
    await device({ reduceMotion: false });
    renderWithProviders(<LaunchScreen />);
    await settle();
    expect(asked.springs).toEqual([
      { to: 1, kind: 'bouncy', delay: LAUNCH.heroMs },
      { to: 1, kind: 'standard', delay: LAUNCH.wordsMs },
    ]);
    // Waiting to arrive: not there yet, and small.
    const hero = screen.getByTestId('launch-hero');
    expect(shown(hero)).toBe(0);
    expect(hero.style.transform).toContain('scale(0.6)');
    // Drawn as the picture's deer: as big, with his eyes on its eyes.
    const layers = characterLayers('hevalo', 'half');
    const place = heroPlace(SPLASH_IMAGE_WIDTH, layers.frame, layers.eyesAt);
    const scale = place.width / layers.frame.w;
    const px = (v: string): number => Number.parseFloat(v);
    expect(px(hero.style.width)).toBeCloseTo(PEEK_VIEW.w * scale);
    expect(px(hero.style.height)).toBeCloseTo(PEEK_VIEW.h * scale);
    // His frame sits where the picture's deer did, so his eyes do too.
    expect(px(hero.style.left) + (layers.frame.x - PEEK_VIEW.x) * scale).toBeCloseTo(place.left);
    expect(px(hero.style.top) + (layers.frame.y - PEEK_VIEW.y) * scale).toBeCloseTo(place.top);
    expect(within(hero).getByTestId('hevalo-peek')).toBeTruthy();
  });

  it('has a light drifting across the page while he waits, and the loader under the words for a launch that takes a while', async () => {
    await device({ reduceMotion: false });
    const seen = loops();
    renderWithProviders(<LaunchScreen />);
    await settle();
    expect(screen.getByTestId('launch-wash')).toBeTruthy();
    expect(seen.started).toBeGreaterThanOrEqual(2);
    // Not there at first, so a quick launch never shows it.
    expect(shown(screen.getByTestId('launch-loader'))).toBe(0);
    expect(asked.timings).toContainEqual({ to: 1, ms: duration.slow, delay: LAUNCH.loaderMs });
    expect(within(screen.getByTestId('launch-loader')).getByTestId('deer-loader')).toBeTruthy();
  });

  it('says the phone is offline in place of the loader, and goes back to waiting once the connection returns', async () => {
    net.set(false);
    renderWithProviders(<LaunchScreen />);
    await settle();
    expect(screen.queryByTestId('launch-loader')).toBeNull();
    const offline = screen.getByTestId('launch-offline');
    expect(offline.textContent).toContain('You’re offline');
    expect(offline.textContent).toContain('Everything will load again when you’re back online.');
    // As late as the loader would have come, so a launch that is only slow to hear from the network never shows it.
    expect(shown(offline)).toBe(0);
    act(() => net.set(true));
    expect(screen.queryByTestId('launch-offline')).toBeNull();
    expect(screen.getByTestId('launch-loader')).toBeTruthy();
  });

  it('says it is still trying under the loader once Hevalo has not answered, and nothing of it before', async () => {
    renderWithProviders(<LaunchScreen />);
    await settle();
    expect(screen.queryByTestId('launch-reaching')).toBeNull();
    cleanup();
    renderWithProviders(<LaunchScreen reaching />);
    await settle();
    const loader = screen.getByTestId('launch-loader');
    expect(within(loader).getByTestId('launch-reaching').textContent).toBe('Taking longer than usual. Still trying…');
  });

  it('leaves only the pictures out for screen readers, so what the launch waits on is read', async () => {
    net.set(false);
    renderWithProviders(<LaunchScreen />);
    await settle();
    expect(unread(screen.getByTestId('launch-picture'))).toBe(true);
    expect(unread(screen.getByTestId('launch-hero'))).toBe(true);
    expect(unread(screen.getByTestId('launch-offline'))).toBe(false);
    expect(unread(screen.getByText('Hevalo'))).toBe(false);
  });

  it('is still under Reduce Motion: no light, no spring, Hevalo and the words simply fading in, the loader only breathing', async () => {
    await device({ reduceMotion: true });
    const seen = loops();
    renderWithProviders(<LaunchScreen />);
    await settle();
    expect(screen.queryByTestId('launch-wash')).toBeNull();
    // The one loop left is the waiting deer's breath, in opacity alone.
    expect(seen.started).toBe(1);
    expect(screen.getByTestId('deer-loader').style.transform).not.toContain('rotate(');
    expect(asked.springs).toEqual([]);
    expect(asked.timings).toContainEqual({ to: 1, ms: duration.slow, delay: LAUNCH.heroMs });
    expect(asked.timings).toContainEqual({ to: 1, ms: duration.slow, delay: LAUNCH.wordsMs });
    expect(screen.getByTestId('launch-hero').style.transform).toBe('');
  });
});

describe('where Hevalo is drawn in the picture’s box', () => {
  it('puts his eyes on the picture’s eyes, as wide as the picture’s deer', () => {
    // A drawing twice as tall as wide, its eyes a quarter of the way down, in a box 100 wide.
    const place = heroPlace(100, { w: 1, h: 2 }, { x: 0.5, y: 0.25 });
    expect(place.width).toBeCloseTo(100 * SPLASH_DEER.width);
    expect(place.height).toBeCloseTo(place.width * 2);
    expect(place.left + 0.5 * place.width).toBeCloseTo(50);
    expect(place.top + 0.25 * place.height).toBeCloseTo(100 * SPLASH_DEER.eyes);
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
  });

  // The notification's small icon is tinted by the system, outside the app's palette, so app.json names the colour.
  it('tints a notification in the accent', () => {
    const notifications = config.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-notifications') as [string, { color: string }] | undefined;
    expect(notifications?.[1].color).toBe(ACCENT.light.fill);
  });
});
