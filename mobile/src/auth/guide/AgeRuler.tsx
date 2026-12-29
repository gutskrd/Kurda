import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View, type AccessibilityActionEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ViewStyle } from 'react-native';
import { ScrollView } from '../../theme/Scroll';
import { Text } from '../../theme/Text';
import { haptic } from '../../feedback/haptics';
import { formatNumber } from '../../i18n/format';
import { useI18n } from '../../i18n/I18nContext';
import { useDirection } from '../../reports/direction';
import type { Locale } from '../../i18n/translations';
import { display } from '../../theme/fonts';
import { useTheme } from '../../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../../theme/tokens';
import { RULER, ageRange, chosenAtOffset, offsetForAge, stepAge } from './age';

/** A tick is felt no more often than this, however fast the ruler flies. */
const TICK_HAPTIC_MS = 40;

/** How wide the fade at each end of the ruler is, in points; a ruler narrower than two of these does not fade. */
const FADE = 56;

/** How tall the big number is drawn. */
const NUMBER_SIZE = typography.sizes.title;

/** What stands where the number goes while no age is chosen: a mark, not a word, so it needs no translating. */
const NO_NUMBER = '–';

/**
 * "How old are you?", answered by scrolling a ruler: a large number over a ruler with a tick a year (a tall numbered
 * one every ten), snapping a year at a time with a haptic tick under the pointer. Its ends fade, so it reads as going
 * on past the screen: the ticks themselves fade as they near an edge, so it suits whatever it is drawn on.
 *
 * It starts with no age (guide/age.ts): resting at its young end with a dash for the number and a grey pointer; the
 * first scroll off the resting year chooses one, so nobody is given an age they did not pick. To a screen reader it is
 * one adjustable control moving a year per swipe, with two more actions moving ten years, since a year a swipe from the
 * young end is a long way. It offers every year the server takes, the young ones too, since leaving them out would hint
 * which to pick.
 */
/** What each of the control's actions does to the age: a year a swipe, or ten from the actions menu. */
const ACTION_STEP: Record<string, { action: 'increment' | 'decrement'; by: number } | undefined> = {
  increment: { action: 'increment', by: 1 },
  decrement: { action: 'decrement', by: 1 },
  tenOlder: { action: 'increment', by: 10 },
  tenYounger: { action: 'decrement', by: 10 },
};

export function AgeRuler({
  value,
  onChange,
  now,
}: {
  /** The age chosen, or null while none is. */
  value: number | null;
  onChange: (age: number) => void;
  /** Today, for the tests; the range of ages runs up from it. */
  now?: Date;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  // Right to left the ruler is mirrored whole, so the ages grow the way the reading goes; its numbers turn back to read.
  const { flip } = useDirection();
  const range = useMemo(() => ageRange(now), [now]);
  const [width, setWidth] = useState(0);
  const scroller = useRef<ScrollView>(null);
  // The age under the pointer as last read, so a scroll that stays on a year changes nothing; null until one is chosen.
  const shown = useRef(value);
  const lastTick = useRef(0);
  const side = Math.max(0, width / 2 - RULER.tick / 2);
  const [scrolled] = useState(() => new Animated.Value(0));

  // Onto the chosen age once the ruler knows its width; with none chosen it stays at rest, at its start.
  useEffect(() => {
    if (width > 0 && shown.current !== null) scroller.current?.scrollTo({ x: offsetForAge(shown.current, range.min), animated: false });
  }, [width, range.min]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    const age = chosenAtOffset(e.nativeEvent.contentOffset.x, shown.current, range);
    if (age === null) return;
    shown.current = age;
    const at = Date.now();
    if (at - lastTick.current >= TICK_HAPTIC_MS) {
      lastTick.current = at;
      haptic('select');
    }
    onChange(age);
  };
  // The scroll moves the fades on the native side; the reading of the age stays here, always with the latest props.
  const read = useRef(onScroll);
  useLayoutEffect(() => {
    read.current = onScroll;
  });
  const [scrollEvent] = useState(() =>
    Animated.event([{ nativeEvent: { contentOffset: { x: scrolled } } }], {
      useNativeDriver: true,
      listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => read.current(e),
    }),
  );

  const adjust = (e: AccessibilityActionEvent): void => {
    const name = e.nativeEvent.actionName;
    const move = ACTION_STEP[name];
    if (!move) return;
    const next = stepAge(shown.current ?? range.min, move.action, range, move.by);
    if (next === shown.current) return;
    shown.current = next;
    scroller.current?.scrollTo({ x: offsetForAge(next, range.min), animated: true });
    haptic('select');
    onChange(next);
  };

  const chosen = value !== null;
  const spoken = chosen ? t('guide.age.value', { age: formatNumber(value, locale) }) : t('guide.age.unset');
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t('guide.age.label')}
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      aria-valuenow={value ?? undefined}
      aria-valuetext={spoken}
      accessibilityActions={[
        { name: 'increment' },
        { name: 'decrement' },
        { name: 'tenOlder', label: t('guide.age.tenOlder') },
        { name: 'tenYounger', label: t('guide.age.tenYounger') },
      ]}
      onAccessibilityAction={adjust}
      style={styles.root}
      testID="age-ruler"
    >
      <Text style={[styles.number, { color: chosen ? colors.textPrimary : colors.textSecondary }]} testID="age-ruler-number">
        {chosen ? formatNumber(value, locale) : NO_NUMBER}
      </Text>
      <Text style={[styles.unit, { color: colors.textSecondary }]} testID="age-ruler-unit">
        {chosen ? t('guide.age.yearsOld') : t('guide.age.prompt')}
      </Text>

      <View style={styles.ruler} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
        {/* The ticks are not read out one by one: the control above says the age. */}
        <View aria-hidden style={styles.ticks} testID="age-ruler-ticks">
          <Animated.ScrollView
            ref={scroller}
            horizontal
            keyboardShouldPersistTaps="handled"
            snapToInterval={RULER.tick}
            snapToAlignment="start"
            decelerationRate="fast"
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={scrollEvent}
            contentContainerStyle={{ paddingHorizontal: side }}
            style={flip}
            testID="age-ruler-scroll"
          >
            <Ticks
              min={range.min}
              max={range.max}
              colour={colors.textSecondary}
              numberColour={colors.textPrimary}
              locale={locale}
              scrolled={scrolled}
              width={width}
              side={side}
              flip={flip}
            />
          </Animated.ScrollView>
        </View>
        {/* The pointer over the ruler's middle; it takes the brand's colour once an age is chosen. */}
        <View pointerEvents="none" style={[styles.pointer, { backgroundColor: chosen ? colors.primary : colors.textSecondary }]} />
      </View>
    </View>
  );
}

/** The tick marks, drawn once: they change only with the colours, the numerals' language and the ruler's width. */
const Ticks = memo(function Ticks({
  min,
  max,
  colour,
  numberColour,
  locale,
  scrolled,
  width,
  side,
  flip,
}: {
  min: number;
  max: number;
  colour: string;
  numberColour: string;
  locale: Locale;
  /** How far the ruler is scrolled, which says where each tick stands on screen. */
  scrolled: Animated.Value;
  width: number;
  /** The room before the first tick, so it can sit under the pointer. */
  side: number;
  /** Turns a number back to read on a mirrored ruler. */
  flip: ViewStyle | null;
}): React.JSX.Element {
  const ages = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <>
      {ages.map((age, i) => {
        const tall = age % RULER.every === 0;
        return (
          <Animated.View key={age} style={[styles.slot, { opacity: fadeAt(side + (i + 0.5) * RULER.tick, width, scrolled) }]}>
            <View style={[styles.tick, { height: tall ? RULER.tall : RULER.short, backgroundColor: tall ? numberColour : colour }]} />
            {tall ? <Text style={[styles.tickLabel, { color: numberColour }, flip]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>{formatNumber(age, locale)}</Text> : null}
          </Animated.View>
        );
      })}
    </>
  );
});

/** A tick at `at` along the ruler is clear across the middle and fades out over the last FADE points to either edge. */
function fadeAt(at: number, width: number, scrolled: Animated.Value): Animated.AnimatedInterpolation<number> | number {
  if (width < 2 * FADE) return 1;
  return scrolled.interpolate({ inputRange: [at - width, at - width + FADE, at - FADE, at], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' });
}

/** How wide a tick's number may be, centred on its tick. */
const LABEL_WIDTH = 44;

const styles = StyleSheet.create({
  root: { alignItems: 'center' },
  number: { ...display(NUMBER_SIZE), lineHeight: Math.round(NUMBER_SIZE * 1.05), fontVariant: ['tabular-nums'] },
  unit: { fontSize: typography.sizes.text, marginTop: -spacing.xs, marginBottom: spacing.lg },
  ruler: { alignSelf: 'stretch', height: RULER.tall + 28, justifyContent: 'flex-start' },
  ticks: { flex: 1 },
  slot: { width: RULER.tick, alignItems: 'center', height: RULER.tall + 28 },
  tick: { width: 2, borderRadius: radii.pill },
  tickLabel: {
    position: 'absolute',
    top: RULER.tall + spacing.xs,
    width: LABEL_WIDTH,
    left: (RULER.tick - LABEL_WIDTH) / 2,
    textAlign: 'center',
    fontSize: typography.sizes.text,
    fontVariant: ['tabular-nums'],
  },
  pointer: { position: 'absolute', top: -spacing.xs, left: '50%', marginLeft: -2, width: 4, height: RULER.tall + spacing.sm, borderRadius: radii.pill },
});
