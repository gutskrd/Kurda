// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
import { AccessibilityInfo, AppState } from 'react-native';
import { NavigationContext } from '@react-navigation/core';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type { PostVoice } from '@kurda/shared';
import { onHaptic, resetHaptics } from '../../feedback/haptics';
import { setPostVoices } from '../../feedback/postVoicePref';
import { audioSessionState } from '../../recording/audioSession';
import { hushVoices } from '../../recording/oneVoice';
import { mic } from '../../recording/testing/fakeMic';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { watchNotices } from '../../testing/notices';
import { setHeardOut, takeVoice } from './carriedVoice';
import { setPostSound } from './postSound';
import { speakersOf, type Speaker } from './speakers';
import { SINKS_MS, STANDS_MS } from './usePostVoice';
import { VoiceButton, VoiceFace } from './VoiceFace';

const voice = (over: Partial<PostVoice> = {}): PostVoice => ({ url: 'https://cdn.test/a.m4a', ms: 65_000, bars: '0123456789'.repeat(4), ...over });
const one = (said: PostVoice): Speaker[] => [{ id: 'zelal', name: 'Zelal', photoUrl: null, voice: said }];
const look = { ink: '#111111', glyph: '#fafafa' };
const button = (n = 0): HTMLElement => screen.getAllByTestId('voice-play')[n]!;
const says = (n = 0): string | null => button(n).getAttribute('aria-label');
const player = (n = 0) => mic.players[n]!;
const pass = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
let reader: ReturnType<typeof vi.spyOn>;

/** Shown once the phone has said whether a screen reader is on. */
async function show(ui: React.JSX.Element): Promise<ReturnType<typeof renderWithProviders>> {
  const shown = renderWithProviders(ui);
  await act(async () => undefined);
  return shown;
}

beforeEach(() => {
  patchReactNativeWeb({ reduceMotion: true });
  reader = vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  mic.reset();
  setPostSound('auto');
  setHeardOut(null);
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  takeVoice(voice().url!);
  reader.mockRestore();
  resetHaptics();
  vi.useRealTimers();
});

describe('the voice of a post, as pages are turned', () => {
  const pages = (at: number): React.JSX.Element => (
    <>
      {['a', 'b', 'c'].map((name, i) => (
        <VoiceButton key={name} speakers={one(voice({ url: `https://cdn.test/${name}.m4a` }))} look={look} front={i === at} near={Math.abs(i - at) <= 1} byItself />
      ))}
    </>
  );

  it('begins once its page stands, as the ring switch says, without a buzz, and has the next page’s ready', async () => {
    const felt: string[] = [];
    onHaptic((name) => felt.push(name));
    await show(pages(0));
    expect(player(0).asked).toEqual(['load https://cdn.test/a.m4a']);
    expect(player(1).asked).toEqual(['load https://cdn.test/b.m4a']);
    expect(player(2).asked).toEqual([]);
    pass(STANDS_MS - 20);
    expect(player(0).status.playing).toBe(false);
    pass(40);
    expect(player(0).status.playing).toBe(true);
    expect(says()).toBe('Pause the voice');
    expect(audioSessionState()).toBe('ambient');
    expect(felt).toEqual([]);
  });

  it('sinks away as its page is turned, and one flicked past is never heard', async () => {
    const { rerender } = await show(pages(0));
    pass(STANDS_MS);
    act(() => player(0).goTo(9));
    rerender(pages(1));
    pass(SINKS_MS / 2);
    expect(player(0).volume).toBeLessThan(0.8);
    rerender(pages(2));
    pass(SINKS_MS);
    expect(player(0).status.playing).toBe(false);
    pass(STANDS_MS);
    expect(mic.players.map((p) => p.status.playing)).toEqual([false, false, true]);
    expect(player(1).asked).not.toContain('play');

    // Turned back to, it is heard from its beginning, and loud again.
    rerender(pages(0));
    pass(STANDS_MS + 20);
    expect(player(0).asked.slice(-2)).toEqual(['seek 0', 'play']);
    expect(player(0).volume).toBe(1);
  });

  it('turned off on one keeps the next quiet, and turned on again is heard through the ring switch', async () => {
    const { rerender } = await show(pages(0));
    pass(STANDS_MS);
    act(() => player(0).goTo(9));
    fireEvent.click(button(0));
    pass(SINKS_MS + 20);
    expect(player(0).status.playing).toBe(false);
    rerender(pages(1));
    pass(1000);
    expect(player(1).asked).not.toContain('play');
    expect(says(1)).toBe('Listen to the voice, 1:05');
    fireEvent.click(button(1));
    expect(player(1).status.playing).toBe(true);
    expect(audioSessionState()).toBe('listening');
    rerender(pages(2));
    pass(STANDS_MS + 20);
    expect(player(2).status.playing).toBe(true);
  });

  it('waits for a tap on a phone whose owner wants no voice to begin by itself', async () => {
    await act(async () => setPostVoices(false));
    onTestFinished(() => setPostVoices(true));
    const { rerender } = await show(pages(0));
    pass(1000);
    expect(player(0).asked).not.toContain('play');
    fireEvent.click(button(0));
    expect(player(0).status.playing).toBe(true);
    rerender(pages(1));
    pass(1000);
    expect(player(1).asked).not.toContain('play');
  });

  it('is played once, and again only when its page is turned back to', async () => {
    const { rerender } = await show(pages(0));
    pass(STANDS_MS);
    act(() => player(0).finish());
    pass(3000);
    expect(player(0).status.playing).toBe(false);
    expect(says()).toMatch(/^Listen/);
    rerender(pages(1));
    rerender(pages(0));
    pass(STANDS_MS + 20);
    expect(player(0).status.playing).toBe(true);
  });

  it('stays silent under a screen reader, until it is pressed', async () => {
    reader.mockResolvedValue(true);
    await show(pages(0));
    pass(1000);
    expect(player(0).asked).toEqual([]);
    fireEvent.click(button(0));
    expect(player(0).status.playing).toBe(true);
  });

  it('stops at once for somebody who begins to speak, and does not begin again by itself', async () => {
    await show(pages(0));
    pass(STANDS_MS);
    act(() => hushVoices());
    expect(player(0).status.playing).toBe(false);
    pass(3000);
    expect(player(0).status.playing).toBe(false);
  });

  it('stops at once with the app, where nothing would lower it any more', async () => {
    let told: (state: string) => void = () => undefined;
    const listen = vi.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (state: string) => void) => ((told = fn), { remove: () => undefined })) as never);
    await show(<VoiceButton speakers={one(voice())} look={look} byItself />);
    pass(STANDS_MS);
    expect(player(0).status.playing).toBe(true);
    const state = vi.spyOn(AppState, 'currentState', 'get').mockReturnValue('background');
    act(() => told('background'));
    expect(player(0).status.playing).toBe(false);
    state.mockRestore();
    listen.mockRestore();
  });

  it('that the phone keeps quiet, or that cannot be reached, rests without a word unless it was asked for', async () => {
    const notices = watchNotices();
    await show(<VoiceButton speakers={one(voice())} look={look} byItself />);
    pass(STANDS_MS);
    act(() => player(0).tell({ playing: false }));
    pass(1600);
    expect(says()).toMatch(/^Listen/);
    expect(notices).not.toHaveBeenCalled();

    fireEvent.click(button());
    act(() => player(0).tell({ isLoaded: false, playing: false }));
    pass(10_001);
    expect(says()).toMatch(/^Listen/);
    expect(notices).toHaveBeenCalledTimes(1);
  });

  it('in a list waits to be pressed, and pausing it there leaves the others as they were', async () => {
    await show(<VoiceButton speakers={one(voice())} look={look} />);
    pass(1000);
    expect(player(0).asked).toEqual([]);
    fireEvent.click(button());
    fireEvent.click(button());
    cleanup();
    await show(<VoiceButton speakers={one(voice())} look={look} byItself />);
    pass(STANDS_MS + 20);
    expect(player(1).status.playing).toBe(true);
  });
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
        <VoiceButton speakers={one(voice())} look={look} byItself />
      </NavigationContext.Provider>
      <NavigationContext.Provider value={post.nav}>
        <VoiceButton speakers={one(there)} look={look} byItself />
      </NavigationContext.Provider>
    </>
  );

  it('goes on from the same second, whichever screen hears first', async () => {
    const [home, post] = [place(true), place(false)];
    await show(stack(home, post));
    pass(STANDS_MS);
    act(() => player(0).goTo(12));
    act(() => home.go());
    act(() => post.come());
    pass(SINKS_MS + 20);
    expect(player(0).status.playing).toBe(false);
    expect(player(1).asked.slice(-2)).toEqual(['seek 12', 'play']);

    act(() => player(1).goTo(30));
    act(() => home.come());
    act(() => post.go());
    expect(player(0).asked.slice(-2)).toEqual(['seek 30', 'play']);
    pass(SINKS_MS + 20);
    expect(mic.players.map((p) => p.status.playing)).toEqual([true, false]);
  });

  it('heard to its end there, or turned off there, it is silent here', async () => {
    for (const end of [() => act(() => player(1).finish()), () => fireEvent.click(button(1))]) {
      const [home, post] = [place(true), place(false)];
      await show(stack(home, post));
      pass(STANDS_MS);
      act(() => home.go());
      act(() => post.come());
      pass(SINKS_MS + 20);
      end();
      pass(SINKS_MS + 20);
      act(() => post.go());
      act(() => home.come());
      pass(1000);
      expect(mic.players.map((p) => p.status.playing)).toEqual([false, false]);
      cleanup();
      mic.reset();
      setHeardOut(null);
      setPostSound('auto');
    }
  });

  it('another page over it silences it, and it goes on where it was once that is gone', async () => {
    const home = place(true);
    await show(
      <NavigationContext.Provider value={home.nav}>
        <VoiceButton speakers={one(voice())} look={look} byItself />
      </NavigationContext.Provider>,
    );
    pass(STANDS_MS);
    act(() => player(0).goTo(12));
    act(() => home.go());
    pass(6000);
    expect(player(0).status.playing).toBe(false);
    act(() => home.come());
    pass(STANDS_MS + 20);
    expect(player(0).status).toMatchObject({ playing: true, currentTime: 12 });
  });
});

describe('a post that is only a voice', () => {
  it('shows its writer’s picture as the button, within the room there is', async () => {
    await show(<VoiceFace speakers={one(voice())} look={look} room={400} />);
    const wide = (): number => Number.parseFloat(button().style.width);
    expect(says()).toBe('Listen to the voice, 1:05');
    expect(wide()).toBe(188);
    cleanup();
    await show(<VoiceFace speakers={one(voice())} look={look} room={170} />);
    expect(wide()).toBeLessThan(140);
  });

  it('says how far it has come, of how long it runs', async () => {
    const time = (): string => screen.getByTestId('voice-time').textContent!.replace(/[^\d:/]/g, '');
    for (const ui of [<VoiceFace key="f" speakers={one(voice())} look={look} room={400} byItself />, <VoiceButton key="b" speakers={one(voice())} look={look} byItself />]) {
      await show(ui);
      expect(time()).toBe('0:00/1:05');
      pass(STANDS_MS + 20);
      act(() => player(0).goTo(12.7));
      expect(time()).toBe('0:12/1:05');
      act(() => player(0).finish());
      expect(time()).toBe('0:00/1:05');
      cleanup();
      mic.reset();
      setHeardOut(null);
    }
  });

  it('that a person has yet to listen to cannot be played, and says why', async () => {
    await show(<VoiceFace speakers={one(voice({ url: null }))} look={look} room={400} byItself />);
    pass(1000);
    expect(says()).toBe('Being checked');
    expect(player(0).asked).toEqual([]);
  });
});

describe('a post friends made together', () => {
  const by = (name: string, ms: number, url: string | null = `https://cdn.test/${name}.m4a`): Speaker => ({ id: name, name, photoUrl: null, voice: voice({ url, ms }) });
  const friends = [by('Rojda', 10_000), by('Zelal', 65_000), by('Baran', 20_000)];
  const time = (): string => screen.getByTestId('voice-time').textContent!.replace(/[^\d:/]/g, '');
  const face = (n: number): HTMLElement => screen.getByTestId(`voice-by-${n}`);
  const upNow = (): string[] => screen.getAllByTestId(/^voice-by-/).filter((el) => el.querySelector('[data-testid="voice-speaking"]')).map((el) => el.getAttribute('data-testid')!);
  afterEach(() => {
    cleanup();
    for (const { voice: said } of friends) takeVoice(said.url!);
  });

  it('lets each of them speak in turn, then rests at the first', async () => {
    await show(<VoiceButton speakers={friends} look={look} byItself />);
    pass(STANDS_MS + 20);
    expect(player(0).asked).toContain('load https://cdn.test/Rojda.m4a');
    expect([upNow(), time()]).toEqual([['voice-by-1'], '0:00/0:10']);
    act(() => player(0).finish());
    expect(player(0).asked).toContain('load https://cdn.test/Zelal.m4a');
    expect(player(0).status.playing).toBe(true);
    expect([upNow(), time()]).toEqual([['voice-by-2'], '0:00/1:05']);
    act(() => player(0).goTo(12.7));
    expect(time()).toBe('0:12/1:05');
    act(() => player(0).finish());
    act(() => player(0).finish());
    expect(player(0).status.playing).toBe(false);
    expect([upNow(), time()]).toEqual([['voice-by-1'], '0:00/0:10']);
    pass(STANDS_MS + 1000);
    expect(player(0).status.playing).toBe(false);
  });

  it('hears whoever is touched from their start, and stops with a second touch', async () => {
    await show(<VoiceButton speakers={friends} look={look} />);
    expect(face(3).getAttribute('aria-label')).toBe('Listen to Baran, 0:20');
    fireEvent.click(face(3));
    expect(player(0).status.playing).toBe(true);
    expect(upNow()).toEqual(['voice-by-3']);
    act(() => player(0).goTo(4));
    fireEvent.click(face(3));
    pass(SINKS_MS + 40);
    expect(player(0).status.playing).toBe(false);
    expect(time()).toBe('0:04/0:20');
    fireEvent.click(face(3));
    expect(player(0).status).toMatchObject({ playing: true, currentTime: 4 });
    act(() => player(0).finish());
    expect(player(0).status.playing).toBe(false);
  });

  it('passes over one that a person has yet to listen to', async () => {
    await show(<VoiceButton speakers={[by('Rojda', 10_000, null), by('Zelal', 65_000), by('Baran', 20_000, null)]} look={look} byItself />);
    expect(face(1).getAttribute('aria-label')).toBe('Being checked');
    pass(STANDS_MS + 20);
    expect(upNow()).toEqual(['voice-by-2']);
    act(() => player(0).finish());
    expect(player(0).status.playing).toBe(false);
  });

  it('begins with the first again once its page is turned back to', async () => {
    const { rerender } = await show(<VoiceButton speakers={friends} look={look} byItself front />);
    pass(STANDS_MS + 20);
    act(() => player(0).finish());
    expect(upNow()).toEqual(['voice-by-2']);
    rerender(<VoiceButton speakers={friends} look={look} byItself front={false} near />);
    pass(SINKS_MS + 40);
    rerender(<VoiceButton speakers={friends} look={look} byItself front />);
    pass(STANDS_MS + 20);
    expect(upNow()).toEqual(['voice-by-1']);
    expect(player(0).status.playing).toBe(true);
  });

  it('shows whoever speaks large, by name, with everybody small under them', async () => {
    await show(<VoiceFace speakers={friends} look={look} room={400} byItself />);
    expect(screen.getByTestId('voice-name').textContent).toBe('Rojda');
    pass(STANDS_MS + 20);
    act(() => player(0).finish());
    expect(screen.getByTestId('voice-name').textContent).toBe('Zelal');
    fireEvent.click(face(3));
    expect(screen.getByTestId('voice-name').textContent).toBe('Baran');
    expect(says()).toBe('Pause the voice');
  });

  it('knows them by who spoke, and leaves out nobody but strangers to it', () => {
    const author = { id: 'a', username: 'rojda', displayName: 'Rojda', avatarUrl: null };
    const gone = { id: 'b', username: 'x', displayName: null, avatarUrl: 'x.jpg', unavailable: true as const };
    const said = (who: string) => ({ ...voice(), by: who });
    expect(speakersOf({ author, makers: [gone], voices: [said('b'), said('a'), said('c')] }).map(({ id, name, photoUrl }) => [id, name, photoUrl])).toEqual([
      ['b', '', null],
      ['a', 'Rojda', null],
    ]);
    expect(speakersOf({ author, voice: voice() })).toHaveLength(1);
    expect(speakersOf({ author })).toEqual([]);
  });
});
