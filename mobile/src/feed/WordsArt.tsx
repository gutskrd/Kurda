import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { PAGE_GROUND_LOOK, TEXT_LEADING, TITLE_LEADING, fitWords, isRtlText, pageGroundOf, pageGroundReach, pageGroundSvg, type PageGround, type PageGroundBox } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { ArabicScript, Text } from '../theme/Text';
import { typography } from '../theme/tokens';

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

/** The painting alone, filling its box. */
export const PageArt = memo(function PageArt({ ground, width, height, bed = 0, rail = 0, low = false, mirrored = false }: PageArtProps): React.JSX.Element {
  const xml = useMemo(() => (width > 0 && height > 0 ? pageGroundSvg({ ground, width, height, bed, rail, low }) : null), [ground, width, height, bed, rail, low]);
  return (
    <View style={[{ width, height, backgroundColor: PAGE_GROUND_LOOK[ground].colour }, mirrored && styles.mirrored]} pointerEvents="none" {...decorative()}>
      {xml ? <SvgXml xml={xml} width={width} height={height} /> : null}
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

/** Words at the size their page allows, and whether its painting gives way to them. */
function settle({ ground, title, text, width, height, bed, room, most, least }: { ground: PageGround; title?: string | null; text?: string | null; width: number; height: number; bed: number; room: WordsRoom; most: number; least: number }): { low: boolean; top: number; bottom: number; fit: ReturnType<typeof fitWords> } {
  const within = (low: boolean): { low: boolean; top: number; bottom: number; fit: ReturnType<typeof fitWords> } => {
    const reach = pageGroundReach(ground, { width, height, bed, low });
    const top = Math.max(room.top, reach.top);
    const bottom = Math.max(room.bottom, bed + reach.foot);
    return { low, top, bottom, fit: fitWords({ title, text, width: width - room.left - room.right, height: height - top - bottom, most, least }) };
  };
  const full = within(false);
  const lower = within(true);
  return full.fit.cut || (full.fit.textSize < Math.min(CROWDED, most * CROWDED_SHARE) && full.fit.textSize < lower.fit.textSize) ? lower : full;
}

export const WordsArt = memo(function WordsArt({
  postId,
  title,
  text,
  width,
  height,
  bed = 0,
  rail = 0,
  mirrored = false,
  room,
  most,
  least = typography.sizes.text,
}: {
  postId: string;
  title?: string | null;
  text?: string | null;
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
  const ground = pageGroundOf(postId);
  const ink = inkOnPage(ground);
  const { left, right, top: above, bottom: below } = room;
  const { fit, low, top, bottom } = useMemo(
    () => settle({ ground, title, text, width, height, bed, room: { left, right, top: above, bottom: below }, most, least }),
    [ground, title, text, width, height, bed, left, right, above, below, most, least],
  );
  const words = (said: string, size: number, leading: number, lines: number, heading: boolean): React.JSX.Element => {
    const rtl = isRtlText(said);
    return (
      <Text
        allowFontScaling={false}
        numberOfLines={lines}
        style={[
          heading ? styles.title : styles.text,
          { color: ink, fontSize: size, lineHeight: Math.round(size * leading), textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' },
        ]}
      >
        {said}
      </Text>
    );
  };
  return (
    <View style={{ width, height }}>
      <PageArt ground={ground} width={width} height={height} bed={bed} rail={rail} low={low} mirrored={mirrored} />
      <View style={[styles.words, { left, right, top, bottom, gap: Math.round(fit.size * 0.45) }]} pointerEvents="none">
        <ArabicScript.Provider value={false}>
          {title ? words(title.trim(), fit.size, TITLE_LEADING, Math.max(1, fit.titleLines + 1), true) : null}
          {text ? words(text.trim(), fit.textSize, TEXT_LEADING, fit.cut ? fit.textLines : fit.textLines + 2, !title) : null}
        </ArabicScript.Provider>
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
