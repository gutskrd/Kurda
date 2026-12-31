import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { StackActions, useNavigation } from '@react-navigation/native';
import { PLUS_GIFTS, giftMeaning, type BagArrival } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useScreenReaderAnswer } from '../a11y/useScreenReader';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact } from '../i18n/format';
import { useCurrentRoute } from '../navigation/currentRoute';
import { useFootStyle } from '../navigation/footStack';
import type { RootNavigation } from '../navigation/rootStack';
import { TAB_BAR_SIDE } from '../navigation/tabBarLayout';
import { TABS } from '../navigation/tabs';
import { useInvitesQuieted } from '../play/quietInvites';
import { useDirection } from '../reports/direction';
import { ItemArt } from '../shop/ItemFilters';
import { timing } from '../theme/animate';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { SolidEdge, useSolidCard } from '../theme/SolidCard';
import { heldDim } from '../theme/MotionParts';
import { duration } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { useCheckout } from '../checkout/CheckoutProvider';
import { bagSeen, giftBag } from './api';
import { canGiveGifts } from './access';
import { PLUS_GIFT_NAMES, PlusGiftArt, plusTermOf } from './plusGift';

/** How often, at most, the bag is asked about as the app comes back to the front. */
const LOOK_EVERY_MS = 60_000;

/** How long the strip stays by itself while no finger is on it and no screen reader is running. */
export const BAG_NEWS_SHOWN_MS = 8_000;

/** The close button's drawn disc, which sits on the strip's top end corner. */
const CLOSE = 26;
/** How far the disc stands out past the strip's corner. */
const CLOSE_OUT = 10;
/** Room above the strip for the disc and the fingertip's reach over it, all inside what can be touched. */
const CLOSE_ROOM = 26;

/**
 * A slim strip over the tab bar when small gifts land in the gift bag (a streak milestone, a win, a harvest): "Qehwe is
 * in your gift bag", what it is, and Give, which opens Messages to choose whom to give it to. It shows only on a tab,
 * never over a lesson, a game or any screen pushed over the tabs, and stands in the column at the foot of the screen
 * (navigation/footStack.ts), so it clears a tab's own floating button and any invite under it. It goes
 * by itself after a few seconds unless a finger is on it or a screen reader is running. Going, closing or giving marks
 * the arrivals told. The day's own gift is said by the daily card instead. Announced politely, without taking focus.
 * Hevalo+ bought for a friend is said first, "Hevalo+ · Mehek is in your gift bag" and "Give it to a friend", when it
 * landed where no gift sheet said so (picked up as the app came back, or after the sheet was closed).
 */
export function BagNews(): React.JSX.Element | null {
  const { client, user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const route = useCurrentRoute();
  const quiet = useInvitesQuieted();
  const [arrivals, setArrivals] = useState<BagArrival[] | null>(null);
  const { state: checkout, giftsTold } = useCheckout();
  const bought = checkout.giftsLanded.flatMap((term) => {
    const gift = PLUS_GIFTS.find((g) => g.id === term);
    return gift ? [{ sku: gift.sku, name: PLUS_GIFT_NAMES[term], assetUrl: null }] : [];
  });
  const lastLook = useRef(0);
  const can = canGiveGifts(user);
  const onTab = TABS.some((tab) => tab.name === route.name);

  const look = useCallback(() => {
    if (!can || Date.now() - lastLook.current < LOOK_EVERY_MS) return;
    lastLook.current = Date.now();
    void giftBag(client).then((res) => {
      if (res.ok && res.data.arrivals.length > 0) setArrivals(res.data.arrivals);
    });
  }, [client, can]);

  useEffect(() => {
    look();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && look());
    return () => sub.remove();
  }, [look]);

  const told = useCallback(() => {
    setArrivals(null);
    void bagSeen(client);
  }, [client]);

  if (!can || !onTab || quiet) return null;
  // Back down to the tabs' own Messages, rather than a second set of tabs over them.
  const toMessages = (): void => navigation.dispatch(StackActions.popTo('Tabs', { screen: 'Messages' }));
  if (bought.length > 0) {
    return (
      <BagStrip
        key="plus"
        arrivals={bought}
        onTold={giftsTold}
        onGive={() => {
          giftsTold();
          toMessages();
        }}
      />
    );
  }
  if (!arrivals) return null;
  return (
    <BagStrip
      key="bag"
      arrivals={arrivals}
      onTold={told}
      onGive={() => {
        told();
        toMessages();
      }}
    />
  );
}

/** What the strip says of each gift that landed. */
type Landed = Pick<BagArrival, 'sku' | 'name' | 'assetUrl'>;

function BagStrip({ arrivals, onTold, onGive }: { arrivals: readonly Landed[]; onTold: () => void; onGive: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const reader = useScreenReaderAnswer();
  const [height, setHeight] = useState(0);
  const place = useFootStyle('bag', height);
  const card = useSolidCard();
  const [touching, setTouching] = useState(false);
  const shown = useAnimated(0);
  const leaving = useRef(false);

  const first = arrivals[0]!;
  const many = arrivals.length > 1;
  const term = plusTermOf(first.sku);
  const meaning = many ? null : giftMeaning(first.sku, locale);
  // The gift keeps its Kurdish name, set apart in the sentence around it, whatever the order of words.
  const [before = '', after = ''] = t('bag.news.landed').split('{item}');
  const title = many ? t('bag.news.many', { count: formatCompact(arrivals.length, locale) }) : `${before}${first.name}${after}`;
  const hint = many ? t('bag.news.giveMany') : meaning ? t('bag.news.meaning', { meaning }) : t('bag.news.giveOne');

  // Slides up gently, or only fades under Reduce Motion; a live region speaks on Android only, so VoiceOver is told once.
  const announce = useEffectEvent(() => {
    if (Platform.OS !== 'android') AccessibilityInfo.announceForAccessibility?.(`${title}. ${hint}`);
  });
  // Once, as it arrives.
  useEffect(() => {
    const run = timing(shown, 1, duration.slow);
    run.start();
    announce();
    return () => run.stop();
  }, [shown]);

  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    timing(shown, 0, duration.base).start(() => onTold());
  }, [shown, onTold]);

  // A screen reader's user decides when it goes, since nobody can say where their focus is; the clock waits for the phone
  // to say whether one is on.
  useEffect(() => {
    if (reader !== false || touching) return;
    const id = setTimeout(leave, BAG_NEWS_SHOWN_MS);
    return () => clearTimeout(id);
  }, [reader, touching, leave]);

  const rise = reduce ? 0 : shown.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });
  const mirrored = dir.row === 'row-reverse';
  return (
    <Animated.View style={[styles.wrap, place]} pointerEvents="box-none" onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))}>
    <Animated.View style={{ opacity: shown, transform: [{ translateY: rise }] }} pointerEvents="box-none" testID="bag-news">
      <View style={styles.column} pointerEvents="box-none">
        <View
          style={[styles.strip, ...card, mirrored ? styles.stripMirrored : styles.stripEnd, { flexDirection: dir.row }]}
          accessibilityLiveRegion="polite"
          onTouchStart={() => setTouching(true)}
          onTouchEnd={() => setTouching(false)}
          onTouchCancel={() => setTouching(false)}
        >
          <SolidEdge radius={radii.xl} />
          {term ? <PlusGiftArt term={term} path={first.assetUrl} size={36} play={false} testID="bag-news-plus" /> : <ItemArt category="gift" path={first.assetUrl} width={36} />}
          <View style={styles.words}>
            <Text style={[styles.text, dir.text, { color: colors.textPrimary }]}>
              {many ? (
                title
              ) : (
                <>
                  {before}
                  <Text style={styles.name}>{first.name}</Text>
                  {after}
                </>
              )}
            </Text>
            <Text style={[styles.text, dir.text, { color: colors.textSecondary }]}>{hint}</Text>
          </View>
          <ClayButton label={t('bag.news.give')} tone="primary" size="compact" onPress={onGive} style={mirrored ? styles.giveMirrored : styles.give} />
        </View>
        <Pressable
          onPress={onTold}
          accessibilityRole="button"
          accessibilityLabel={t('bag.news.close')}
          // A fingertip round the small disc, reaching up and out from the corner more than in over Give's.
          hitSlop={{ top: 14, bottom: 2, left: mirrored ? 10 : 8, right: mirrored ? 8 : 10 }}
          style={({ pressed }) => [
            styles.close,
            mirrored ? { left: TAB_BAR_SIDE - CLOSE_OUT } : { right: TAB_BAR_SIDE - CLOSE_OUT },
            { backgroundColor: colors.barFill, shadowColor: colors.softShadow },
            pressed && heldDim,
          ]}
        >
          <Icon name="close" size={14} tone="secondary" />
        </Pressable>
      </View>
    </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  // The strip at the page's gutter, with room above it for the close disc and its reach, all inside the touchable area.
  column: { width: '100%', maxWidth: 440 + 2 * TAB_BAR_SIDE, paddingHorizontal: TAB_BAR_SIDE, paddingTop: CLOSE_ROOM },
  // Where the words would be squeezed narrower than a few short words (a narrow phone, a long language), Give moves under them.
  strip: {
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm + 2,
    padding: spacing.sm,
    borderRadius: radii.xl,
  },
  // a little more room at the end, so Give stands clear of the close disc's corner
  stripEnd: { paddingRight: 14 },
  stripMirrored: { paddingLeft: 14 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 128, minWidth: 0 },
  // at the row's far end, even when it has moved under the words
  give: { marginLeft: 'auto' },
  giveMirrored: { marginRight: 'auto' },
  text: { fontSize: typography.sizes.text },
  name: { fontWeight: typography.weights.semibold },
  close: {
    position: 'absolute',
    top: CLOSE_ROOM - CLOSE_OUT,
    width: CLOSE,
    height: CLOSE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    shadowOpacity: 0.16,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    // Over the strip on Android, whose raised lift is 12 (floating.ts).
    elevation: 14,
  },
});
