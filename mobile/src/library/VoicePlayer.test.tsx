// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { NavigationContext } from '@react-navigation/core';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type { PostVoice } from '@kurda/shared';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { audioSessionState } from '../recording/audioSession';
import { mic } from '../recording/testing/fakeMic';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { takeVoice } from './carriedVoice';
import { VoicePlayer, barsPath } from './VoicePlayer';

const voice = (over: Partial<PostVoice> = {}): PostVoice => ({ url: 'https://cdn.test/a.m4a', ms: 65_000, bars: '0123456789'.repeat(4), ...over });
const button = (n = 0): HTMLElement => screen.getAllByTestId('voice-play')[n]!;
const time = (n = 0): string | null => screen.getAllByTestId('voice-time')[n]!.textContent;

beforeEach(() => {
  patchReactNativeWeb({ reduceMotion: true });
  mic.reset();
});
afterEach(() => {
  cleanup();
  // A voice still playing as a test ends is not taken up by the next.
  takeVoice(voice().url!);
  resetHaptics();
  vi.useRealTimers();
});

describe('a voice', () => {
  it('says how long it runs, and is fetched only once it is pressed', () => {
    renderWithProviders(<VoicePlayer voice={voice()} />);
    expect(time()).toBe('1:05');
    expect(button().getAttribute('aria-label')).toBe('Listen to the voice, 1:05');
    expect(mic.players[0]!.asked.filter((a) => a !== 'pause')).toEqual([]);

    const felt: string[] = [];
    onHaptic((name) => felt.push(name));
    fireEvent.click(button());
    expect(mic.players[0]!.asked.slice(-2)).toEqual(['load https://cdn.test/a.m4a', 'play']);
    expect(felt).toEqual(['tap']);
    expect(audioSessionState()).toBe('listening');
    expect(button().getAttribute('aria-label')).toBe('Pause the voice');
  });

  it('is drawn smaller where its page has little height, so it stays within it', () => {
    const wide = (): string => getComputedStyle(button()).width;
    renderWithProviders(<VoicePlayer voice={voice()} large room={400} />);
    expect(wide()).toBe('88px');
    cleanup();
    renderWithProviders(<VoicePlayer voice={voice()} large room={170} />);
    expect(wide()).toBe('60px');
  });

  it('counts along while it plays, stops where it is, and goes on from there', () => {
    renderWithProviders(<VoicePlayer voice={voice()} />);
    fireEvent.click(button());
    act(() => mic.players[0]!.goTo(12));
    expect(time()).toBe('0:12');
    fireEvent.click(button());
    expect(mic.players[0]!.status.playing).toBe(false);
    expect(time()).toBe('0:12');
    fireEvent.click(button());
    // Not fetched a second time.
    expect(mic.players[0]!.asked.filter((a) => a.startsWith('load'))).toHaveLength(1);
  });

  it('is back at its start once it was heard to the end', () => {
    renderWithProviders(<VoicePlayer voice={voice()} />);
    fireEvent.click(button());
    act(() => mic.players[0]!.finish());
    expect(mic.players[0]!.asked.at(-1)).toBe('seek 0');
    expect(time()).toBe('1:05');
    expect(button().getAttribute('aria-label')).toBe('Listen to the voice, 1:05');
  });

  describe('with its post opened, and on the way back', () => {
    /** A screen that is come to and left as in a stack: the one left hears of it first, or second. */
    const place = (focused: boolean) => {
      const heard: Record<string, () => void> = {};
      const nav = { isFocused: () => focused, addListener: (name: string, fn: () => void) => ((heard[name] = fn), () => undefined) };
      return { nav: nav as never, come: () => heard.focus?.(), go: () => heard.blur?.() };
    };
    const stack = (home: ReturnType<typeof place>, post: ReturnType<typeof place>, there = voice()): React.JSX.Element => (
      <>
        <NavigationContext.Provider value={home.nav}>
          <VoicePlayer voice={voice()} />
        </NavigationContext.Provider>
        <NavigationContext.Provider value={post.nav}>
          <VoicePlayer voice={there} />
        </NavigationContext.Provider>
      </>
    );

    it('goes on from the same second, whichever screen hears first, without a second buzz', () => {
      const [home, post] = [place(true), place(false)];
      renderWithProviders(stack(home, post));
      fireEvent.click(button(0));
      act(() => mic.players[0]!.goTo(12));
      const felt: string[] = [];
      onHaptic((name) => felt.push(name));

      act(() => home.go());
      act(() => post.come());
      expect(mic.players[0]!.status.playing).toBe(false);
      expect(mic.players[1]!.asked).toEqual(expect.arrayContaining(['load https://cdn.test/a.m4a', 'seek 12', 'play']));
      expect(time(1)).toBe('0:12');

      act(() => mic.players[1]!.goTo(30));
      act(() => home.come());
      act(() => post.go());
      expect(mic.players[0]!.asked.slice(-2)).toEqual(['seek 30', 'play']);
      expect(button(0).getAttribute('aria-label')).toBe('Pause the voice');
      expect(button(1).getAttribute('aria-label')).not.toBe('Pause the voice');
      expect(felt).toEqual([]);
    });

    it('stays silent for somebody who had stopped it, for another voice, and after a while', () => {
      for (const [stopped, there, wait] of [
        [true, voice(), 0],
        [false, voice({ url: 'https://cdn.test/b.m4a' }), 0],
        [false, voice(), 5000],
      ] as const) {
        vi.useFakeTimers();
        const [home, post] = [place(true), place(false)];
        renderWithProviders(stack(home, post, there));
        fireEvent.click(button(0));
        act(() => mic.players.at(-2)!.goTo(12));
        if (stopped) fireEvent.click(button(0));
        act(() => home.go());
        act(() => vi.advanceTimersByTime(wait));
        act(() => post.come());
        expect(button(1).getAttribute('aria-label')).toMatch(/^Listen/);
        cleanup();
        takeVoice(voice().url!);
      }
    });
  });

  it('falls silent as another begins, and once its page is left', () => {
    const two = (front: boolean): React.JSX.Element => (
      <>
        <VoicePlayer voice={voice()} />
        <VoicePlayer voice={voice({ url: 'https://cdn.test/b.m4a' })} front={front} />
      </>
    );
    const { rerender } = renderWithProviders(two(true));
    fireEvent.click(button(0));
    fireEvent.click(button(1));
    expect(mic.players.map((p) => p.status.playing)).toEqual([false, true]);
    rerender(two(false));
    expect(mic.players.map((p) => p.status.playing)).toEqual([false, false]);
  });

  it('that a person has yet to listen to cannot be played, and says why', () => {
    renderWithProviders(<VoicePlayer voice={voice({ url: null })} />);
    expect(button().getAttribute('aria-label')).toBe('Being checked');
    fireEvent.click(button());
    expect(mic.players[0]!.asked.filter((a) => a !== 'pause')).toEqual([]);
  });

  it('that cannot be reached is given up on, and the next press tries again', () => {
    vi.useFakeTimers();
    renderWithProviders(<VoicePlayer voice={voice()} />);
    fireEvent.click(button());
    act(() => mic.players[0]!.tell({ isLoaded: false }));
    act(() => void vi.advanceTimersByTime(10_001));
    expect(button().getAttribute('aria-label')).toBe('Listen to the voice, 1:05');
    fireEvent.click(button());
    expect(mic.players[0]!.asked.filter((a) => a.startsWith('load'))).toHaveLength(2);
  });

  it('is drawn as one upright line for each bar, on the middle, never past the strip', () => {
    const { d, thick } = barsPath('09', 20, 30);
    expect(thick).toBe(5);
    expect(d).toBe('M5.0 14.9v0.1M15.0 2.5v25.0');
  });
});
