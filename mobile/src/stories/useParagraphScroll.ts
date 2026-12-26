/**
 * Where the text and each paragraph sit in the reading scroll: the reader's place from a scroll, scrolling to a
 * paragraph (at once, or once it has been laid out), and the sentence being read kept in view.
 */
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import type { ScrollView } from '../theme/Scroll';
import type { ProgressInput } from './api';
import { readingPosition } from './reading';

export interface ParagraphScroll {
  scroll: RefObject<ScrollView | null>;
  /** Drops every position, for another telling. */
  forget: () => void;
  scrollToParagraph: (p: number) => void;
  onTextLayout: (y: number) => void;
  onParagraphLayout: (p: number, y: number) => void;
  /** The reader's place after a scroll of a text with `paragraphs` paragraphs. */
  positionOf: (e: NativeSyntheticEvent<NativeScrollEvent>, paragraphs: number) => ProgressInput;
}

/** `followed`: the paragraph narration is reading on the reading page, if any; under Reduce Motion it jumps into view. */
export function useParagraphScroll(reduceMotion: boolean, followed: number | undefined): ParagraphScroll {
  const scroll = useRef<ScrollView>(null);
  const textTop = useRef(0);
  const paragraphTops = useRef(new Map<number, number>());
  const scrollTarget = useRef<number | null>(null);
  useEffect(() => {
    if (followed === undefined) return;
    const y = paragraphTops.current.get(followed);
    if (y === undefined) return;
    scroll.current?.scrollTo({ y: Math.max(0, textTop.current + y - 96), animated: !reduceMotion });
  }, [followed, reduceMotion]);

  const forget = useCallback(() => {
    paragraphTops.current = new Map();
    textTop.current = 0;
    scrollTarget.current = null;
  }, []);
  const scrollToParagraph = (p: number): void => {
    const y = paragraphTops.current.get(p);
    if (y === undefined || textTop.current === 0) {
      scrollTarget.current = p;
      return;
    }
    scrollTarget.current = null;
    scroll.current?.scrollTo({ y: Math.max(0, textTop.current + y - 72), animated: !reduceMotion });
  };
  // Paragraphs can report their place before the text does, so a jump still waiting is tried again here.
  const onTextLayout = (y: number): void => {
    textTop.current = y;
    if (scrollTarget.current !== null) scrollToParagraph(scrollTarget.current);
  };
  const onParagraphLayout = (p: number, y: number): void => {
    paragraphTops.current.set(p, y);
    if (scrollTarget.current === p) scrollToParagraph(p);
  };
  const positionOf = (e: NativeSyntheticEvent<NativeScrollEvent>, paragraphs: number): ProgressInput => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    return readingPosition(contentOffset.y, layoutMeasurement.height, contentSize.height, textTop.current, paragraphTops.current, paragraphs);
  };
  return { scroll, forget, scrollToParagraph, onTextLayout, onParagraphLayout, positionOf };
}
