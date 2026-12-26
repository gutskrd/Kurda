import { useRef, useState } from 'react';
import { StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { slideDots } from '@kurda/shared';
import { decorative } from '../../a11y/a11y';
import { haptic } from '../../feedback/haptics';
import { useDirection } from '../../reports/direction';
import { FlatList } from '../../theme/Scroll';
import { inked } from '../../theme/inked';
import { radii, spacing } from '../../theme/tokens';

/**
 * What a post has several of, each filling the page: its pictures, or the pages of its text. They are swiped sideways,
 * with a dot for each; in a right-to-left language the first is on the right.
 */
export function PageSlides<Item>({
  items,
  keyOf,
  slide,
  width,
  height,
  dots,
  ink,
  onShown,
  testID,
}: {
  items: readonly Item[];
  keyOf: (item: Item, index: number) => string;
  slide: (item: Item, index: number) => React.JSX.Element;
  width: number;
  height: number;
  /** Where the dots stand, from the top, and what they are drawn in. */
  dots: number;
  ink: string;
  /** Told which of them is shown. */
  onShown?: (index: number) => void;
  testID: string;
}): React.JSX.Element {
  const dir = useDirection();
  const mirror = dir.row === 'row-reverse';
  const [index, setIndex] = useState(0);
  const at = useRef(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    const now = Math.min(items.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)));
    if (now === at.current) return;
    at.current = now;
    haptic('select');
    setIndex(now);
    onShown?.(now);
  };
  return (
    <View style={{ width, height }}>
      <FlatList
        data={items}
        horizontal
        pagingEnabled
        inverted={mirror}
        nestedScrollEnabled
        directionalLockEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={keyOf}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item, index: i }) => slide(item, i)}
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        windowSize={3}
        onScroll={onScroll}
        scrollEventThrottle={32}
        testID={testID}
      />
      <View style={[styles.dots, { top: dots, flexDirection: mirror ? 'row-reverse' : 'row' }]} pointerEvents="none" {...decorative()} testID={`${testID}-dots`}>
        {slideDots(items.length, index).map((d) => (
          <View key={d.index} style={[styles.dot, { backgroundColor: d.on ? ink : inked(ink, REST) }, d.size === 'near' ? styles.closer : d.size === 'far' ? styles.further : null]} />
        ))}
      </View>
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
