/** A phone's bottom sheet under a finger: it follows down, springs back or closes, and leaves scrolling and sliders alone (lib/sheetDrag.ts). */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Sheet } from '../components/Sheet';
import { I18nProvider } from '../i18n/I18nProvider';

const HEIGHT = 400;
let phone = true;

beforeEach(() => {
  phone = true;
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width: 640px') && phone, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(HEIGHT);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const touch = (y: number, x = 100) => ({ identifier: 1, clientX: x, clientY: y, target: document.body }) as unknown as Touch;

/** A finger down at `from`, moved through `to`, `ms` apart, and lifted `rest` after the last. */
function pull(el: Element, from: number, to: number[], { ms = 100, rest = 300, x = 100 }: { ms?: number; rest?: number; x?: number } = {}): void {
  let at = 1000;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', y: number, sideways = 100): void => {
    const event = new Event(type.toLowerCase(), { bubbles: true, cancelable: true });
    const t = touch(y, sideways);
    Object.defineProperties(event, { touches: { value: type === 'touchEnd' ? [] : [t] }, changedTouches: { value: [t] }, timeStamp: { value: at } });
    act(() => {
      el.dispatchEvent(event);
    });
  };
  send('touchStart', from);
  for (const y of to) {
    at += ms;
    send('touchMove', y, x);
  }
  at += rest;
  send('touchEnd', to[to.length - 1] ?? from, x);
}

function sheet(onClose: () => void = () => undefined): HTMLElement {
  render(
    <I18nProvider>
      <Sheet open onClose={onClose} label="Look">
        <p>Words</p>
        <input type="range" aria-label="Volume" />
      </Sheet>
    </I18nProvider>,
  );
  return screen.getByRole('dialog', { name: 'Look' });
}

describe('a sheet on a phone', () => {
  it('follows the finger down and springs back when let go near the top', () => {
    const onClose = vi.fn();
    const panel = sheet(onClose);
    const seen: string[] = [];
    const place = vi.spyOn(panel.style, 'transform', 'set').mockImplementation((v: string) => void seen.push(v));
    pull(screen.getByText('Words'), 100, [140, 180]);
    place.mockRestore();
    expect(seen).toEqual(['translateY(40px)', 'translateY(80px)', '']);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes when pulled past half its height, and on a quick flick from near the top', () => {
    const slow = vi.fn();
    pull(sheet(slow), 100, [200, 320]);
    expect(slow).toHaveBeenCalledTimes(1);
    cleanup();
    const quick = vi.fn();
    pull(sheet(quick), 100, [130, 170], { ms: 16, rest: 8 });
    expect(quick).toHaveBeenCalledTimes(1);
  });

  it('springs back when its owner keeps it open', () => {
    const panel = sheet();
    pull(panel, 100, [200, 320]);
    expect(panel.style.transform).toBe('translateY(220px)');
    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(panel.style.transform).toBe('');
  });

  it('leaves a scrolled sheet, a sideways or upward finger, a slider and a wide screen alone', () => {
    const onClose = vi.fn();
    const panel = sheet(onClose);
    pull(screen.getByRole('slider'), 100, [200, 380]);
    pull(panel, 100, [110, 120], { x: 300 });
    pull(panel, 300, [200, 380]);
    panel.scrollTop = 20;
    pull(panel, 100, [200, 380]);
    panel.scrollTop = 0;
    phone = false;
    pull(panel, 100, [200, 380]);
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('');
  });

  it('still closes by its button', () => {
    const onClose = vi.fn();
    sheet(onClose);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
