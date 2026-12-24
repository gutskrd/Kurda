// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import type { GestureResponderEvent } from 'react-native';
import { describe, expect, it } from 'vitest';
import { useTakesTouch } from './useTakesTouch';

// When a drag takes the touch from the button under the finger. True hands the touch over.

const at = (x: number, y: number, fingers = 1): GestureResponderEvent => ({ nativeEvent: { pageX: x, pageY: y, touches: Array.from({ length: fingers }) } }) as unknown as GestureResponderEvent;
const surface = (along: 'down' | 'any') => {
  const { result } = renderHook(() => useTakesTouch(along));
  return {
    land: (x: number, y: number, fingers?: number) => result.current.onStartShouldSetResponderCapture!(at(x, y, fingers)),
    move: (x: number, y: number) => result.current.onMoveShouldSetResponderCapture!(at(x, y)),
  };
};

describe('a drag over a button', () => {
  it('leaves the button its press until the finger has gone far enough', () => {
    const page = surface('down');
    expect(page.land(100, 100)).toBe(false);
    expect(page.move(103, 108)).toBe(false);
    expect(page.move(103, 114)).toBe(true);
  });

  it('is only the page’s when it goes down, so a turn to the side stays the pages’ own', () => {
    const page = surface('down');
    page.land(100, 100);
    expect(page.move(130, 104)).toBe(false);
    expect(page.move(130, 160)).toBe(false);
    page.land(100, 100);
    expect(page.move(100, 80)).toBe(false);
    expect(page.move(100, 140)).toBe(false);
    page.land(100, 100);
    expect(page.move(100, 140)).toBe(true);
  });

  it('counts any way for a thing that is carried about, from where the first finger landed', () => {
    const picture = surface('any');
    picture.land(50, 50);
    picture.land(200, 200, 2);
    expect(picture.move(45, 47)).toBe(false);
    expect(picture.move(40, 41)).toBe(true);
  });
});
