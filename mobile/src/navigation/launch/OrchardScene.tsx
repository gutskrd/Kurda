import { useMemo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  BOUGH_LEAVES,
  BOUGH_ROOT,
  BOUGH_TWIG,
  BOUGH_VIEW,
  CRUMB_VIEW,
  LEAF_VIEW,
  TWIG_VIEW,
  appleTwig,
  boughWood,
  characterArt,
  crumb,
  cropBox,
  foldedLeaf,
  launchApple,
} from '@kurda/shared';
import { SpeakingCharacter } from '../../characters/SpeakingCharacter';
import { useNameLetters } from '../../theme/HevaloName';
import { AnimatedText } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { pointOrigin, shareOrigin } from '../../theme/turnPoint';
import { POINT, fontScaleCap, typography } from '../../theme/tokens';
import { ACTOR, APPLE_AT, ORCHARD, noteTop, type Orchard, type OrchardTracks } from './orchard';
import type { Track } from './track';

const WHOLE = cropBox(characterArt('hevalo'), 'full');
const HALF = cropBox(characterArt('hevalo'), 'half');

/** One leaf, held by its stem at `left`, `top` in its parent and turned round it. */
function Leaf({ xml, long, left = 0, top = 0, style }: { xml: string; long: number; left?: number; top?: number; style: object }): React.JSX.Element {
  const high = (long * LEAF_VIEW.h) / LEAF_VIEW.w;
  return (
    <Animated.View style={[styles.leaf, { left, top: top - high / 2, width: long, height: high }, style]}>
      <SvgXml xml={xml} width={long} height={high} />
    </Animated.View>
  );
}

/**
 * Hevalo, the bough with the apple, what falls from it and the name, for the opening that plays (LaunchOrchard.tsx, which
 * owns the clock). A file of its own, since it works out his whole drawing and most openings never show it.
 */
export function OrchardScene({
  page,
  tracks: o,
  still,
  clock,
  shown,
  leave,
  waiting,
  look,
  eating,
}: {
  page: Orchard;
  tracks: OrchardTracks;
  still: boolean;
  clock: Animated.Value;
  /** The still scene over the splash's picture. */
  shown: Animated.Value;
  leave: Animated.Value;
  waiting: Animated.Value;
  look: { x: number; y: number } | null;
  eating: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const letters = useNameLetters();
  const { scale, top, size, line, width } = page;
  const away = useMemo(() => {
    const over = (from: number, to: number, a: number, b: number) => leave.interpolate({ inputRange: [from, to], outputRange: [a, b], extrapolate: 'clamp' });
    return {
      words: { opacity: over(0, 0.3, 1, 0) },
      him: still ? { opacity: over(0, 1, 1, 0) } : { transform: [{ translateX: over(0, 0.8, 0, -width) }] },
      bough: still ? { opacity: over(0, 1, 1, 0) } : { transform: [{ translateX: over(0.08, 1, 0, -width * 1.1) }] },
    };
  }, [leave, still, width]);
  const scene = useMemo(() => {
    const plain = (t: Track) => clock.interpolate({ ...t, extrapolate: 'clamp' });
    const degrees = (t: Track) => clock.interpolate({ inputRange: t.inputRange, outputRange: t.outputRange.map((v) => `${v}deg`), extrapolate: 'clamp' });
    const slogan = (from: number, to: number) => clock.interpolate({ inputRange: [ORCHARD.slogan, ORCHARD.slogan + 260], outputRange: [from, to], extrapolate: 'clamp' });
    return {
      him: { transform: [{ translateX: plain(o.him.x) }, { translateY: plain(o.him.y) }, { rotate: degrees(o.him.lean) }, { scaleY: plain(o.him.stretch) }] },
      bough: { transform: [{ translateX: plain(o.bough.x) }, { rotate: degrees(o.bough.turn) }] },
      twig: { transform: [{ rotate: degrees(o.twig) }] },
      leaves: o.leaves.map((l) => ({ transform: [{ rotate: degrees(l) }] })),
      apple: [{ opacity: plain(o.whole) }, { opacity: plain(o.bitten) }],
      crumbs: o.crumbs.map((c) => ({ kind: c.kind, long: c.long, style: { opacity: plain(c.seen), transform: [{ translateX: plain(c.x) }, { translateY: plain(c.y) }, { rotate: degrees(c.turn) }] } })),
      falling: o.falling.map((l) => ({
        long: l.long,
        tone: l.tone,
        style: { opacity: plain(l.seen), transform: [{ translateX: plain(l.x) }, { translateY: plain(l.y) }, { rotate: degrees(l.turn) }, { scaleY: plain(l.flip) }] },
      })),
      name: { opacity: plain(o.name.seen), transform: [{ translateY: plain(o.name.y) }] },
      slogan: { opacity: slogan(0, 1), transform: [{ translateY: slogan(8, 0) }] },
      told: { opacity: waiting.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' }) },
    };
  }, [clock, o, waiting]);
  const art = useMemo(
    () => ({
      wood: boughWood(),
      twig: appleTwig(),
      leaf: [foldedLeaf(0), foldedLeaf(1)],
      apple: [launchApple(false, 'launch-whole'), launchApple(true, 'launch-bitten')],
      crumb: { flesh: crumb('flesh'), skin: crumb('skin') },
    }),
    [],
  );

  // His drawing whole, its half standing `ACTOR.high` high on the point he leans about.
  const unit = (ACTOR.high * scale) / HALF.h;
  const him = { left: ACTOR.x * scale - (WHOLE.w * unit) / 2, top: ACTOR.y * scale - (HALF.y + HALF.h - WHOLE.y) * unit };
  const box = (v: { x: number; y: number; w: number; h: number }, x = 0, y = 0) => ({ left: (v.x + x) * scale, top: (v.y + y) * scale, width: v.w * scale, height: v.h * scale });
  const wood = box(BOUGH_VIEW);
  const twig = box(TWIG_VIEW, BOUGH_TWIG.x, BOUGH_TWIG.y);
  const apple = box(APPLE_AT);
  return (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.stage, { top }, still && { opacity: shown }]} testID="launch-scene">
          <Animated.View style={[styles.point, away.him]}>
            <Animated.View style={[styles.at, him, { transformOrigin: pointOrigin((WHOLE.w * unit) / 2, (HALF.y + HALF.h - WHOLE.y) * unit) }, scene.him]} testID="launch-hero">
              <SpeakingCharacter speaker="hevalo" player={null} playing={false} source={null} crop="full" size={WHOLE.w * unit} gaze={look} cue={eating ? { act: 'browse', at: 1 } : null} />
            </Animated.View>
          </Animated.View>
          {/* The bough is in front of him, his antlers up behind its leaves. */}
          <Animated.View style={[styles.point, away.bough]}>
            <Animated.View style={[styles.point, { transformOrigin: pointOrigin(BOUGH_ROOT.x * scale, BOUGH_ROOT.y * scale) }, scene.bough]} testID="launch-bough">
              <Animated.View style={[styles.point, { transformOrigin: pointOrigin(BOUGH_TWIG.x * scale, BOUGH_TWIG.y * scale) }, scene.twig]}>
                <View style={[styles.at, twig]}>
                  <SvgXml xml={art.twig} width={twig.width} height={twig.height} />
                </View>
                {art.apple.map((xml, i) => (
                  <Animated.View key={i} style={[styles.at, apple, scene.apple[i]!]}>
                    <SvgXml xml={xml} width={apple.width} height={apple.height} />
                  </Animated.View>
                ))}
              </Animated.View>
              <View style={[styles.at, wood]}>
                <SvgXml xml={art.wood} width={wood.width} height={wood.height} />
              </View>
              {BOUGH_LEAVES.map((l, i) => (
                <Leaf key={i} xml={art.leaf[l.tone]!} long={l.long * scale} left={l.x * scale} top={l.y * scale} style={scene.leaves[i]!} />
              ))}
            </Animated.View>
          </Animated.View>
        </Animated.View>
        {still ? null : (
          <Animated.View style={[styles.point, away.words]}>
            {scene.crumbs.map((c, i) => (
              <Animated.View key={i} style={[styles.point, c.style]}>
                <SvgXml xml={art.crumb[c.kind]} width={c.long} height={(c.long * CRUMB_VIEW.h) / CRUMB_VIEW.w} />
              </Animated.View>
            ))}
            {scene.falling.map((l, i) => (
              <Leaf key={i} xml={art.leaf[l.tone]!} long={l.long} style={l.style} />
            ))}
          </Animated.View>
        )}
      </View>
      <Animated.View style={[StyleSheet.absoluteFill, away.words]} pointerEvents="none">
        <Animated.View style={[StyleSheet.absoluteFill, still && { opacity: shown }]}>
          <AnimatedText
            accessibilityRole="header"
            allowFontScaling={false}
            style={[styles.name, { top: line - size * RISE, color: colors.primary, fontSize: size, lineHeight: size * LEADING }, letters, scene.name]}
            testID="launch-name"
          >
            Hevalo
          </AnimatedText>
          <Animated.View style={[StyleSheet.absoluteFill, scene.told]}>
            <AnimatedText maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.slogan, { top: noteTop(page), color: colors.textSecondary }, scene.slogan]} testID="launch-slogan">
              Jiyan bi kurdî xweştire
            </AnimatedText>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </>
  );
}

/** A line of the lettering, and how far down it its letters stand, as shares of its size. */
const LEADING = 1.2;
const RISE = 0.95;

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  stage: { position: 'absolute', left: 0, right: 0, height: 0 },
  point: POINT,
  // A leaf turns round its stem.
  leaf: { position: 'absolute', transformOrigin: shareOrigin(0, 0.5) },
  name: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontWeight: typography.weights.bold },
  slogan: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: typography.sizes.text },
});
