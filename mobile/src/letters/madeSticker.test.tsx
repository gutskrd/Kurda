// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-image', () => ({ Image: ({ source, onError }: { source: string; onError?: () => void }) => createElement('img', { src: source, onError }) }));
import { cleanup, fireEvent } from '@testing-library/react';
import { ownSticker } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { StickerArt, StickerLayer } from './StickerArt';

/** A sticker somebody made, once its maker deleted it or it was taken down. */

afterEach(cleanup);
const made = ownSticker('6f0a2f8e-3f1c-4a55-9d0c-0a4f8f3f2b11');

describe('a sticker somebody made that is gone', () => {
  it('leaves a mark of a sticker where it was all that was said', () => {
    const { container } = renderWithProviders(<StickerArt kind={made} size={100} mark />);
    fireEvent.error(container.querySelector('img')!);
    expect([container.querySelector('img'), container.querySelectorAll('svg').length]).toEqual([null, 1]);
  });

  it('leaves nothing on a page, where the other stickers stay', () => {
    const at = { x: 500, y: 500, size: 200, turn: 0 };
    const { container } = renderWithProviders(<StickerLayer stickers={[{ ...at, kind: made }, { ...at, kind: 'tea' }]} frame={{ scale: 0.4, left: 0, top: 0 }} testID="layer" />);
    const [gone] = container.querySelectorAll('img');
    expect(gone!.getAttribute('src')).toMatch(/\/stickers\/6f0a2f8e-3f1c-4a55-9d0c-0a4f8f3f2b11$/);
    fireEvent.error(gone!);
    expect([container.querySelectorAll('img').length, container.querySelectorAll('svg').length]).toEqual([1, 0]);
  });
});
