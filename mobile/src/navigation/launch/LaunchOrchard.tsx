import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  BOUGH_LEAVES,
  BOUGH_ROOT,
  BOUGH_TWIG,
  BOUGH_VIEW,
  CRUMB_VIEW,
  LEAF_VIEW,
  LOGO_GREEN,
  LOGO_GROUND,
  LOGO_ROOM,
  TWIG_VIEW,
  appleTwig,
  boughWood,
  characterArt,
  crumb,
  cropBox,
  foldedLeaf,
  launchApple,
} from '@kurda/shared';
import DEER from '../../../assets/launch-deer.webp';
import SPLASH from '../../../assets/splash-icon.png';
import { SpeakingCharacter } from '../../characters/SpeakingCharacter';
import { timing } from '../../theme/animate';
import { useDayLogo } from '../../theme/dayLogo';
import { LOGO_FACES } from '../../theme/logoFaces';
import { useNameLetters } from '../../theme/HevaloName';
import { duration } from '../../theme/motion';
import { AnimatedText } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { pointOrigin, shareOrigin } from '../../theme/turnPoint';
import { POINT, fontScaleCap, typography } from '../../theme/tokens';
import { useAnimated } from '../../theme/useAnimated';
import { ACTOR, APPLE_AT, ORCHARD, orchardOf, orchardTracks, type Orchard } from './orchard';
import { LAUNCH, SPLASH_CORNER, SPLASH_DEER, SPLASH_IMAGE_WIDTH, SPLASH_TILE } from './splash';
import type { Track } from './track';

const WHOLE = cropBox(characterArt('hevalo'), 'full');
const HALF = cropBox(characterArt('hevalo'), 'half');
/** Down at the apple, in his drawing's terms, as he peeks and as he bites. */
const AT_APPLE = { x: -0.2, y: 1 } as const;

/** Where everything stands on a page this big. */
export const orchardPage = (width: number, height: number): Orchard => orchardOf(width, height, SPLASH_IMAGE_WIDTH * SPLASH_TILE);

/** Where the line under the name starts. */
export const noteTop = (page: Orchard): number => page.line + page.size * 0.26;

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
 * The opening with the apple (orchard.ts): the lesson road's scene, big. Hevalo peeks out from behind an apple bough at
 * the page's edge and takes one bite of the apple, and the name comes in. One clock on the native side moves all of it,
 * so it stays smooth while the app starts behind it. Until it `plays`, the splash's own picture stands there and nothing else
 * is made, as most openings give way before that; on one of the logo's own days the picture then takes on that day's face
 * for a moment, before he draws back out of it. `leave`
 * runs from 0 to 1 once the app is ready: the name fades and he draws back out the way he came, the bough after him.
 * `waiting` runs from 0 to 1 as what the launch waits on takes the place of the line under the name. `still` is the scene
 * as it ends, fading in, for Reduce Motion. A screen reader hears the name and the line only.
 */
export function LaunchOrchard({
  page,
  still,
  plays,
  leave,
  waiting,
  onDrawn,
}: {
  page: Orchard;
  still: boolean;
  plays: boolean;
  leave: Animated.Value;
  waiting: Animated.Value;
  onDrawn?: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const clock = useAnimated(0);
  /** The still scene over the splash's picture. */
  const shown = useAnimated(0);
  const [icon, setIcon] = useState(true);
  const [look, setLook] = useState<{ x: number; y: number } | null>(null);
  const [eating, setEating] = useState(false);
  // Settled once the scene plays, so a face heard of late never comes in halfway.
  const mood = useDayLogo();
  const [face, setFace] = useState(mood);
  const letters = useNameLetters();
  const read = useRef({ splash: false, tile: still }).current;
  /** A picture has been read, or never will be; both of them, and the splash may go. */
  const drew = (which: 'splash' | 'tile') => () => {
    read[which] = true;
    if (read.splash && read.tile) onDrawn?.();
  };
  const dressed = useAnimated(0);
  useEffect(() => {
    if (!plays) setFace(mood);
  }, [mood, plays]);

  useEffect(() => {
    if (!plays) return;
    if (still) {
      clock.stopAnimation();
      clock.setValue(ORCHARD.end);
      const fade = timing(shown, 1, duration.slow);
      fade.start(({ finished }) => finished && setIcon(false));
      return () => fade.stop();
    }
    const scene = Animated.timing(clock, { toValue: ORCHARD.end, duration: ORCHARD.end, easing: Easing.linear, useNativeDriver: true });
    const wait = face ? LAUNCH.faceMs : 0;
    const run = face ? Animated.sequence([timing(dressed, 1, LAUNCH.faceInMs), Animated.delay(wait - LAUNCH.faceInMs), scene]) : scene;
    run.start();
    const beats: [number, () => void][] = [
      [ORCHARD.look, () => (setLook(AT_APPLE), setEating(true))],
      [ORCHARD.lean, () => setIcon(false)],
      [ORCHARD.bite + 60, () => setLook(null)],
    ];
    const timers = beats.map(([at, go]) => setTimeout(go, wait + at));
    return () => {
      run.stop();
      timers.forEach(clearTimeout);
    };
  }, [clock, dressed, face, plays, shown, still]);

  const { scale, top, size, line, width } = page;
  const away = useMemo(() => {
    const over = (from: number, to: number, a: number, b: number) => leave.interpolate({ inputRange: [from, to], outputRange: [a, b], extrapolate: 'clamp' });
    return {
      icon: { opacity: over(0, 0.5, 1, 0) },
      words: { opacity: over(0, 0.3, 1, 0) },
      him: still ? { opacity: over(0, 1, 1, 0) } : { transform: [{ translateX: over(0, 0.8, 0, -width) }] },
      bough: still ? { opacity: over(0, 1, 1, 0) } : { transform: [{ translateX: over(0.08, 1, 0, -width * 1.1) }] },
    };
  }, [leave, still, width]);
  const scene = useMemo(() => {
    if (!plays) return null;
    const plain = (t: Track) => clock.interpolate({ ...t, extrapolate: 'clamp' });
    const degrees = (t: Track) => clock.interpolate({ inputRange: t.inputRange, outputRange: t.outputRange.map((v) => `${v}deg`), extrapolate: 'clamp' });
    const o = orchardTracks(page);
    const slogan = (from: number, to: number) => clock.interpolate({ inputRange: [ORCHARD.slogan, ORCHARD.slogan + 260], outputRange: [from, to], extrapolate: 'clamp' });
    return {
      splash: {
        opacity: still
          ? shown.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })
          : Animated.multiply(plain(o.splash), dressed.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' })),
      },
      // A new face comes in with a small swell.
      tile: { transform: [{ scale: plain(o.tile.scale) }, { scale: dressed.interpolate({ inputRange: [0, 0.55, 1], outputRange: [1, 1.08, 1] }) }] },
      deer: { transform: [{ translateX: plain(o.tile.deer.x) }, { translateY: plain(o.tile.deer.y) }] },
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
  }, [clock, dressed, page, plays, shown, still, waiting]);
  const art = useMemo(
    () =>
      plays
        ? {
            wood: boughWood(),
            twig: appleTwig(),
            leaf: [foldedLeaf(0), foldedLeaf(1)],
            apple: [launchApple(false, 'launch-whole'), launchApple(true, 'launch-bitten')],
            crumb: { flesh: crumb('flesh'), skin: crumb('skin') },
          }
        : null,
    [plays],
  );

  /** More of him than the tile shows, so he has a neck to draw back. */
  const deer = face
    ? { left: -LOGO_ROOM * page.tile, top: -LOGO_ROOM * page.tile, width: (1 + 2 * LOGO_ROOM) * page.tile, height: (1 + 2 * LOGO_ROOM) * page.tile }
    : { left: 0, top: 0, width: SPLASH_DEER * page.tile, height: SPLASH_DEER * page.tile };
  const tile = { left: (page.width - page.tile) / 2, top: (page.height - page.tile) / 2, width: page.tile, height: page.tile };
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
        {icon ? (
          <Animated.View style={[StyleSheet.absoluteFill, away.icon]}>
            {/* The tile is cut to its own round shape, so he goes back inside it. */}
            {still ? null : (
              <Animated.View
                style={[styles.tile, tile, { borderRadius: SPLASH_CORNER * page.tile, backgroundColor: face ? LOGO_GROUND[face] : LOGO_GREEN }, scene?.tile]}
                testID="launch-icon"
              >
                <Animated.Image source={face ? LOGO_FACES[face] : DEER} resizeMode="stretch" style={[styles.at, deer, scene?.deer]} onLoadEnd={drew('tile')} />
              </Animated.View>
            )}
            {/* The splash's own picture first, so nothing jumps as the app takes over. */}
            <Animated.Image
              source={SPLASH}
              resizeMode="contain"
              style={[styles.at, { width: SPLASH_IMAGE_WIDTH, height: SPLASH_IMAGE_WIDTH, left: (page.width - SPLASH_IMAGE_WIDTH) / 2, top: (page.height - SPLASH_IMAGE_WIDTH) / 2 }, scene?.splash]}
              onLoadEnd={drew('splash')}
              testID="launch-picture"
            />
          </Animated.View>
        ) : null}
        {scene && art ? (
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
        ) : null}
        {scene && art && !still ? (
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
        ) : null}
      </View>
      {scene ? (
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
      ) : null}
    </>
  );
}

/** A line of the lettering, and how far down it its letters stand, as shares of its size. */
const LEADING = 1.2;
const RISE = 0.95;

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  stage: { position: 'absolute', left: 0, right: 0, height: 0 },
  tile: { position: 'absolute', overflow: 'hidden' },
  point: POINT,
  // A leaf turns round its stem.
  leaf: { position: 'absolute', transformOrigin: shareOrigin(0, 0.5) },
  name: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontWeight: typography.weights.bold },
  slogan: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: typography.sizes.text },
});
