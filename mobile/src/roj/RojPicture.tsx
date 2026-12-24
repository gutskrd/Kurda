import { memo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { ROJ_H, ROJ_W, dayWordKurdish, wordPictureSvg, type RojItem, type RojLayers, type RojText, type RojWord } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useCourseDialect } from '../learn/courseDialect';
import { StickerLayer } from '../letters/StickerArt';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { radii } from '../theme/tokens';
import { faceStyle, useWritingFaces } from '../writing/faces';
import { isPainted, textWidth } from './make';
import { RojCardArt } from './RojCard';
import { INK, RojGroundArt } from './RojGround';
import { RojShots, sidesOf } from './RojShots';

/**
 * One Roj drawn at any width, from the viewer's whole screen to a memory's small cover: a photo, two sides of which one
 * is large and one small (RojShots.tsx), words on a painted ground or a painted card, with what was laid over it.
 * Everything is placed in the frame's own units (shared roj.ts), so it looks the same on every phone.
 */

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

/** Where a thing centred at a place in the frame is laid out: a box round its centre as tall as the frame and `wide` across, turned about it. */
export function around(place: { x: number; y: number; turn?: number }, scale: number, wide = ROJ_W): { left: number; top: number; width: number; height: number; transform: { rotate: string }[] } {
  const width = wide * scale;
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
        <View key={i} style={[styles.around, around(text, scale, textWidth(text))]} pointerEvents="none" {...decorative()}>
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

/** What a kind without a photo is painted on. */
export function RojPaint({ item, width, owner }: { item: Pick<RojItem, 'ground' | 'card'>; width: number; owner?: string }): React.JSX.Element {
  return item.card ? <RojCardArt card={item.card} width={width} owner={owner} /> : <RojGroundArt ground={item.ground ?? 'meadow'} width={width} />;
}

/**
 * A Roj as a still picture `width` wide: a cover, a kept day, a neighbour in the viewer. `owner` names whose garden a card
 * shows, unless it is the reader's, and `one` leaves out the small side, where it would be too small to see.
 */
export const RojStill = memo(function RojStill({
  item,
  width,
  owner,
  one = false,
}: {
  item: Pick<RojItem, 'kind' | 'picture' | 'ground' | 'card' | 'layers'> & { face?: string | null };
  width: number;
  owner?: string;
  one?: boolean;
}): React.JSX.Element {
  const scale = width / ROJ_W;
  const sides = sidesOf(item);
  // Words that are looked at first hide the photo, and with it what lies over it.
  const words = item.layers.page?.first === true;
  return (
    <View style={[styles.still, { width, height: ROJ_H * scale }]} pointerEvents="none">
      {isPainted(item.kind) ? <RojPaint item={item} width={width} owner={owner} /> : <RojShots sides={one ? sides.slice(words ? -1 : 0).slice(0, 1) : sides} corner={item.layers.corner} scale={scale} swapped={words} />}
      {words ? null : <RojOver layers={item.layers} scale={scale} />}
    </View>
  );
});

const styles = StyleSheet.create({
  still: { overflow: 'hidden', backgroundColor: '#17242B' },
  around: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  words: { textAlign: 'center', fontWeight: '600' },
  card: { alignItems: 'center', backgroundColor: '#FDFEFE' },
  cardWord: { color: '#17242B', fontWeight: '600', paddingHorizontal: 6 },
  held: { opacity: 0.86 },
});
