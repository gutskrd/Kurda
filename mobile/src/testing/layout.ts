import { act } from '@testing-library/react';
import type { LayoutChangeEvent } from 'react-native';

/** Tells the element, or the nearest one round it that asked, how large the phone laid it out: nothing is laid out in a test. */
export function laidOut(element: Element, layout: { width: number; height?: number; x?: number; y?: number }): void {
  type Asked = Element & { __reactLayoutHandler?: (e: LayoutChangeEvent) => void };
  let at: Asked | null = element;
  while (at && !at.__reactLayoutHandler) at = at.parentElement;
  if (!at) throw new Error('nothing here asks for its layout');
  act(() => at.__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, height: 0, ...layout } } } as LayoutChangeEvent));
}
