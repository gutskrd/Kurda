import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { ACTS } from '@kurda/shared';
import { Character, type CharacterProps } from './Character';

/* A character beside the words, read straight off its drawing's groups. */

afterEach(() => {
  vi.unstubAllGlobals();
});

function draw(props: Partial<CharacterProps> = {}): HTMLElement {
  return render(<Character who="hamo" {...props} />).container.querySelector<HTMLElement>('.character')!;
}
const later = (ms: number): Promise<void> => act(() => new Promise<void>((r) => setTimeout(r, ms)));
/** What is shown of a kind of group: `mouth`, `eyes` or `brows`. */
const shown = (root: HTMLElement, kind: string): (string | null)[] =>
  [...root.querySelectorAll(`[data-${kind}]`)].filter((g) => !g.hasAttribute('visibility')).map((g) => g.getAttribute(`data-${kind}`));

describe('Character', () => {
  it('draws every face once and shows the one at rest, hidden from screen readers', () => {
    const root = draw();
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(root.querySelectorAll('svg')).toHaveLength(1);
    expect(root.querySelectorAll('[data-mouth]')).toHaveLength(12);
    for (const state of ['open', 'half', 'closed', 'happy', 'wink', 'wide']) expect(root.querySelector(`[data-eyes="${state}"]`), state).not.toBeNull();
    for (const state of ['neutral', 'raised', 'one', 'knit']) expect(root.querySelector(`[data-brows="${state}"]`), state).not.toBeNull();
    expect([shown(root, 'mouth'), shown(root, 'eyes'), shown(root, 'brows')]).toEqual([['rest'], ['open'], ['neutral']]);
  });

  it('draws what moves by itself as groups of their own: the deer’s ears and pupils, the moustache’s end, the loose hair and the blush', () => {
    const deer = draw({ who: 'hevalo', crop: 'full' });
    for (const part of ['ear-left', 'ear-right', 'nose', 'hop', 'tilt', 'shadow']) expect(deer.querySelector(`[data-sc="${part}"]`), part).not.toBeNull();
    for (const side of ['left', 'right']) expect(deer.querySelector(`[data-pupil="${side}"]`), side).not.toBeNull();
    const hamo = draw();
    expect(hamo.querySelector('[data-sc="lift"]')).not.toBeNull();
    expect(hamo.querySelector('[data-cheeks]')).toBeNull();
    const xezo = draw({ who: 'xezo' });
    expect(xezo.querySelector('[data-sc="hair"]')).not.toBeNull();
    expect(xezo.querySelector('[data-cheeks="blush"]')).toHaveAttribute('visibility', 'hidden');
  });

  it('gives two characters on one page ids of their own, each drawing pointing only at its own', () => {
    const { container } = render(
      <>
        <Character who="xezo" />
        <Character who="xezo" />
      </>,
    );
    const ids = [...container.querySelectorAll('[id]')].map((el) => el.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    for (const root of container.querySelectorAll('.character')) {
      const own = new Set([...root.querySelectorAll('[id]')].map((el) => el.id));
      const refs = [...root.innerHTML.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)].map((m) => m[1] ?? m[2]);
      expect(refs.length).toBeGreaterThan(0);
      for (const ref of refs) expect(own.has(ref!)).toBe(true);
    }
  });

  it('has its shape from the first paint', () => {
    const bust = draw({ size: 96 });
    expect([bust.style.width, bust.style.height]).toEqual(['96px', '96px']);
    expect(draw({ crop: 'full' }).style.aspectRatio).toMatch(/^\d+(\.\d+)? \/ \d+(\.\d+)?$/);
  });

  it('blinks only while it is on screen', () => {
    let seen: IntersectionObserverCallback | null = null;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          seen = cb;
        }
        observe(): void {}
        disconnect(): void {}
      },
    );
    vi.useFakeTimers();
    try {
      const { unmount } = render(<Character who="hamo" still />);
      const entry = (isIntersecting: boolean): void => act(() => seen!([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver));
      vi.advanceTimersByTime(200);
      expect(vi.getTimerCount()).toBe(1);
      entry(false);
      expect(vi.getTimerCount()).toBe(0);
      entry(true);
      expect(vi.getTimerCount()).toBe(1);
      unmount();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps its eyes still wherever the pointer or a finger goes', () => {
    const root = draw({ who: 'hevalo' });
    act(() => {
      window.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: 900, clientY: 150, pointerType: 'mouse' }));
      window.dispatchEvent(Object.assign(new Event('touchmove'), { touches: [{ clientX: 900, clientY: 150 }] }));
    });
    for (const side of ['left', 'right']) expect(root.querySelector<SVGGElement>(`[data-pupil="${side}"]`)!.style.transform, side).toBe('');
  });

  it('beams at a right answer, eyes smiling and mouth open, even for a reader who asked for less motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)', media: query, addEventListener() {}, removeEventListener() {} }));
    const root = draw({ reaction: 'cheer' });
    await later(400);
    expect([shown(root, 'eyes'), shown(root, 'mouth')]).toEqual([['happy'], ['a']]);
  });

  it('winks when asked: one eye shut in a smile, a grin, and Xezo’s blush', async () => {
    const root = draw({ who: 'xezo', reaction: 'wink' });
    await later(400);
    expect([shown(root, 'eyes'), shown(root, 'mouth'), shown(root, 'cheeks')]).toEqual([['wink'], ['grin'], ['blush']]);
  });

  it('meets a miss its own way: Hamo with one brow raised, Xezo with a pout that passes', async () => {
    const hamo = draw({ reaction: 'hmm' });
    const xezo = draw({ who: 'xezo', reaction: 'hmm' });
    await later(700);
    expect(shown(hamo, 'brows')).toEqual(['one']);
    expect([shown(xezo, 'brows'), shown(xezo, 'mouth')]).toEqual([['knit'], ['u']]);
    await later(ACTS.hmm.ms);
    expect([shown(xezo, 'brows'), shown(xezo, 'mouth')]).toEqual([['neutral'], ['rest']]);
  });
});
