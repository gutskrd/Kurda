import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Moving, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { STICKER_SIZES, STICKER_TURN_MAX, type PaperSticker } from '@kurda/shared';
import { Pressable } from '../theme/Pressable';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { radii } from '../theme/tokens';
import { springTo } from '../theme/animate';
import type { Limits } from '../theme/holding';
import { useHandle, useHeld, useHolding, type Held, type Holding } from '../theme/useHolding';
import { MIN_TOUCH_TARGET, reachSlop } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { StickerArt, stickerName } from './StickerArt';
import { STICKER_STEPS, canStep, fitSticker, stepSticker, type StickerArea, type StickerFrame, type StickerStep, type Stuck } from './stickerKit';
import type { PaperHost } from './usePaperScroll';

/**
 * Stickers being stuck on, on a sheet (PaperDesk.tsx) or a post's picture (composer/PictureStickers.tsx); they are picked
 * in StickerTray.tsx. A touch picks one up: one finger drags it, two pinch it bigger or smaller and twist it round, and
 * the one picked shows a corner handle that does both with one finger, and a button to take it off. A tap anywhere
 * else puts it down. The fingers are followed by theme/useHolding.ts. Screen readers name each sticker and move, size, turn and remove it by actions, a step at a time.
 * The page holds still while a sticker is held (`host`).
 */

/** A sticker slapped on lands a quarter larger and springs down to its size. */
const POP_FROM = 1.25;

/** What each screen reader step is called. */
const STEP_LABEL: Readonly<Record<StickerStep, TranslationKey>> = {
  up: 'letters.paper.move.up',
  down: 'letters.paper.move.down',
  left: 'letters.paper.move.left',
  right: 'letters.paper.move.right',
  bigger: 'letters.sticker.bigger',
  smaller: 'letters.sticker.smaller',
  turnLeft: 'letters.sticker.turnLeft',
  turnRight: 'letters.sticker.turnRight',
};

export function StickerBoard({
  stuck,
  onStuck,
  area,
  frame,
  active,
  host,
  ring,
  testID,
}: {
  stuck: readonly Stuck[];
  onStuck: Dispatch<SetStateAction<Stuck[]>>;
  /** What the stickers lie on, in its own units, and where those land on this board. */
  area: StickerArea;
  frame: StickerFrame;
  /** The stickers tool is in hand; otherwise the stickers are only seen. */
  active: boolean;
  host?: PaperHost;
  /** The picked sticker's ring, in a colour that shows on what it lies on. */
  ring: string;
  testID?: string;
}): React.JSX.Element {
  const [chosen, setChosen] = useState<number | null>(null);
  /** The picked sticker as it is seen, for its controls to stay on it. */
  const [picked, setPicked] = useState<Held | null>(null);
  // Stickers there when the board first drew were already stuck; any after are new, picked up and popped on.
  const seen = useRef<Set<number> | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = new Set(stuck.map((s) => s.key));
    if (!before) return;
    const added = stuck.filter((s) => !before.has(s.key));
    if (added.length > 0) setChosen(added[added.length - 1]!.key);
  }, [stuck]);
  useEffect(() => {
    if (!active) setChosen(null);
  }, [active]);

  const change = (key: number, to: (now: PaperSticker) => PaperSticker): void => {
    onStuck((list) => list.map((s) => (s.key === key ? { key, sticker: fitSticker(to(s.sticker), area) } : s)));
  };
  const remove = (key: number): void => {
    onStuck((list) => list.filter((s) => s.key !== key));
    setChosen(null);
  };

  const scale = frame.scale || 1;
  // A sticker may lie half over the edge, on a corner, and is taken by any part of it.
  const overhang = useMemo(() => reachSlop(null, null, { edge: STICKER_SIZES[1] * scale * 0.75 }), [scale]);
  const holding = useHolding(
    { scale, left: frame.left, top: frame.top, overhang },
    {
      onTake: (key) => {
        host?.lock(true);
        setChosen(key);
      },
      onLetGo: () => host?.lock(false),
      onPut: (key, { x, y, size, turn }) => change(key, (now) => ({ ...now, x, y, size, turn })),
    },
  );
  const limits = useMemo<Limits>(
    () => ({ x: [0, area.width], y: [0, area.height], size: STICKER_SIZES, turn: [-STICKER_TURN_MAX, STICKER_TURN_MAX] }),
    [area.width, area.height],
  );

  return (
    <View
      pointerEvents={active ? 'box-none' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={StyleSheet.absoluteFill}
      testID={testID}
    >
      {/* A tap away from every sticker puts the picked one down. */}
      {active ? (
        <Pressable accessible={false} importantForAccessibility="no" onPress={() => setChosen(null)} style={StyleSheet.absoluteFill} testID={testID ? `${testID}-away` : undefined} />
      ) : null}
      <GestureDetector gesture={holding.fingers}>
        <Moving.View style={StyleSheet.absoluteFill} animatedProps={holding.net}>
          {stuck.map((s) => (
            <StickerOnBoard
              key={s.key}
              id={s.key}
              sticker={s.sticker}
              frame={frame}
              area={area}
              limits={limits}
              holding={holding}
              active={active}
              selected={active && chosen === s.key}
              pop={seen.current !== null}
              ring={ring}
              onPick={() => setChosen(s.key)}
              onSeen={setPicked}
              onStep={(step) => change(s.key, (now) => stepSticker(now, step, area))}
              onRemove={() => remove(s.key)}
              testID={testID ? `${testID}-${s.key}` : undefined}
            />
          ))}
        </Moving.View>
      </GestureDetector>
      {active && picked && picked.key === chosen && stuck.some((s) => s.key === chosen) ? (
        <StickerControls
          key={picked.key}
          thing={picked}
          frame={frame}
          holding={holding}
          onRemove={() => remove(picked.key)}
          testID={testID ? `${testID}-${picked.key}` : undefined}
        />
      ) : null}
    </View>
  );
}

function StickerOnBoard({
  id,
  sticker,
  frame,
  area,
  limits,
  holding,
  active,
  selected,
  pop,
  ring,
  onPick,
  onSeen,
  onStep,
  onRemove,
  testID,
}: {
  id: number;
  sticker: PaperSticker;
  frame: StickerFrame;
  area: StickerArea;
  limits: Limits;
  holding: Holding;
  active: boolean;
  selected: boolean;
  /** Stuck on just now, so it lands with a pop. */
  pop: boolean;
  ring: string;
  onPick: () => void;
  /** Told where it is seen once it is picked. */
  onSeen: (thing: Held) => void;
  onStep: (step: StickerStep) => void;
  onRemove: () => void;
  testID?: string;
}): React.JSX.Element {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const name = stickerName(t, sticker.kind);

  const [scale] = useState(() => new Animated.Value(pop && !reduce ? POP_FROM : 1));
  // Once, as it lands.
  const land = useEffectEvent(() => {
    if (!pop) return;
    if (reduce) scale.setValue(1);
    else springTo(scale, 1, 'release').start();
  });
  useEffect(() => land(), []);

  const side = sticker.size * frame.scale;
  const reach = useMemo(() => reachSlop(side, side), [side]);
  const { thing, touch, from } = useHeld(holding, { key: id, pose: sticker, limits, reach });
  useLayoutEffect(() => {
    if (selected) onSeen(thing);
  }, [selected, thing, onSeen]);
  const { x, y, size, turn } = thing;
  const stands = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() * frame.scale }, { translateY: y.get() * frame.scale }, { rotate: `${turn.get()}deg` }, { scale: size.get() / from }],
  }));

  const actions = active
    ? [
        { name: 'activate', label: name },
        ...STICKER_STEPS.filter((step) => canStep(sticker, step, area)).map((step) => ({ name: step, label: t(STEP_LABEL[step]) })),
        { name: 'remove', label: t('letters.sticker.remove') },
      ]
    : undefined;
  const act = (action: string): void => {
    if (action === 'activate') return onPick();
    if (action === 'remove') return onRemove();
    if ((STICKER_STEPS as readonly string[]).includes(action)) onStep(action as StickerStep);
  };

  // Laid out round the surface's corner and moved from there. A pinch stretches what is drawn; let go, it is drawn again
  // at its new size, and the view inside takes the stretch back in the same moment.
  const laid = from * frame.scale;
  const inside = (laid - side) / 2;
  return (
    <Moving.View
      pointerEvents="box-none"
      style={[styles.sticker, { left: frame.left - laid / 2, top: frame.top - laid / 2, width: laid, height: laid }, selected ? styles.lifted : null, stands]}
    >
      <View pointerEvents="box-none" style={[styles.sticker, { left: inside, top: inside, width: side, height: side, transform: [{ scale: from / sticker.size }] }]}>
        <GestureDetector gesture={touch}>
          <Animated.View hitSlop={reach} style={[StyleSheet.absoluteFill, { transform: [{ scale }] }]}>
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel={name}
              accessibilityState={{ selected }}
              accessibilityActions={actions}
              onAccessibilityAction={(e) => act(e.nativeEvent.actionName)}
              style={StyleSheet.absoluteFill}
              testID={testID}
            >
              <StickerArt kind={sticker.kind} size={side} />
            </View>
          </Animated.View>
        </GestureDetector>
        {selected ? <View pointerEvents="none" style={[styles.ring, { borderColor: ring }]} /> : null}
      </View>
    </Moving.View>
  );
}

/**
 * The picked sticker's two controls, over all the stickers: they stay on its corners as it moves, upright and at their own
 * size, at its start and end in either reading direction. On a small sticker they stand off a little, clear of its middle.
 */
function StickerControls({
  thing,
  frame,
  holding,
  onRemove,
  testID,
}: {
  thing: Held;
  frame: StickerFrame;
  holding: Holding;
  onRemove: () => void;
  testID?: string;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const { rtl } = useDirection();
  const across = rtl ? -1 : 1;
  const pull = useHandle(holding, thing, { scale: frame.scale || 1, across, reach: HANDLE_REACH });
  const { x, y, size, turn } = thing;
  const { scale, left, top } = frame;
  const first = useAnimatedStyle(() => {
    const at = cornerOf(size.get() * scale, turn.get(), across);
    return { transform: [{ translateX: left + x.get() * scale - at.x }, { translateY: top + y.get() * scale - at.y }] };
  });
  const last = useAnimatedStyle(() => {
    const at = cornerOf(size.get() * scale, turn.get(), across);
    return { transform: [{ translateX: left + x.get() * scale + at.x }, { translateY: top + y.get() * scale + at.y }] };
  });
  const dot = [styles.dot, { backgroundColor: colors.background, borderColor: colors.separator }];
  return (
    <Moving.View style={StyleSheet.absoluteFill} animatedProps={holding.aside}>
      <Moving.View pointerEvents="box-none" style={[styles.control, first]}>
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={t('letters.sticker.remove')}
          style={styles.centred}
          testID={testID ? `${testID}-remove` : undefined}
        >
          <View style={dot}>
            <Icon name="close" size={14} color={colors.textPrimary} />
          </View>
        </Pressable>
      </Moving.View>
      <GestureDetector gesture={pull}>
        <Moving.View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          hitSlop={HANDLE_REACH}
          style={[styles.control, styles.centred, last]}
          testID={testID ? `${testID}-handle` : undefined}
        >
          <View style={dot}>
            <TurnGlyph color={colors.textPrimary} flip={rtl} />
          </View>
        </Moving.View>
      </GestureDetector>
    </Moving.View>
  );
}

/** From a sticker's middle to its lower corner on the side `across` says, in points: its first corner is as far the other way. */
function cornerOf(side: number, turn: number, across: number): { x: number; y: number } {
  'worklet';
  const half = Math.max(side, MIN_TOUCH_TARGET) / 2;
  const round = (turn * Math.PI) / 180;
  return { x: half * (across * Math.cos(round) - Math.sin(round)), y: half * (across * Math.sin(round) + Math.cos(round)) };
}

/** The handle's mark: a curved arrow both ways, for turning and pulling bigger at once. */
function TurnGlyph({ color, flip }: { color: string; flip: boolean }): React.JSX.Element {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" style={flip ? styles.flip : undefined}>
      <Path d="M5 15A10 10 0 0 0 15 5M5 10.5V15H9.5M10.5 5H15V9.5" stroke={color} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The controls' round, inside their fingertip-wide target. */
const DOT = 26;
const HANDLE_REACH = reachSlop(MIN_TOUCH_TARGET, MIN_TOUCH_TARGET);

const styles = StyleSheet.create({
  sticker: { position: 'absolute' },
  // The picked one is above the rest, so its controls are never under another sticker.
  lifted: { zIndex: 1 },
  ring: { position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radii.sm },
  control: { position: 'absolute', left: -MIN_TOUCH_TARGET / 2, top: -MIN_TOUCH_TARGET / 2, width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET },
  centred: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  flip: { transform: [{ scaleX: -1 }] },
});
