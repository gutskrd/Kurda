import { useMemo } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import type { GardenDrift as DriftKind } from '@kurda/shared';
import { Endless } from '../theme/Endless';
import { thereAndBack, through, type Round } from '../theme/round';
import { radii } from '../theme/tokens';

/** How many pieces drift for each kind, as on the website: few enough to stay calm, enough to read as weather. */
const PIECES: Record<DriftKind, number> = { petals: 14, leaves: 12, snow: 22, sugar: 14, embers: 14, fireflies: 9, glints: 10 };

/** How long a piece takes to cross, against the shared base time: snow and sugar float, leaves and embers hurry. */
const PACE: Record<DriftKind, number> = { petals: 1, leaves: 0.8, snow: 1.3, sugar: 1.4, embers: 0.6, fireflies: 0.7, glints: 1 };

/** A spread that looks scattered but is the same every time, so nothing jumps when the screen draws again. */
const spread = (n: number, salt: number): number => ((n * 73 + salt * 31) % 97) / 97;

/** Each kind's piece, sized in hundredths of the scene's width, in its colours taken in turn. */
const LOOK: Record<DriftKind, { w: number; h: number; colours: readonly string[]; shape: ViewStyle }> = {
  petals: { w: 1.8, h: 1.2, colours: ['#f9d6e0', '#f3bccc'], shape: { borderTopLeftRadius: radii.pill, borderTopRightRadius: radii.pill, borderBottomRightRadius: radii.pill, borderBottomLeftRadius: 2 } },
  leaves: { w: 2.2, h: 1.3, colours: ['#d9822b', '#b9521f', '#e2a93b'], shape: { borderTopRightRadius: radii.pill, borderBottomLeftRadius: radii.pill } },
  snow: { w: 0.9, h: 0.9, colours: ['rgba(255, 255, 255, 0.92)'], shape: { borderRadius: radii.pill } },
  sugar: { w: 1.3, h: 1.3, colours: ['#f8bcd3', '#b9dbf3', '#fff0c4'], shape: { borderRadius: radii.pill } },
  embers: { w: 0.6, h: 0.6, colours: ['#ffae55', '#ff7d34'], shape: { borderRadius: radii.pill } },
  fireflies: { w: 0.7, h: 0.7, colours: ['#f2f5a4'], shape: { borderRadius: radii.pill, shadowColor: '#f2f5a4', shadowOpacity: 0.55, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } } },
  glints: { w: 1, h: 1, colours: ['#f2f5ff'], shape: { borderRadius: radii.none, overflow: 'hidden' } },
};

/**
 * What drifts over a garden's look, as on the website (web/src/garden/GardenDrift.tsx): petals, leaves, snow or sugar
 * falling and swaying, embers rising and going out, fireflies wandering and glowing, or flakes of crystal turning as
 * they fall. The caller draws it only when motion is welcome.
 */
export function GardenDrift({ kind, width, height }: { kind: DriftKind; width: number; height: number }): React.JSX.Element {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={`garden-drift-${kind}`}>
      {Array.from({ length: PIECES[kind] }, (_, n) => (
        <Piece key={n} kind={kind} n={n} width={width} height={height} />
      ))}
    </View>
  );
}

/** One piece on its own lane and time, starting part of the way through so they never move as one. */
function Piece({ kind, n, width, height }: { kind: DriftKind; n: number; width: number; height: number }): React.JSX.Element {
  const look = LOOK[kind];
  const s = 0.7 + spread(n, 4) * 0.6;
  const unit = width / 100;
  const box = { width: look.w * unit * s, height: look.h * unit * s, backgroundColor: look.colours[n % look.colours.length] };
  const left = spread(n, 1) * width;
  const round = useMemo(() => roundOf(kind, n, width, height), [kind, n, width, height]);
  return (
    <Endless round={round} on phase={spread(n, 3)} style={[styles.lane, { left }]}>
      <View style={[box, look.shape]}>{kind === 'glints' ? <View style={styles.shade} /> : null}</View>
    </Endless>
  );
}

/** The way of one piece across the scene: its own time, its own swing, and out of sight where it begins again. */
function roundOf(kind: DriftKind, n: number, width: number, height: number): Round {
  const ms = Math.round((9 + spread(n, 2) * 9) * 1000 * PACE[kind]);
  const sway = (spread(n, 6) > 0.5 ? 1 : -1) * (8 + spread(n, 7) * 14) * (width / 360);
  // To one side and back three times on its way, beginning and ending on the same one.
  const wave = (moment: number): number => -Math.cos(6 * Math.PI * moment);
  if (kind === 'embers') {
    return { ms, at: (moment) => ({ opacity: through([[0, 0], [0.15, 1], [1, 0]], moment), x: 0.3 * sway * wave(moment), y: height * (1.04 - 0.76 * moment) }) };
  }
  if (kind === 'fireflies') {
    const top = (0.1 + spread(n, 5) * 0.6) * height;
    return {
      ms,
      at: (moment) => ({
        opacity: 1 - 0.75 * thereAndBack(4 * moment + 0.5),
        x: sway * (0.3 - 0.7 * Math.cos(4 * Math.PI * moment)),
        y: top + height * (0.04 * Math.cos(2 * Math.PI * moment) - 0.01),
      }),
    };
  }
  return { ms, at: (moment) => ({ x: sway * wave(moment), y: height * (-0.06 + 1.12 * moment), turn: 30 * wave(moment) }) };
}

const styles = StyleSheet.create({
  lane: { position: 'absolute', top: 0 },
  // The crystal's shaded face: the lower right half, one step darker.
  shade: { position: 'absolute', right: '-50%', bottom: '-50%', width: '100%', height: '100%', backgroundColor: '#b9c6ef', transform: [{ rotate: '45deg' }] },
});
