import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
import { LINGER_MS, audioSessionState, holdListening, prepareAudioSession, recordingSession, resetAudioSession } from './audioSession';

const told: boolean[] = [];
const set = vi.fn(async (mode: { playsInSilentMode: boolean; allowsRecording: boolean }) => {
  told.push(mode.playsInSilentMode);
});

beforeEach(() => {
  vi.useFakeTimers();
  told.length = 0;
  set.mockClear();
  resetAudioSession(set);
});
afterEach(() => vi.useRealTimers());

/** Lets the queued mode changes reach the phone. */
const settle = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

describe('the phone’s one audio session', () => {
  it('follows the ring switch at launch, so a chime never sounds through silent mode', async () => {
    await prepareAudioSession();
    expect(audioSessionState()).toBe('ambient');
    expect(told).toEqual([false]);
  });

  it('plays through the switch while a listening screen is open, and goes back a moment after the last one closes', async () => {
    await prepareAudioSession();
    const lesson = holdListening();
    const word = holdListening();
    expect(audioSessionState()).toBe('listening');
    lesson();
    word();
    // Moving from one listening screen to the next never flickers back.
    vi.advanceTimersByTime(LINGER_MS - 1);
    await settle();
    expect(told).toEqual([false, true]);
    vi.advanceTimersByTime(1);
    await settle();
    expect(told).toEqual([false, true, false]);
  });

  it('keeps listening when another screen takes over within the pause', async () => {
    const first = holdListening();
    first();
    vi.advanceTimersByTime(LINGER_MS / 2);
    const next = holdListening();
    vi.advanceTimersByTime(LINGER_MS * 2);
    await settle();
    expect(told).toEqual([true]);
    next();
  });

  it('counts a release once, however often it is called', () => {
    const one = holdListening();
    const two = holdListening();
    one();
    one();
    expect(audioSessionState()).toBe('listening');
    two();
  });

  it('records with the microphone on, then returns to what was held', async () => {
    const lesson = holdListening();
    await recordingSession(true);
    expect(audioSessionState()).toBe('recording');
    expect(set).toHaveBeenLastCalledWith(expect.objectContaining({ allowsRecording: true }));
    await recordingSession(false);
    expect(audioSessionState()).toBe('listening');
    expect(set).toHaveBeenLastCalledWith(expect.objectContaining({ allowsRecording: false, playsInSilentMode: true }));
    lesson();
  });
});
