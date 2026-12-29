// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { AppState } from 'react-native';
import type { HapticEvent } from './hapticPacing';
import { haptic, holdFelt, onHaptic, pressFelt, setHapticDriver, stayStill } from './haptics';
import { loadVibrationPref, resetVibrationPref, setVibration, vibrationOn } from './vibrationPref';
import { memoryStore } from '../keyboard/deviceStore';

describe('haptic()', () => {
  let felt: HapticEvent[];
  let restore: () => void;
  let stop: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    resetVibrationPref();
    felt = [];
    restore = setHapticDriver((e) => felt.push(e));
    stop = onHaptic(() => undefined);
  });
  afterEach(() => {
    restore();
    stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('hands each event to the device, paced', () => {
    haptic('correct');
    haptic('correct');
    vi.setSystemTime(10_100);
    haptic('wrong');
    expect(felt).toEqual(['correct', 'wrong']);
  });

  it('is silent with Settings → Vibration off, and buzzes again once it is back on', async () => {
    const store = memoryStore();
    await setVibration(false, store);
    expect(store.data.get('hevalo_vibration')).toBe('off');
    haptic('celebrate');
    expect(felt).toEqual([]);
    await setVibration(true, store);
    expect(store.data.has('hevalo_vibration')).toBe(false);
    haptic('celebrate');
    expect(felt).toEqual(['celebrate']);
  });

  it('is on by default, and remembers off across launches', async () => {
    expect(vibrationOn()).toBe(true);
    await loadVibrationPref(memoryStore({ hevalo_vibration: 'off' }));
    expect(vibrationOn()).toBe(false);
  });

  it('feels a typewriter’s keys as fast as they come, and not at all with Settings → Vibration off', async () => {
    haptic('strike');
    vi.setSystemTime(10_030);
    haptic('strike');
    vi.setSystemTime(10_040);
    haptic('strike');
    expect(felt).toEqual(['strike', 'strike']);
    await setVibration(false, memoryStore());
    vi.setSystemTime(10_100);
    haptic('strike');
    expect(felt).toEqual(['strike', 'strike']);
  });

  it('feels a press as a soft thud at its own pace, and never in the way of a buzz that means more', () => {
    haptic('press');
    vi.setSystemTime(10_030);
    haptic('press');
    // A meaningful buzz straight after a press is still felt, and a press just after it is not.
    haptic('correct');
    vi.setSystemTime(10_050);
    haptic('press');
    vi.setSystemTime(10_200);
    haptic('press');
    expect(felt).toEqual(['press', 'correct', 'press']);
  });

  it('adds a press after a handler that said nothing, and none after one that gave its own', () => {
    const plain = vi.fn();
    pressFelt(plain);
    expect(plain).toHaveBeenCalledTimes(1);
    vi.setSystemTime(10_200);
    pressFelt(() => haptic('select'));
    expect(felt).toEqual(['press', 'select']);
    // A haptic asked for and paced out still counts as the handler’s own.
    pressFelt(() => haptic('select'));
    expect(felt).toEqual(['press', 'select']);
  });

  it('adds nothing after a handler whose press is felt another way, or not at all', () => {
    pressFelt(() => stayStill());
    expect(felt).toEqual([]);
  });

  it('gives every hold the same soft thud, unless its handler said something or nothing came of it', () => {
    holdFelt(vi.fn());
    vi.setSystemTime(10_200);
    holdFelt(() => haptic('select'));
    vi.setSystemTime(10_400);
    holdFelt(() => stayStill());
    expect(felt).toEqual(['hold', 'select']);
  });

  it('is still with Settings → Vibration off, presses included', async () => {
    await setVibration(false, memoryStore());
    pressFelt(() => undefined);
    haptic('press');
    expect(felt).toEqual([]);
  });

  it('never buzzes while the app is in the background (a timer that fires late)', () => {
    vi.spyOn(AppState, 'currentState', 'get').mockReturnValue('background');
    haptic('celebrate');
    expect(felt).toEqual([]);
  });

  it('a missing native module is a quiet no-op', () => {
    restore();
    restore = setHapticDriver(null);
    // The web build: no module, nothing thrown.
    expect(() => haptic('error')).not.toThrow();
  });
});
