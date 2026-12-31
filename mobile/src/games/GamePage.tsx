import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useBarRoom } from '../navigation/tabBarLayout';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { ScrollView } from '../theme/Scroll';
import { AppPalette, useTheme } from '../theme/ThemeProvider';
import { layout, spacing } from '../theme/tokens';

/**
 * A game while it is played, under its header: what it is about fills the page and is scrolled when it is long, and what
 * the player does about it (`foot`: tiles, a word to type, the button) stays at the foot, where the thumb is, above the
 * keyboard when there is one.
 */
export function GamePage({ children, foot, tint, contentStyle, centred = false, toEnd = false, turn, onRoom }: {
  children: ReactNode;
  foot?: ReactNode;
  /** The foot's own colour, for one that brings a verdict. */
  tint?: string;
  contentStyle?: StyleProp<ViewStyle>;
  /** Few things on a tall screen stand in its middle instead of hanging from the top. */
  centred?: boolean;
  /** Keeps the page's end in sight as the foot grows over it: the answer just given, with what is said about it below. */
  toEnd?: boolean;
  /** Which question it is: another one starts at the page's top. */
  turn?: number | string;
  /** How high the page stands over the foot, for a board that has to fit it. */
  onRoom?: (height: number) => void;
}): React.JSX.Element {
  const { bottom, behind } = useBarRoom(spacing.md);
  const reduce = useReducedMotion();
  const page = useRef<ScrollView>(null);
  const follow = (): void => {
    if (toEnd) page.current?.scrollToEnd({ animated: !reduce });
  };
  useEffect(() => {
    if (turn !== undefined) page.current?.scrollTo({ y: 0, animated: false });
  }, [turn]);
  return (
    <KeyboardFollow behind={foot ? behind : 0}>
      <ScrollView
        ref={page}
        style={styles.fill}
        contentContainerStyle={[styles.content, centred && styles.centred, { paddingBottom: foot ? spacing.lg : bottom }, contentStyle]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onLayout={(e) => {
          onRoom?.(e.nativeEvent.layout.height);
          follow();
        }}
        onContentSizeChange={follow}
      >
        {children}
      </ScrollView>
      {foot ? (
        <Hand tint={tint} bottom={bottom}>
          {foot}
        </Hand>
      ) : null}
    </KeyboardFollow>
  );
}

/** What the player holds, at the foot: the app's own surface, whatever ground the game is played on. */
export function Hand(props: { tint?: string; bottom: number; children: ReactNode }): React.JSX.Element {
  return (
    <AppPalette>
      <HandSurface {...props} />
    </AppPalette>
  );
}

function HandSurface({ tint, bottom, children }: { tint?: string; bottom: number; children: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.foot, { backgroundColor: colors.surface }]}>
      <View style={[styles.hand, { backgroundColor: tint, paddingBottom: bottom }]}>{children}</View>
    </View>
  );
}

/** What a page with a foot keeps over and under what it shows. */
export const PAGE_EDGES = spacing.sm + spacing.lg;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.md },
  centred: { justifyContent: 'center' },
  foot: { overflow: 'hidden' },
  hand: { paddingHorizontal: layout.gutter, paddingTop: spacing.ms, gap: spacing.ms },
});
