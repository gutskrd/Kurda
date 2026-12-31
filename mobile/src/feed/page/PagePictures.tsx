import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import type { LetterPaper } from '@kurda/shared';
import { decorative } from '../../a11y/a11y';
import type { SlideImage } from '../../composer/PostPictures';
import { useI18n } from '../../i18n/I18nContext';
import { PictureStickerLayer, aspectOf } from '../../letters/StickerArt';
import { useDirection } from '../../reports/direction';
import { Picture, fetchAhead } from '../../theme/Picture';
import { PAGE_INK, PictureBed } from '../PaperPage';
import { PRINT, useArrived } from '../sheetLook';
import { DOTS_OVER, PageSlides } from './PageSlides';

/**
 * A post's pictures on its page: each fills the page where hardly anything of it is lost, and otherwise shows whole
 * across the page's width, on the painted ground, in the room between the header and the caption. Several are turned
 * like the pages of an album (PageSlides.tsx).
 */

/** The most of a picture that may be cut away for it to fill the page. */
const LOST_MOST = 0.14;
/** Of what is cut off a picture taller than its room, the share taken from its top: faces are in the upper half. */
const LOST_ABOVE = 0.3;

/** Where a picture of `ratio` (width by height) stands on a page of this size, and in the room left free on it. */
function boxFor(ratio: number, page: { width: number; height: number }, room: { top: number; bottom: number }): { top: number; width: number; height: number; fills: boolean } {
  const pageRatio = page.width / page.height;
  const kept = Math.min(ratio / pageRatio, pageRatio / ratio);
  if (kept >= 1 - LOST_MOST) return { top: 0, width: page.width, height: page.height, fills: true };
  const free = page.height - room.top - room.bottom;
  const height = page.width / ratio;
  // A picture taller than its room lies behind the caption, which has its own shade.
  const over = Math.max(0, height - (page.height - room.top));
  return { top: Math.round(room.top + Math.max(0, (free - height) / 2) - over * LOST_ABOVE), width: page.width, height: Math.round(height), fills: false };
}

const ratioOf = (image: SlideImage): number => (image.width && image.height ? image.width / image.height : 3 / 4);
/** The same for one of a post's pictures. */
export function pictureBox(image: SlideImage, page: { width: number; height: number }, room: { top: number; bottom: number }): { top: number; width: number; height: number } {
  const { top, width, height } = boxFor(ratioOf(image), page, room);
  return { top, width, height };
}

/** One picture where it stands on its page, with the stickers on it and the shade under the page's buttons. */
export function PagePicture({
  image,
  index: i,
  width,
  height,
  room,
  rail,
  place,
  onLoad,
}: {
  image: SlideImage;
  index: number;
  width: number;
  height: number;
  room: { top: number; bottom: number };
  rail: boolean;
  /** What it is called where nobody described it. */
  place: string;
  onLoad: () => void;
}): React.JSX.Element | null {
  const dir = useDirection();
  if (!image.url || image.state === 'removed') return null;
  const box = pictureBox(image, { width, height }, room);
  return (
    <View style={{ position: 'absolute', top: box.top, width: box.width, height: box.height, overflow: 'hidden' }}>
      <Picture uri={image.url} small={image.small} fade style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={image.alt?.trim() || place} onLoad={onLoad} testID={`page-picture-${i}`} />
      <PictureStickerLayer stickers={image.stickers} uri={image.url} aspect={aspectOf(image)} fit="cover" box={{ width: box.width, height: box.height }} />
      {/* Behind the page's buttons, so they read on a bright picture. */}
      {rail ? (
        <View pointerEvents="none" {...decorative()} style={[styles.side, { top: height * 0.32 - box.top, height: height * 0.7 }, dir.rtl ? { left: -SHADE } : { right: -SHADE }]}>
          <SvgXml xml={SIDE} width="100%" height="100%" />
        </View>
      ) : null}
    </View>
  );
}

export function PagePictures({
  images,
  width,
  height,
  room,
  near,
  front,
  under,
  rail = true,
  dots: dotsAt,
  land,
  onShown,
}: {
  images: readonly SlideImage[];
  width: number;
  height: number;
  room: { top: number; bottom: number };
  /** The page is the one shown or beside it; further away nothing is loaded. */
  near: boolean;
  /** The post is the one on screen. */
  front: boolean;
  /** The album paper each of several lies on, which turns with it. */
  under: LetterPaper;
  /** Buttons stand at the page's side, so there is shade for them. */
  rail?: boolean;
  /** Where the dots of several pictures stand, from the top, rather than in the page's room; null for none. */
  dots?: number | null;
  /** The one to go to at once, each time another is given. */
  land?: { at: number } | null;
  /** Told which of them is shown. */
  onShown?: (index: number) => void;
}): React.JSX.Element {
  const dots = dotsAt === undefined ? room.top - DOTS_OVER : dotsAt;
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const { arrived, onArrived } = useArrived();
  useEffect(() => {
    if (near) fetchAhead([images[index + 1]?.url]);
  }, [images, index, near]);

  const slide = (image: SlideImage, i: number): React.JSX.Element => (
    <View style={{ width, height }}>
      {images.length > 1 ? <PictureBed paper={under} /> : null}
      <PagePicture image={image} index={i} width={width} height={height} room={room} rail={rail} place={t('composer.picture.label', { n: i + 1, total: images.length })} onLoad={() => onArrived(i)} />
    </View>
  );
  if (images.length === 1) return slide(images[0]!, 0);
  return (
    <PageSlides
      items={images}
      keyOf={(image, i) => `${i}-${image.url ?? 'gone'}`}
      slide={slide}
      width={width}
      height={height}
      dots={dots}
      ink={PAGE_INK.light}
      look={PRINT}
      front={front}
      ready={arrived}
      changed={images}
      land={land}
      onShown={(now) => {
        setIndex(now);
        onShown?.(now);
      }}
      testID="page-pictures"
    />
  );
}

/** Half of it stands past the picture's edge, so it has no edge of its own anywhere. */
const SHADE = 116;
const SIDE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><radialGradient id="page-side"><stop offset="0" stop-color="#000" stop-opacity="0.36"/><stop offset="0.5" stop-color="#000" stop-opacity="0.24"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><rect width="100" height="100" fill="url(#page-side)"/></svg>';

const styles = StyleSheet.create({
  side: { position: 'absolute', width: SHADE * 2 },
});
