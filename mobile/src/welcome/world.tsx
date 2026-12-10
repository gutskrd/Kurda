import { createContext, useContext, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { PALETTES, type Palette } from '../theme/palette';
import { PaletteScope } from '../theme/ThemeProvider';
import type { ColorScheme } from '../theme/appearance';
import { Bees } from './Bees';
import { EASE_FLY, Hive, hover, type Bee, type Point } from './hive';

/**
 * What the welcome's screens share as one evening goes on behind them: the sky's light (dusk to day, and the sun
 * climbing out of the foot of the screen), the bees and which of them is the guide, and what has already been seen, so
 * coming back to a screen finds it as it was left rather than playing again.
 */
export interface World {
  hive: Hive;
  /** 0 is dusk, 1 is the day come up. */
  day: Animated.Value;
  /** 0 is the sun low at the foot, 1 high over the top. */
  sun: Animated.Value;
  /** How bright the sun's glow is. */
  glow: Animated.Value;
  /** The low sun's slow breath while the opening waits for a swipe. */
  breath: Animated.Value;
  /** The bee that shows the way, once there is one. */
  guide: { current: Bee | null };
  /** The opening has played: the welcome comes back already open. */
  opened: { current: boolean };
  /** The oak has grown at the end: coming back to it, it stands grown. */
  grown: { current: boolean };
  /** Which side of the round sign the guide waits on, turning sides as the questions turn. */
  side: { current: 1 | -1 };
}

const WorldContext = createContext<World | null>(null);

export function useWorld(): World {
  const world = useContext(WorldContext);
  if (!world) throw new Error('useWorld must be used within WelcomeWorld');
  return world;
}

/** The welcome's world, where there is one: parts that also stand elsewhere (the questions of the road) ask for it this way. */
export function useMaybeWorld(): World | null {
  return useContext(WorldContext);
}

/**
 * Holds the welcome's world, in the evening's own colours (`SKY_PALETTES`) whatever the app's scheme, with the bees
 * drawn over everything in it. `opened` starts true where the flow opens past the welcome.
 */
export function WelcomeWorld({ opened, children }: { opened: boolean; children: ReactNode }): React.JSX.Element {
  // The world is made once: what has been seen is kept in it from then on.
  const [world] = useState<World>(() => ({
    hive: new Hive(),
    day: new Animated.Value(opened ? 1 : 0),
    sun: new Animated.Value(opened ? 1 : 0),
    glow: new Animated.Value(opened ? 0.15 : 1),
    breath: new Animated.Value(1),
    guide: { current: null },
    opened: { current: opened },
    grown: { current: false },
    side: { current: 1 },
  }));
  return (
    <WorldContext.Provider value={world}>
      <PaletteScope palettes={SKY_PALETTES} scheme="dark">
        <StatusBar style="light" />
        <View style={styles.flex}>
          {children}
          <Bees hive={world.hive} />
        </View>
      </PaletteScope>
    </WorldContext.Provider>
  );
}

/** The guide, made if there is none yet, `L` long, coming on from `from`. */
export function guideBee(world: World, from: Point, L: number): Bee {
  const kept = world.guide.current;
  if (kept && world.hive.bees.includes(kept)) return kept;
  const bee = world.hive.add(from.x, from.y, L, 0);
  world.guide.current = bee;
  return bee;
}

/** The guide flies to hover beside a point in the window, a little above it. */
export function visit(world: World, at: Point, dx = 16, dy = -22): void {
  const bee = world.guide.current;
  if (!bee) return;
  void world.hive.flyTo(bee, hover(at.x + dx, at.y + dy, 6, 3, 2.2), 720, 40, EASE_FLY);
}

/** The colours of everything drawn on the evening sky and its sheet: light words on the dusk, the one green accent. */
function onSky(): Palette {
  const base = PALETTES.dark;
  return {
    ...base,
    primary: '#FFFFFF',
    textPrimary: '#FFFFFF',
    textSecondary: 'rgba(255,255,255,0.66)',
    background: SHEET_FOOT,
    gradient: [SHEET_TOP, SHEET_MIDDLE, SHEET_FOOT],
    surface: 'rgba(255,255,255,0.08)',
    surfaceRaised: 'rgba(255,255,255,0.12)',
    panel: '#3a1a16',
    glassFill: 'rgba(255,255,255,0.08)',
    glassBorder: 'rgba(255,255,255,0.1)',
    controlTrack: 'rgba(255,255,255,0.08)',
    selectedFill: 'rgba(255,255,255,0.14)',
    separator: 'rgba(255,255,255,0.07)',
    chosenFill: 'rgba(255,255,255,0.08)',
    chosenInk: '#FFFFFF',
    chosenEdge: base.accent,
    neutralFill: 'rgba(255,255,255,0.1)',
    neutralLip: 'rgba(0,0,0,0.25)',
    clayBorder: 'rgba(255,255,255,0.1)',
    softShadow: '#140606',
  };
}

/** The sheet the questions stand on: the dusk's red deepening into night. */
export const SHEET_TOP = '#4b1c18';
export const SHEET_MIDDLE = '#2b1311';
export const SHEET_FOOT = '#120b0b';

export const SKY_PALETTES: Record<ColorScheme, Palette> = { light: onSky(), dark: onSky() };

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: SHEET_FOOT },
});
