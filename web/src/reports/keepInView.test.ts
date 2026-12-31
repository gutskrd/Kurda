import { describe, it, expect, vi, afterEach } from 'vitest';
import { keepInView } from './keepInView';

/** A menu inside a card, each box placed where the test says. */
function drawn(menu: Partial<DOMRect>, card: Partial<DOMRect> | null): HTMLElement {
  const outer = document.createElement('div');
  if (card) outer.style.overflowX = 'hidden';
  const el = document.createElement('div');
  outer.appendChild(el);
  document.body.appendChild(outer);
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(menu as DOMRect);
  vi.spyOn(outer, 'getBoundingClientRect').mockReturnValue((card ?? {}) as DOMRect);
  return el;
}

/** A menu that measures `below` while it opens downward and `above` once turned to open upward. */
function placed(below: Partial<DOMRect>, above: Partial<DOMRect>): HTMLElement {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const height = (below.bottom ?? 0) - (below.top ?? 0);
  el.getBoundingClientRect = () => ({ left: 100, right: 276, height, ...(el.style.bottom.startsWith('calc') ? above : below) }) as DOMRect;
  return el;
}

/** The fixed bars at the top and foot of the window, as keepInView's two probes measure them, top first. */
function bars(top: number, bottom: number): void {
  vi.stubGlobal('innerWidth', 390);
  const make = Document.prototype.createElement;
  const edges = [top, bottom];
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    const el = make.call(document, tag) as HTMLElement;
    const y = edges.shift() ?? 0;
    el.getBoundingClientRect = () => ({ top: y }) as DOMRect;
    return el;
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('keepInView', () => {
  it('opens a menu downward when opening upward would put it under the bar at the top', () => {
    vi.stubGlobal('innerWidth', 390);
    // The ⋯ is just under the bar, so its menu opening upward would start at -60.
    const el = drawn({ left: 100, right: 276, top: -60, height: 120 }, null);
    keepInView(el);
    expect(el.style.top).toBe('calc(100% + 8px)');
    expect(el.style.bottom).toBe('auto');
  });

  it('leaves a menu opening upward where there is room for it', () => {
    vi.stubGlobal('innerWidth', 390);
    const el = drawn({ left: 100, right: 276, top: 300, height: 120 }, null);
    keepInView(el);
    expect(el.style.top).toBe('');
  });

  it('moves a menu back inside the window', () => {
    vi.stubGlobal('innerWidth', 390);
    const el = drawn({ left: 324, right: 500 }, null);
    keepInView(el);
    expect(el.style.transform).toBe('translateX(-118px)');
  });

  it('moves it inside a card that clips it, before the window would', () => {
    // The profile card at 16–374 clips anything past its edge; the menu starts at 4.
    vi.stubGlobal('innerWidth', 390);
    const el = drawn({ left: 4, right: 180 }, { left: 16, right: 374 });
    keepInView(el);
    expect(el.style.transform).toBe('translateX(20px)');
  });

  it('opens upward a menu that would run under the phone’s bar of places, when it fits above', () => {
    // The bar at the top ends at 56 and the bar of places starts at 772; the ⋯ sits at 500, so the menu runs to 830.
    const el = placed({ top: 510, bottom: 830 }, { top: 170, bottom: 490 });
    bars(56, 772);
    keepInView(el);
    expect(el.style.top).toBe('auto');
    expect(el.style.bottom).toBe('calc(100% + 8px)');
  });

  it('scrolls the page just enough when the menu fits neither below nor above', () => {
    // 640 tall: from the ⋯ at 200 it runs to 840, past the bar of places at 772, and opened upward it would start at -450.
    const el = placed({ top: 200, bottom: 840 }, { top: -450, bottom: 190 });
    bars(56, 772);
    const scroll = vi.fn();
    vi.stubGlobal('scrollBy', scroll);
    keepInView(el);
    expect(el.style.top).toBe('');
    expect(scroll).toHaveBeenCalledWith({ top: 840 - 764, behavior: 'instant' });
  });

  it('leaves a menu that already fits where it is', () => {
    vi.stubGlobal('innerWidth', 1280);
    const el = drawn({ left: 400, right: 576 }, { left: 100, right: 900 });
    el.style.transform = 'translateX(30px)';
    keepInView(el);
    expect(el.style.transform).toBe('');
  });
});
