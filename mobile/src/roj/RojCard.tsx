import { LinearGradient } from 'expo-linear-gradient';
import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { GARDEN_THEME_KINDS, ROJ_CARD_GARDEN, ROJ_CARD_SKY, ROJ_CARD_WORDS, ROJ_H, ROJ_W, VISITORS_SHOWN, knownGarden, rojCardInk, rojCardSvg, type RojCard, type RojItem } from '@kurda/shared';
import type { Translate } from '../api/errors';
import { decorative } from '../a11y/a11y';
import { GardenScene } from '../garden/GardenScene';
import { gardenName } from '../garden/names';
import { animalsOn } from '../garden/visits';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { Text } from '../theme/Text';
import { typography } from '../theme/tokens';
import { faceStyle } from '../writing/faces';
import { FramePainting } from './RojGround';

/**
 * The painted card of something finished or grown: a lesson, a chapter, the whole road, or a garden as it stood. Its
 * name is in Kurdish, large on the sky, with what it is beneath in the reader's own language.
 */

const DONE: Record<Exclude<RojCard['of'], 'garden'>, TranslationKey> = {
  lesson: 'lesson.complete',
  chapter: 'roj.card.chapter',
  road: 'roj.card.road',
};

/** What stands on a card: its Kurdish name, and what it is where that reads differently. */
export function cardWords(t: Translate, card: RojCard, owner?: string): { title: string; line: string | null } {
  if (card.of === 'garden') {
    const { name, meaning } = gardenName(t, owner);
    return { title: name, line: meaning };
  }
  const line = t(DONE[card.of]);
  const title = card.title ?? line;
  return { title, line: line === title ? null : line };
}

const paintings = new Map<string, string>();
function paintingOf({ of, unit, garden }: RojCard): string {
  const theme = garden?.theme;
  const key = `${of}:${theme ?? unit}`;
  let xml = paintings.get(key);
  if (xml === undefined) {
    xml = rojCardSvg({ of, unit, theme });
    paintings.set(key, xml);
  }
  return xml;
}

/** The sky over a garden's scene, a little into its fade so no seam shows. */
const SKY_H = ROJ_CARD_GARDEN.y + 4;
const skyOf = (card: RojCard): string => paintingOf(card).replace(/viewBox="[^"]*"/, `viewBox="0 0 ${ROJ_W} ${SKY_H}"`);

/** What a screen reader says for a Roj: whose or which day `by` names, and what it shows, both sides where there are two. */
export function rojLabel(t: Translate, { kind, card, layers }: Pick<RojItem, 'kind' | 'card'> & Partial<Pick<RojItem, 'layers'>>, by: string, owner?: string): string {
  if (!card) return t(kind === 'words' ? 'roj.a11y.words' : kind === 'video' ? 'roj.a11y.video' : kind === 'rubiru' ? 'roj.a11y.rubiru' : layers?.page ? 'roj.a11y.page' : 'roj.a11y.photo', { name: by });
  const { title, line } = cardWords(t, card, owner);
  return [by, title, line].filter(Boolean).join(', ');
}

/** The letters' heights, in the frame's units. */
const TITLE = 104;
const LINE = 54;

/**
 * The part of the painting a post shows: the wall gives a picture four wide to five tall at most, so the open sky goes
 * and the name moves down to just over the sun.
 */
export const POST_FRAME = { y: 450, h: 1250 } as const;
const POST_WORDS = { ...ROJ_CARD_WORDS, y: POST_FRAME.y + 14, h: 150 } as const;

export const RojCardArt = memo(function RojCardArt({
  card: sent,
  width,
  owner,
  forPost = false,
}: {
  card: RojCard;
  width: number;
  /** Whose garden it is; without one it is the reader's own. */
  owner?: string;
  /** Only the part a post shows. */
  forPost?: boolean;
}): React.JSX.Element {
  const { t } = useI18n();
  const card = useMemo(() => (sent.garden ? { ...sent, garden: knownGarden(sent.garden) } : sent), [sent]);
  // A card keeps one moment, so it always shows the same animals: the newest.
  const animals = useMemo(() => (card.garden ? animalsOn(card.garden, '', card.garden.visitors?.slice(-VISITORS_SHOWN)) : []), [card]);
  const scale = width / ROJ_W;
  const height = ROJ_H * scale;
  const { title, line } = cardWords(t, card, owner);
  const words = forPost ? POST_WORDS : ROJ_CARD_WORDS;
  const ink = { color: rojCardInk({ of: card.of, theme: card.garden?.theme }) };
  const sky = GARDEN_THEME_KINDS[card.garden?.theme ?? 'default'].sky;
  const painting = (
    <View style={[styles.card, { width, height }]} pointerEvents="none" {...decorative()}>
      <FramePainting xml={paintingOf(card)} width={width} />
      {card.garden ? (
        <View style={[styles.garden, { top: ROJ_CARD_GARDEN.y * scale }]}>
          <GardenScene level={card.garden.level} theme={card.garden.theme} things={card.garden.things} tiles={card.garden.tiles} stones={card.garden.stones} visitors={animals} width={width} label="" />
          <LinearGradient colors={[sky, `${sky}00`]} style={[styles.fade, { height: ROJ_CARD_GARDEN.fade * scale }]} />
        </View>
      ) : null}
      {/* A picture taken of the card on Android shows what the scene's box cuts off, clouds behind the name among it. */}
      {card.garden && forPost ? <SvgXml xml={skyOf(card)} width={width} height={SKY_H * scale} style={styles.sky} /> : null}
      <View style={[styles.words, { left: words.x * scale, top: words.y * scale, width: words.w * scale, height: words.h * scale }]}>
        <Text allowFontScaling={false} numberOfLines={forPost ? 1 : 2} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.title, ink, faceStyle('clean', title, TITLE * scale)]}>
          {title}
        </Text>
        {line && !forPost ? (
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.line, ink, faceStyle('clean', line, LINE * scale)]}>
            {line}
          </Text>
        ) : null}
      </View>
    </View>
  );
  if (!forPost) return painting;
  return (
    <View style={{ width, height: POST_FRAME.h * scale, overflow: 'hidden' }}>
      <View style={{ marginTop: -POST_FRAME.y * scale }}>{painting}</View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { overflow: 'hidden', backgroundColor: ROJ_CARD_SKY },
  garden: { position: 'absolute', left: 0 },
  fade: { position: 'absolute', left: 0, right: 0, top: 0 },
  sky: { position: 'absolute', left: 0, top: 0 },
  words: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: typography.weights.bold, textAlign: 'center' },
  line: { fontWeight: typography.weights.medium, textAlign: 'center' },
});
