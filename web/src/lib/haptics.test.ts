import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PATTERNS, canFeel, canVibrate, haptic, listenForPresses, resetHaptics, setVibration, vibrationOn } from './haptics';

/** A phone's browser: a touch screen whose browser can vibrate. */
function touchScreen(coarse = true) {
  const vibrate = vi.fn((_pattern: VibratePattern) => true);
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true });
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: coarse && q === '(pointer: coarse)', media: q }) as MediaQueryList);
  return vibrate;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(50_000);
  resetHaptics();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  // jsdom has no vibrate of its own: take ours away again.
  delete (navigator as { vibrate?: unknown }).vibrate;
});

describe('haptic() on the web', () => {
  it('buzzes a short pulse for a right answer, a gentle double for a wrong one, and a little more for a celebration', () => {
    const vibrate = touchScreen();
    haptic('correct');
    vi.setSystemTime(50_100);
    haptic('wrong');
    vi.setSystemTime(50_200);
    haptic('celebrate');
    expect(vibrate.mock.calls).toEqual([[PATTERNS.correct], [PATTERNS.wrong], [PATTERNS.celebrate]]);
    // A "wrong" is never a long buzz.
    expect((PATTERNS.wrong as number[]).every((ms) => ms <= 80)).toBe(true);
  });

  it('is paced like the phone: never two within 60 ms, a celebration once in two seconds', () => {
    const vibrate = touchScreen();
    haptic('correct');
    haptic('correct');
    vi.setSystemTime(50_100);
    haptic('celebrate');
    vi.setSystemTime(51_500);
    haptic('celebrate');
    expect(vibrate).toHaveBeenCalledTimes(2);
  });

  it('stays still with a mouse, without the API, with Settings → Vibration off, or in a hidden tab', () => {
    const mouse = touchScreen(false);
    haptic('correct');
    expect(mouse).not.toHaveBeenCalled();
    expect(canVibrate()).toBe(false);

    const vibrate = touchScreen();
    expect(vibrationOn()).toBe(true);
    setVibration(false);
    expect(localStorage.getItem('hevalo_vibration')).toBe('off');
    haptic('celebrate');
    expect(vibrate).not.toHaveBeenCalled();
    setVibration(true);
    expect(localStorage.getItem('hevalo_vibration')).toBeNull();

    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    haptic('celebrate');
    expect(vibrate).not.toHaveBeenCalled();
    hidden.mockRestore();

    haptic('celebrate');
    expect(vibrate).toHaveBeenCalledTimes(1);
  });
});

describe('the press tick', () => {
  it('ticks softly for a press on a button, link, tab or switch, as the press lands', () => {
    const vibrate = touchScreen();
    document.body.innerHTML = '<button type="button" id="b"><span id="in">Search</span></button><a href="/x" id="a">Go</a>';
    const stop = listenForPresses();
    // A control that keeps its click to itself is felt all the same.
    document.getElementById('b')!.addEventListener('click', (e) => e.stopPropagation());
    document.getElementById('in')!.click();
    expect(vibrate).toHaveBeenLastCalledWith(PATTERNS.tap);
    vi.setSystemTime(50_100);
    document.getElementById('a')!.click();
    expect(vibrate).toHaveBeenCalledTimes(2);
    stop();
    vi.setSystemTime(50_200);
    document.getElementById('a')!.click();
    expect(vibrate).toHaveBeenCalledTimes(2);
  });

  it('stays still for a disabled control, a click into a text field, plain text, or anything marked to stay still', () => {
    const vibrate = touchScreen();
    document.body.innerHTML = [
      '<button id="off" disabled>Post</button>',
      '<button id="dim" aria-disabled="true">Post</button>',
      '<label id="field">Name <input id="name" type="text"></label>',
      '<p id="words">Words</p>',
      '<div data-no-tick><button id="quiet">Key</button></div>',
    ].join('');
    const stop = listenForPresses();
    for (const id of ['off', 'dim', 'name', 'words', 'quiet']) {
      vi.setSystemTime(Date.now() + 100);
      document.getElementById(id)!.click();
    }
    expect(vibrate).not.toHaveBeenCalled();
    stop();
  });

  it('lets a press that means something be felt for that, and listens for nothing where nothing can be felt', () => {
    const vibrate = touchScreen();
    document.body.innerHTML = '<button id="answer">Silav</button>';
    const stop = listenForPresses();
    document.getElementById('answer')!.addEventListener('click', () => haptic('correct'));
    document.getElementById('answer')!.click();
    expect(vibrate.mock.calls).toEqual([[PATTERNS.tap], [PATTERNS.correct]]);
    stop();

    const mouse = touchScreen(false);
    expect(canFeel()).toBe(false);
    const none = listenForPresses();
    document.getElementById('answer')!.click();
    expect(mouse).not.toHaveBeenCalled();
    none();
  });
});
