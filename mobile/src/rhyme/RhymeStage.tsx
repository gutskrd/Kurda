import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path, SvgXml } from 'react-native-svg';
import { RHYME_BIRD, RHYME_BOUGH, RHYME_ENDING, rhymeBirdSvg, rhymeBoughSvg } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { springTo, timing } from '../theme/animate';
import { display } from '../theme/fonts';
import { duration } from '../theme/motion';
import { Text } from '../theme/Text';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { wordDirection, wordLanguage } from '../wordle/WordAnswer';
import type { Dialect } from './matchApi';
import { promptHelp, usePromptMeaning, type FoundRhyme } from './rhymeParts';

/**
 * What a rhyme round is about, as two songbirds tell it on their bough: the first in reading order says the word, and the
 * other waits with the ending a rhyme must share, in its own colour, until it can sing the rhyme just found. The birds take
 * the room there is, so with the keyboard up they are smaller and on the smallest phones only their words stay.
 */
export function RhymeStage({ prompt, dialect, meanings, ending, last }: {
  prompt: string;
  dialect: Dialect | undefined;
  meanings: Parameters<typeof usePromptMeaning>[1];
  ending: string | null | undefined;
  /** The rhyme found last, which the other bird sings. */
  last: FoundRhyme | undefined;
}): React.JSX.Element {
  const { t, digits, rtl } = useI18n();
  const meaning = usePromptMeaning(prompt, meanings);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [words, setWords] = useState(0);
  const measure = (e: LayoutChangeEvent): void => {
    const { width, height } = e.nativeEvent.layout;
    setRoom((was) => (was.width === width && was.height === height ? was : { width, height }));
  };
  const free = room.height - words - spacing.xs;
  const scale = Math.min(room.width / 148, free / (RHYME_BIRD.feet.y + BELOW), MOST);
  const seated = words > 0 && scale >= LEAST;
  return (
    <View style={styles.stage} onLayout={measure}>
      <View style={[styles.words, { flexDirection: rtl ? 'row-reverse' : 'row' }]} onLayout={(e) => setWords(Math.round(e.nativeEvent.layout.height))}>
        <Bubble side={rtl ? 'right' : 'left'} says={prompt} style={styles.half}>
          <View accessible accessibilityLabel={[`${t('games.rhyme.rhymeWith')}: ${prompt}`, meaning, promptHelp(ending, t)].filter(Boolean).join('. ')}>
            <Word word={prompt} ending={ending} dialect={dialect} />
            {meaning ? (
              <Text style={styles.small} numberOfLines={2} maxFontSizeMultiplier={fontScaleCap.heading} testID="rhyme-prompt-meaning">
                {meaning}
              </Text>
            ) : null}
          </View>
        </Bubble>
        {last ? (
          <Bubble side={rtl ? 'left' : 'right'} says={last.word} style={styles.half}>
            <View accessible accessibilityLiveRegion="polite" accessibilityLabel={[last.word, last.points ? `+${last.points}` : last.meaning].filter(Boolean).join(', ')}>
              <Word word={last.word} ending={ending} dialect={dialect} />
              {last.points ? (
                <Text style={[styles.small, styles.points]} maxFontSizeMultiplier={fontScaleCap.heading}>
                  {digits(`+${last.points}`)}
                </Text>
              ) : last.meaning ? (
                <Text style={styles.small} numberOfLines={2} maxFontSizeMultiplier={fontScaleCap.heading} testID="rhyme-hint-meaning">
                  {last.meaning}
                </Text>
              ) : null}
            </View>
          </Bubble>
        ) : ending ? (
          <Bubble side={rtl ? 'left' : 'right'} says="" style={styles.half}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Word word={`…${ending}`} ending={ending} dialect={dialect} />
            </View>
          </Bubble>
        ) : null}
      </View>
      {seated ? <Birds width={room.width + 2 * layout.gutter} scale={scale} says={rtl ? [last?.word ?? '', prompt] : [prompt, last?.word ?? '']} /> : null}
    </View>
  );
}

/** Units of the bough and its leaves under the birds' feet. */
const BELOW = RHYME_BOUGH.height - RHYME_BOUGH.perch;
/** Where each bird stands, as a share of the page from its own side: under the middle of its words. */
const CENTRE = 0.27;
/** Pixels to a unit: the least a bird is still a bird at, and the most on a tall screen. */
const LEAST = 0.9;
const MOST = 3.1;

/** The two birds on their bough, the left one first. Each hops as it says its word. */
function Birds({ width, scale, says }: { width: number; scale: number; says: readonly [string, string] }): React.JSX.Element {
  const id = `rs${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  // Drawn at whole steps of size, so a keyboard sliding up does not draw them anew at every point it moves.
  const step = Math.round(scale * 10) / 10;
  const bough = useMemo(() => rhymeBoughSvg({ width: width / step, scale: step, idPrefix: `${id}b` }), [width, step, id]);
  const birds = useMemo(() => ([0, 1] as const).map((bird) => rhymeBirdSvg({ bird, scale: step, idPrefix: `${id}${bird}` })), [step, id]);
  const wide = RHYME_BIRD.width * step;
  const high = RHYME_BIRD.height * step;
  const foot = high - RHYME_BIRD.feet.y * step;
  return (
    <View
      style={[styles.birds, { height: (RHYME_BIRD.feet.y + BELOW) * step }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="rhyme-birds"
    >
      <View style={[styles.bough, { height: RHYME_BOUGH.height * step }]}>
        <SvgXml xml={bough} width={width} height={RHYME_BOUGH.height * step} />
      </View>
      {birds.map((xml, i) => (
        <Hopper key={i} says={says[i]!} style={[styles.bird, { bottom: BELOW * step - foot, width: wide, height: high }, i === 0 ? { left: width * CENTRE - wide * 0.52 } : { right: width * CENTRE - wide * 0.52 }]}>
          <SvgXml xml={xml} width={wide} height={high} />
        </Hopper>
      ))}
    </View>
  );
}

/** A bird that crouches, springs up as it sings and lands, each time it has something new to say. */
function Hopper({ says, style, children }: { says: string; style: React.ComponentProps<typeof Animated.View>['style']; children: ReactNode }): React.JSX.Element {
  const still = useReducedMotion();
  const up = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still || !says) return;
    up.setValue(0);
    const hop = Animated.sequence([timing(up, -0.35, 90), timing(up, 1, duration.quick), springTo(up, 0, 'bouncy')]);
    hop.start();
    return () => hop.stop();
  }, [says, still, up]);
  const move = {
    transform: [
      { translateY: up.interpolate({ inputRange: [-1, 0, 1], outputRange: [6, 0, -10] }) },
      { scaleY: up.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.86, 1, 1.05] }) },
    ],
  };
  return <Animated.View style={[style, move]}>{children}</Animated.View>;
}

/** A word on a paper card, its tail to the bird under it. It pops in when what it says changes. */
function Bubble({ side, says, style, children }: { side: 'left' | 'right'; says: string; style: React.ComponentProps<typeof Animated.View>['style']; children: ReactNode }): React.JSX.Element {
  const still = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (still || !says) return;
    scale.setValue(0.7);
    const pop = springTo(scale, 1, 'bouncy');
    pop.start();
    return () => pop.stop();
  }, [says, still, scale]);
  return (
    <Animated.View style={[style, { transformOrigin: side === 'left' ? '70% 100%' : '30% 100%', transform: [{ scale }] }]}>
      <View style={styles.card}>{children}</View>
      <Svg width={TAIL.width} height={TAIL.height} viewBox="0 0 22 14" style={[styles.tail, side === 'left' ? styles.tailLeft : styles.tailRight]}>
        <Path d={side === 'left' ? 'M0 0H16L20 13Q8 9 0 0Z' : 'M22 0H6L2 13Q14 9 22 0Z'} fill={PAPER} />
      </Svg>
    </Animated.View>
  );
}

/** A word in ink, with the shared ending in the rhyme's colour when it has it. */
function Word({ word, ending, dialect }: { word: string; ending: string | null | undefined; dialect: Dialect | undefined }): React.JSX.Element {
  const cut = ending && word.endsWith(ending) ? word.length - ending.length : word.length;
  return (
    <Text
      style={[styles.word, wordDirection(dialect)]}
      accessibilityLanguage={wordLanguage(dialect)}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}
      maxFontSizeMultiplier={fontScaleCap.fixedBox}
    >
      {word.slice(0, cut)}
      <Text style={styles.ending}>{word.slice(cut)}</Text>
    </Text>
  );
}

/** The covers' cream paper and the ink on it, the same in both themes. */
export const PAPER = '#fffaf1';
export const PAPER_INK = '#263540';
const PAPER_SOFT = '#5a6670';
const POINTS = '#0f6b36';
const TAIL = { width: 22, height: 14 };

const styles = StyleSheet.create({
  stage: { flex: 1, minHeight: 0, justifyContent: 'center' },
  // Each bird's words over it, so a short word stands above the one who says it and a long one has half the page.
  words: { alignItems: 'flex-end', gap: spacing.sm },
  half: { flex: 1, minWidth: 0, alignItems: 'center' },
  // The bough goes on past both sides of the page.
  birds: { marginHorizontal: -layout.gutter },
  card: { backgroundColor: PAPER, borderRadius: radii.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minWidth: 88 },
  tail: { marginTop: -1 },
  tailLeft: { marginLeft: spacing.lg },
  tailRight: { marginRight: spacing.lg },
  word: { ...display(typography.sizes.title), color: PAPER_INK, textAlign: 'center' },
  ending: { color: RHYME_ENDING },
  small: { color: PAPER_SOFT, fontSize: typography.sizes.text, lineHeight: 21, textAlign: 'center' },
  points: { color: POINTS, fontWeight: typography.weights.bold },
  bough: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bird: { position: 'absolute', transformOrigin: 'center bottom' },
});
