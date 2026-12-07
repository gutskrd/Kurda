import { memo, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { PICTURE_W, STICKER_LABELS, stickerSvg, type PaperSticker, type StickerKind } from '@kurda/shared';
import type { Translate } from '../api/errors';
import type { TranslationKey } from '../i18n/translations';
import { pictureFrame, type StickerFrame } from './stickerKit';

/**
 * Stickers as they are seen: one sticker's picture (shared art/stickers.ts), its name in the reader's language, and the
 * layer of stickers a sheet or a picture carries when read. While reading they are decoration, hidden from screen
 * readers and from touches, so the words and the picture under them are what is read and tapped.
 */

/** Hidden from screen readers; written out here since the sheet (PaperSheet.tsx) draws these layers itself. */
const HIDDEN = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

/** Each sticker's drawing is made once, whatever number of copies are on screen. */
const drawn = new Map<StickerKind, string>();
export function stickerXml(kind: StickerKind): string {
  let xml = drawn.get(kind);
  if (xml === undefined) {
    xml = stickerSvg({ kind });
    drawn.set(kind, xml);
  }
  return xml;
}

/** One sticker's picture, `size` points square. */
export const StickerArt = memo(function StickerArt({ kind, size }: { kind: StickerKind; size: number }): React.JSX.Element {
  return <SvgXml xml={stickerXml(kind)} width={size} height={size} />;
});

/** Each sticker's name; a sticker added to the shared set before it is named here is called by its English name. */
const STICKER_NAME: Partial<Record<StickerKind, TranslationKey>> = {
  hevalo: 'letters.sticker.name.hevalo',
  streak: 'letters.sticker.name.streak',
  zer: 'letters.sticker.name.zer',
  gift: 'letters.sticker.name.gift',
  chest: 'letters.sticker.name.chest',
  pigeon: 'letters.sticker.name.pigeon',
  book: 'letters.sticker.name.book',
  trophy: 'letters.sticker.name.trophy',
  tea: 'letters.sticker.name.tea',
  saz: 'letters.sticker.name.saz',
  narcissus: 'letters.sticker.name.narcissus',
  pomegranate: 'letters.sticker.name.pomegranate',
  mountains: 'letters.sticker.name.mountains',
  newroz: 'letters.sticker.name.newroz',
  kilim: 'letters.sticker.name.kilim',
  rose: 'letters.sticker.name.rose',
  heart: 'letters.sticker.name.heart',
  star: 'letters.sticker.name.star',
  sparkle: 'letters.sticker.name.sparkle',
  moon: 'letters.sticker.name.moon',
  rainbow: 'letters.sticker.name.rainbow',
  cloud: 'letters.sticker.name.cloud',
};

export function stickerName(t: Translate, kind: StickerKind): string {
  const key = STICKER_NAME[kind];
  return key ? t(key) : STICKER_LABELS[kind];
}

/** Where a sticker sits in its box on screen, centred on its place and turned about it. */
export function stickerBox(s: PaperSticker, frame: StickerFrame): { left: number; top: number; width: number; height: number; transform: { rotate: string }[] } {
  const side = s.size * frame.scale;
  return { left: frame.left + s.x * frame.scale - side / 2, top: frame.top + s.y * frame.scale - side / 2, width: side, height: side, transform: [{ rotate: `${s.turn}deg` }] };
}

/** Stickers as read, over whatever they are stuck on; `frame` maps their units onto this layer. */
export function StickerLayer({ stickers, frame, testID }: { stickers: readonly PaperSticker[]; frame: StickerFrame; testID?: string }): React.JSX.Element | null {
  if (stickers.length === 0 || frame.scale <= 0) return null;
  return (
    <View {...HIDDEN} pointerEvents="none" style={StyleSheet.absoluteFill} testID={testID}>
      {stickers.map((s, i) => (
        <View key={i} style={[styles.sticker, stickerBox(s, frame)]}>
          <StickerArt kind={s.kind} size={s.size * frame.scale} />
        </View>
      ))}
    </View>
  );
}

/** Pictures' shapes as measured, so a picture shown again needs no second look. */
const shapes = new Map<string, number>();

/**
 * A picture's shape (width over height): as known, or measured from its file once. Null until it is known; an image
 * that cannot be read stays unknown.
 */
export function usePictureAspect(uri: string | null | undefined, known?: number | null): number | null {
  const given = known && Number.isFinite(known) && known > 0 ? known : null;
  const [measured, setMeasured] = useState<number | null>(() => (uri ? (shapes.get(uri) ?? null) : null));
  useEffect(() => {
    if (given || !uri) return;
    const kept = shapes.get(uri);
    if (kept) {
      setMeasured(kept);
      return;
    }
    let live = true;
    Image.getSize(
      uri,
      (width, height) => {
        if (!width || !height) return;
        shapes.set(uri, width / height);
        if (live) setMeasured(width / height);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [uri, given]);
  return given ?? measured;
}

/** The shape of a picture whose width and height may be known. */
export const aspectOf = (size: { width?: number | null; height?: number | null }): number | null =>
  size.width && size.height ? size.width / size.height : null;

/**
 * The stickers on one picture, over it as it is shown (`fit`, the picture's own resize mode), so they crop as it
 * crops and end at its edge. Laid over the picture's box, it measures that box unless its size is given (`box`); `guess`
 * stands in until it is measured.
 */
export const PictureStickerLayer = memo(function PictureStickerLayer({
  stickers,
  uri,
  aspect,
  fit,
  box,
  guess,
  testID,
}: {
  stickers: readonly PaperSticker[] | undefined;
  uri?: string | null;
  aspect?: number | null;
  fit: 'contain' | 'cover';
  box?: { width: number; height: number };
  guess?: { width: number; height: number };
  testID?: string;
}): React.JSX.Element | null {
  const [measured, setMeasured] = useState({ width: 0, height: 0 });
  const { width, height } = box ?? (measured.width > 0 ? measured : (guess ?? measured));
  const shape = usePictureAspect(stickers && stickers.length > 0 ? uri : null, aspect);
  const frame = useMemo(() => pictureFrame({ width, height }, shape, fit), [width, height, shape, fit]);
  if (!stickers || stickers.length === 0) return null;
  return (
    <View
      {...HIDDEN}
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={box ? undefined : (e) => setMeasured({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      testID={testID}
    >
      {shape && width > 0 ? (
        // Cut at the picture's own edge, so a sticker hanging over it ends where the picture does.
        <View style={[styles.clip, { left: frame.left, top: frame.top, width: PICTURE_W * frame.scale, height: (PICTURE_W / shape) * frame.scale }]}>
          <StickerLayer stickers={stickers} frame={{ scale: frame.scale, left: 0, top: 0 }} />
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  sticker: { position: 'absolute' },
  clip: { position: 'absolute', overflow: 'hidden' },
});
