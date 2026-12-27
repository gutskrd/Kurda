// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { onSound } from '../feedback/sounds';
import type { HapticEvent } from '../feedback/hapticPacing';
import { PaperPlane, type PlaneStage } from './PaperPlane';

const FROM = { x: 16, y: 180, width: 358, height: 420 };
const COLORS = { sheet: '#fbf3e3', ink: '#1f2a44', edge: '#e2d3b4' };

/** The plane laid out as a phone would: react-native-web reports layout only through a ResizeObserver, which the test page lacks. */
function layOut(): void {
  const holder = screen.getByTestId('paper-plane') as unknown as { __reactLayoutHandler?: (e: unknown) => void };
  act(() => holder.__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } }));
}

function plane(stage: PlaneStage, onDone: (stage: PlaneStage) => void) {
  return <PaperPlane from={FROM} colors={COLORS} stage={stage} onDone={onDone} />;
}

afterEach(() => cleanup());

describe('a post leaving as a paper plane', () => {
  it('folds with a crease felt at each fold, then flies off once the post is in, felt as a success', async () => {
    const felt: HapticEvent[] = [];
    resetHaptics();
    const heard: string[] = [];
    const stop = onHaptic((e) => felt.push(e));
    const quiet = onSound((file) => heard.push(file));
    try {
      const onDone = vi.fn();
      const view = render(plane('fold', onDone));
      layOut();
      // The post is in before the plane is made: it still finishes folding before it flies.
      view.rerender(plane('fly', onDone));
      await waitFor(() => expect(onDone).toHaveBeenCalledWith('fly'), { timeout: 4000 });
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(felt).toEqual(['select', 'select', 'tap', 'correct']);
      expect(heard).toEqual(['post-away']);
    } finally {
      stop();
      quiet();
    }
  });

  it('unfolds back onto the desk when the post does not go, with no success felt', async () => {
    const felt: HapticEvent[] = [];
    resetHaptics();
    const stop = onHaptic((e) => felt.push(e));
    try {
      const onDone = vi.fn();
      const view = render(plane('fold', onDone));
      layOut();
      await new Promise((resolve) => setTimeout(resolve, 600));
      view.rerender(plane('back', onDone));
      await waitFor(() => expect(onDone).toHaveBeenCalledWith('back'), { timeout: 4000 });
      expect(onDone).not.toHaveBeenCalledWith('fly');
      expect(felt).not.toContain('correct');
    } finally {
      stop();
    }
  });

  it('is hidden from screen readers', () => {
    render(plane('fold', () => undefined));
    const holder = screen.getByTestId('paper-plane');
    expect(holder.getAttribute('aria-hidden')).toBe('true');
  });
});
