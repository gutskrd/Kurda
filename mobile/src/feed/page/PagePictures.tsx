import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { slideDots } from '@kurda/shared';
import { decorative } from '../../a11y/a11y';
import type { SlideImage } from '../../composer/PostPictures';
import { haptic } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import { PictureStickerLayer, aspectOf } from '../../letters/StickerArt';
import { useDirection } from '../../reports/direction';
import { Picture, fetchAhead } from '../../theme/Picture';
import { FlatList } from '../../theme/Scroll';
import { radii, spacing } from '../../theme/tokens';

/**
 * A post's pictures on its page: each fills the page where hardly anything of it is lost, and otherwise shows whole
 * across the page's width, on the painted ground, in the room between the header and the caption. Several are swiped
 * sideways, with a dot for each; in a right-to-left language the first is on the right.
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

export function PagePictures({
  images,
  width,
  height,
  room,
  near,
  rail = true,
  dots = room.top - DOTS,
  onShown,
}: {
  images: readonly SlideImage[];
  width: number;
  height: number;
  room: { top: number; bottom: number };
  /** The page is the one shown or beside it; further away nothing is loaded. */
  near: boolean;
  /** Buttons stand at the page's side, so there is shade for them. */
  rail?: boolean;
  /** Where the dots of several pictures stand, from the top. */
  dots?: number;
  /** Told which of them is shown. */
  onShown?: (index: number) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const mirror = dir.row === 'row-reverse';
  const [index, setIndex] = useState(0);
  const at = useRef(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    const now = Math.min(images.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)));
    if (now === at.current) return;
    at.current = now;
    haptic('select');
    setIndex(now);
    onShown?.(now);
  };
  useEffect(() => {
    if (near) fetchAhead([images[index + 1]?.url]);
  }, [images, index, near]);

  const slide = (image: SlideImage, i: number): React.JSX.Element => {
    const box = pictureBox(image, { width, height }, room);
    const place = t('composer.picture.label', { n: i + 1, total: images.length });
    const alt = image.alt?.trim();
    return (
      <View style={{ width, height }}>
        {image.url && image.state !== 'removed' ? (
          <View style={{ position: 'absolute', top: box.top, width: box.width, height: box.height, overflow: 'hidden' }}>
            <Picture uri={image.url} fade style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={alt || place} testID={`page-picture-${i}`} />
            <PictureStickerLayer stickers={image.stickers} uri={image.url} aspect={aspectOf(image)} fit="cover" box={{ width: box.width, height: box.height }} />
            {/* Behind the page's buttons, so they read on a bright picture. */}
            {rail ? (
              <View pointerEvents="none" {...decorative()} style={[styles.side, { top: height * 0.32 - box.top, height: height * 0.7 }, dir.rtl ? { left: -SHADE } : { right: -SHADE }]}>
                <SvgXml xml={SIDE} width="100%" height="100%" />
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };
  if (images.length === 1) return slide(images[0]!, 0);
  return (
    <View style={{ width, height }}>
      <FlatList
        data={images}
        horizontal
        pagingEnabled
        inverted={mirror}
        nestedScrollEnabled
        directionalLockEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(image, i) => `${i}-${image.url ?? 'gone'}`}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item, index: i }) => slide(item, i)}
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        windowSize={3}
        onScroll={onScroll}
        scrollEventThrottle={32}
        testID="page-pictures"
      />
      <View style={[styles.dots, { top: dots, flexDirection: mirror ? 'row-reverse' : 'row' }]} pointerEvents="none" {...decorative()}>
        {slideDots(images.length, index).map((d) => (
          <View key={d.index} style={[styles.dot, d.on && styles.on, d.size === 'near' ? styles.closer : d.size === 'far' ? styles.further : null]} />
        ))}
      </View>
    </View>
  );
}

const DOTS = 14;
/** Half of it stands past the picture's edge, so it has no edge of its own anywhere. */
const SHADE = 116;
const SIDE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><radialGradient id="page-side"><stop offset="0" stop-color="#000" stop-opacity="0.36"/><stop offset="0.5" stop-color="#000" stop-opacity="0.24"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><rect width="100" height="100" fill="url(#page-side)"/></svg>';

const styles = StyleSheet.create({
  side: { position: 'absolute', width: SHADE * 2 },
  dots: { position: 'absolute', left: 0, right: 0, justifyContent: 'center', alignItems: 'center', gap: spacing.xs + 2 },
  dot: { width: 7, height: 7, borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.45)' },
  on: { backgroundColor: '#FFFFFF' },
  closer: { transform: [{ scale: 0.75 }] },
  further: { transform: [{ scale: 0.5 }] },
});
