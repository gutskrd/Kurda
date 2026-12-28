import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Moving, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { TOOL_PICTURE, paintColor, type Paint, type PaperTone } from '@kurda/shared';
import { MIN_TOUCH_TARGET, reachRoom } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import type { TranslationKey } from '../i18n/translations';
import { useI18n } from '../i18n/I18nContext';
import { PAINT_NAME } from '../letters/PaperSheet';
import { useDirection } from '../reports/direction';
import { PressableScale } from '../theme/MotionParts';
import { ScrollView } from '../theme/Scroll';
import { useTheme } from '../theme/ThemeProvider';
import { settle } from '../theme/settle';
import { radii, spacing } from '../theme/tokens';
import { useSteady } from '../theme/useSteady';
import { HAND_TOOLS, type HandTool } from './drawKit';
import { ToolPicture } from './ToolPicture';
import type { Tools } from './useTools';

/**
 * What the hand takes up on the drawing page (DrawPage.tsx): how thick, which paint, and the tools themselves, standing side
 * by side as in a jar with the one in hand higher than the others. Everything is shown as what it is, so nothing needs
 * reading.
 */

const TOOL_NAME: Readonly<Record<HandTool, TranslationKey>> = {
  pen: 'letters.paper.pen',
  pencil: 'letters.paper.pencil',
  crayon: 'letters.paper.crayon',
  marker: 'letters.paper.marker',
  brush: 'letters.paper.brush',
  watercolour: 'letters.paper.watercolour',
  bucket: 'letters.paper.bucket',
  eraser: 'letters.paper.eraser',
};

/** The paints side by side, bright ones over the darker or paler ones beside them. */
const PAINT_PAIRS: readonly (readonly [Paint, Paint])[] = [
  ['charcoal', 'white'],
  ['poppy', 'crimson'],
  ['orange', 'brown'],
  ['sun', 'gold'],
  ['spring', 'forest'],
  ['leaf', 'teal'],
  ['sky', 'navy'],
  ['sea', 'grey'],
  ['violet', 'plum'],
  ['pink', 'rosehip'],
  ['apricot', 'sand'],
  ['honey', 'sepia'],
];

const DOT = 32;
/** Two rows of paints stand closer than a fingertip, and each takes the touches up to halfway to the next. */
const CELL = MIN_TOUCH_TARGET;
const PAINT_ROOM = reachRoom(0);

function PaintBox({ paint, onPaint, tone, rows, testID }: { paint: Paint; onPaint: (paint: Paint) => void; tone: PaperTone; rows: 1 | 2; testID?: string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const mirrored = dir.row === 'row-reverse';
  const scroller = useRef<ScrollView>(null);
  const columns = useMemo<readonly (readonly Paint[])[]>(() => (rows === 2 ? PAINT_PAIRS : PAINT_PAIRS.flatMap(([a, b]) => [[a], [b]])), [rows]);
  const [room, setRoom] = useState(0);
  const [wide, setWide] = useState(0);
  const opened = useRef(false);
  // Opened where the paint in hand is, which for who reads from the right is counted from the right.
  useEffect(() => {
    if (opened.current || room === 0 || wide === 0) return;
    opened.current = true;
    const place = columns.findIndex((column) => column.includes(paint));
    const at = (place + 1) * CELL <= room ? 0 : (place - 2) * CELL;
    const x = Math.max(0, Math.min(wide - room, mirrored ? wide - room - at : at));
    if (x > 0) scroller.current?.scrollTo({ x, animated: false });
  }, [room, wide, columns, paint, mirrored]);
  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.paints, PAINT_ROOM.scroller]}
      contentContainerStyle={[PAINT_ROOM.content, { flexDirection: dir.row }]}
      onLayout={(e) => setRoom(e.nativeEvent.layout.width)}
      onContentSizeChange={setWide}
      accessibilityRole="radiogroup"
      accessibilityLabel={t('letters.paper.colour')}
      testID={testID}
    >
      {columns.map((column) => (
        <View key={column[0]}>
          {column.map((each) => {
            const chosen = each === paint;
            return (
              <PressableScale
                key={each}
                reach="none"
                onPress={() => {
                  if (!chosen) haptic('select');
                  onPaint(each);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen }}
                accessibilityLabel={t(PAINT_NAME[each])}
                testID={testID ? `${testID}-${each}` : undefined}
                style={styles.cell}
              >
                <View style={[styles.ring, { borderColor: chosen ? colors.textPrimary : 'transparent' }]}>
                  <View style={[styles.dot, { backgroundColor: paintColor(each, tone), borderColor: colors.separator }]} />
                </View>
              </PressableScale>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

/** How far a step of a screen reader's takes the thickness. */
const NUDGE = 0.1;
const WEDGE = { thin: 5, thick: 26, knob: 30 } as const;

/**
 * How thick the tool in hand draws, on a wedge from thin to thick: a finger anywhere on it takes the knob along, which shows
 * the line's own thickness. It lies along the row, or stands beside two rows of paints.
 */
function SizeWedge({
  share,
  onShare,
  ink,
  tall,
  still = false,
  testID,
}: {
  share: number;
  onShare: (share: number) => void;
  ink: string;
  tall: boolean;
  /** The tool in hand has no thickness: the wedge steps back. */
  still?: boolean;
  testID?: string;
}): React.JSX.Element {
  const { t, digits } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const back = !tall && dir.row === 'row-reverse';
  const long = tall ? CELL * 2 : 104;
  const run = long - WEDGE.knob;
  const at = useSharedValue(share);
  const [shown, setShown] = useState(share);
  useEffect(() => {
    at.set(share);
    setShown(share);
  }, [share, at]);
  const show = useSteady((next: number) => setShown(next));
  const keep = useSteady((next: number) => onShare(next));
  const gesture = useMemo(() => {
    const to = (x: number, y: number): number => {
      'worklet';
      const along = ((tall ? long - y : back ? long - x : x) - WEDGE.knob / 2) / run;
      return Math.max(0, Math.min(1, along));
    };
    return Gesture.Pan()
      .enabled(!still)
      .minDistance(0)
      .onBegin((e) => {
        at.set(to(e.x, e.y));
        scheduleOnRN(show, at.get());
      })
      .onUpdate((e) => {
        at.set(to(e.x, e.y));
        scheduleOnRN(show, at.get());
      })
      .onFinalize(() => scheduleOnRN(keep, at.get()));
  }, [at, tall, still, back, long, run, show, keep]);
  const knob = useAnimatedStyle(() => {
    const off = at.get() * run;
    return { transform: [tall ? { translateY: run - off } : { translateX: back ? run - off : off }] };
  });
  const across = WEDGE.thin + (WEDGE.thick - WEDGE.thin) * shown;
  const step = (by: number): void => onShare(Math.max(0, Math.min(1, share + by)));
  const [thin, thick, middle] = [2, 9, CELL / 2];
  const wedge = `M${WEDGE.knob / 2} ${middle - thin} L${long - WEDGE.knob / 2} ${middle - thick} A${thick} ${thick} 0 0 1 ${long - WEDGE.knob / 2} ${middle + thick} L${WEDGE.knob / 2} ${middle + thin} A${thin} ${thin} 0 0 1 ${WEDGE.knob / 2} ${middle - thin} Z`;
  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible={!still}
        accessibilityRole="adjustable"
        accessibilityState={{ disabled: still }}
        accessibilityLabel={t('letters.paper.size')}
        accessibilityValue={{ text: digits(String(Math.round(share * 9) + 1)) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? NUDGE : -NUDGE)}
        testID={testID}
        style={[tall ? { width: CELL, height: long } : { width: long, height: CELL }, still && styles.still]}
      >
        <View style={tall ? [styles.upright, { width: long, left: (CELL - long) / 2, top: (long - CELL) / 2 }] : back ? styles.back : null}>
          <Svg width={long} height={CELL}>
            <Path d={wedge} fill={colors.textSecondary} opacity={0.45} />
          </Svg>
        </View>
        <Moving.View style={[styles.knob, tall ? { left: (CELL - WEDGE.knob) / 2 } : { top: (CELL - WEDGE.knob) / 2 }, { backgroundColor: colors.surfaceRaised, borderColor: colors.separator }, knob]}>
          <View style={{ width: across, height: across, borderRadius: radii.pill, backgroundColor: ink, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator }} />
        </Moving.View>
      </View>
    </GestureDetector>
  );
}

/** Everything a hand can take up, under a sheet it draws on. */
export function DrawTray({ tools, tone, rows, below, testID }: { tools: Tools; tone: PaperTone; rows: 1 | 2; /** The room the phone keeps at the screen's foot. */ below: number; testID?: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const id = (part: string): string | undefined => (testID ? `${testID}-${part}` : undefined);
  const { tool, paint } = tools;
  const ink = paintColor(paint, tone);
  return (
    <View style={[styles.tray, { backgroundColor: colors.surfaceRaised }]}>
      <View style={[styles.row, { flexDirection: dir.row }]}>
        <SizeWedge share={tools.size} onShare={tools.onSize} ink={tool === 'eraser' ? colors.textSecondary : ink} still={tool === 'bucket'} tall={rows === 2} testID={id('size')} />
        <PaintBox paint={paint} onPaint={tools.onPaint} tone={tone} rows={rows} testID={id('paint')} />
      </View>
      <ToolStand tool={tool} onTool={tools.onTool} ink={ink} below={below} testID={id('tool')} />
    </View>
  );
}

/** How much of a tool stands in sight, how much higher the one in hand is, and how deep they go on below. */
const STAND = { height: 78, lift: 20 } as const;

/** The tools, standing. */
function ToolStand({ tool, onTool, ink, below, testID }: { tool: HandTool; onTool: (tool: HandTool) => void; ink: string; below: number; testID?: string }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.stand, { flexDirection: dir.row, height: STAND.height + below }]} accessibilityRole="radiogroup" accessibilityLabel={t('letters.paper.draw')} testID={testID}>
      {HAND_TOOLS.map((each) => (
        <StandingTool key={each} tool={each} ink={ink} held={each === tool} onPress={() => onTool(each)} testID={testID ? `${testID}-${each}` : undefined} />
      ))}
    </View>
  );
}

function StandingTool({ tool, ink, held, onPress, testID }: { tool: HandTool; ink: string; held: boolean; onPress: () => void; testID?: string }): React.JSX.Element {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const up = useSharedValue(held ? 1 : 0);
  useEffect(() => {
    up.set(reduce ? (held ? 1 : 0) : settle(held ? 1 : 0));
  }, [held, reduce, up]);
  const stands = useAnimatedStyle(() => ({ transform: [{ translateY: STAND.lift * (1 - up.get()) }] }));
  return (
    <PressableScale
      reach="none"
      onPress={() => {
        if (!held) haptic('select');
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: held }}
      accessibilityLabel={t(TOOL_NAME[tool])}
      testID={testID}
      style={styles.tool}
    >
      <Moving.View style={stands}>
        <ToolPicture tool={tool} ink={ink} />
      </Moving.View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  tray: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, paddingTop: spacing.sm },
  row: { alignItems: 'center', paddingHorizontal: spacing.sm, gap: spacing.xs },
  paints: { flex: 1 },
  cell: { width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' },
  ring: { width: DOT + 8, height: DOT + 8, borderRadius: radii.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT - 2, height: DOT - 2, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth },
  upright: { position: 'absolute', height: CELL, transform: [{ rotate: '-90deg' }] },
  back: { transform: [{ scaleX: -1 }] },
  still: { opacity: 0.3 },
  knob: { position: 'absolute', left: 0, top: 0, width: WEDGE.knob, height: WEDGE.knob, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  stand: { justifyContent: 'space-between', overflow: 'hidden', paddingHorizontal: spacing.xs },
  tool: { width: TOOL_PICTURE.width, flexShrink: 1, alignItems: 'center', height: '100%' },
});
