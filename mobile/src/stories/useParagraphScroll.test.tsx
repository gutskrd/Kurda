// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { ScrollView } from 'react-native';
import { useParagraphScroll } from './useParagraphScroll';

function withScroll(): { hook: ReturnType<typeof useParagraphScroll>; scrollTo: ReturnType<typeof vi.fn> } {
  const { result } = renderHook(() => useParagraphScroll(true, undefined));
  const scrollTo = vi.fn();
  (result.current.scroll as { current: unknown }).current = { scrollTo } as unknown as ScrollView;
  return { hook: result.current, scrollTo };
}

describe('useParagraphScroll', () => {
  it('jumps to the reader’s place once the text is placed after its paragraphs', () => {
    const { hook, scrollTo } = withScroll();
    hook.scrollToParagraph(2);
    hook.onParagraphLayout(2, 400);
    expect(scrollTo).not.toHaveBeenCalled();
    hook.onTextLayout(300);
    expect(scrollTo).toHaveBeenCalledWith({ y: 628, animated: false });
  });

  it('jumps once the paragraph is laid out when the text is already placed', () => {
    const { hook, scrollTo } = withScroll();
    hook.onTextLayout(300);
    hook.scrollToParagraph(1);
    expect(scrollTo).not.toHaveBeenCalled();
    hook.onParagraphLayout(1, 100);
    expect(scrollTo).toHaveBeenCalledWith({ y: 328, animated: false });
    hook.onTextLayout(310);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});
