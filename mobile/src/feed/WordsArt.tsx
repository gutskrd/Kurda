import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { DEFAULT_WRITING_FONT, PAGE_GROUND_LOOK, TEXT_LEADING, TITLE_LEADING, fitWords, isRtlText, pageGroundReach, pageGroundSvg, type PageGround, type PageGroundBox, type WordsFit, type WritingFont } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { ArabicScript, Text } from '../theme/Text';
import { typography } from '../theme/tokens';
import { faceStyle, useWritingFaces } from '../writing/faces';
import { wideOnPage } from '../writing/setting';

/**
 * A post's words on their painted page (shared post-page.ts), at any size: the whole screen on Home, a tile on a
 * profile. The words are set as large as the room they are given allows.
 */

/** The ink on a light and on a dark page. */
export const PAGE_INK = { light: '#FFFFFF', dark: '#17242B' } as const;

/** The ink words on this page are written in. */
export const inkOnPage = (ground: PageGround): string => PAGE_INK[PAGE_GROUND_LOOK[ground].ink];

interface PageArtProps extends PageGroundBox {
  ground: PageGround;
  /** The buttons stand on the left, so the painting is turned with them. */
  mirrored?: boolean;
}

/** The painting alone, filling its box, or reaching `beside` past each side of it. */
export const PageArt = memo(function PageArt({ ground, width, height, bed = 0, rail = 0, low = false, beside = 0, mirrored = false }: PageArtProps): React.JSX.Element {
  const xml = useMemo(() => (width > 0 && height > 0 ? pageGroundSvg({ ground, width, height, bed, rail, low, beside }) : null), [ground, width, height, bed, rail, low, beside]);
  const whole = width + 2 * beside;
  return (
    <View style={[{ width: whole, height, marginHorizontal: -beside, backgroundColor: PAGE_GROUND_LOOK[ground].colour }, mirrored && styles.mirrored]} pointerEvents="none" {...decorative()}>
      {xml ? <SvgXml xml={xml} width={whole} height={height} /> : null}
    </View>
  );
});

export interface WordsRoom {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Words that would have to be set smaller than this over the full painting get the low one, and its room. */
const CROWDED = 28;
/** The same on a small tile, as a share of the most. */
const CROWDED_SHARE = 0.8;

interface WordsSet {
  low: boolean;
  top: number;
  bottom: number;
  fit: WordsFit;
}

/** Words at the size their page allows, and whether its painting gives way to them. */
export function settleWords({
  ground,
  title,
  text,
  font = DEFAULT_WRITING_FONT,
  width,
  height,
  bed,
  room,
  most,
  least,
}: {
  ground: PageGround;
  title?: string | null;
  text?: string | null;
  font?: WritingFont;
  width: number;
  height: number;
  bed: number;
  room: WordsRoom;
  most: number;
  least: number;
}): WordsSet {
  const wide = wideOnPage(font, title || text || '');
  const within = (low: boolean): WordsSet => {
    const reach = pageGroundReach(ground, { width, height, bed, low });
    const top = Math.max(room.top, reach.top);
    const bottom = Math.max(room.bottom, bed + reach.foot);
    return { low, top, bottom, fit: fitWords({ title, text, width: (width - room.left - room.right) / wide, height: height - top - bottom, most, least }) };
  };
  const full = within(false);
  const lower = within(true);
  return full.fit.cut || (full.fit.textSize < Math.min(CROWDED, most * CROWDED_SHARE) && full.fit.textSize < lower.fit.textSize) ? lower : full;
}

/** One step down, and how far it may go before the words are cut instead. */
const STEP = 0.94;
const STEPS_MOST = 5;

/**
 * The words as they were settled, in the page's ink and the writer's face. The size was reckoned from how wide the
 * letters are on average, so it is measured once they are set, before anybody sees it, and stepped down where they stand
 * taller than their `room`.
 */
export function SetWords({
  title,
  text,
  fit,
  ink,
  font = DEFAULT_WRITING_FONT,
  room,
}: {
  title?: string | null;
  text?: string | null;
  fit: WordsFit;
  ink: string;
  font?: WritingFont;
  room: number;
}): React.JSX.Element {
  const box = useRef<View>(null);
  const [tight, setTight] = useState({ fit, steps: 0 });
  const steps = tight.fit === fit ? tight.steps : 0;
  const share = STEP ** steps;
  const cut = fit.cut || steps >= STEPS_MOST;
  useLayoutEffect(() => {
    const tall = (box.current as { offsetHeight?: number } | null)?.offsetHeight ?? 0;
    if (tall > room + 1 && steps < STEPS_MOST) setTight({ fit, steps: steps + 1 });
  }, [fit, room, steps]);
  // The writing faces load once on the web preview; on a phone they are always there.
  useWritingFaces();
  const words = (said: string, size: number, leading: number, lines: number, heading: boolean): React.JSX.Element => {
    const rtl = isRtlText(said);
    const line = Math.round(size * leading);
    return (
      <Text
        allowFontScaling={false}
        numberOfLines={lines}
        style={[
          heading ? styles.title : styles.text,
          { color: ink, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' },
          font === DEFAULT_WRITING_FONT ? { fontSize: size, lineHeight: line } : faceStyle(font, said, size, line),
        ]}
      >
        {said}
      </Text>
    );
  };
  return (
    <ArabicScript.Provider value={false}>
      <View ref={box} collapsable={false} style={{ gap: Math.round(fit.size * share * 0.45) }}>
        {title ? words(title.trim(), Math.round(fit.size * share), TITLE_LEADING, Math.max(1, fit.titleLines + 1), true) : null}
        {text ? words(text.trim(), Math.round(fit.textSize * share), TEXT_LEADING, cut ? Math.max(1, fit.textLines) : fit.textLines + 3, !title) : null}
      </View>
    </ArabicScript.Provider>
  );
}

export const WordsArt = memo(function WordsArt({
  ground,
  title,
  text,
  font,
  width,
  height,
  bed = 0,
  rail = 0,
  mirrored = false,
  room,
  most,
  least = typography.sizes.text,
}: {
  ground: PageGround;
  title?: string | null;
  text?: string | null;
  /** The face they were written in. */
  font?: WritingFont;
  width: number;
  height: number;
  /** Plain ground at the foot and the buttons' strip, on a whole page (see `PageGroundBox`). */
  bed?: number;
  rail?: number;
  mirrored?: boolean;
  /** What the words leave free on each side, more where the painting stands. */
  room: WordsRoom;
  /** The largest the words are set. */
  most: number;
  least?: number;
}): React.JSX.Element {
  const { left, right, top: above, bottom: below } = room;
  const { fit, low, top, bottom } = useMemo(
    () => settleWords({ ground, title, text, font, width, height, bed, room: { left, right, top: above, bottom: below }, most, least }),
    [ground, title, text, font, width, height, bed, left, right, above, below, most, least],
  );
  return (
    <View style={{ width, height }}>
      <PageArt ground={ground} width={width} height={height} bed={bed} rail={rail} low={low} mirrored={mirrored} />
      <View style={[styles.words, { left, right, top, bottom }]} pointerEvents="none">
        <SetWords title={title} text={text} fit={fit} ink={inkOnPage(ground)} font={font} room={height - top - bottom} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  mirrored: { transform: [{ scaleX: -1 }] },
  words: { position: 'absolute', overflow: 'hidden', justifyContent: 'center' },
  title: { fontWeight: typography.weights.bold },
  text: { fontWeight: typography.weights.medium },
});
