import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import {
  GARDEN_SHADOW_ALPHA,
  GARDEN_SIDE,
  cloudsBox,
  gardenCamera,
  hillBox,
  hillPicture,
  isOpen,
  layOutGarden,
  squareAt,
  squareCorners,
  squareMiddle,
  thingAt,
  type GardenBox,
  type GardenLevel,
  type GardenPictureName,
  type GardenSpot,
} from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { GARDEN_PICTURE_FILES } from './pictureFiles';

/** A thing the scene draws: where it stands and how it has grown, and its id when it can be tapped. */
export type SceneThing = GardenSpot & { id?: string; pays?: number };

/** The painted pictures bundled with the app, by name. */
export const pictureOf = (name: GardenPictureName) => GARDEN_PICTURE_FILES[name];

/** How a thing that has just grown springs up, as on the website (garden.css `garden-grow`). */
const SPRING_MS = 520;

/** The small round sign over a thing ready to pick. */
const SIGN = 22;

/** A place in the view, in points, which suits a picture or a view alike. */
interface Placed {
  position: 'absolute';
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A screen reader's double tap, answered by the button itself. */
const ACTIVATE = [{ name: 'activate' as const }];

/** Laid down and painted over, never touched or read on its own. */
const UNSEEN = { pointerEvents: 'none' as const, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

/**
 * The garden on its hill above the clouds, as on the website (web/src/garden/GardenScene.tsx): the hill with the land
 * open, the soil beds, every shadow in one layer at one alpha (so overlapping shadows do not darken), the things from
 * the back to the front, and the clouds in front, seen close while the garden is young (shared `gardenCamera`). A
 * thing that can be picked carries a small sign. Given `onThing`, a tap picks the thing painted under the finger, so a
 * tree behind another can still be tapped where it shows, and a screen reader finds each thing as a button; given
 * `onSquare`, the open squares are drawn out and a tap chooses one, for moving a thing.
 */
export function GardenScene({
  level,
  things,
  width,
  label,
  selected,
  grew,
  onThing,
  onSquare,
  thingLabel,
  squareLabel,
}: {
  level: GardenLevel;
  things: readonly SceneThing[];
  /** The scene's width in points; its height follows the painting's shape. */
  width: number;
  label: string;
  selected?: string | null;
  /** ids that have just grown, which spring up once */
  grew?: ReadonlySet<string>;
  onThing?: (id: string) => void;
  onSquare?: (u: number, v: number) => void;
  thingLabel?: (thing: SceneThing) => string;
  squareLabel?: (u: number, v: number) => string;
}): React.JSX.Element {
  const laid = useMemo(() => layOutGarden(things), [things]);
  const view = gardenCamera(level);
  const k = width / view.width;
  const height = view.height * k;
  /** A box in scene units as a place in the view, in points. */
  const placed = (box: GardenBox): Placed => ({
    position: 'absolute',
    left: (box.left - view.left) * k,
    top: (box.top - view.top) * k,
    width: box.width * k,
    height: box.height * k,
  });
  const squares = useMemo(() => {
    const out: Array<[number, number]> = [];
    for (let u = 0; u < GARDEN_SIDE; u++) for (let v = 0; v < GARDEN_SIDE; v++) if (isOpen(u, v, level)) out.push([u, v]);
    return out;
  }, [level]);
  const picking = onThing !== undefined && onSquare === undefined;

  /** Where a finger came down, in scene units. */
  const at = (e: GestureResponderEvent): [number, number] => [view.left + e.nativeEvent.locationX / k, view.top + e.nativeEvent.locationY / k];
  const tap = (e: GestureResponderEvent): void => {
    const [x, y] = at(e);
    if (onSquare) {
      const square = squareAt(x, y);
      if (square && isOpen(square[0], square[1], level)) onSquare(square[0], square[1]);
      return;
    }
    const thing = thingAt(laid, x, y);
    if (thing?.id) onThing?.(thing.id);
  };

  return (
    <View
      style={[styles.scene, { width, height }]}
      // Drawn only to be seen, it is one picture with its words; to be used, its buttons are found one by one.
      accessible={!onThing && !onSquare}
      accessibilityRole={!onThing && !onSquare ? 'image' : undefined}
      accessibilityLabel={label}
      testID="garden-scene"
    >
      <Image {...UNSEEN} source={pictureOf(hillPicture(level))} style={placed(hillBox(level))} />
      {laid.map((p, i) => (p.bed ? <Image {...UNSEEN} key={`bed-${p.thing.id ?? i}`} source={pictureOf('bed')} style={placed(p.bed)} /> : null))}
      <View {...UNSEEN} style={[StyleSheet.absoluteFill, { opacity: GARDEN_SHADOW_ALPHA }]} needsOffscreenAlphaCompositing>
        {laid.map((p, i) => (p.shadow ? <Image key={`shadow-${p.thing.id ?? i}`} source={pictureOf(p.shadow.picture)} style={placed(p.shadow.box)} /> : null))}
      </View>
      {laid.map((p, i) => (
        <Thing
          key={p.thing.id ?? `${p.thing.u},${p.thing.v},${i}`}
          picture={p.picture}
          box={placed(p.box)}
          chosen={p.thing.id !== undefined && selected === p.thing.id}
          springs={p.thing.id !== undefined && grew?.has(p.thing.id) === true}
          sign={p.thing.ready !== true ? null : (p.thing.pays ?? 0) > 0 ? 'gem' : 'gift'}
        />
      ))}
      <Image {...UNSEEN} source={pictureOf('clouds')} style={placed(cloudsBox())} />
      {onSquare ? (
        <Svg {...UNSEEN} style={StyleSheet.absoluteFill} viewBox={`${view.left} ${view.top} ${view.width} ${view.height}`}>
          {squares.map(([u, v]) => (
            <Polygon
              key={`${u},${v}`}
              points={squareCorners(u, v)
                .map(([x, y]) => `${x},${y}`)
                .join(' ')}
              fill="rgba(255, 253, 240, 0.22)"
              stroke="rgba(255, 253, 240, 0.85)"
              strokeWidth={1.5 / k}
            />
          ))}
        </Svg>
      ) : null}

      {/*
        For screen readers: each thing, or each open square, as a button where it stands, answering its own activation
        rather than a tap at its middle, where another thing may be painted in front. A finger meets the layer above.
      */}
      {picking
        ? laid.map((p) => {
            const id = p.thing.id;
            return id ? (
              <Pressable
                key={`a11y-${id}`}
                reach="none"
                accessibilityRole="button"
                accessibilityLabel={thingLabel?.(p.thing)}
                accessibilityState={{ selected: selected === id }}
                accessibilityActions={ACTIVATE}
                onAccessibilityAction={() => onThing?.(id)}
                onPress={() => onThing?.(id)}
                style={placed(p.box)}
                testID={`garden-thing-${id}`}
              />
            ) : null;
          })
        : null}
      {onSquare
        ? squares.map(([u, v]) => {
            const [x, y] = squareMiddle(u, v);
            const side = 24 * k;
            return (
              <Pressable
                key={`a11y-${u},${v}`}
                reach="none"
                accessibilityRole="button"
                accessibilityLabel={squareLabel?.(u, v)}
                accessibilityActions={ACTIVATE}
                onAccessibilityAction={() => onSquare(u, v)}
                onPress={() => onSquare(u, v)}
                style={{ position: 'absolute', left: (x - view.left) * k - side / 2, top: (y - view.top) * k - side / 4, width: side, height: side / 2 }}
                testID={`garden-square-${u}-${v}`}
              />
            );
          })
        : null}
      {onThing || onSquare ? (
        <Pressable accessible={false} importantForAccessibility="no" reach="none" onPress={tap} style={StyleSheet.absoluteFill} testID="garden-touch" />
      ) : null}
    </View>
  );
}

/**
 * One thing standing: springing up once when it has just grown, with a soft light rim when chosen and a sign when ready:
 * a gem for gems to pick, a gift for a tree's crop with none.
 */
function Thing({ picture, box, chosen, springs, sign }: { picture: GardenPictureName; box: Placed; chosen: boolean; springs: boolean; sign: 'gem' | 'gift' | null }): React.JSX.Element {
  const reduce = useReducedMotion();
  const grow = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!springs || reduce) return;
    grow.setValue(0.82);
    Animated.timing(grow, { toValue: 1, duration: SPRING_MS, easing: Easing.out(Easing.back(2.2)), useNativeDriver: true }).start();
  }, [springs, reduce, grow]);
  return (
    <View {...UNSEEN} style={box}>
      {/* The picture's own outline in a pale light, a little larger behind it, rims it without a box. */}
      {chosen ? <Image source={pictureOf(picture)} style={[StyleSheet.absoluteFill, styles.rim]} tintColor="#fffbe8" /> : null}
      <Animated.Image source={pictureOf(picture)} style={[StyleSheet.absoluteFill, styles.picture, { transform: [{ scale: grow }] }]} />
      {sign ? (
        <View style={[styles.sign, { left: box.width / 2 - SIGN / 2, top: -SIGN * 0.7 }]} testID="garden-ready-sign">
          <Icon name={sign} size={14} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { overflow: 'hidden', alignSelf: 'center' },
  picture: { transformOrigin: '50% 92%' },
  rim: { opacity: 0.9, transform: [{ scale: 1.05 }], transformOrigin: '50% 92%' },
  sign: {
    position: 'absolute',
    width: SIGN,
    height: SIGN,
    borderRadius: SIGN / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fffdf5',
    shadowColor: '#12281e',
    shadowOpacity: 0.28,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});
