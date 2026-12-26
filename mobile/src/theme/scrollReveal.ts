import { useCallback, useRef, type RefObject } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import type { ScrollView } from './Scroll';
import { spacing } from './tokens';

/**
 * Keeps a part that grows under the screen's edge in sight on a long scroll page: a quiz verdict and its Next button
 * appear below the answers, and the page scrolls just far enough to show them instead of leaving the round looking stuck.
 */
export function useScrollReveal(
  scroller: RefObject<ScrollView | null>,
  /** Room the page keeps clear at its foot (the bottom inset its content is padded by). */
  foot: number,
  reduceMotion: boolean,
): {
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onLayout: (e: LayoutChangeEvent) => void;
  /** Bring content down to `end` (its bottom edge in the page's content) into view; does nothing when it already shows. */
  reveal: (end: number) => void;
} {
  const offset = useRef(0);
  const height = useRef(0);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
  }, []);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    height.current = e.nativeEvent.layout.height;
  }, []);
  const reveal = useCallback(
    (end: number) => {
      if (height.current <= 0) return;
      const target = end + spacing.md - (height.current - foot);
      if (target <= offset.current) return;
      offset.current = target;
      scroller.current?.scrollTo({ y: target, animated: !reduceMotion });
    },
    [scroller, foot, reduceMotion],
  );
  return { onScroll, onLayout, reveal };
}
