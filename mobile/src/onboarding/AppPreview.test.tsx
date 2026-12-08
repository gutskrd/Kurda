// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));

import { act, cleanup, screen, within } from '@testing-library/react';
import { AppState, type AppStateStatus } from 'react-native';
import { PRAISE, treeLessonsTo } from '@kurda/shared';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { onSound, resetSounds } from '../feedback/sounds';
import { TRANSLATIONS } from '../i18n/translations';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { AppPreview, phoneSize } from './AppPreview';

/*
 * The welcome's phone: a lesson, the tree and a chat playing in turn, silent and out of reach of a finger; one sentence
 * for a screen reader; the grown oak standing still under Reduce Motion; resting while the app is away.
 */

const en = TRANSLATIONS.en;
const ROOM = { width: 342, height: 520 };
const STAGES = [0, 1, 2, 3, 4, 5, 6] as const;

let felt: string[] = [];
let heard: string[] = [];
const stops: Array<() => void> = [];

/** A device that has said whether it wants motion, known from the phone's first frame. */
async function device({ reduceMotion }: { reduceMotion: boolean }): Promise<void> {
  patchReactNativeWeb({ reduceMotion });
  renderWithProviders(<AppPreview room={ROOM} />).unmount();
  await act(async () => undefined);
}

/** The phone, with its clocks held so each step of the loop can be taken by hand. */
async function playing(): Promise<void> {
  await device({ reduceMotion: false });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  renderWithProviders(<AppPreview room={ROOM} />);
  await act(async () => undefined);
}

beforeEach(() => {
  globalThis.localStorage?.clear();
  resetHaptics();
  resetSounds();
  felt = [];
  heard = [];
  stops.push(onHaptic((e) => felt.push(e)), onSound((e) => heard.push(e)));
});
afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** The moment on screen, marked only while it is the one showing. */
const scene = (name: string): HTMLElement | null => screen.queryByTestId(`app-preview-${name}`);
/** A moment's drawing, there whether or not it is the one showing, since all three are drawn once. */
const moment = (name: 'lesson' | 'tree' | 'chat'): ReturnType<typeof within> => within(screen.getByTestId(`app-preview-moment-${name}`));
const checked = (): boolean[] => moment('lesson').getAllByTestId('picture-card').map((card: HTMLElement) => card.getAttribute('aria-checked') === 'true');
const opacity = (el: HTMLElement): number => Number(getComputedStyle(el).opacity || '1');

describe('the welcome’s phone', () => {
  it('plays the lesson, then the tree, then a chat, and round again, without a sound or a buzz', async () => {
    await playing();
    expect(scene('lesson')).toBeTruthy();
    expect(scene('tree')).toBeNull();
    act(() => vi.advanceTimersByTime(4400));
    expect(scene('tree')).toBeTruthy();
    expect(scene('lesson')).toBeNull();
    act(() => vi.advanceTimersByTime(7200));
    expect(scene('chat')).toBeTruthy();
    act(() => vi.advanceTimersByTime(5600));
    expect(scene('lesson')).toBeTruthy();
    expect(felt).toEqual([]);
    expect(heard).toEqual([]);
  });

  it('tries the bread first, settles on the apple, and is praised in Kurdish', async () => {
    await playing();
    expect(checked()).toEqual([false, false, false, false]);
    act(() => vi.advanceTimersByTime(800));
    expect(checked()).toEqual([false, true, false, false]);
    expect(moment('lesson').queryByText(PRAISE.kmr[0])).toBeNull();
    act(() => vi.advanceTimersByTime(1000));
    expect(checked()).toEqual([true, false, false, false]);
    act(() => vi.advanceTimersByTime(800));
    expect(moment('lesson').getByText(PRAISE.kmr[0])).toBeTruthy();
    expect(moment('lesson').getByText(en['lesson.fb.praiseGloss'])).toBeTruthy();
  });

  it('counts the real lessons of every stage as the oak grows, from the seed to the great tree', async () => {
    await playing();
    const tree = moment('tree');
    for (const stage of STAGES) {
      expect(tree.getByText(en[`tree.stage.${stage}`])).toBeTruthy();
      expect(screen.getByTestId(`app-preview-stage-${stage}`)).toBeTruthy();
    }
    // The counter's numbers come from the growth rules: none to come up, sixty-three to the great tree.
    expect(STAGES.map((s) => tree.getAllByText(String(treeLessonsTo(s))).length > 0)).toEqual(STAGES.map(() => true));
    expect(tree.getByText(en['tree.choose.sub'])).toBeTruthy();
  });

  it('fills the chat: her typing, her question, a heart on the answer, a sticker and her praise', async () => {
    await playing();
    const chat = moment('chat');
    expect(chat.getByText('Çawa yî?')).toBeTruthy();
    expect(chat.getByText('Baş im, spas!')).toBeTruthy();
    expect(chat.getByText('❤️')).toBeTruthy();
    expect(chat.getByText(PRAISE.kmr[0])).toBeTruthy();
    expect(chat.getByText(en['chat.messagePlaceholder'])).toBeTruthy();
  });

  it('gives a screen reader one sentence about it and hides the moving parts', async () => {
    await device({ reduceMotion: false });
    renderWithProviders(<AppPreview room={ROOM} />);
    await act(async () => undefined);
    const phone = screen.getByRole('img', { name: en['welcome.preview.label'] });
    expect(phone.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    // Nothing on it answers a finger.
    expect(getComputedStyle(phone.firstElementChild as HTMLElement).pointerEvents).toBe('none');
  });

  it('shows the grown oak standing still, with Hevalo and his acorn, under Reduce Motion', async () => {
    await device({ reduceMotion: true });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    renderWithProviders(<AppPreview room={ROOM} />);
    await act(async () => undefined);
    act(() => vi.advanceTimersByTime(20000));
    expect(scene('tree')).toBeTruthy();
    expect(screen.queryByTestId('app-preview-moment-lesson')).toBeNull();
    expect(screen.queryByTestId('app-preview-moment-chat')).toBeNull();
    expect(opacity(screen.getByTestId('app-preview-stage-6'))).toBe(1);
    for (const stage of [0, 1, 2, 3, 4, 5]) expect(opacity(screen.getByTestId(`app-preview-stage-${stage}`))).toBe(0);
    expect(screen.getByTestId('app-preview-acorn')).toBeTruthy();
    expect(felt).toEqual([]);
    expect(heard).toEqual([]);
  });

  it('rests while the app is in the background, and starts the moment again when it is back', async () => {
    await device({ reduceMotion: false });
    const listeners: Array<(state: AppStateStatus) => void> = [];
    vi.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.push(listener as (state: AppStateStatus) => void);
      return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
    });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    renderWithProviders(<AppPreview room={ROOM} />);
    await act(async () => undefined);
    act(() => listeners.forEach((l) => l('background')));
    act(() => vi.advanceTimersByTime(20000));
    expect(scene('lesson')).toBeTruthy();
    expect(scene('tree')).toBeNull();
    expect(checked()).toEqual([false, false, false, false]);
    act(() => listeners.forEach((l) => l('active')));
    act(() => vi.advanceTimersByTime(4500));
    expect(scene('tree')).toBeTruthy();
  });

  it('speaks Soranî to a reader in Soranî, in the lesson, the tree and the chat', async () => {
    await device({ reduceMotion: false });
    localStorage.setItem('kurda_locale_v1', 'ckb');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    renderWithProviders(<AppPreview room={ROOM} />);
    await act(async () => undefined);
    act(() => vi.advanceTimersByTime(2600));
    expect(moment('lesson').getByText(TRANSLATIONS.ckb['lesson.ask.picture'])).toBeTruthy();
    expect(moment('lesson').getByText('سێو')).toBeTruthy();
    expect(moment('lesson').getByText(PRAISE.ckb[0])).toBeTruthy();
    expect(moment('tree').getByText(TRANSLATIONS.ckb['tree.stage.6'])).toBeTruthy();
    expect(moment('chat').getByText('باشم، سوپاس!')).toBeTruthy();
    expect(moment('chat').getByText(PRAISE.ckb[0])).toBeTruthy();
  });

  it('fits the room it is given, as tall as fits and never wider than most of the row', () => {
    const tall = phoneSize({ width: 342, height: 520 });
    expect(tall.height).toBeLessThanOrEqual(520);
    expect(tall.width).toBeLessThanOrEqual(342 * 0.75);
    const short = phoneSize({ width: 342, height: 300 });
    expect(short.height).toBeLessThanOrEqual(300);
    expect(short.width).toBeLessThan(tall.width);
    expect(phoneSize({ width: 2000, height: 2000 }).screen).toBe(250);
  });
});
