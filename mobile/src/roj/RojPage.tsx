import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';
import Moving, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { ROJ_GROUND_COLOUR, ROJ_H, ROJ_W, isRtlText, type RojCorner, type RojGround, type RojPage } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { isUnder } from '../sides/frame';
import { settle } from '../theme/settle';
import { ArabicScript, Text } from '../theme/Text';
import { faceStyle, overFirstLine, pastLines, underLastLine, useWritingFaces } from '../writing/faces';
import { INK, RojGroundArt, WIDER, WideGroundArt, inkFor } from './RojGround';
import { SMALL_PAGE, SMALL_ROOM, beyond, isCentred, setPage, setSmall, type Setting } from './page';
import { SMALL } from './stage';

/**
 * A page of words, the other side of a photo, drawn large over the whole frame and small in its corner. Large, the words
 * stand clear of the photo beside them, and slide out of its way, with the painting behind them, as it goes to another
 * corner. Small, the first of them are set anew on the painting's foot.
 */

/** The letters of a page `size` high, in points, in the ink that reads on its ground. */
export function pageLetters({ text, ground, font }: Pick<RojPage, 'text' | 'ground' | 'font'>, size: number, leading: number): TextStyle {
  const rtl = isRtlText(text);
  const light = inkFor(ground) === 'white';
  return {
    fontWeight: '600',
    ...faceStyle(font, text, size, leading),
    color: INK[inkFor(ground)].ink,
    textAlign: isCentred(text) ? 'center' : rtl ? 'right' : 'left',
    writingDirection: rtl ? 'rtl' : 'ltr',
    // Paler hills and clouds lie behind some of the words.
    ...(light ? { textShadowColor: 'rgba(0,0,0,0.22)', textShadowRadius: size * 0.1, textShadowOffset: { width: 0, height: 0 } } : null),
  };
}

function Words({ page, set, scale, onTall }: { page: Pick<RojPage, 'text' | 'ground' | 'font'>; set: Setting; scale: number; /** told the height they take, in the frame's units */ onTall?: (tall: number) => void }): React.JSX.Element {
  // The writing faces load once on the web preview; on a phone they are always there.
  useWritingFaces();
  const size = set.size * scale;
  return (
    // Already set for its script, and the same whatever language the one who looks reads the app in.
    <ArabicScript.Provider value={false}>
      <Text
        allowFontScaling={false}
        numberOfLines={set.cut ? set.lines : undefined}
        // No word is left alone on the last line.
        textBreakStrategy="balanced"
        lineBreakStrategyIOS="push-out"
        onLayout={onTall ? ({ nativeEvent: { layout } }) => onTall(Math.round((layout.height - overFirstLine(size) - underLastLine(size)) / scale)) : undefined}
        style={[pageLetters(page, size, set.leading * scale), pastLines(size)]}
      >
        {page.text}
      </Text>
    </ArabicScript.Provider>
  );
}

/** The painting goes on past its top and foot, for where it was moved. */
export function Beyond({ ground, scale }: { ground: RojGround; scale: number }): React.JSX.Element {
  const { above, below } = beyond(ground);
  const room = { left: -WIDER * scale, right: -WIDER * scale, height: MOVED * scale };
  return (
    <>
      <View style={[styles.place, room, { bottom: ROJ_H * scale - 1, backgroundColor: above }]} />
      <View style={[styles.place, room, { top: ROJ_H * scale - 1, backgroundColor: below }]} />
    </>
  );
}
/** More than a painting is ever moved. */
const MOVED = 600;

/** The page as the large side. `photo` is the corner the photo stands in, and `wide` paints on past both sides, for a frame that grows. */
export const PageLarge = memo(function PageLarge({ page, photo, scale, wide = false }: { page: RojPage; photo: RojCorner | null; scale: number; wide?: boolean }): React.JSX.Element {
  const { text, ground, font } = page;
  const beside = photo !== null;
  const [tall, setTall] = useState<number>();
  const set = useMemo(() => setPage({ text, ground, font }, beside, tall), [text, ground, font, beside, tall]);
  const under = isUnder(photo);
  /** From words under the photo, 0, to words over it, 1. */
  const goes = useSharedValue(under ? 0 : 1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else goes.set(settle(under ? 0 : 1));
  }, [under, goes]);

  const [from, to] = [set.under, set.over];
  const words = useAnimatedStyle(() => ({ transform: [{ translateY: (from.middle + (to.middle - from.middle) * goes.get() - ROJ_H / 2) * scale }] }));
  const painting = useAnimatedStyle(() => ({ transform: [{ translateY: (from.painting + (to.painting - from.painting) * goes.get()) * scale }] }));
  const width = ROJ_W * scale;
  return (
    <View style={{ width, height: ROJ_H * scale }} pointerEvents="none" {...decorative()}>
      <Moving.View style={[StyleSheet.absoluteFill, painting]}>
        {wide ? <WideGroundArt ground={ground} width={width} /> : <RojGroundArt ground={ground} width={width} page />}
        <Beyond ground={ground} scale={scale} />
      </Moving.View>
      <Moving.View style={[StyleSheet.absoluteFill, styles.words, { paddingHorizontal: set.side * scale }, words]}>
        <Words page={page} set={set} scale={scale} onTall={setTall} />
      </Moving.View>
    </View>
  );
});

/** The page as the small side, filling the small frame inside its edge. */
export const PageSmall = memo(function PageSmall({ page, scale }: { page: RojPage; scale: number }): React.JSX.Element {
  const set = useMemo(() => setSmall(page.text, page.font), [page.text, page.font]);
  const { zoom, foot, middle } = SMALL_PAGE[page.ground];
  const [width, height] = [SMALL.width - 2 * SMALL.edge, SMALL.height - 2 * SMALL.edge];
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: ROJ_GROUND_COLOUR[page.ground] }]} pointerEvents="none" {...decorative()}>
      <View style={[styles.place, { left: (width / 2 - middle * zoom) * scale, top: (height - foot * zoom) * scale }]}>
        <RojGroundArt ground={page.ground} width={ROJ_W * zoom * scale} page />
      </View>
      <View style={[styles.words, styles.place, { left: SMALL_ROOM.side * scale, right: SMALL_ROOM.side * scale, top: SMALL_ROOM.top * scale, height: SMALL_ROOM.height * scale }]}>
        <Words page={{ ...page, text: set.text }} set={set} scale={scale} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  place: { position: 'absolute' },
  words: { justifyContent: 'center' },
});
