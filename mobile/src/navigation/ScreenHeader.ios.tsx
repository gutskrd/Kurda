import { useContext, useEffect, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { HeaderHeightContext } from '@react-navigation/elements';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthContext';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useDirection } from '../reports/direction';
import { PressAtOnce } from '../theme/Pressable';
import { ARABIC, ArabicScript } from '../theme/Text';
import { ThemeOf, useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { BackButton } from './BackButton';
import { DrawnHeader, TitleWay, type ScreenHeaderProps } from './DrawnHeader';
import { isPlainBack } from './pageBack';
import { InSystemBar, PageBarContext, type PageBar } from './pageBar';
import { GlobalActions } from './TopBar';

/**
 * A page's header on an iPhone. A pushed page fills the phone's own bar, so its back button, the way it slides and
 * fades with the page under the finger, and its glass are the system's; what is returned here is only the room it
 * takes, over the page's own background. Where there is no such bar (pageBar.tsx) the header draws itself.
 */
export function ScreenHeader(props: ScreenHeaderProps): React.JSX.Element {
  const bar = useContext(PageBarContext);
  return bar ? <SystemHeader bar={bar} {...props} /> : <DrawnHeader {...props} />;
}

/** The bar's height under the status bar, until the phone has said its own. */
const BAR = 44;

/** What each side of a title keeps clear for a way back or one action, when it has a face and is cut to fit. */
const SIDE = MIN_TOUCH_TARGET + spacing.lg;

/** The height the phone last gave its bar, so the next page opens with its content already in place. */
let lastHeight: number | null = null;

/** Holds one of the bar's parts, so a page that redraws redraws the part alone and not the whole stack. */
interface Slot {
  get(): ReactNode;
  set(node: ReactNode): void;
  subscribe(listener: () => void): () => void;
}

function createSlot(): Slot {
  let held: ReactNode = null;
  const listeners = new Set<() => void>();
  return {
    get: () => held,
    set: (node) => {
      if (node === held) return;
      held = node;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function BarPart({ slot }: { slot: Slot }): React.JSX.Element {
  const node = useSyncExternalStore(slot.subscribe, slot.get);
  return (
    <PressAtOnce>
      <InSystemBar.Provider value>
        <View style={styles.part}>{node}</View>
      </InSystemBar.Provider>
    </PressAtOnce>
  );
}

function SystemHeader({
  bar,
  title,
  onBack,
  leading = 'back',
  backLabel,
  right,
  browse = false,
  hairline = false,
  titleAvatar,
  onTitlePress,
  titleHint,
}: ScreenHeaderProps & { bar: PageBar }): React.JSX.Element {
  const theme = useTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const dir = useDirection();
  const arabicScript = useContext(ArabicScript);
  // A child's profile has no search (family/ChildRoot), and an empty part would still be given its glass.
  const { isChild } = useAuth();
  const trailing = right ?? (browse && onBack && leading === 'back' && !isChild ? <GlobalActions /> : null);

  // The phone's own way back wherever it does the same as ours; one that asks first, or closes, is a button beside it.
  const turned = useTurned(dir.rtl);
  const ownBack = !!onBack && (turned || leading === 'close' || !isPlainBack(onBack));
  const titleIsWay = !!title && !!(titleAvatar || onTitlePress);

  const [parts] = useState(() => ({ left: createSlot(), title: createSlot(), right: createSlot() }));
  useLayoutEffect(() => {
    const inBar = (part: ReactNode): ReactNode => <ThemeOf theme={theme}>{part}</ThemeOf>;
    parts.left.set(ownBack && onBack ? inBar(<BackButton onPress={onBack} kind={leading} label={backLabel} />) : null);
    parts.right.set(inBar(<View style={[styles.actions, { flexDirection: dir.row }]}>{trailing}</View>));
    parts.title.set(
      titleIsWay
        ? inBar(
            <View style={{ maxWidth: window.width - 2 * SIDE - spacing.lg }}>
              <TitleWay title={title} avatar={titleAvatar} onPress={onTitlePress} hint={titleHint} />
            </View>,
          )
        : null,
    );
  });

  const hasTrailing = !!trailing;
  const noBack = !onBack;
  const size = arabicScript ? Math.round(typography.sizes.text * ARABIC.size) : typography.sizes.text;
  useLayoutEffect(() => {
    bar.set(parts, {
      headerShown: true,
      // The page's own background runs up behind it, as it does behind the drawn one.
      headerTransparent: true,
      headerShadowVisible: false,
      headerTintColor: colors.textPrimary,
      headerBackButtonDisplayMode: 'minimal',
      headerBackVisible: noBack ? false : undefined,
      // Its name too in the list a long press on the back button shows.
      title: title ?? '',
      headerTitle: titleIsWay ? () => <BarPart slot={parts.title} /> : (title ?? ''),
      headerTitleStyle: { color: colors.textPrimary, fontSize: size, fontWeight: typography.weights.semibold },
      headerLeft: ownBack ? () => <BarPart slot={parts.left} /> : undefined,
      headerRight: hasTrailing ? () => <BarPart slot={parts.right} /> : undefined,
    });
  }, [bar, title, titleIsWay, ownBack, noBack, hasTrailing, size, colors.textPrimary, parts]);
  useLayoutEffect(() => () => bar.clear(parts), [bar, parts]);

  return (
    <View
      style={[
        { height: useBarHeight(insets.top) },
        hairline && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
      ]}
    />
  );
}

/**
 * Whether the page in front has turned to the other reading direction since it opened. The phone moves its back button to
 * the other side then but keeps the arrow it drew, so until the page is left its place is taken by ours. A page behind has
 * its own arrow drawn afresh as it comes back.
 */
function useTurned(rtl: boolean): boolean {
  const [drawn, setDrawn] = useState(rtl);
  const inFront = useIsFocused();
  if (!inFront && drawn !== rtl) setDrawn(rtl);
  return drawn !== rtl;
}

/**
 * How far the bar reaches down the page. The stack first gives its own guess and then what the phone measured; a page
 * that opens later starts from that measure, so its content does not move as it slides in.
 */
function useBarHeight(top: number): number {
  const given = useContext(HeaderHeightContext) || 0;
  const [guess, setGuess] = useState(0);
  if (given && !guess) setGuess(given);
  const measured = guess && given && given !== guess ? given : null;
  useEffect(() => {
    if (measured) lastHeight = measured;
  }, [measured]);
  return measured ?? lastHeight ?? (given || top + BAR);
}

const styles = StyleSheet.create({
  part: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  actions: { alignItems: 'center' },
});
