import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { pageGroundOf, type PostSides as Sides, type WritingFont } from '@kurda/shared';
import type { SlideImage } from '../composer/PostPictures';
import { PictureViewer, type PictureOwner } from '../composer/PictureViewer';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Pressable } from '../theme/Pressable';
import { usePageWidth } from '../theme/pageWidth';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { PostSides } from './PostSides';
import { layOutSides, setBeside, wordsLarge } from './postSides';

/**
 * A post with two sides as a card, on its own page and in a list: the same two as on Home, in a frame as tall as a
 * phone's photo. On the post's own page the small one can be dragged and a tap on the picture shows it full screen; in
 * a list a tap opens the post.
 */

const TALL = 5 / 4;
const ROOM = { top: spacing.ms, bottom: spacing.ms };
const PICTURE_ROOM = { top: 0, bottom: 0 };
const SIDE = { left: spacing.ml, right: spacing.ml };
const FOOT = spacing.ml;
const WORDS_MOST = 40;

export interface SidesCardPost {
  id: string;
  title: string | null;
  text: string | null;
  font: WritingFont;
  images: readonly SlideImage[];
}

/** Words of a post with two sides, set for a card this wide. */
function settle(sides: Sides, { title, text, font }: SidesCardPost, width: number, rtl: boolean): { page: ReturnType<typeof layOutSides>; set: ReturnType<typeof setBeside> } {
  const height = Math.round(width * TALL);
  const page = layOutSides({ width, height, room: ROOM, inset: spacing.ms, rtl });
  return {
    page,
    set: setBeside({ frame: page.frame, room: ROOM, ground: sides.ground, bed: FOOT, title, text, font, width: width - SIDE.left - SIDE.right, most: WORDS_MOST, least: typography.sizes.text }),
  };
}

export function SidesCard({
  sides,
  post,
  by,
  onPress,
  onLongPress,
  onHold,
  after,
}: {
  sides: Sides;
  post: SidesCardPost;
  by?: PictureOwner;
  /** Opening the post, from a list. */
  onPress?: () => void;
  onLongPress?: () => void;
  /** A finger is on the small side, for the page to hold still under it; without it the small side stays where it is. */
  onHold?: (held: boolean) => void;
  /** Under the card, told whether it holds all the words. */
  after?: (cut: boolean) => React.ReactNode;
}): React.JSX.Element {
  const { t } = useI18n();
  const { rtl } = useDirection();
  const [measured, setMeasured] = useState(0);
  const screen = usePageWidth();
  const width = measured || Math.max(1, screen - 2 * layout.gutter);
  const { page, set } = useMemo(() => settle(sides, post, width, rtl), [sides, post, width, rtl]);
  const [turned, setTurned] = useState(false);
  const [viewing, setViewing] = useState(false);
  const large = wordsLarge(sides, turned);
  const opens = onPress ?? (large ? undefined : () => setViewing(true));
  return (
    <>
      <View style={[styles.card, { height: page.frame.height }]} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)} testID="post-sides">
        <PostSides
          sides={sides}
          words={post}
          set={set}
          layout={page}
          images={post.images}
          room={PICTURE_ROOM}
          side={SIDE}
          bed={FOOT}
          mirrored={rtl}
          under={pageGroundOf(post.id, { under: 'pictures' })}
          wordsLarge={large}
          onSwap={() => {
            haptic('select');
            setTurned((was) => !was);
          }}
          dots={page.frame.height - spacing.ml}
          onHold={onHold}
          within={(of) => (
            <Pressable
              onPress={opens}
              onLongPress={onLongPress}
              disabled={!opens && !onLongPress}
              accessible={opens !== undefined}
              accessibilityRole="button"
              accessibilityLabel={[post.title, post.text].filter(Boolean).join('. ')}
              accessibilityHint={onPress ? t('memes.openPost') : t('pictures.openFull')}
              style={StyleSheet.absoluteFill}
              testID="post-sides-open"
            >
              {of}
            </Pressable>
          )}
        />
      </View>
      {after?.(set.fit.cut)}
      {viewing ? <PictureViewer images={post.images} start={0} by={by} onClose={() => setViewing(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', borderRadius: radii.lg, overflow: 'hidden' },
});
