import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { Text } from '../theme/Text';
import { Bubble } from './Bubble';
import { SERIF } from './serif';
import { useSerif } from './Emphasis';

/** The hub's size at rest, in points. */
export const HUB = 84;

/** The words the welcome's middle says in turn, each with what it means, in Kurmanji and, for Sorani readers, in Sorani. */
const WORDS: readonly { ku: string; ckb: string; means: TranslationKey }[] = [
  { ku: 'SILAV', ckb: 'سڵاو', means: 'welcome.word.hello' },
  { ku: 'HEVAL', ckb: 'هەڤاڵ', means: 'welcome.word.friend' },
  { ku: 'SPAS', ckb: 'سوپاس', means: 'welcome.word.thanks' },
  { ku: 'DIL', ckb: 'دڵ', means: 'welcome.word.heart' },
  { ku: 'MAL', ckb: 'ماڵ', means: 'welcome.word.home' },
];

/** How long each word stays before the next. */
const WORD_MS = 1900;

/**
 * The welcome's middle: a bubble of dark glass with a Kurdish word in it and what it means under it, changing softly to
 * the next every few seconds, the bubble swelling a little as it does. `scale` and `opacity` belong to the welcome,
 * which first fills the screen with it and draws it in; while the opening's own bubble stands in for it, `ball` is off
 * and only the words show. A screen reader hears nothing of it: it is the room's decoration, and the welcome's heading
 * says what the app is.
 */
export function HubWord({
  x,
  y,
  scale,
  opacity,
  ball = true,
  words,
  first = 0,
}: {
  x: number;
  y: number;
  scale: Animated.Value;
  opacity: Animated.Value;
  ball?: boolean;
  /** Whether the words change by themselves: only while the welcome is in front and waiting. */
  words: boolean;
  first?: number;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const alive = useMotionAlive();
  const serif = useSerif();
  const [at, setAt] = useState(first);
  const fade = useRef(new Animated.Value(1)).current;
  const swell = useRef(new Animated.Value(1)).current;

  useEffect(() => setAt(first), [first]);
  useEffect(() => {
    if (!words || !alive) return;
    let swap: ReturnType<typeof setTimeout> | null = null;
    const every = setInterval(() => {
      Animated.timing(fade, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
        setAt((n) => (n + 1) % WORDS.length);
        Animated.timing(fade, { toValue: 1, duration: 460, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      });
      swap = setTimeout(() => {
        Animated.sequence([
          Animated.timing(swell, { toValue: 1.07, duration: 350, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(swell, { toValue: 1, duration: 350, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]).start();
      }, 200);
    }, WORD_MS);
    return () => {
      clearInterval(every);
      if (swap) clearTimeout(swap);
    };
  }, [words, alive, fade, swell]);

  const word = WORDS[at % WORDS.length]!;
  const sorani = locale === 'ckb';
  // Kurdish readers need no meaning under a Kurdish word.
  const means = locale === 'ku' || sorani ? null : t(word.means);
  const big = scale.interpolate({ inputRange: [1, 13.5], outputRange: [1, 1.4], extrapolate: 'clamp' });
  const wordScale = Animated.multiply(big, fade.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View
        style={[styles.hub, { left: x - HUB / 2, top: y - HUB / 2, opacity, transform: [{ scale: Animated.multiply(scale, swell) }] }]}
        testID="welcome-hub"
      >
        {ball ? <Bubble size={HUB} glass shadow={false} /> : null}
      </Animated.View>
      <Animated.View style={[styles.say, { left: x - 100, top: y - 40, opacity: Animated.multiply(opacity, fade), transform: [{ scale: wordScale }] }]}>
        <Text style={[styles.word, sorani && styles.wordArabic]}>{sorani ? word.ckb : word.ku}</Text>
        {means ? <Text style={[styles.means, serif && { fontFamily: SERIF, fontStyle: 'normal' }]}>{means}</Text> : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  hub: { position: 'absolute', width: HUB, height: HUB },
  say: { position: 'absolute', width: 200, height: 80, alignItems: 'center', justifyContent: 'center' },
  word: { color: '#FFFFFF', fontSize: 11, fontWeight: '600', letterSpacing: 1.6, textAlign: 'center' },
  wordArabic: { fontSize: 15, letterSpacing: 0 },
  means: { color: 'rgba(255,255,255,0.66)', fontSize: 12, fontStyle: 'italic', marginTop: 1, textAlign: 'center' },
});
