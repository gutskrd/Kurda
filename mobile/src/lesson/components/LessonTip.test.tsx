// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../../play/testing/navigation'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { useCallback, useRef } from 'react';
import { View } from 'react-native';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { laidOut } from '../../testing/layout';
import { toldTips } from '../tips';
import type { Exercise } from '../types';
import { LessonTip, useLessonTip } from './LessonTip';
import { TipSpot, TipSpots } from './TipSpot';

const hear: Exercise = { id: 'h', type: 'listening', bank: ['roj', 'baş'] };
const again: Exercise = { id: 'h2', type: 'listening', bank: ['roj', 'baş'] };

/** Where each part lies on a page 390 by 800, whose middle scrolls between 100 and 700. */
const boxes: Record<string, [x: number, y: number, w: number, h: number]> = { page: [0, 0, 390, 800], window: [0, 100, 390, 600], line: [120, 200, 240, 70], bank: [20, 400, 350, 120] };
const slide = vi.fn();
const pressed = vi.fn();

beforeEach(() => {
  patchReactNativeWeb({ reduceMotion: true });
  localStorage.clear();
  vi.useFakeTimers();
  slide.mockClear();
  pressed.mockClear();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const [x, y, width, height] = boxes[this.querySelector('[data-part]')?.getAttribute('data-part') ?? this.getAttribute('data-testid') ?? ''] ?? [0, 0, 0, 0];
    return { x, y, left: x, top: y, width, height, right: x + width, bottom: y + height } as DOMRect;
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function Part({ name }: { name: 'line' | 'bank' }): React.JSX.Element {
  return (
    <TipSpot name={name}>
      <div data-part={name} />
    </TipSpot>
  );
}

function Lesson({ exercise, bare = false }: { exercise: Exercise | null; bare?: boolean }): React.JSX.Element {
  const page = useRef<View>(null);
  const window = useRef<View>(null);
  const tip = useLessonTip(exercise, { page, window, slide: useCallback((by: number) => slide(by), []) });
  return (
    <>
      <TipSpots.Provider value={tip.spots}>
        <View ref={window} testID="window" />
        {bare ? null : <Part name="line" />}
        <Part name="bank" />
      </TipSpots.Provider>
      <View ref={page} testID="page" onStartShouldSetResponderCapture={tip.passed} />
      <button onClick={() => (tip.passed(), pressed())}>the lit part</button>
      {tip.given ? <LessonTip given={tip.given} touched={tip.touched} onClose={tip.close} /> : null}
    </>
  );
}

/** Lets the question slide in, and the tip measure what it is about. */
async function settle(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(400)));
  const tip = screen.queryByTestId('lesson-tip');
  if (tip) laidOut(tip, { width: 390, height: 800 });
}

describe('the tip over a question', () => {
  it('comes over the first question of a kind, and not over the next', async () => {
    const { rerender } = renderWithProviders(<Lesson exercise={hear} />);
    await settle();
    expect(screen.getByText('Tap here to hear it again.')).toBeTruthy();
    fireEvent.click(screen.getByText('Got it'));
    await settle();
    expect(screen.queryByTestId('lesson-tip')).toBeNull();
    expect(await toldTips()).toEqual(new Set(['hear']));
    rerender(<Lesson exercise={again} />);
    await settle();
    // The recording has been explained; building the answer has not.
    expect(screen.getByText('Tap the words in the right order.')).toBeTruthy();
  });

  it('closes as the lit part is touched, which gets the touch', async () => {
    renderWithProviders(<Lesson exercise={hear} />);
    await settle();
    fireEvent.click(screen.getByText('the lit part'));
    expect(pressed).toHaveBeenCalledOnce();
    await settle();
    expect(screen.queryByTestId('lesson-tip')).toBeNull();
  });

  it('closes with a tap on the dimmed page, but not with one made as it came', async () => {
    const tap = (): void => {
      const dim = screen.getAllByTestId('lesson-tip-dim')[0]!;
      fireEvent.mouseDown(dim);
      fireEvent.mouseUp(dim);
    };
    renderWithProviders(<Lesson exercise={hear} />);
    // Just come: the tap was meant for the question.
    while (!screen.queryByTestId('lesson-tip')) await act(async () => void (await vi.advanceTimersByTimeAsync(50)));
    laidOut(screen.getByTestId('lesson-tip'), { width: 390, height: 800 });
    tap();
    await settle();
    expect(screen.getByTestId('lesson-tip')).toBeTruthy();
    tap();
    await settle();
    expect(screen.queryByTestId('lesson-tip')).toBeNull();
    expect(pressed).not.toHaveBeenCalled();
  });

  it('is about the next part when the first is not on the page', async () => {
    renderWithProviders(<Lesson exercise={hear} bare />);
    await settle();
    expect(screen.getByText('Tap the words in the right order.')).toBeTruthy();
  });

  it('slides a part that runs under the foot into view first', async () => {
    boxes.bank = [20, 640, 350, 120];
    renderWithProviders(<Lesson exercise={hear} bare />);
    await settle();
    expect(slide).toHaveBeenCalledExactlyOnceWith(60);
    boxes.bank = [20, 400, 350, 120];
  });

  it('stays away while nothing is asked', async () => {
    renderWithProviders(<Lesson exercise={null} />);
    await settle();
    expect(screen.queryByTestId('lesson-tip')).toBeNull();
  });
});
