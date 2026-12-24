import { memo, useEffect, useRef, type ReactNode } from 'react';
import { Animated, Image, StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { ROJ_GROUND_COLOUR, ROJ_GROUND_INK, ROJ_H, ROJ_W, dayWordKurdish, rojGroundSvg, wordPictureSvg, type RojGround, type RojInk, type RojItem, type RojLayers, type RojText, type RojWord } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useCourseDialect } from '../learn/courseDialect';
import { StickerLayer } from '../letters/StickerArt';
import { springTo } from '../theme/animate';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { radii } from '../theme/tokens';
import { faceStyle, useWritingFaces } from '../writing/faces';
import { SMALL } from './stage';

/**
 * One Roj drawn at any width, from the viewer's whole screen to a memory's small cover: the photo, a Rûbirû's two
 * pictures (a tap on the small one trades their places) or words on a painted ground, with what was laid over it.
 * Everything is placed in the frame's own units (shared roj.ts), so it looks the same on every phone.
 */

/** The inks a text can have, and what is legible on a plate of each. */
export const INK: Readonly<Record<RojInk, { ink: string; on: string }>> = {
  white: { ink: '#FFFFFF', on: '#17242B' },
  black: { ink: '#17242B', on: '#FFFFFF' },
  sun: { ink: '#F5B23C', on: '#3A2503' },
  leaf: { ink: '#0E7A3E', on: '#FFFFFF' },
  rose: { ink: '#C8344A', on: '#FFFFFF' },
  sea: { ink: '#1F6E8C', on: '#FFFFFF' },
};

const grounds = new Map<RojGround, string>();
function groundXml(ground: RojGround): string {
  let xml = grounds.get(ground);
  if (xml === undefined) {
    xml = rojGroundSvg({ ground, width: ROJ_W, height: ROJ_H });
    grounds.set(ground, xml);
  }
  return xml;
}

/** A painted ground, filling a box of the frame's shape. */
export const RojGroundArt = memo(function RojGroundArt({ ground, width }: { ground: RojGround; width: number }): React.JSX.Element {
  const height = (width * ROJ_H) / ROJ_W;
  return (
    <View style={{ width, height, backgroundColor: ROJ_GROUND_COLOUR[ground] }} {...decorative()}>
      <SvgXml xml={groundXml(ground)} width={width} height={height} />
    </View>
  );
});

/** The ink a text on `ground` starts in: whichever reads on it. */
export const inkFor = (ground: RojGround): RojInk => (ROJ_GROUND_INK[ground] === 'white' ? 'white' : 'black');

/** One text as it is set, without its place: the letters, and the plate behind them when it has one. */
export function RojWords({ text, scale, children }: { text: Omit<RojText, 'x' | 'y' | 'turn'>; scale: number; children?: ReactNode }): React.JSX.Element {
  const size = text.size * scale;
  const { ink, on } = INK[text.ink];
  const plate = text.plate ? { backgroundColor: ink, paddingHorizontal: size * 0.36, paddingVertical: size * 0.16, borderRadius: Math.min(radii.lg, size * 0.4) } : null;
  // Letters without a plate stand on a photo of any brightness, so they carry a soft edge of their opposite.
  const edge = text.plate ? null : { textShadowColor: text.ink === 'white' || text.ink === 'sun' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.55)', textShadowRadius: size * 0.12, textShadowOffset: { width: 0, height: 0 } };
  return (
    <View style={plate}>
      {children ?? (
        <Text allowFontScaling={false} style={[styles.words, faceStyle(text.font, text.text, size), { color: text.plate ? on : ink }, edge]}>
          {text.text}
        </Text>
      )}
    </View>
  );
}

/** Where a thing centred at a place in the frame is laid out: a box as large as the frame round its centre, turned about it. */
export function around(place: { x: number; y: number; turn?: number }, scale: number): { left: number; top: number; width: number; height: number; transform: { rotate: string }[] } {
  const width = ROJ_W * scale * 0.94;
  const height = ROJ_H * scale;
  return { left: place.x * scale - width / 2, top: place.y * scale - height / 2, width, height, transform: [{ rotate: `${place.turn ?? 0}deg` }] };
}

/** The day's word as a painted card, named in the reader's own Kurdish. */
export function RojWordCard({ word, scale }: { word: Pick<RojWord, 'id'>; scale: number }): React.JSX.Element {
  const dialect = useCourseDialect();
  const name = dayWordKurdish(word.id, dialect);
  const side = WORD_SIDE * scale;
  return (
    <View style={[styles.card, { width: side, paddingVertical: 18 * scale, borderRadius: 44 * scale }]}>
      <SvgXml xml={wordXml(word.id)} width={side * 0.66} height={side * 0.66} />
      <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[styles.cardWord, faceStyle('clean', name, 58 * scale)]}>
        {name}
      </Text>
    </View>
  );
}
/** The card's width, in the frame's units. */
export const WORD_SIDE = 300;

const words = new Map<string, string>();
function wordXml(id: RojWord['id']): string {
  let xml = words.get(id);
  if (xml === undefined) {
    xml = wordPictureSvg({ id });
    words.set(id, xml);
  }
  return xml;
}

/** What is laid over the picture. `onWord` makes the word's card a button that says it. */
export function RojOver({ layers, scale, onWord, wordLabel }: { layers: RojLayers; scale: number; onWord?: () => void; wordLabel?: string }): React.JSX.Element {
  // The writing faces load once on the web preview; on a phone they are always there.
  useWritingFaces();
  const card = layers.word ? <RojWordCard word={layers.word} scale={scale} /> : null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={onWord ? 'box-none' : 'none'}>
      <StickerLayer stickers={layers.stickers} frame={{ scale, left: 0, top: 0 }} />
      {layers.texts.map((text, i) => (
        <View key={i} style={[styles.around, around(text, scale)]} pointerEvents="none" {...decorative()}>
          <RojWords text={text} scale={scale} />
        </View>
      ))}
      {layers.word && card ? (
        <View style={[styles.around, around(layers.word, scale)]} pointerEvents="box-none">
          {onWord ? (
            <Pressable onPress={onWord} accessibilityRole="button" accessibilityLabel={wordLabel} testID="roj-word" style={({ pressed }) => pressed && styles.held}>
              {card}
            </Pressable>
          ) : (
            <View pointerEvents="none" {...decorative()}>
              {card}
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}

/** A Rûbirû's or a photo's pictures without what is laid over them. `swapped`: the face is the large one. */
export function RojShots({
  picture,
  face,
  scale,
  swapped = false,
  onSwap,
  swapLabel,
  onLoad,
  onError,
}: {
  picture: string | null;
  face?: string | null;
  scale: number;
  swapped?: boolean;
  /** Makes the small picture a button that trades places with the large one. */
  onSwap?: () => void;
  swapLabel?: string;
  onLoad?: () => void;
  onError?: () => void;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const large = face && swapped ? face : picture;
  const small = face && swapped ? picture : face;
  // Each trade lands with a small spring, so it is seen which picture went where.
  const land = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current || reduce) {
      first.current = false;
      return;
    }
    land.setValue(0.86);
    const run = springTo(land, 1, 'bouncy');
    run.start();
    return () => run.stop();
  }, [swapped, reduce, land]);
  const box = { width: SMALL.width * scale, height: SMALL.height * scale, borderRadius: SMALL.radius * scale };
  return (
    <>
      {large ? <Shot uri={large} style={StyleSheet.absoluteFill} onLoad={onLoad} onError={onError} /> : null}
      {small ? (
        <Animated.View style={[styles.small, { left: SMALL.x * scale, top: SMALL.y * scale, transform: [{ scale: land }] }]}>
          <Pressable
            onPress={onSwap}
            disabled={!onSwap}
            accessibilityRole={onSwap ? 'button' : 'image'}
            accessibilityLabel={swapLabel}
            testID="roj-swap"
            style={({ pressed }) => [box, styles.smallEdge, { borderWidth: Math.max(1, SMALL.edge * scale) }, pressed && styles.held]}
          >
            <Shot uri={small} style={StyleSheet.absoluteFill} />
          </Pressable>
        </Animated.View>
      ) : null}
    </>
  );
}

function Shot({ uri, style, onLoad, onError }: { uri: string; style: StyleProp<ImageStyle>; onLoad?: () => void; onError?: () => void }): React.JSX.Element {
  return <Image source={{ uri }} style={style} resizeMode="cover" fadeDuration={0} onLoad={onLoad} onError={onError} {...decorative()} />;
}

/** A Roj as a still picture `width` wide: a cover, a kept day, a neighbour in the viewer. */
export const RojStill = memo(function RojStill({ item, width }: { item: Pick<RojItem, 'kind' | 'picture' | 'ground' | 'layers'> & { face?: string | null }; width: number }): React.JSX.Element {
  const scale = width / ROJ_W;
  return (
    <View style={[styles.still, { width, height: ROJ_H * scale }]} pointerEvents="none">
      {item.kind === 'words' ? <RojGroundArt ground={item.ground ?? 'meadow'} width={width} /> : <RojShots picture={item.picture} face={item.face} scale={scale} />}
      <RojOver layers={item.layers} scale={scale} />
    </View>
  );
});

const styles = StyleSheet.create({
  still: { overflow: 'hidden', backgroundColor: '#17242B' },
  around: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  words: { textAlign: 'center', fontWeight: '600' },
  card: { alignItems: 'center', backgroundColor: '#FDFEFE' },
  cardWord: { color: '#17242B', fontWeight: '600', paddingHorizontal: 6 },
  small: { position: 'absolute' },
  smallEdge: { overflow: 'hidden', borderColor: '#FFFFFF', backgroundColor: '#17242B' },
  held: { opacity: 0.86 },
});
