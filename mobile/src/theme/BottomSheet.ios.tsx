import { useEffect, useEffectEvent, useRef, useState, type Ref } from 'react';
import { StyleSheet, View, useWindowDimensions, type ScrollViewProps } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenStack, ScreenStackItem } from 'react-native-screens';
import { front } from '../../modules/hevalo-front';
import { useKeyboardHeight } from '../navigation/tabBarLayout';
import { ReachReset } from './Pressable';
import { ScrollView } from './Scroll';
import { SheetHeader, type BottomSheetProps } from './SheetHeader';
import type { SheetDetent } from './sheetMotion';
import { leftAtOnce, sheetOnScreen, startLeaving, whenClear } from './sheetLeaving';
import { InSheet, useSheetFoot, useSlot } from './SheetSlot';
import { useTheme } from './ThemeProvider';
import { layout, spacing } from './tokens';

export type { SheetDetent } from './sheetMotion';

const told = (what: string): void => {
  const at = Date.now() % 1000000;
  console.error(`SHEETTRACE ${at} ${what}`);
  void front?.chainAsync().then((chain) => console.error(`SHEETTRACE ${at}+${(Date.now() % 1000000) - at} phone: ${chain}`));
};

/** How far below the status bar the system stands its tallest sheet. */
const TOP_GAP = 12;

/** Room over the header for the system's grabber, which floats over the content. */
const GRABBER_ROOM = spacing.lg;

/**
 * The system drops a sheet asked for while the screen under it is still on its way out, so it is asked for again: after
 * this long, and once the phone has drawn this many frames without a hitch. While it is busy, the first is still on its
 * way, and a second one would take it down. A phone that is never calm is asked in the end all the same.
 */
const RISE_LIMIT_MS = 1000;
const RISE_FRAMES = 45;
const HITCH_MS = 40;
const RISE_PATIENCE_MS = 6000;
const ATTEMPTS = 3;

/** Runs `then` once `ms` have passed and `frames` have come one soon after another, or after `patience`. Returns its cancel. */
function onceCalm({ ms, frames, patience }: { ms: number; frames: number; patience: number }, then: () => void): () => void {
  const since = Date.now();
  let last = since;
  let left = frames;
  const draw = (): void => {
    const now = Date.now();
    if (now - last <= HITCH_MS) left -= 1;
    last = now;
    if (now - since < patience && (left > 0 || now - since < ms)) frame = requestAnimationFrame(draw);
    else then();
  };
  let frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

/** A sheet that never says it is up is taken off after this long, and one that never says it has gone counts as gone. */
const LEAVE_LIMIT_MS = 1200;

/** Content that may outgrow its sheet. The system's sheet reads its scroll view by itself, so this is a plain one. */
export function SheetScrollView({ contentContainerStyle, ...props }: ScrollViewProps & { ref?: Ref<ScrollView> }): React.JSX.Element {
  const foot = useSheetFoot();
  return <ScrollView {...props} contentContainerStyle={[contentContainerStyle, foot > 0 && { paddingBottom: foot }]} />;
}

const FRACTION = { medium: 0.5, large: 1 } as const;
const fractionOf = (detent: SheetDetent): number => (typeof detent === 'number' ? detent : FRACTION[detent]);

/**
 * Where a sheet is: `away`; `here`, on the stack; or `leaving`, told to go. `rise` says how far the system has got with
 * showing it: a sheet taken off the stack halfway up would go without its slide, so one told to go waits to be `up`.
 */
type Stage = 'away' | 'here' | 'leaving';
type Rise = 'none' | 'rising' | 'shown' | 'up';

/**
 * The app's sheet on an iPhone: the system's own, so its rise, its rubber band, the way it follows a finger and hands a
 * drag to the content inside are the phone's. It takes what the drawn sheet takes (BottomSheet.tsx, for Android and the
 * web build), so screens use one or the other without knowing.
 *
 * It is shown by a stack of its own, of no size: an empty page, and the sheet on top while it is wanted. Taking the
 * sheet off slides it away; `onClose` is called once it has gone.
 */
export function BottomSheet(props: BottomSheetProps): React.JSX.Element | null {
  const { onClose, dismissible = true, pulledUp = false } = props;
  const slot = useSlot();
  const visible = props.visible && slot.wanted;
  const { colors } = useTheme();
  const window = useWindowDimensions();
  const pageInsets = useSafeAreaInsets();
  // The phone's own edges: inside a tab the page's reach over the tab bar, which a sheet covers.
  const insets = initialWindowMetrics?.insets ?? pageInsets;
  const keyboard = useKeyboardHeight();

  const [stage, setStage] = useState<Stage>('away');
  const [rise, setRise] = useState<Rise>('none');
  const [attempt, setAttempt] = useState(0);
  const [fallen, setFallen] = useState(false);
  const [detent, setDetent] = useState(0);
  const leftTurn = useRef<(() => void) | null>(null);
  const standing = useRef(false);
  // Kept beside `rise`, since a busy phone can tell of its coming and its going in one breath, before a redraw.
  const seen = useRef(false);

  // What it held while it was wanted, so a caller clearing its choice does not empty the sheet as it slides away.
  const kept = useRef(props);
  if (visible) kept.current = props;
  const { detents, toEdge = false, plain = false, children, contentStyle, testID, ...header } = kept.current;

  const gone = (): void => {
    told(`${testID} gone: stage ${stage} rise ${rise} attempt ${attempt} visible ${visible}`);
    setStage('away');
    setRise('none');
    setFallen(false);
    leftTurn.current?.();
    leftTurn.current = null;
    if (visible) onClose();
  };

  /** Gone from here, though the system may still be busy with it. */
  const goneUnheard = (): void => {
    leftAtOnce();
    gone();
  };

  /**
   * Taken down before it was up, as one is that rose over another on its way out, or though only a tap answers it, as when
   * the finger that pulled the page under it lets go. Nobody closed it, so it is asked for again.
   */
  const takenDown = (): void => {
    told(`${testID} taken down by the system: stage ${stage} rise ${rise} attempt ${attempt} seen ${seen.current} pulledUp ${pulledUp} leaving ${leftTurn.current !== null}`);
    if (stage !== 'here' || leftTurn.current || (seen.current && !pulledUp) || attempt >= ATTEMPTS) return gone();
    setRise('none');
    setFallen(true);
  };

  const leave = (): void => {
    told(`${testID} told to leave: stage ${stage} rise ${rise} visible ${visible}`);
    // Two taps on the ✕ can come before a redraw, and a second leaving would never be told it has gone.
    if (stage !== 'here' || leftTurn.current) return;
    if (rise === 'none') return goneUnheard();
    leftTurn.current = startLeaving();
    setStage('leaving');
  };

  const closedByCaller = useEffectEvent(leave);
  useEffect(() => {
    if (!visible) return closedByCaller();
    return whenClear(() => {
      seen.current = false;
      setStage('here');
      setRise('none');
      setFallen(false);
      setDetent(0);
      setAttempt(1);
      told(`${testID} asked for`);
    });
  }, [visible]);

  // One that never comes counts as closed in the end, so the button that asked for it works again.
  const askAgain = useEffectEvent(() => {
    told(`${testID} never rose: attempt ${attempt}`);
    if (attempt < ATTEMPTS) setFallen(true);
    else goneUnheard();
  });
  useEffect(() => {
    if (stage !== 'here' || rise !== 'none' || fallen) return;
    return onceCalm({ ms: RISE_LIMIT_MS, frames: RISE_FRAMES, patience: RISE_PATIENCE_MS }, () => askAgain());
  }, [stage, rise, attempt, fallen]);

  // The next one waits until nothing is left of the last, which may have been on its way after all.
  const riseAgain = useEffectEvent(() => {
    seen.current = false;
    setRise('none');
    setFallen(false);
    setAttempt(attempt + 1);
    told(`${testID} asked for again: ${attempt + 1}`);
  });
  useEffect(() => {
    if (!fallen) return;
    leftAtOnce();
    return whenClear(() => riseAgain());
  }, [fallen]);

  const off = stage === 'leaving' && rise === 'up';
  const waitedLongEnough = useEffectEvent(() => {
    told(`${testID} waited long enough: off ${off}`);
    if (off) goneUnheard();
    else setRise('up');
  });
  useEffect(() => {
    if (stage !== 'leaving') return;
    const timer = setTimeout(() => waitedLongEnough(), LEAVE_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [stage, off]);

  const closedByPage = useEffectEvent(() => {
    told(`${testID} closed for a page`);
    if (dismissible) leave();
  });
  const away = stage === 'away';
  useEffect(() => {
    standing.current = !away;
    return away ? undefined : sheetOnScreen(() => closedByPage());
  }, [away]);
  useEffect(
    () => () => {
      if (standing.current) leftAtOnce();
      leftTurn.current?.();
    },
    [],
  );
  useEffect(() => {
    if (away && !slot.wanted) slot.gone();
  }, [away, slot]);

  // Over a page that fills the screen, the phone's screen reader has to be told of the sheet, and that it has gone. One
  // taken down with its page is still on its way out here, so it is asked for once more when it must have gone.
  const risen = rise === 'shown' || rise === 'up';
  useEffect(() => {
    if (!risen) return;
    void front?.settleAsync();
    return () => {
      void front?.settleAsync();
      setTimeout(() => void front?.settleAsync(), LEAVE_LIMIT_MS);
    };
  }, [risen]);

  if (away) return null;

  const tallest = window.height - insets.top - TOP_GAP;
  const bottom = Math.max(insets.bottom, spacing.md);
  const fractions = detents?.map(fractionOf);
  // A height counts from the home indicator up, as the system counts it.
  const heights = fractions?.map((f) => Math.round((tallest - insets.bottom) * f + insets.bottom));
  const height = heights?.[heights.length - 1];
  const below = height === undefined ? 0 : height - (heights?.[detent] ?? height);
  // The room to keep clear is the sheet's own, or at the end of what scrolls to the edge.
  const covered = Math.max(below + bottom, keyboard + spacing.sm);
  const foot = toEdge && height !== undefined ? covered - Math.max(below, keyboard) : 0;
  const size =
    height !== undefined
      ? { height, paddingBottom: covered - foot }
      : // It fits its content, and the system adds the home indicator's room below.
        { maxHeight: tallest - Math.max(insets.bottom, keyboard), paddingBottom: insets.bottom > 0 ? spacing.sm : spacing.md };

  const page = <ScreenStackItem screenId="page" activityState={2} headerConfig={HIDDEN} style={styles.stack} />;
  const stacks = [];
  // A stack whose sheet was dropped shows no other, and one taken off is handed to the next that asks. So each stays,
  // emptied, until the sheet has gone.
  for (let dropped = 1; dropped < attempt; dropped += 1) {
    stacks.push(
      <ScreenStack key={dropped} style={styles.stack}>
        {page}
      </ScreenStack>,
    );
  }
  stacks.push(
    <ScreenStack
      key={attempt}
      style={styles.stack}
      onFinishTransitioning={() => {
        // The sheet's own word and this one can come in one breath, before a redraw, so the newest is asked.
        told(`${testID} settled: off ${off} rise ${rise}`);
        if (off) gone();
        else setRise((r) => (r === 'shown' ? 'up' : r));
      }}
    >
      {page}
      {off || fallen ? null : (
        <ScreenStackItem
          screenId="sheet"
          activityState={2}
          stackPresentation="formSheet"
          headerConfig={HIDDEN}
          sheetAllowedDetents={fractions ?? 'fitToContents'}
          sheetGrabberVisible
          // A finger still on its way down from the page under it, as one that pulled a page with a draft, would take the sheet along.
          gestureEnabled={dismissible && risen && !pulledUp}
          onSheetDetentChanged={(e) => setDetent(e.nativeEvent.index)}
          onWillAppear={() => {
            told(`${testID} will appear`);
            setRise((r) => (r === 'none' ? 'rising' : r));
          }}
          onWillDisappear={() => told(`${testID} will disappear`)}
          onDisappear={() => told(`${testID} disappeared`)}
          onAppear={() => {
            seen.current = true;
            told(`${testID} appeared`);
            setRise((r) => (r === 'up' ? r : 'shown'));
          }}
          onDismissed={takenDown}
          style={[styles.sheet, { width: window.width, height: window.height }]}
          contentStyle={{ backgroundColor: colors.panel }}
        >
          {/* The sheet is not beside its opener's controls, so their reach group caps nothing here. */}
          <ReachReset>
            {/* The system's sheet stretches a scroll view it finds straight under it, or down its first children, over the
                whole sheet, title and all. A body that stays a view of its own, with the grabber's room first, keeps it here. */}
            <View collapsable={false} testID={testID} onAccessibilityEscape={() => dismissible && leave()} style={size}>
              <View collapsable={false} style={styles.grabber} />
              {plain ? null : <SheetHeader {...header} dismissible={dismissible} onDismiss={() => dismissible && leave()} />}
              <View style={[styles.content, height !== undefined && styles.fill, contentStyle]}>
                <InSheet foot={foot}>{children}</InSheet>
              </View>
            </View>
          </ReachReset>
        </ScreenStackItem>
      )}
    </ScreenStack>,
  );
  return <>{stacks}</>;
}

const HIDDEN = { hidden: true } as const;

const styles = StyleSheet.create({
  stack: { position: 'absolute', top: 0, left: 0, width: 0, height: 0 },
  sheet: { position: 'absolute', top: 0, left: 0 },
  grabber: { height: GRABBER_ROOM },
  // Shrinks under the cap, so a scroll view inside scrolls instead of being cut off.
  content: { flexShrink: 1, paddingHorizontal: layout.gutter, gap: spacing.sm },
  fill: { flexGrow: 1 },
});
