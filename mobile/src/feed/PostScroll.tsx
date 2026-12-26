import { createContext, use, useCallback, useRef, type RefObject } from 'react';
import { StyleSheet, View, type ScrollViewProps } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { Pressable } from '../theme/Pressable';
import { ScrollView } from '../theme/Scroll';
import { spacing } from '../theme/tokens';
import { shutFaces, useFacesOut } from './usePostEngagement';

/** Brings a row that has just come out above whatever stands at the page's foot; null where no page does so. */
const Sight = createContext<((row: View) => void) | null>(null);
export const useBroughtInSight = (): ((row: View) => void) | null => use(Sight);

/**
 * What scrolls on a post's own page. With the row of faces out, a tap anywhere beside it puts it away, and so does a
 * drag. Whatever holds the row stands above the rest of the page while it is out (`overTheRest`).
 */
export function PostScroll({ scroll, style, contentContainerStyle, onScroll, children, ...rest }: ScrollViewProps & { scroll?: RefObject<ScrollView | null> }): React.JSX.Element {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const out = useFacesOut();
  const own = useRef<ScrollView>(null);
  const list = scroll ?? own;
  const frame = useRef<View>(null);
  const at = useRef(0);
  const bring = useCallback(
    (row: View) =>
      row.measureInWindow((_x, y, _w, height) =>
        frame.current?.measureInWindow((_left, top, _width, room) => {
          const under = y + height + spacing.md - (top + room);
          if (under > 0) list.current?.scrollTo({ y: at.current + under, animated: !reduced });
        }),
      ),
    [list, reduced],
  );
  return (
    <Sight value={bring}>
      <View ref={frame} collapsable={false} style={[styles.fill, style]}>
        <ScrollView
          {...rest}
          ref={list}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          scrollEventThrottle={16}
          onScroll={(e) => {
            at.current = e.nativeEvent.contentOffset.y;
            onScroll?.(e);
          }}
          onScrollBeginDrag={shutFaces}
          contentContainerStyle={[contentContainerStyle, styles.whole]}
        >
          {children}
          {out ? (
            <Pressable onPress={shutFaces} haptic={false} reach="none" accessibilityRole="button" accessibilityLabel={t('common.close')} style={[StyleSheet.absoluteFill, styles.catcher]} testID="faces-shut" />
          ) : null}
        </ScrollView>
      </View>
    </Sight>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  whole: { flexGrow: 1 },
  catcher: { zIndex: 1 },
});

/** The style of what holds the row. */
export const overTheRest = { zIndex: 2 } as const;
