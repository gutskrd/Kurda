import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { PEEK_VIEW } from '@kurda/shared';
import SPLASH from '../../assets/splash-icon.png';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { characterLayers } from '../characters/layers';
import { useI18n } from '../i18n/I18nContext';
import { useIsOnline } from '../net/useNetworkStatus';
import { HevaloPeek } from '../characters/HevaloPeek';
import { springTo, timing } from '../theme/animate';
import { GradientBackground } from '../theme/glass';
import { Loading } from '../theme/Loading';
import { duration } from '../theme/motion';
import { useTheme } from '../theme/ThemeProvider';
import { display } from '../theme/fonts';
import { spacing, typography } from '../theme/tokens';
import { LightWash } from './launch/LightWash';
import { LAUNCH, SPLASH_BACKGROUND, SPLASH_IMAGE_WIDTH, heroPlace } from './launch/splash';

/**
 * Hevalo's drawing from head to the tops of his legs, with its eye positions: what the launch lines him up with the
 * splash by.
 */
const HERO = characterLayers('hevalo', 'half');

/**
 * Where the tear he peeks through goes, so his eyes land where the splash deer's eyes were, at the scale the
 * head-to-legs drawing would have had (`heroPlace`).
 */
function peekPlace(box: number): { width: number; height: number; left: number; top: number } {
  const half = heroPlace(box, HERO.frame, HERO.eyesAt);
  // The tear is drawn in his own units, so one scale and its corner's offset from his frame place it.
  const scale = half.width / HERO.frame.w;
  return {
    width: PEEK_VIEW.w * scale,
    height: PEEK_VIEW.h * scale,
    left: half.left + (PEEK_VIEW.x - HERO.frame.x) * scale,
    top: half.top + (PEEK_VIEW.y - HERO.frame.y) * scale,
  };
}

/**
 * What you see while the app finds out who you are. It opens on exactly what the native splash showed
 * (launch/splash.ts), so nothing moves when the app takes over; then the gradient comes in, the splash deer gives way
 * to Hevalo arriving on a spring, the words rise beneath him and a soft light drifts while he waits. A launch that
 * takes longer than a moment shows the loader under the words, or, with no connection, says so: a launch that has to
 * reach Hevalo waits for the connection and goes on by itself once it returns. One Hevalo has not answered yet
 * (`reaching`) says it is still trying under the loader. Under Reduce Motion nothing travels: he fades in, the words
 * appear and the loader only breathes.
 */
export function LaunchScreen({ reaching = false }: { reaching?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const online = useIsOnline();
  // The gradient over the flat colour, the splash picture, Hevalo arriving, and the words: each 0 → 1 (the picture 1 →
  // 0).
  const ground = useRef(new Animated.Value(0)).current;
  const picture = useRef(new Animated.Value(1)).current;
  const hero = useRef(new Animated.Value(0)).current;
  const words = useRef(new Animated.Value(0)).current;
  const waiting = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // The Reduce Motion answer may arrive a moment in: the arrival then goes on from where it is, as a fade.
    const run = Animated.parallel([
      timing(ground, 1, duration.slow + 180, { delay: LAUNCH.groundMs }),
      timing(picture, 0, LAUNCH.pictureMs, { delay: LAUNCH.heroMs }),
      reduce ? timing(hero, 1, duration.slow, { delay: LAUNCH.heroMs }) : springTo(hero, 1, 'bouncy', LAUNCH.heroMs),
      reduce ? timing(words, 1, duration.slow, { delay: LAUNCH.wordsMs }) : springTo(words, 1, 'standard', LAUNCH.wordsMs),
      timing(waiting, 1, duration.slow, { delay: LAUNCH.loaderMs }),
    ]);
    run.start();
    return () => run.stop();
  }, [reduce, ground, picture, hero, words, waiting]);

  const place = useMemo(() => peekPlace(SPLASH_IMAGE_WIDTH), []);
  const arrival = reduce
    ? { opacity: hero }
    : {
        opacity: hero,
        transform: [
          { scale: hero.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
          { translateY: hero.interpolate({ inputRange: [0, 1], outputRange: [place.height * 0.08, 0] }) },
        ],
      };
  const rising = reduce ? { opacity: words } : { opacity: words, transform: [{ translateY: words.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] };

  return (
    <View style={[styles.fill, { backgroundColor: SPLASH_BACKGROUND[colors.scheme] }]} testID="launch-first-frame">
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: ground }]} testID="launch-ground">
        <GradientBackground />
      </Animated.View>
      <LightWash />
      <View style={styles.centre}>
        {/* The splash picture's own box, centred as the splash centred it; the words hang under it. */}
        <View style={styles.box}>
          {/* The pictures are left out for screen readers; the words, and what the launch is waiting on, are read. */}
          <View style={[styles.box, styles.art]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {/* Sized explicitly: an unsized picture takes the whole file's size, not the box. */}
            <Animated.Image source={SPLASH} resizeMode="contain" style={[styles.picture, { opacity: picture }]} testID="launch-picture" />
            <Animated.View style={[styles.hero, { left: place.left, top: place.top, width: place.width, height: place.height }, arrival]} testID="launch-hero">
              <HevaloPeek size={place.height} pop={false} />
            </Animated.View>
          </View>
          <Animated.View style={[styles.words, { top: place.top + place.height + spacing.md }, rising]}>
            <Text style={[styles.brand, { color: colors.primary }]}>Hevalo</Text>
            <Text style={[styles.slogan, { color: colors.textSecondary }]}>Jiyan bi kurdî xweştire</Text>
            {online ? (
              <Animated.View style={[styles.loader, { opacity: waiting }]} testID="launch-loader">
                <Loading size="large" />
                {reaching ? (
                  <Text style={[styles.reaching, { color: colors.textSecondary }]} accessibilityLiveRegion="polite" testID="launch-reaching">
                    {t('net.reaching')}
                  </Text>
                ) : null}
              </Animated.View>
            ) : (
              <Animated.View style={[styles.offline, { opacity: waiting }]} accessibilityLiveRegion="polite" testID="launch-offline">
                <Text style={[styles.offlineTitle, { color: colors.textPrimary }]}>{t('net.offline.title')}</Text>
                <Text style={[styles.offlineBody, { color: colors.textSecondary }]}>{t('net.offline.body')}</Text>
              </Animated.View>
            )}
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

/**
 * The app arriving, once it knows where it is going: whatever follows the launch (intro, sign-in or tabs) comes through
 * as the launch's own colour fades off it, rather than cutting in between two frames.
 *
 * The colour fades and never the app: a system bar put on the screen while it is see-through is left without its glass
 * by iOS for as long as it stands there, and one in a scaled view measures the wrong room at the top of the phone.
 */
export function Entrance({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const cover = useRef(new Animated.Value(1)).current;
  const [arrived, setArrived] = useState(reduceMotion);

  useEffect(() => {
    if (arrived) return;
    if (reduceMotion) return setArrived(true);
    const lift = timing(cover, 0, duration.slow);
    lift.start(({ finished }) => finished && setArrived(true));
    return () => lift.stop();
  }, [arrived, cover, reduceMotion]);

  return (
    <View style={styles.fill}>
      {children}
      {arrived ? null : (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: SPLASH_BACKGROUND[colors.scheme], opacity: cover }]} testID="entrance-cover" />
      )}
    </View>
  );
}

/** How far either side of the picture's box the words may run: the name is short, the line under it is not. */
const WORDS_REACH = 120;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  box: { width: SPLASH_IMAGE_WIDTH, height: SPLASH_IMAGE_WIDTH },
  art: { position: 'absolute', top: 0, left: 0 },
  picture: { position: 'absolute', top: 0, left: 0, width: SPLASH_IMAGE_WIDTH, height: SPLASH_IMAGE_WIDTH },
  hero: { position: 'absolute' },
  words: { position: 'absolute', left: -WORDS_REACH, right: -WORDS_REACH, alignItems: 'center', gap: spacing.xs },
  brand: { ...display(typography.sizes.title), textAlign: 'center' },
  slogan: { fontSize: typography.sizes.text, textAlign: 'center', fontStyle: 'italic' },
  loader: { marginTop: spacing.xl, alignItems: 'center', gap: spacing.md },
  reaching: { fontSize: typography.sizes.text, textAlign: 'center', maxWidth: SPLASH_IMAGE_WIDTH },
  offline: { marginTop: spacing.xl, alignItems: 'center', gap: spacing.xs, maxWidth: SPLASH_IMAGE_WIDTH },
  offlineTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  offlineBody: { fontSize: typography.sizes.text, textAlign: 'center' },
});
