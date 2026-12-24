// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { LensTouch } from './LensTouch';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

function show() {
  const did = { onNear: vi.fn(), onPoint: vi.fn(), onTwice: vi.fn() };
  render(<LensTouch near={1} {...did} testID="touch" />);
  return { ...did, on: screen.getByTestId('touch') };
}
const at = (x: number, y: number) => ({ clientX: x, clientY: y, pageX: x, pageY: y, buttons: 1 });
const tap = (on: HTMLElement, x: number, y: number): void => {
  fireEvent.mouseDown(on, at(x, y));
  fireEvent.mouseUp(on, { ...at(x, y), buttons: 0 });
};

describe('a finger on the live picture', () => {
  it('makes it sharp where it is tapped', () => {
    const { on, onPoint, onTwice } = show();
    tap(on, 120, 200);
    expect(onPoint).toHaveBeenCalledWith(120, 200);
    expect(onTwice).not.toHaveBeenCalled();
  });

  it('turns the camera with two quick taps in one place, not in two', () => {
    const { on, onPoint, onTwice } = show();
    tap(on, 120, 200);
    tap(on, 124, 204);
    expect(onTwice).toHaveBeenCalledTimes(1);
    expect(onPoint).toHaveBeenCalledTimes(1);
    tap(on, 40, 60);
    tap(on, 300, 500);
    expect(onTwice).toHaveBeenCalledTimes(1);
  });

  it('leaves a finger that slides alone', async () => {
    const { on, onPoint } = show();
    fireEvent.mouseDown(on, at(120, 200));
    await new Promise((resolve) => setTimeout(resolve, 3));
    fireEvent.mouseMove(on, at(180, 260));
    fireEvent.mouseUp(on, { ...at(180, 260), buttons: 0 });
    expect(onPoint).not.toHaveBeenCalled();
  });

  it('goes as much nearer as two fingers part', async () => {
    const { on, onNear, onPoint } = show();
    const fingers = (apart: number) => [0, 1].map((n) => ({ identifier: n, target: on, clientX: 200 + (n ? apart : -apart) / 2, clientY: 300, pageX: 200 + (n ? apart : -apart) / 2, pageY: 300 }));
    const both = (apart: number) => ({ touches: fingers(apart), targetTouches: fingers(apart), changedTouches: fingers(apart) });
    fireEvent.touchStart(on, both(100));
    for (const apart of [100, 150, 200]) {
      await new Promise((resolve) => setTimeout(resolve, 3));
      fireEvent.touchMove(on, both(apart));
    }
    fireEvent.touchEnd(on, { touches: [], targetTouches: [], changedTouches: fingers(200) });
    expect(onNear).toHaveBeenLastCalledWith(2);
    expect(onPoint).not.toHaveBeenCalled();
  });
});
