// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
import { cleanup, screen } from '@testing-library/react';
import type { GardenAsking } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { BuildCard } from './AskCard';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

const asking = (over: Partial<GardenAsking>): GardenAsking => ({ waiting: [], stones: 24, making: {}, goods: {}, ...over });
const of = (el: HTMLElement) => ({ left: parseFloat(el.style.left || '0'), top: parseFloat(el.style.top || '0'), width: parseFloat(el.style.width), height: parseFloat(el.style.height) });

describe('the picture of the oven', () => {
  it('has room for its fire and its bread, which a sheet would cut off outside it', () => {
    for (const over of [{ making: { oven: 'bread' as const } }, { goods: { bread: 1 } }]) {
      renderWithProviders(<BuildCard build="oven" asking={asking(over)} number={String} alone />);
      const room = screen.getByTestId('garden-build-picture');
      const parts = [...room.children] as HTMLElement[];
      expect(parts.length).toBeGreaterThan(1);
      for (const part of parts.map(of)) {
        expect(part.left).toBeGreaterThanOrEqual(0);
        expect(part.top).toBeGreaterThanOrEqual(0);
        expect(part.left + part.width).toBeLessThanOrEqual(of(room).width + 0.01);
        expect(part.top + part.height).toBeLessThanOrEqual(of(room).height + 0.01);
      }
      cleanup();
    }
  });
});
