import { useCallback, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

export interface ScreenSize {
  width: number;
  height: number;
}

/** The size of a screen of whole pages. One that lies hidden under another can be laid out at nothing, and keeps the size it had. */
export function useScreenSize(): [ScreenSize | null, (e: LayoutChangeEvent) => void] {
  const [size, setSize] = useState<ScreenSize | null>(null);
  const measure = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) setSize((was) => (was && was.width === width && was.height === height ? was : { width, height }));
  }, []);
  return [size, measure];
}
