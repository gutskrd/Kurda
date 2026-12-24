import { useEffect, useRef, useState } from 'react';
import { FlatList, Image, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { slideDots, type FeedImage, type PaperSticker, type PostPictureState } from '@kurda/shared';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from '../theme/Icon';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { heldDim } from '../theme/MotionParts';
import { usePageWidth } from '../theme/pageWidth';
import { haptic } from '../feedback/haptics';
import { HeldChip } from '../pictures/PictureReview';
import { PictureViewer, type PictureOwner } from './PictureViewer';
import { PictureStickerLayer, aspectOf } from '../letters/StickerArt';

/**
 * A post's pictures. One keeps its own shape within limits (a tall photo cut to 4:5, a panorama to 1.91:1); several are
 * a slideshow in one frame, the first one's shape, with the others fitted whole inside it, so a post never changes height
 * as it is swiped. Each picture is its own element for a screen reader, "Picture 3 of 12" and what it shows, never the
 * post's text, which is read just before. On the wall (`wall`) corners are rounder and a tap opens the post; on the
 * post itself a tap opens the picture full screen. The author's own copy marks a picture still being checked, and
 * shows a gap where one was taken down. Stickers stuck on a picture are drawn over it wherever it shows, cut as it is.
 */
const SINGLE_MIN_RATIO = 0.8;
const SINGLE_MAX_RATIO = 1.91;

/**
 * A picture as a slideshow shows it; only the author is sent where each stands, and a taken-down one has no address.
 * `stickers` are those stuck on it, in its own units.
 */
export interface SlideImage extends Omit<FeedImage, 'url'> {
  url: string | null;
  state?: PostPictureState;
  stickers?: readonly PaperSticker[];
}

/** The shape one picture is shown in: its own, kept within the limits; 4:3 when its size is unknown. */
export function singleRatio(image: Pick<FeedImage, 'width' | 'height'>): number {
  if (!image.width || !image.height) return 4 / 3;
  return Math.min(SINGLE_MAX_RATIO, Math.max(SINGLE_MIN_RATIO, image.width / image.height));
}

const shown = (image: SlideImage): image is SlideImage & { url: string } => image.url !== null && image.state !== 'removed';

export function PostPictures({
  images,
  onPress,
  onLongPress,
  by,
  wall = false,
}: {
  images: readonly SlideImage[];
  /** Opening the post (on the wall); left out where the post is already open, where a tap opens the picture full screen. */
  onPress?: () => void;
  /** The post's menu, on a long press on a picture as on the words. */
  onLongPress?: () => void;
  /** Whose pictures they are, said beside them where they fill the screen. */
  by?: PictureOwner;
  /** As the wall shows a post's pictures: inside the page's margins, rounder. */
  wall?: boolean;
}): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [viewing, setViewing] = useState<number | null>(null);
  // where the slideshow should be after the full-screen view closes on another picture
  const [land, setLand] = useState<{ at: number } | null>(null);
  // The picture's width until it is measured, as the slideshow guesses it.
  const guessWidth = Math.min(MAX_WIDTH, usePageWidth() - 2 * layout.gutter);
  if (images.length === 0) return null;
  const total = images.length;

  const tile = (image: SlideImage, i: number, style: object, fit: 'cover' | 'contain', box?: { width: number; height: number }, guess?: { width: number; height: number }) => {
    const position = t('composer.picture.label', { n: i + 1, total });
    const label = total === 1 ? image.alt?.trim() || position : image.alt?.trim() ? `${position}: ${image.alt.trim()}` : position;
    if (!shown(image)) {
      return (
        <View
          key={`${i}-gone`}
          style={[style, styles.gone, { backgroundColor: colors.controlTrack }]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${position}: ${t('picture.removedSlide')}`}
        >
          <Icon name="block" size={28} color={colors.textSecondary} />
          <Text style={[styles.goneText, { color: colors.textSecondary }]}>{t('picture.removedSlide')}</Text>
        </View>
      );
    }
    const picture = (
      <Image
        source={{ uri: image.url }}
        style={styles.fill}
        resizeMode={fit}
        accessible={false}
        accessibilityIgnoresInvertColors
      />
    );
    return (
      <View key={`${i}-${image.url}`} style={[style, { backgroundColor: colors.controlTrack }]}>
        <Pressable
          onPress={onPress ?? (() => setViewing(i))}
          onLongPress={onLongPress}
          // A picture cannot take a fill, so it fades under the finger: the tap is answered before what it opens.
          style={({ pressed }) => [styles.fill, pressed && heldDim]}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={onPress ? t('memes.openPost') : t('pictures.openFull')}
        >
          {picture}
        </Pressable>
        <PictureStickerLayer stickers={image.stickers} uri={image.url} aspect={aspectOf(image)} fit={fit} box={box} guess={guess} testID={`post-picture-${i}-stickers`} />
        {image.state === 'held' ? <HeldChip style={[styles.held, dir.rtl ? styles.heldRight : styles.heldLeft]} /> : null}
      </View>
    );
  };

  return (
    <>
      {total === 1 ? (
        <View style={[styles.box, wall && styles.wall, { aspectRatio: singleRatio(images[0]!) }]}>
          {tile(images[0]!, 0, styles.fill, 'cover', undefined, { width: guessWidth, height: guessWidth / singleRatio(images[0]!) })}
        </View>
      ) : (
        <Slideshow images={images} tile={tile} mirror={dir.row === 'row-reverse'} wall={wall} land={land} />
      )}
      {viewing !== null ? (
        <PictureViewer
          images={images}
          start={viewing}
          by={by}
          onClose={(at) => {
            setViewing(null);
            setLand({ at });
          }}
        />
      ) : null}
    </>
  );
}

/**
 * Several pictures one at a time, swiped page by page, all in the first one's frame. "3/12" in the corner and slim dots
 * along the bottom (a sliding window past seven, `@kurda/shared` slideDots) show where you are; neither is read out,
 * since each picture says it. Each new picture shown gives a light tick. Only the pages near the one shown
 * are drawn, and the next picture is fetched ahead. In right-to-left languages the first picture is on the right.
 */
function Slideshow({
  images,
  tile,
  mirror,
  wall,
  land,
}: {
  images: readonly SlideImage[];
  tile: (image: SlideImage, i: number, style: object, fit: 'cover' | 'contain', box?: { width: number; height: number }) => React.JSX.Element;
  mirror: boolean;
  wall: boolean;
  land: { at: number } | null;
}): React.JSX.Element {
  const { digits } = useI18n();
  // Inside the page's margins: the phone's width less those until the post has been measured.
  const screen = usePageWidth();
  const [measured, setMeasured] = useState(0);
  const width = measured || Math.min(MAX_WIDTH, screen - 2 * layout.gutter);
  const ratio = singleRatio(images[0]!);
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList<SlideImage>>(null);
  const shownAt = useRef(0);
  // a light tick each time another picture becomes the one shown
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width <= 0) return;
    const at = Math.min(images.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)));
    if (at === shownAt.current) return;
    shownAt.current = at;
    haptic('select');
    setIndex(at);
  };

  // the next picture is fetched while this one is looked at, so a swipe never shows an empty frame
  useEffect(() => {
    const next = images[index + 1];
    if (next && shown(next) && typeof Image.prefetch === 'function') void Image.prefetch(next.url).catch(() => undefined);
  }, [images, index]);

  useEffect(() => {
    if (!land || width <= 0) return;
    shownAt.current = land.at;
    setIndex(land.at);
    list.current?.scrollToOffset({ offset: land.at * width, animated: false });
  }, [land, width]);

  return (
    <View style={[styles.box, wall && styles.wall, { aspectRatio: ratio }]} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      <FlatList
        ref={list}
        data={images}
        style={styles.fill}
        horizontal
        pagingEnabled
        inverted={mirror}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(image, i) => `${i}-${image.url ?? 'gone'}`}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item, index: i }) => tile(item, i, { width, height: width / ratio }, 'contain', { width, height: width / ratio })}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={3}
        onScroll={onScroll}
        scrollEventThrottle={32}
      />
      <View style={[styles.counter, mirror ? styles.counterLeft : styles.counterRight]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={styles.counterText}>{digits(`${index + 1}/${images.length}`)}</Text>
      </View>
      <View style={[styles.dots, { flexDirection: mirror ? 'row-reverse' : 'row' }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {slideDots(images.length, index).map((d) => (
          <View key={d.index} style={[styles.dot, d.on ? styles.dotOn : null, d.size === 'near' ? styles.dotNear : d.size === 'far' ? styles.dotFar : null]} />
        ))}
      </View>
    </View>
  );
}

/** On a tablet or a wide window the pictures stop growing where a phone's would. */
const MAX_WIDTH = 560;
// On a picture, whatever its colours or the theme: white on a dimmed pill.
const ON_PICTURE = '#FFFFFF';
const UNDER = 'rgba(0,0,0,0.45)';

const styles = StyleSheet.create({
  // On a tablet or a wide window the pictures stop growing where a phone's would, keeping the shape rather than the
  // height.
  box: { width: '100%', maxWidth: MAX_WIDTH, borderRadius: radii.md, overflow: 'hidden' },
  wall: { borderRadius: radii.lg },
  fill: { width: '100%', height: '100%' },
  gone: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.lg },
  goneText: { fontSize: typography.sizes.text, textAlign: 'center' },
  held: { position: 'absolute', top: spacing.md },
  heldLeft: { left: spacing.md },
  heldRight: { right: spacing.md },
  counter: { position: 'absolute', top: spacing.md, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radii.pill, backgroundColor: UNDER },
  counterRight: { right: spacing.md },
  counterLeft: { left: spacing.md },
  counterText: { color: ON_PICTURE, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  dots: { position: 'absolute', bottom: spacing.sm, alignSelf: 'center', alignItems: 'center', gap: 5, paddingHorizontal: 6, paddingVertical: 5, borderRadius: radii.pill, backgroundColor: UNDER },
  dot: { width: 6, height: 6, borderRadius: radii.pill, backgroundColor: ON_PICTURE, opacity: 0.45 },
  dotOn: { opacity: 1 },
  // a long slideshow's window: smaller toward an end with more beyond it
  dotNear: { transform: [{ scale: 0.75 }] },
  dotFar: { transform: [{ scale: 0.5 }] },
});
