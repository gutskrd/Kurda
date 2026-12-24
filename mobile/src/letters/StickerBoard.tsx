import { useEffect, useEffectEvent, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Animated, PanResponder, StyleSheet, View, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { STICKER_SETS, type PaperSticker, type StickerKind, type StickerSet } from '@kurda/shared';
import { Text } from '../theme/Text';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { PressableScale } from '../theme/MotionParts';
import { Segmented } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { springTo } from '../theme/animate';
import { usePageWidth } from '../theme/pageWidth';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { StickerArt, stickerBox, stickerName } from './StickerArt';
import { STICKER_STEPS, canStep, fitSticker, stepSticker, type StickerArea, type StickerFrame, type StickerStep, type Stuck } from './stickerKit';
import type { PaperHost } from './usePaperScroll';

/**
 * Stickers being stuck on, on a sheet (PaperDesk.tsx) or a post's picture (composer/PictureStickers.tsx), and the tray
 * they are picked from. A touch picks one up: one finger drags it, two pinch it bigger or smaller and twist it round,
 * and the one picked shows a corner handle that does both with one finger, and a button to take it off. A tap anywhere
 * else puts it down. Screen readers name each sticker and move, size, turn and remove it by actions, a step at a time.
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

/** An angle's change in degrees, the short way round. */
const turned = (to: number, from: number): number => {
  const d = (((to - from) * 180) / Math.PI) % 360;
  return d > 180 ? d - 360 : d < -180 ? d + 360 : d;
};

/** The span and angle between the first two fingers, or null for one. */
function fingers(e: GestureResponderEvent): { span: number; angle: number } | null {
  const [a, b] = e.nativeEvent.touches ?? [];
  return a && b ? { span: Math.hypot(b.pageX - a.pageX, b.pageY - a.pageY), angle: Math.atan2(b.pageY - a.pageY, b.pageX - a.pageX) } : null;
}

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

  const change = (key: number, next: PaperSticker): void => {
    onStuck((list) => list.map((s) => (s.key === key ? { key, sticker: fitSticker(next, area) } : s)));
  };
  const remove = (key: number): void => {
    onStuck((list) => list.filter((s) => s.key !== key));
    setChosen(null);
  };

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
      {stuck.map((s) => (
        <StickerOnBoard
          key={s.key}
          sticker={s.sticker}
          frame={frame}
          area={area}
          active={active}
          selected={active && chosen === s.key}
          pop={seen.current !== null}
          host={host}
          ring={ring}
          onPick={() => setChosen(s.key)}
          onChange={(next) => change(s.key, next)}
          onRemove={() => remove(s.key)}
          testID={testID ? `${testID}-${s.key}` : undefined}
        />
      ))}
    </View>
  );
}

/** The stickers on a board, and what one under a finger was when the gesture began or changed its number of fingers. */
interface Held {
  from: PaperSticker;
  fingers: number;
  dx: number;
  dy: number;
  span: number;
  angle: number;
}

function StickerOnBoard({
  sticker,
  frame,
  area,
  active,
  selected,
  pop,
  host,
  ring,
  onPick,
  onChange,
  onRemove,
  testID,
}: {
  sticker: PaperSticker;
  frame: StickerFrame;
  area: StickerArea;
  active: boolean;
  selected: boolean;
  /** Stuck on just now, so it lands with a pop. */
  pop: boolean;
  host?: PaperHost;
  ring: string;
  onPick: () => void;
  onChange: (next: PaperSticker) => void;
  onRemove: () => void;
  testID?: string;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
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

  // The responders are made once; these keep what they read current. `latest` is the sticker as last moved, ahead of
  // the render that shows it.
  const latest = useRef(sticker);
  latest.current = sticker;
  const now = useRef({ frame, area, active, host, onPick, onChange, rtl: dir.rtl });
  now.current = { frame, area, active, host, onPick, onChange, rtl: dir.rtl };
  const held = useRef<Held | null>(null);
  // Kept within its limits as it goes, so a gesture taken up afresh starts from the sticker as it shows.
  const move = (next: PaperSticker): void => {
    latest.current = fitSticker(next, now.current.area);
    now.current.onChange(latest.current);
  };
  const letGo = (): void => {
    held.current = null;
    now.current.host?.lock(false);
  };
  const hold = (e: GestureResponderEvent, g: PanResponderGestureState): void => {
    const two = fingers(e);
    held.current = { from: latest.current, fingers: Math.max(1, e.nativeEvent.touches?.length ?? 1), dx: g.dx, dy: g.dy, span: two?.span ?? 0, angle: two?.angle ?? 0 };
  };

  const body = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => now.current.active,
      onMoveShouldSetPanResponder: () => now.current.active,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e, g) => {
        now.current.host?.lock(true);
        now.current.onPick();
        hold(e, g);
      },
      onPanResponderMove: (e, g) => {
        const h = held.current;
        // A finger more or fewer starts the gesture afresh from here, so nothing jumps.
        if (!h || h.fingers !== Math.max(1, e.nativeEvent.touches?.length ?? 1)) return hold(e, g);
        const s = now.current.frame.scale || 1;
        const two = h.fingers >= 2 ? fingers(e) : null;
        move({
          ...h.from,
          x: h.from.x + (g.dx - h.dx) / s,
          y: h.from.y + (g.dy - h.dy) / s,
          size: two && h.span > 0 ? (h.from.size * two.span) / h.span : h.from.size,
          turn: two ? h.from.turn + turned(two.angle, h.angle) : h.from.turn,
        });
      },
      onPanResponderRelease: letGo,
      onPanResponderTerminate: letGo,
    }),
  ).current;

  // The corner handle: one finger sizes and turns the sticker about its centre, as two would.
  const pivot = useRef<{ from: PaperSticker; cx: number; cy: number; span: number; angle: number } | null>(null);
  const corner = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => now.current.active,
      onMoveShouldSetPanResponder: () => now.current.active,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (_e, g) => {
        now.current.host?.lock(true);
        const from = latest.current;
        // The handle sits on the corner at the end of the bottom edge; the centre is that far back from the finger.
        const half = (from.size * (now.current.frame.scale || 1)) / 2;
        const ux = (now.current.rtl ? -1 : 1) * half;
        const rad = (from.turn * Math.PI) / 180;
        const ox = ux * Math.cos(rad) - half * Math.sin(rad);
        const oy = ux * Math.sin(rad) + half * Math.cos(rad);
        pivot.current = { from, cx: g.x0 - ox, cy: g.y0 - oy, span: Math.hypot(ox, oy), angle: Math.atan2(oy, ox) };
      },
      onPanResponderMove: (_e, g) => {
        const p = pivot.current;
        if (!p || p.span <= 0) return;
        const vx = g.moveX - p.cx;
        const vy = g.moveY - p.cy;
        move({ ...p.from, size: (p.from.size * Math.hypot(vx, vy)) / p.span, turn: p.from.turn + turned(Math.atan2(vy, vx), p.angle) });
      },
      onPanResponderRelease: () => {
        pivot.current = null;
        now.current.host?.lock(false);
      },
      onPanResponderTerminate: () => {
        pivot.current = null;
        now.current.host?.lock(false);
      },
    }),
  ).current;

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
    if ((STICKER_STEPS as readonly string[]).includes(action)) onChange(stepSticker(latest.current, action as StickerStep, area));
  };

  const box = stickerBox(sticker, frame);
  // The controls stay upright on a turned sticker, and at its start and end corners in either reading direction.
  const upright = { transform: [{ rotate: `${-sticker.turn}deg` }] };
  const start = dir.rtl ? styles.right : styles.left;
  const end = dir.rtl ? styles.left : styles.right;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.sticker, { left: box.left, top: box.top, width: box.width, height: box.height, transform: [{ rotate: `${sticker.turn}deg` }, { scale }] }, selected ? styles.lifted : null]}
    >
      <View
        {...(active ? body.panHandlers : null)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={name}
        accessibilityState={{ selected }}
        accessibilityActions={actions}
        onAccessibilityAction={(e) => act(e.nativeEvent.actionName)}
        style={StyleSheet.absoluteFill}
        testID={testID}
      >
        <StickerArt kind={sticker.kind} size={box.width} />
      </View>
      {selected ? (
        <>
          <View pointerEvents="none" style={[styles.ring, { borderColor: ring }]} />
          <Pressable
            onPress={onRemove}
            accessibilityRole="button"
            accessibilityLabel={t('letters.sticker.remove')}
            style={[styles.control, styles.top, start]}
            testID={testID ? `${testID}-remove` : undefined}
          >
            <View style={[styles.dot, upright, { backgroundColor: colors.background, borderColor: colors.separator }]}>
              <Icon name="close" size={14} color={colors.textPrimary} />
            </View>
          </Pressable>
          <View
            {...corner.panHandlers}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.control, styles.bottom, end]}
            testID={testID ? `${testID}-handle` : undefined}
          >
            <View style={[styles.dot, upright, { backgroundColor: colors.background, borderColor: colors.separator }]}>
              <TurnGlyph color={colors.textPrimary} flip={dir.rtl} />
            </View>
          </View>
        </>
      ) : null}
    </Animated.View>
  );
}

/** The handle's mark: a curved arrow both ways, for turning and pulling bigger at once. */
function TurnGlyph({ color, flip }: { color: string; flip: boolean }): React.JSX.Element {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" style={flip ? styles.flip : undefined}>
      <Path d="M5 15A10 10 0 0 0 15 5M5 10.5V15H9.5M10.5 5H15V9.5" stroke={color} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Tiles in the tray: never smaller than this, and as many to a row as fit. */
const TILE_LEAST = 64;
const TILE_GAP = spacing.sm;
/** Each sticker in the tray leans a little, as stickers on a sheet of them do. */
const TRAY_LEANS = [-4, 3, -2, 5, -5, 2, 4, -3] as const;

/** What each tray is called. */
const TRAY_NAME: Readonly<Record<StickerSet, TranslationKey>> = {
  hevalo: 'letters.paper.stickerTray.hevalo',
  kurdish: 'letters.paper.stickerTray.kurdish',
  mood: 'letters.paper.stickerTray.mood',
};
const TRAYS = Object.keys(STICKER_SETS) as StickerSet[];

/**
 * The trays of stickers to pick from, Hevalo's own, Kurdish ones and a few for any mood, each a big tile; a tap sticks
 * one on (`onPick`). Once there is no room for another (`full`) the tiles rest and the line under them says so; until
 * then it says how they are moved, unless `brief`.
 */
export function StickerTray({
  onPick,
  full,
  fullSaid,
  brief = false,
  testID,
}: {
  onPick: (kind: StickerKind) => void;
  full: boolean;
  fullSaid: string;
  brief?: boolean;
  testID?: string;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const screen = usePageWidth();
  const [tray, setTray] = useState<StickerSet>('hevalo');
  const [measured, setMeasured] = useState(0);
  const width = measured || (screen > 0 ? screen - layout.gutter * 2 : 340);
  const across = Math.max(1, Math.floor((width + TILE_GAP) / (TILE_LEAST + TILE_GAP)));
  const tile = Math.floor((width - TILE_GAP * (across - 1)) / across);
  const id = (part: string): string | undefined => (testID ? `${testID}-${part}` : undefined);
  return (
    <View style={styles.tray} testID={testID}>
      <Segmented options={TRAYS} value={tray} onChange={setTray} labelOf={(set) => t(TRAY_NAME[set])} groupLabel={t('letters.paper.stickerTrays')} />
      <ReachGroup gap={TILE_GAP} rowGap={TILE_GAP}>
        <View onLayout={(e) => setMeasured(e.nativeEvent.layout.width)} style={[styles.tiles, { flexDirection: dir.row }]} testID={id('tiles')}>
          {STICKER_SETS[tray].map((kind, i) => (
            <PressableScale
              key={kind}
              onPress={() => onPick(kind)}
              disabled={full}
              accessibilityRole="button"
              accessibilityLabel={stickerName(t, kind)}
              accessibilityHint={t('letters.sticker.addHint')}
              accessibilityState={{ disabled: full }}
              style={[styles.tile, { width: tile, height: tile, backgroundColor: colors.controlTrack }, full ? styles.resting : null]}
              testID={id(kind)}
            >
              <View style={{ transform: [{ rotate: `${TRAY_LEANS[i % TRAY_LEANS.length]}deg` }] }}>
                <StickerArt kind={kind} size={Math.round(tile * 0.84)} />
              </View>
            </PressableScale>
          ))}
        </View>
      </ReachGroup>
      {full || !brief ? (
        <Text style={[styles.caption, dir.text, { color: full ? colors.textPrimary : colors.textSecondary }]} accessibilityLiveRegion="polite" testID={id('hint')}>
          {full ? fullSaid : t('letters.paper.stickerHint')}
        </Text>
      ) : null}
    </View>
  );
}

/** The controls' round, inside their fingertip-wide target. */
const DOT = 26;

const styles = StyleSheet.create({
  sticker: { position: 'absolute' },
  // The picked one is above the rest, so its controls are never under another sticker.
  lifted: { zIndex: 1 },
  ring: { position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radii.sm },
  control: { position: 'absolute', width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  top: { top: -MIN_TOUCH_TARGET / 2 },
  bottom: { bottom: -MIN_TOUCH_TARGET / 2 },
  left: { left: -MIN_TOUCH_TARGET / 2 },
  right: { right: -MIN_TOUCH_TARGET / 2 },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  flip: { transform: [{ scaleX: -1 }] },
  tray: { gap: spacing.sm },
  tiles: { flexWrap: 'wrap', gap: TILE_GAP },
  tile: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.md },
  resting: { opacity: 0.45 },
  caption: { fontSize: typography.sizes.text, lineHeight: 23 },
});
