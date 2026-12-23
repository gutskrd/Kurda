import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installPressFeedback, PRESS_NOW, TAP_FLASH_MS, TOUCH_HOLD_MS } from './press';

/** A pointer event as a browser sends it, which the test page has no constructor for. */
function pointer(type: string, init: { pointerType: string; x?: number; y?: number; button?: number }): Event {
  const e = new Event(type, { bubbles: true, cancelable: true });
  return Object.assign(e, { pointerType: init.pointerType, clientX: init.x ?? 10, clientY: init.y ?? 10, pointerId: 1, button: init.button ?? 0 });
}

describe('a press, shown only when it is one', () => {
  let stop: () => void;
  let button: HTMLButtonElement;
  beforeEach(() => {
    vi.useFakeTimers();
    // A page longer than the screen, as the test page has no sizes of its own.
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(2000);
    document.body.innerHTML = '<ul><li><button type="button"><span>Join</span></button></li></ul>';
    button = document.querySelector('button')!;
    stop = installPressFeedback(document);
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows a mouse’s press at once, and lets it go with the button', () => {
    button.querySelector('span')!.dispatchEvent(pointer('pointerdown', { pointerType: 'mouse' }));
    expect(button).toHaveClass('is-pressed');
    button.dispatchEvent(pointer('pointerup', { pointerType: 'mouse' }));
    expect(button).not.toHaveClass('is-pressed');
  });

  it('never lights up for a finger that lands on a button to scroll', () => {
    button.dispatchEvent(pointer('pointerdown', { pointerType: 'touch', y: 10 }));
    expect(button).not.toHaveClass('is-pressed');
    button.dispatchEvent(pointer('pointermove', { pointerType: 'touch', y: 40 }));
    vi.advanceTimersByTime(TOUCH_HOLD_MS * 3);
    expect(button).not.toHaveClass('is-pressed');
  });

  it('shows a finger held still as pressed, after a beat', () => {
    button.dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }));
    vi.advanceTimersByTime(TOUCH_HOLD_MS - 1);
    expect(button).not.toHaveClass('is-pressed');
    vi.advanceTimersByTime(2);
    expect(button).toHaveClass('is-pressed');
    button.dispatchEvent(pointer('pointerup', { pointerType: 'touch' }));
    expect(button).not.toHaveClass('is-pressed');
  });

  it('shows a finger’s press as it lands in a fixed bar, on a keyboard and on a page too short to scroll', () => {
    const lit = (): boolean => {
      button.dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }));
      const now = button.classList.contains('is-pressed');
      button.dispatchEvent(pointer('pointercancel', { pointerType: 'touch' }));
      return now;
    };
    const list = document.querySelector('ul')!;
    expect(lit()).toBe(false);
    list.style.position = 'fixed';
    expect(lit()).toBe(true);
    // A list that scrolls inside the bar still waits for the finger to hold still.
    const row = document.querySelector('li')!;
    row.style.overflowY = 'auto';
    vi.spyOn(row, 'scrollHeight', 'get').mockReturnValue(500);
    expect(lit()).toBe(false);
    list.setAttribute(PRESS_NOW, '');
    expect(lit()).toBe(true);
    list.removeAttribute(PRESS_NOW);
    list.removeAttribute('style');
    row.removeAttribute('style');
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(0);
    expect(lit()).toBe(true);
  });

  it('flashes a quick tap pressed as it lands, so a tap always answers', () => {
    button.dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }));
    button.dispatchEvent(pointer('pointerup', { pointerType: 'touch' }));
    expect(button).toHaveClass('is-pressed');
    vi.advanceTimersByTime(TAP_FLASH_MS + 1);
    expect(button).not.toHaveClass('is-pressed');
  });

  it('lets a press go when the page scrolls under it, and never presses a disabled button', () => {
    button.dispatchEvent(pointer('pointerdown', { pointerType: 'pen' }));
    expect(button).toHaveClass('is-pressed');
    document.dispatchEvent(new Event('scroll'));
    expect(button).not.toHaveClass('is-pressed');
    button.disabled = true;
    button.dispatchEvent(pointer('pointerdown', { pointerType: 'mouse' }));
    expect(button).not.toHaveClass('is-pressed');
  });
});
