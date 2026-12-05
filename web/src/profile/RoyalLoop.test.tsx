import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { ROYAL_LOOP, ROYAL_LOOP_SKU, royalLoopPicture } from '@kurda/shared';
import type { ProfileBackground } from '../lib/types';
import { CosmeticBackground } from './cosmetic-parts';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A browser that plays motion, or one asked for less of it. */
function motion(reduced: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('prefers-reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} }));
}

const ROYAL: ProfileBackground = { sku: ROYAL_LOOP_SKU, assetKey: 'backgrounds/plus-qedife.webp', type: 'image', url: '/cosmetics/backgrounds/plus-qedife.webp' };
const KILIM: ProfileBackground = { sku: 'bg-made-kilima-sor', assetKey: 'backgrounds/made-21-kilima-sor.webp', type: 'image', url: '/cosmetics/backgrounds/made-21-kilima-sor.webp' };

describe('the royal velvet’s living round', () => {
  it('lies over the still, hidden from assistive technology, and plays once every part is in', () => {
    motion(false);
    const { container } = render(<CosmeticBackground background={ROYAL} />);
    expect(container.querySelector('img.pcard-bg-media')).toHaveAttribute('src', ROYAL.url);
    const overlay = container.querySelector('.royal-loop')!;
    expect(overlay).toHaveAttribute('aria-hidden', 'true');
    const parts = [...overlay.querySelectorAll<HTMLImageElement>('img.royal-loop-part')];
    expect(parts.map((p) => p.getAttribute('src'))).toEqual(royalLoopPicture(ROYAL.url)!.layers.map((l) => l.src));
    expect(parts.every((p) => p.getAttribute('alt') === '')).toBe(true);
    expect(overlay).toHaveAttribute('data-playing', 'false');
    for (const part of parts) fireEvent.load(part);
    expect(overlay).toHaveAttribute('data-playing', 'true');
    const first = ROYAL_LOOP.layers[0]!.name;
    expect(overlay.querySelector<HTMLElement>(`[data-layer="${first}"]`)!.style.animation).toContain(`royal-velvet-${first}`);
  });

  it('leaves the still alone when a part cannot be had', () => {
    motion(false);
    const { container } = render(<CosmeticBackground background={ROYAL} />);
    fireEvent.error(container.querySelector('img.royal-loop-part')!);
    expect(container.querySelectorAll('img.royal-loop-part')).toHaveLength(0);
    expect(container.querySelector('img.pcard-bg-media')).toHaveAttribute('src', ROYAL.url);
  });

  it('is not there under Reduce Motion or over any other background', () => {
    motion(true);
    const calm = render(<CosmeticBackground background={ROYAL} />);
    expect(calm.container.querySelector('.royal-loop')).toBeNull();
    expect(calm.container.querySelector('img.pcard-bg-media')).toHaveAttribute('src', ROYAL.url);

    motion(false);
    const kilim = render(<CosmeticBackground background={KILIM} />);
    expect(kilim.container.querySelector('.royal-loop')).toBeNull();
    const video = render(<CosmeticBackground background={{ ...ROYAL, type: 'video' }} />);
    expect(video.container.querySelector('.royal-loop')).toBeNull();
  });
});
