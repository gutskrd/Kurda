// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { HEVALO_HEAD, visitorHead, type GardenAsk, type GardenLevel } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { AskBubble, askBox, askerHead, wantPoint } from './AskBubble';

/* The bubble over Hevalo: where it stands on every hill and phone, and how it comes, ticks and goes, with motion on. */

patchReactNativeWeb({ reduceMotion: false });
afterEach(cleanup);

const LEVELS: GardenLevel[] = [1, 2, 3];
const ask = (over: Partial<GardenAsk> = {}): GardenAsk => ({ n: 1, wants: ['tulips'], given: [], ...over });

describe('the bubble over Hevalo', () => {
  it('stays inside the picture on every hill and width, its tip under it, and each thing handed to its own place in it', () => {
    for (const level of LEVELS)
      for (const width of [320, 393, 700])
        for (const wants of [1, 3]) {
          const box = askBox(level, width, wants);
          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.left + box.width).toBeLessThanOrEqual(width);
          expect(box.tip.y).toBeGreaterThan(box.top + box.height);
          expect(box.tip.x).toBeGreaterThan(box.left);
          expect(box.tip.x).toBeLessThan(box.left + box.width);
          const at = Array.from({ length: wants }, (_, i) => wantPoint(level, width, wants, i));
          for (const p of at) {
            expect(p.x).toBeGreaterThan(box.left);
            expect(p.x).toBeLessThan(box.left + box.width);
            expect(p.y).toBeCloseTo(box.top + box.height / 2);
          }
          expect(new Set(at.map((p) => p.x)).size).toBe(wants);
        }
  });

  it('stands over the animal that asks, wherever on the hill it is', () => {
    const asks = ask({ who: 'hare', wants: ['poppies'] });
    for (const level of LEVELS)
      for (const width of [320, 393]) {
        for (const at of [{ u: 3, v: 4 }, { u: 2, v: 2 }, { u: 4, v: 4 }]) {
          const over = askerHead(asks, [{ kind: 'hare', ...at }]);
          expect(over).toEqual(visitorHead({ kind: 'hare', ...at }));
          const box = askBox(level, width, 1, over);
          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.left + box.width).toBeLessThanOrEqual(width);
        }
      }
    // Hevalo speaks for one that is not on the hill, and for himself.
    expect(askerHead(asks, [])).toEqual(HEVALO_HEAD);
    expect(askerHead(ask(), [{ kind: 'hare', u: 3, v: 4 }])).toEqual(HEVALO_HEAD);
  });

  it('is one button that says what he would like, ticks what he has been given, and goes when he asks for nothing', async () => {
    const onPress = vi.fn();
    const bubble = (a: GardenAsk | null) => <AskBubble ask={a} level={1} width={393} label="Hevalo would like: Tulips" onPress={onPress} />;
    const feast = ask({ wants: ['tulips', 'bread', 'kulice'] });
    const { rerender } = renderWithProviders(bubble(feast));
    fireEvent.click(screen.getByRole('button', { name: 'Hevalo would like: Tulips' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('garden-bubble-given-tulips')).toBeNull();
    rerender(bubble({ ...feast, given: ['tulips'] }));
    expect(screen.getByTestId('garden-bubble-given-tulips')).toBeTruthy();
    // Another ask waits its turn until this one has gone back into him.
    rerender(bubble(ask({ n: 2, wants: ['bread'] })));
    await waitFor(() => expect(screen.queryByTestId('garden-bubble-tulips')).toBeNull());
    expect(screen.getByTestId('garden-bubble-bread')).toBeTruthy();
    rerender(bubble(null));
    await waitFor(() => expect(screen.queryByTestId('garden-bubble')).toBeNull());
  });
});
