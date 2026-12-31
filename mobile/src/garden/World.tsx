/**
 * A garden as its page's whole background: its sky from the top edge, its hill as wide as the page, and its sea of
 * clouds down to the bottom, all in the light of the hour. Whatever the page puts over it stands over the sky (`head`)
 * or over the clouds (`foot`), and the hill lies between the two; while a square is chosen it slides up over the tray.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { GARDEN_SCENE_HEIGHT, GARDEN_SCENE_WIDTH, GARDEN_THEME_KINDS, type GardenLevel, type GardenLight, type GardenThemeKey } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useFootRoom } from '../navigation/footRoom';
import { spring } from '../theme/motion';
import { usePageWidth } from '../theme/pageWidth';
import { layout, spacing } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { seenIn } from './light';
import { layStage } from './stage';

/** How far the plain floor reaches up behind the painted clouds, so no line of sky shows between the two. */
const FLOOR_LAP = 60;
/** The plain sky behind a header: full down to its words' end, then running out. */
const SHADE_AT = [0, 0.7, 1] as const;

/** Where the hill lies on the page now, and how much page there is above and below it. */
export interface WorldRoom {
  height: number;
  side: number;
  left: number;
  top: number;
  beyond: { above: number; below: number };
  onLayout: (e: LayoutChangeEvent) => void;
}

export function useWorldRoom({ level, head, foot, tray = null }: { level: GardenLevel; head: number; foot: number; tray?: number | null }): WorldRoom {
  const width = usePageWidth();
  // The page is nearly always the whole window, so the first drawing starts from that and is put right once measured.
  const window = useWindowDimensions();
  const [height, setHeight] = useState(window.height);
  const rest = layStage({ width, height, head, foot, tray: null, level });
  const now = tray === null ? rest : layStage({ width, height, head, foot, tray, level });
  const tall = (now.side * GARDEN_SCENE_HEIGHT) / GARDEN_SCENE_WIDTH;
  return {
    height,
    side: now.side,
    left: (width - now.side) / 2,
    top: now.top,
    // Measured where the hill rests: slid up, what comes free under the clouds lies behind the tray.
    beyond: { above: Math.max(0, rest.top), below: Math.max(0, height - Math.max(rest.top, now.top) - tall) },
    onLayout: (e) => setHeight(e.nativeEvent.layout.height),
  };
}

export function World({
  room,
  theme,
  light,
  scene,
  children,
  onEscape,
  shade = 0,
}: {
  room: WorldRoom;
  theme: GardenThemeKey;
  light: GardenLight | null;
  /** the hill itself, drawn `room.side` wide */
  scene: ReactNode;
  /** what the page puts over it */
  children?: ReactNode;
  /** the screen reader's scrub gesture, while there is something to leave */
  onEscape?: () => void;
  /** how far down a page's own header reaches over the sky, which stays plain behind its words, whatever cloud is there */
  shade?: number;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const { top, side, height } = room;
  const y = useAnimated(top);
  const last = useRef(height);
  useEffect(() => {
    // It glides for a tray, and only for one: a page measured anew has it where it belongs at once.
    const measured = last.current !== height;
    last.current = height;
    if (reduce || measured) y.setValue(top);
    else Animated.spring(y, { toValue: top, ...spring.arrive, useNativeDriver: true }).start();
  }, [y, top, height, reduce]);
  const look = GARDEN_THEME_KINDS[theme];
  const sky = seenIn(look.sky, light);
  const floor = Math.max(0, room.beyond.below + FLOOR_LAP);
  return (
    <View style={[StyleSheet.absoluteFill, styles.world, { backgroundColor: sky }]} onLayout={room.onLayout} onAccessibilityEscape={onEscape} testID="garden-world">
      <View style={[styles.floor, { height: floor, backgroundColor: seenIn(look.clouds, light) }]} pointerEvents="none" />
      <Animated.View style={[styles.stage, { left: room.left, width: side, transform: [{ translateY: y }] }]}>{scene}</Animated.View>
      {shade > 0 ? <LinearGradient pointerEvents="none" colors={[sky, sky, `${sky}00`]} locations={SHADE_AT} style={[styles.shade, { height: shade / SHADE_AT[1] }]} /> : null}
      {children}
    </View>
  );
}

/** What stands over the clouds, `bottom` points up from the page’s edge (over a tab bar `bar` tall), no wider than a page’s words are. */
export function WorldFoot({ bottom, bar = 0, children }: { bottom: number; bar?: number; children: ReactNode }): React.JSX.Element {
  // Notices stand above it (navigation/footStack.ts), so they are told how far up it reaches.
  const [tall, setTall] = useState(0);
  useFootRoom(tall > 0 ? bottom - bar + tall : 0);
  return (
    <View style={[styles.foot, { bottom }]} pointerEvents="box-none">
      <View style={styles.column} onLayout={(e) => setTall(Math.round(e.nativeEvent.layout.height))}>
        {children}
      </View>
    </View>
  );
}

/** The soft shade under whatever floats over the painting, so white still stands off white clouds; its colour is the scheme's `softShadow`. */
export const FLOATS = { shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3 } as const;

const styles = StyleSheet.create({
  world: { overflow: 'hidden' },
  shade: { position: 'absolute', top: 0, left: 0, right: 0 },
  floor: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  stage: { position: 'absolute', top: 0 },
  foot: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: layout.gutter },
  column: { width: '100%', maxWidth: layout.page, gap: spacing.sm },
});
