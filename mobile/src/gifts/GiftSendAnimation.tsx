import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';
import { Picture } from '../theme/Picture';
import { AnimatedText } from '../theme/Text';
import { SvgXml } from 'react-native-svg';
import {
  GIFT_SEND_CAPTION,
  GIFT_SEND_FADE_MS,
  GIFT_SEND_HAPTICS,
  GIFT_SEND_ITEM,
  GIFT_SEND_MS,
  GIFT_SEND_REDUCED_FADE_MS,
  GIFT_SEND_REDUCED_HOLD_MS,
  GIFT_SENT_LOOK,
  giftSendTrail,
  type GiftBoxKey,
  type GiftTier,
} from '@kurda/shared';
import { assetUrl } from '../api/env';
import type { Translate } from '../api/errors';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { Pressable } from '../theme/Pressable';
import { DarkScheme, useDarkColors } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { GiftBox } from './art';
import { GiftLight } from './GiftLight';
import { PlusGiftArt, plusTermOf } from './plusGift';

/** The picture's size in the sender's moment: the opened gift's, smaller. */
const ART = 96;
/** The box it is wrapped in: larger than the gift's square, since the drawing leaves room round the box. */
const BOX = 120;
/** The box's drawing is on a 120-unit canvas, so one unit is this many points. */
const UNIT = BOX / 120;
/** Where the box's canvas starts, centred on the gift's square. */
const BOX_AT = (ART - BOX) / 2;

type Motion = Animated.WithAnimatedObject<ViewStyle>;

/** A track of keys as opacity and scale on the moment's clock, running 0 to 1 over the play. */
function along(keys: readonly GiftBoxKey[], clock: Animated.Value): Motion {
  const inputRange = keys.map((k) => k.at);
  const of = (pick: (k: GiftBoxKey) => number) => clock.interpolate({ inputRange, outputRange: keys.map(pick), extrapolate: 'clamp' });
  return { opacity: of((k) => k.o), transform: [{ translateY: of((k) => k.y * UNIT) }, { scaleX: of((k) => k.sx) }, { scaleY: of((k) => k.sy) }] } as Motion;
}

/** Names as the reader's language lists them ("Rojda and Azad"), or with commas where the phone cannot say. */
function listOf(names: readonly string[], locale: string): string {
  const intl = Intl as unknown as { ListFormat?: new (locale: string, options: { type: 'conjunction' }) => { format(items: readonly string[]): string } };
  try {
    if (intl.ListFormat) return new intl.ListFormat(locale, { type: 'conjunction' }).format(names);
  } catch {
    // a locale the phone does not know: commas say it plainly
  }
  return names.join(', ');
}

/** The moment's line: "On its way to Rojda", to two or three friends by name, and to more by how many. */
export function sendCaption(names: readonly string[], t: Translate, locale: string): string {
  return names.length > 3 ? t('gift.sentMany', { count: names.length }) : t('gift.onItsWay', { name: listOf(names, locale) });
}

/**
 * The sender's moment as any gift goes (shared art/gift-send.ts), quick enough not to stand between them and the chat:
 * the gift shows in the light it will open in, its tier's box drops over it and lands with a squash, the ribbon slides
 * on, the bow and tag pop into place, and the box crouches and flies up and away, leaving a short trail of gold, under
 * "On its way to Rojda", which rises in as the box lands. The phone is felt as the box lands and as it is sent off. A
 * tap ends it at once. Under Reduce Motion the tied box stands still with its line, and fades. Said aloud once.
 */
export function GiftSendAnimation({
  tier,
  item,
  caption,
  onDone,
}: {
  tier: GiftTier;
  /** what was sent: its picture, and its sku for its colour; without one the box alone shows */
  item?: { sku: string; assetUrl: string | null };
  /** Shown under it and said aloud: "On its way to Rojda". */
  caption: string;
  onDone: () => void;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const colors = useDarkColors();
  const shown = useRef(new Animated.Value(0)).current;
  // the play's own clock, 0 to 1, which the box, the gift, the trail and the line all move on
  const clock = useRef(new Animated.Value(0)).current;
  const ended = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;
  const trail = useMemo(() => giftSendTrail(), []);

  // Gone once, by the end of the play or a tap, whichever comes first.
  const end = useCallback(
    (fade: number) => {
      if (ended.current) return;
      ended.current = true;
      Animated.timing(shown, { toValue: 0, duration: fade, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => done.current());
    },
    [shown],
  );

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility?.(caption);
    ended.current = false;
    if (reduce) {
      haptic('tap');
      playSound('gift-away');
      const still = Animated.timing(shown, { toValue: 1, duration: GIFT_SEND_REDUCED_FADE_MS, useNativeDriver: true });
      still.start();
      const hold = setTimeout(() => end(GIFT_SEND_REDUCED_FADE_MS), GIFT_SEND_REDUCED_FADE_MS + GIFT_SEND_REDUCED_HOLD_MS);
      return () => {
        still.stop();
        clearTimeout(hold);
      };
    }
    clock.setValue(0);
    const run = Animated.parallel([
      Animated.timing(shown, { toValue: 1, duration: GIFT_SEND_FADE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(clock, { toValue: 1, duration: GIFT_SEND_MS, easing: Easing.linear, useNativeDriver: true }),
    ]);
    run.start();
    // felt on the play's own beats, as the box lands over the gift and as it is sent off, and gone once the box is
    const beats = [...GIFT_SEND_HAPTICS.map((beat) => setTimeout(() => haptic(beat.event), beat.ms)), setTimeout(() => playSound('gift-away'), GIFT_SEND_HAPTICS[0]!.ms), setTimeout(() => end(GIFT_SEND_FADE_MS), GIFT_SEND_MS)];
    return () => {
      run.stop();
      beats.forEach(clearTimeout);
    };
  }, [caption, reduce, shown, clock, end]);

  const uri = item ? assetUrl(item.assetUrl) : null;
  const term = plusTermOf(item?.sku);
  const into = reduce ? null : along(GIFT_SEND_ITEM, clock);
  const at = (ms: number): number => ms / GIFT_SEND_MS;
  const line = reduce
    ? null
    : {
        opacity: clock.interpolate({ inputRange: [0, at(GIFT_SEND_CAPTION.inMs), at(GIFT_SEND_CAPTION.inMs + GIFT_SEND_CAPTION.riseMs), 1], outputRange: [0, 0, 1, 1], extrapolate: 'clamp' }),
        transform: [
          {
            translateY: clock.interpolate({
              inputRange: [0, at(GIFT_SEND_CAPTION.inMs), at(GIFT_SEND_CAPTION.inMs + GIFT_SEND_CAPTION.riseMs), 1],
              outputRange: [GIFT_SEND_CAPTION.rise, GIFT_SEND_CAPTION.rise, 0, 0],
              extrapolate: 'clamp',
            }),
          },
        ],
      };
  const picture = term ? (
    <PlusGiftArt term={term} path={item?.assetUrl} size={ART} play={false} />
  ) : uri ? (
    <Picture uri={uri} style={styles.art} fit="contain" />
  ) : null;
  return (
    <View style={styles.overlay} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="gift-sent">
      <DarkScheme>
        <Animated.View style={[styles.overlay, { opacity: shown }]}>
          {/* A tap anywhere lets it go at once. */}
          <Pressable onPress={() => end(reduce ? GIFT_SEND_REDUCED_FADE_MS : GIFT_SEND_FADE_MS)} accessible={false} style={styles.overlay} testID="gift-sent-skip">
            {/* the screen dims a little, to the night's own page colour, so the line reads in either scheme */}
            <View style={[styles.overlay, styles.dim, { backgroundColor: colors.background }]} />
            <GiftLight sku={item?.sku ?? ''} look={GIFT_SENT_LOOK} art={ART} lit still={reduce}>
              <View style={styles.stage}>
                {picture && !reduce ? <Animated.View style={into}>{picture}</Animated.View> : null}
                <GiftBox size={BOX} tier={tier} motion={reduce ? 'still' : 'send'} style={styles.box} testID="gift-send-box" />
                {reduce
                  ? null
                  : trail.map((fleck, i) => {
                      const { x, y, w, h } = fleck.box;
                      return (
                        <Animated.View
                          key={i}
                          style={[styles.fleck, { left: BOX_AT + x * UNIT, top: BOX_AT + y * UNIT, width: w * UNIT, height: h * UNIT }, along(fleck.keys, clock)]}
                          testID="gift-send-trail"
                        >
                          <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}">${fleck.markup}</svg>`} width={w * UNIT} height={h * UNIT} />
                        </Animated.View>
                      );
                    })}
              </View>
            </GiftLight>
            <AnimatedText style={[styles.line, { color: colors.textPrimary }, line]} testID="gift-send-caption">
              {caption}
            </AnimatedText>
          </Pressable>
        </Animated.View>
      </DarkScheme>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.55 },
  art: { width: ART, height: ART },
  stage: { width: ART, height: ART },
  box: { position: 'absolute', left: BOX_AT, top: BOX_AT },
  fleck: { position: 'absolute' },
  line: { marginTop: spacing.md, fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
});
