import { memo, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { PICTURE_W, isAnySticker, isOwnSticker, ownStickerPath, stickerLabel, stickerSays, type AnySticker, type OwnSticker, type PaperSticker, type PicturedSticker } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { apiUrl } from '../api/env';
import type { Translate } from '../api/errors';
import type { TranslationKey } from '../i18n/translations';
import { Icon } from '../theme/Icon';
import { Picture } from '../theme/Picture';
import { useTheme } from '../theme/ThemeProvider';
import { STICKER_FILES } from './stickerFiles';
import { pictureFrame, type StickerFrame } from './stickerKit';

/**
 * Stickers as they are seen: one sticker's picture (stickerFiles.ts), its name in the reader's language, and the layer of
 * stickers a sheet or a picture carries when read. While reading they are decoration, hidden from screen
 * readers and from touches, so the words and the picture under them are what is read and tapped.
 */

/** Hidden from screen readers; written out here since the sheet (PaperSheet.tsx) draws these layers itself. */
const HIDDEN = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

/**
 * One sticker's picture, `size` points square. One somebody made comes from the server and may be gone: then nothing is
 * drawn, or, where the sticker was all that was said, a faint `mark` of one.
 */
export const StickerArt = memo(function StickerArt({ kind, size, mark = false }: { kind: AnySticker; size: number; mark?: boolean }): React.JSX.Element | null {
  if (isOwnSticker(kind)) return <MadeArt sticker={kind} size={size} mark={mark} />;
  return <Image source={STICKER_FILES[kind]} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: size, height: size }} />;
});

function MadeArt({ sticker, size, mark }: { sticker: OwnSticker; size: number; mark: boolean }): React.JSX.Element | null {
  const { colors } = useTheme();
  const [gone, setGone] = useState<OwnSticker | null>(null);
  if (gone !== sticker) return <Picture uri={`${apiUrl()}${ownStickerPath(sticker)}`} fit="contain" onError={() => setGone(sticker)} style={{ width: size, height: size }} />;
  if (!mark) return null;
  return (
    <View {...decorative()} style={[styles.gone, { width: size, height: size }]}>
      <Icon name="sticker" size={size * 0.4} color={colors.textSecondary} />
    </View>
  );
}

/** The name of each sticker that shows something; one with words on it is called by those. */
const STICKER_NAME: Readonly<Record<PicturedSticker, TranslationKey>> = {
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
  logo: 'letters.sticker.name.logo',
  logoNewroz: 'letters.sticker.name.logoNewroz',
  logoYelda: 'letters.sticker.name.logoYelda',
  logoZiman: 'letters.sticker.name.logoZiman',
  logoAla: 'letters.sticker.name.logoAla',
  logoBehar: 'letters.sticker.name.logoBehar',
  logoBerf: 'letters.sticker.name.logoBerf',
  logoXew: 'letters.sticker.name.logoXew',
  logoSev: 'letters.sticker.name.logoSev',
  three: 'letters.sticker.name.three',
  threeCut: 'letters.sticker.name.threeCut',
  hamo: 'letters.sticker.name.hamo',
  xezo: 'letters.sticker.name.xezo',
  peek: 'letters.sticker.name.peek',
  peekHamo: 'letters.sticker.name.peekHamo',
  peekXezo: 'letters.sticker.name.peekXezo',
  daisyPrint: 'letters.sticker.name.daisyPrint',
  lily: 'letters.sticker.name.lily',
  tulips: 'letters.sticker.name.tulips',
  bouquetNews: 'letters.sticker.name.bouquetNews',
  bouquetPainted: 'letters.sticker.name.bouquetPainted',
  bouquetDaisies: 'letters.sticker.name.bouquetDaisies',
  breathNews: 'letters.sticker.name.breathNews',
  daisyScrap: 'letters.sticker.name.daisyScrap',
  lineFlowers: 'letters.sticker.name.lineFlowers',
  blossoms: 'letters.sticker.name.blossoms',
  fernPage: 'letters.sticker.name.fernPage',
  ladybirds: 'letters.sticker.name.ladybirds',
  goose: 'letters.sticker.name.goose',
  friends: 'letters.sticker.name.friends',
  penguins: 'letters.sticker.name.penguins',
  fawns: 'letters.sticker.name.fawns',
  sleepingFawn: 'letters.sticker.name.sleepingFawn',
  bee: 'letters.sticker.name.bee',
  birds: 'letters.sticker.name.birds',
  gardenBirds: 'letters.sticker.name.gardenBirds',
  paws: 'letters.sticker.name.paws',
  noteLined: 'letters.sticker.name.noteLined',
  noteGrid: 'letters.sticker.name.noteGrid',
  strip: 'letters.sticker.name.strip',
  news: 'letters.sticker.name.news',
  taped: 'letters.sticker.name.taped',
  tape: 'letters.sticker.name.tape',
  kilimTape: 'letters.sticker.name.kilimTape',
  stamp: 'letters.sticker.name.stamp',
  stampFlower: 'letters.sticker.name.stampFlower',
  stampBlock: 'letters.sticker.name.stampBlock',
  stampHeart: 'letters.sticker.name.stampHeart',
  collage: 'letters.sticker.name.collage',
  sealCard: 'letters.sticker.name.sealCard',
  ribbon: 'letters.sticker.name.ribbon',
  laceBow: 'letters.sticker.name.laceBow',
  laceMat: 'letters.sticker.name.laceMat',
  arrowRight: 'letters.sticker.name.arrowRight',
  arrowDown: 'letters.sticker.name.arrowDown',
  arrowTurn: 'letters.sticker.name.arrowTurn',
  crayonHearts: 'letters.sticker.name.crayonHearts',
  pixelHeart: 'letters.sticker.name.pixelHeart',
  starScraps: 'letters.sticker.name.starScraps',
  paperSun: 'letters.sticker.name.paperSun',
  paperStar: 'letters.sticker.name.paperStar',
  smile: 'letters.sticker.name.smile',
  sky: 'letters.sticker.name.sky',
};

export function stickerName(t: Translate, kind: AnySticker): string {
  if (isOwnSticker(kind)) return t('letters.sticker.name.own');
  return stickerSays(kind)?.says ?? (kind in STICKER_NAME ? t(STICKER_NAME[kind as keyof typeof STICKER_NAME]) : stickerLabel(kind));
}

/** Where a sticker sits in its box on screen, centred on its place and turned about it. */
export function stickerBox(s: PaperSticker, frame: StickerFrame): { left: number; top: number; width: number; height: number; transform: { rotate: string }[] } {
  const side = s.size * frame.scale;
  return { left: frame.left + s.x * frame.scale - side / 2, top: frame.top + s.y * frame.scale - side / 2, width: side, height: side, transform: [{ rotate: `${s.turn}deg` }] };
}

/** Stickers as read, over whatever they are stuck on; `frame` maps their units onto this layer. One this app does not know yet is left out. */
export function StickerLayer({ stickers, frame, testID }: { stickers: readonly PaperSticker[]; frame: StickerFrame; testID?: string }): React.JSX.Element | null {
  if (stickers.length === 0 || frame.scale <= 0) return null;
  return (
    <View {...HIDDEN} pointerEvents="none" style={StyleSheet.absoluteFill} testID={testID}>
      {stickers.map((s, i) =>
        isAnySticker(s.kind) ? (
          <View key={i} style={[styles.sticker, stickerBox(s, frame)]}>
            <StickerArt kind={s.kind} size={s.size * frame.scale} />
          </View>
        ) : null,
      )}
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
  gone: { alignItems: 'center', justifyContent: 'center' },
  clip: { position: 'absolute', overflow: 'hidden' },
});
