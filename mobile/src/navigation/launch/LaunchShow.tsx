import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { LAUNCH_CREST, LAUNCH_MEADOW, launchMeadow, type CharacterReaction } from '@kurda/shared';
import SPLASH from '../../../assets/splash-icon.png';
import { characterLayers } from '../../characters/layers';
import { SpeakingCharacter } from '../../characters/SpeakingCharacter';
import { haptic } from '../../feedback/haptics';
import { AnimatedText, Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { shareOrigin } from '../../theme/turnPoint';
import { typography } from '../../theme/tokens';
import { BeeBody } from '../../welcome/Bees';
import { NAME, SHOW, beeTracks, heroTracks, meadowTrack, pictureTracks, stageOf, type Stage, type Track } from './show';
import { SPLASH_IMAGE_WIDTH } from './splash';

/** Hevalo from his antlers to the tops of his legs, the lower half of it behind the hill. */
const HERO = characterLayers('hevalo', 'half').frame;
const HERO_EYES = characterLayers('hevalo', 'half').eyesAt.y;

/** Where everything stands on a page this big. */
export function launchStage(width: number, height: number): Stage {
  return stageOf(width, height, { w: HERO.w, h: HERO.h, eyes: HERO_EYES }, { ...LAUNCH_MEADOW, crest: LAUNCH_CREST });
}

/**
 * The opening itself (show.ts): the splash picture drops behind a hill, bees bring in the letters of the name, and
 * Hevalo peeks out where it fell and pops up. One clock on the native side moves all of it, so it stays smooth while the app
 * starts behind it. `still` is the scene as it ends, for Reduce Motion. A screen reader hears the name and the line only.
 */
export function LaunchShow({ stage, still }: { stage: Stage; still: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const clock = useRef(new Animated.Value(0)).current;
  const [bees, setBees] = useState(!still);
  const [glad, setGlad] = useState<CharacterReaction | null>(null);

  useEffect(() => {
    if (still) {
      clock.stopAnimation();
      clock.setValue(SHOW.end);
      setBees(false);
      return;
    }
    const run = Animated.timing(clock, { toValue: SHOW.end, duration: SHOW.end, easing: Easing.linear, useNativeDriver: true });
    run.start(({ finished }) => finished && setBees(false));
    const pop = setTimeout(() => {
      haptic('tap');
      setGlad('cheer');
    }, SHOW.pop + 60);
    return () => {
      run.stop();
      clearTimeout(pop);
    };
  }, [clock, still]);

  const scene = useMemo(() => {
    const plain = (t: Track) => clock.interpolate({ ...t, extrapolate: 'clamp' });
    const degrees = (t: Track) => clock.interpolate({ inputRange: t.inputRange, outputRange: t.outputRange.map((v) => `${v}deg`), extrapolate: 'clamp' });
    const picture = pictureTracks(stage);
    const hero = heroTracks(stage);
    return {
      meadow: { transform: [{ translateY: plain(meadowTrack(stage)) }] },
      picture: { transform: [{ translateY: plain(picture.y) }, { rotate: degrees(picture.turn) }, { scaleY: plain(picture.squash) }] },
      hero: { transform: [{ translateY: plain(hero.y) }, { rotate: degrees(hero.turn) }, { scaleY: plain(hero.stretch) }] },
      slogan: {
        opacity: clock.interpolate({ inputRange: [SHOW.slogan, SHOW.slogan + 260], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [{ translateY: clock.interpolate({ inputRange: [SHOW.slogan, SHOW.slogan + 260], outputRange: [8, 0], extrapolate: 'clamp' }) }],
      },
      flights: NAME.map((_, i) => {
        const f = beeTracks(stage, i);
        return {
          bee: { transform: [{ translateX: plain(f.bee.x) }, { translateY: plain(f.bee.y) }, { scaleX: f.way }, { rotate: degrees({ ...f.bee.turn, outputRange: f.bee.turn.outputRange.map((v) => v * f.way) }) }] },
          letter: { transform: [{ translateX: plain(f.letter.x) }, { translateY: plain(f.letter.y) }, { rotate: degrees(f.letter.turn) }] },
          squash: { transform: [{ scaleY: plain(f.letter.squash) }] },
        };
      }),
    };
  }, [clock, stage]);
  const meadow = useMemo(() => launchMeadow(colors.scheme), [colors.scheme]);

  const { size, line, hero } = stage;
  const ground = { width: stage.width, height: stage.meadow };
  return (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.ground, ground, scene.meadow]}>
          <SvgXml xml={meadow.back} {...ground} />
        </Animated.View>
        <Animated.View style={[styles.hero, { left: hero.left, top: hero.top, width: hero.width, height: hero.height }, scene.hero]} testID="launch-hero">
          <SpeakingCharacter speaker="hevalo" player={null} playing={false} source={null} crop="half" size={hero.width} reaction={glad} />
        </Animated.View>
        {/* Sized explicitly: an unsized picture takes the whole file's size, not the box. */}
        {still ? null : (
          <Animated.Image
            source={SPLASH}
            resizeMode="contain"
            style={[styles.picture, { left: (stage.width - SPLASH_IMAGE_WIDTH) / 2, top: (stage.height - SPLASH_IMAGE_WIDTH) / 2 }, scene.picture]}
            testID="launch-picture"
          />
        )}
        <Animated.View style={[styles.ground, ground, scene.meadow]}>
          <SvgXml xml={meadow.front} {...ground} />
        </Animated.View>
      </View>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible accessibilityRole="header" accessibilityLabel="Hevalo" testID="launch-name">
        {NAME.map((letter, i) => (
          <Animated.View key={i} style={[styles.letter, { left: stage.letters[i]!.x - size, top: line - size * RISE, width: size * 2 }, scene.flights[i]!.letter]}>
            <Animated.View style={[styles.stand, scene.flights[i]!.squash]}>
              <Text allowFontScaling={false} style={[styles.glyph, { color: colors.primary, fontSize: size, lineHeight: size * LEADING }]}>
                {letter}
              </Text>
            </Animated.View>
          </Animated.View>
        ))}
      </View>
      <AnimatedText style={[styles.slogan, { top: line + size * 0.26, color: colors.textSecondary }, scene.slogan]}>Jiyan bi kurdî xweştire</AnimatedText>
      {bees ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="launch-bees">
          {scene.flights.map((f, i) => (
            <Animated.View key={i} style={[styles.point, f.bee]}>
              <BeeBody L={stage.bee} phase={i * 0.37} />
            </Animated.View>
          ))}
        </View>
      ) : null}
    </>
  );
}

/** A line of the lettering, and how far down it its letters stand, as shares of its size. */
const LEADING = 1.2;
const RISE = 0.95;

const styles = StyleSheet.create({
  ground: { position: 'absolute', left: 0, bottom: 0 },
  // He stretches from his feet, out of sight behind the hill.
  hero: { position: 'absolute', transformOrigin: shareOrigin(0.5, 1) },
  picture: { position: 'absolute', width: SPLASH_IMAGE_WIDTH, height: SPLASH_IMAGE_WIDTH },
  // It hangs from its top while a bee has it, and squashes onto its line.
  letter: { position: 'absolute', alignItems: 'center', transformOrigin: shareOrigin(0.5, 0.2) },
  stand: { transformOrigin: shareOrigin(0.5, 0.8) },
  glyph: { fontWeight: typography.weights.bold, textAlign: 'center' },
  slogan: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: typography.sizes.text },
  point: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
});
