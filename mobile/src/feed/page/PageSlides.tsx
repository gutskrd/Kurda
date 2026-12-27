import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { slideDots } from '@kurda/shared';
import { decorative } from '../../a11y/a11y';
import { useDirection } from '../../reports/direction';
import { PageTurner, type PageTurnerHandle } from '../../theme/PageTurner';
import { inked } from '../../theme/inked';
import { radii, spacing } from '../../theme/tokens';
import { useSteady } from '../../theme/useSteady';
import type { SheetLook } from '../../theme/turningTypes';

/**
 * What a post has several of, each filling the page: its pictures, or the pages of its text. They are turned sideways
 * like the pages of a book (theme/PageTurner.tsx), with a dot for each.
 */
export function PageSlides<Item>({
  items,
  keyOf,
  slide,
  width,
  height,
  dots,
  ink,
  look,
  front,
  ready,
  changed,
  land = null,
  onShown,
  testID,
}: {
  items: readonly Item[];
  keyOf: (item: Item, index: number) => string;
  slide: (item: Item, index: number) => React.JSX.Element;
  width: number;
  height: number;
  /** Where the dots stand, from the top, or null for none, and what they are drawn in. */
  dots: number | null;
  ink: string;
  /** How the paper looks as it turns. */
  look: SheetLook;
  /** The post is the one on screen. */
  front: boolean;
  /** Whether one of them is all there, and what changes when what is on them does. */
  ready?: (index: number) => boolean;
  changed?: unknown;
  /** One to go to at once, each time another is given. */
  land?: { at: number } | null;
  /** Told which of them is shown. */
  onShown?: (index: number) => void;
  testID: string;
}): React.JSX.Element {
  const dir = useDirection();
  const mirror = dir.row === 'row-reverse';
  const [index, setIndex] = useState(0);
  const pages = useRef<PageTurnerHandle>(null);
  const goTo = useSteady((at: number) => {
    setIndex(at);
    pages.current?.toPage(at, false);
    onShown?.(at);
  });
  useEffect(() => {
    if (land) goTo(land.at);
  }, [land, goTo]);
  return (
    <View style={{ width, height }}>
      <PageTurner
        ref={pages}
        items={items}
        keyOf={keyOf}
        page={slide}
        width={width}
        height={height}
        look={look}
        live={front}
        ready={ready}
        changed={changed}
        index={index}
        onPage={(now) => {
          setIndex(now);
          onShown?.(now);
        }}
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        windowSize={3}
        testID={testID}
      />
      {dots === null ? null : (
        <View style={[styles.dots, { top: dots, flexDirection: mirror ? 'row-reverse' : 'row' }]} pointerEvents="none" {...decorative()} testID={`${testID}-dots`}>
          {slideDots(items.length, index).map((d) => (
            <View key={d.index} style={[styles.dot, { backgroundColor: d.on ? ink : inked(ink, REST) }, d.size === 'near' ? styles.closer : d.size === 'far' ? styles.further : null]} />
          ))}
        </View>
      )}
    </View>
  );
}

/** How far over the room of what is shown the dots stand, where nothing is above it. */
export const DOTS_OVER = 14;
/** Under a header: how far below it the dots stand, and the room they take before what they count begins. */
export const DOTS_UNDER = 6;
export const DOTS_ROOM = 22;
/** The strength of a dot whose page is not shown. */
const REST = 0.45;

const styles = StyleSheet.create({
  dots: { position: 'absolute', left: 0, right: 0, justifyContent: 'center', alignItems: 'center', gap: spacing.xs + 2 },
  dot: { width: 7, height: 7, borderRadius: radii.pill },
  closer: { transform: [{ scale: 0.75 }] },
  further: { transform: [{ scale: 0.5 }] },
});
