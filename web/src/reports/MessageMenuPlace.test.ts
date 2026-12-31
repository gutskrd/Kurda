import { afterEach, describe, expect, it, vi } from 'vitest';
import { openAboveWhenCut } from './MessageMenuPlace';

/** A message's open options inside a thread that scrolls, each box placed where the test says. */
function drawn(menu: Partial<DOMRect>, line: Partial<DOMRect>, thread: Partial<DOMRect>): HTMLElement {
  const scroller = document.createElement('div');
  scroller.style.overflowY = 'auto';
  const row = document.createElement('div');
  const el = document.createElement('div');
  row.appendChild(el);
  scroller.appendChild(row);
  document.body.appendChild(scroller);
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(menu as DOMRect);
  vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(line as DOMRect);
  vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(thread as DOMRect);
  return el;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('openAboveWhenCut', () => {
  const thread = { top: 64, bottom: 700 };

  it('opens the last message’s options above it, where the thread would cut them off', () => {
    vi.stubGlobal('innerHeight', 800);
    const el = drawn({ top: 660, bottom: 900, height: 240 }, { top: 610, bottom: 654 }, thread);
    openAboveWhenCut(el);
    expect(el.style.top).toBe('auto');
    expect(el.style.bottom).toBe('calc(100% + 6px)');
  });

  it('leaves options that fit under the message where they are', () => {
    vi.stubGlobal('innerHeight', 800);
    const el = drawn({ top: 300, bottom: 540, height: 240 }, { top: 250, bottom: 294 }, thread);
    openAboveWhenCut(el);
    expect(el.style.top).toBe('');
  });

  it('keeps them under the message when there is even less room above', () => {
    vi.stubGlobal('innerHeight', 800);
    // A short thread: 120 px above the message, 200 below.
    const el = drawn({ top: 500, bottom: 740, height: 240 }, { top: 200, bottom: 494 }, { top: 64, bottom: 708 });
    openAboveWhenCut(el);
    expect(el.style.top).toBe('');
  });

  it('measures against the window where it ends before the thread does', () => {
    vi.stubGlobal('innerHeight', 600);
    const el = drawn({ top: 560, bottom: 800, height: 240 }, { top: 510, bottom: 554 }, { top: 0, bottom: 2000 });
    openAboveWhenCut(el);
    expect(el.style.bottom).toBe('calc(100% + 6px)');
  });
});
