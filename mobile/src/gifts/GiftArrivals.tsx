import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { PressableScale, heldDim } from '../theme/MotionParts';
import { Banner } from '../theme/Banner';
import { useFootStyle } from '../navigation/footStack';
import { useNavigation } from '@react-navigation/native';
import { giftQuantity, type GiftUserEvent } from '@kurda/shared';
import { useUserEvents, type UserEvent } from '../realtime/useUserEvents';
import type { RootNavigation } from '../navigation/rootStack';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from '../theme/Icon';
import { radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { refreshGiftBadge } from '../shop/useUnseenGifts';
import { useDirection } from '../reports/direction';
import { GiftBox } from './art';
import { isChatOpen } from '../chat/openChat';
import { emitGiftEvent } from './events';
import { PlusGiftArt, plusTermOf } from './plusGift';

type Received = Extract<GiftUserEvent, { type: 'gift_received' }>;

function isGiftEvent(event: UserEvent): event is GiftUserEvent {
  return event.type === 'gift_received' || event.type === 'gift_opened';
}

/**
 * Gifts as they happen, anywhere in the app. Takes `gift_received` and `gift_opened` off your own channel, hands them
 * to the open chat (gifts/events.ts), recounts the badge and, when a gift arrives anywhere but the chat on screen,
 * shows a banner ("Rojda sent you a gift", or "3 gifts" for several, "Rojda gave you a month of Hevalo+" with its gold
 * medallion, Open or Later); Open goes to that chat and unwraps it there. It is a status, not an alert: it takes no
 * focus and stays until answered, low in the column at the foot of the screen (navigation/footStack.ts), as every
 * notice's card (theme/Banner.tsx); a flick down is Later. Each gift's banner is its own, so a second is seen to arrive.
 */
export function GiftArrivals(): React.JSX.Element | null {
  const navigation = useNavigation<RootNavigation>();
  const [banner, setBanner] = useState<Received | null>(null);
  const [height, setHeight] = useState(0);
  const place = useFootStyle('gift', banner ? height : 0);

  useUserEvents(
    useCallback((event: UserEvent) => {
      if (!isGiftEvent(event)) return;
      emitGiftEvent(event);
      refreshGiftBadge();
      if (event.type === 'gift_received' && !isChatOpen(event.chat)) setBanner(event);
    }, []),
  );

  if (!banner) return null;
  const open = (): void => {
    const { chat, giftId, from } = banner;
    setBanner(null);
    if (chat.kind === 'dm') navigation.navigate('Chat', { userId: chat.userId, username: from.name, openGift: giftId });
    else navigation.navigate('GroupThread', { groupId: chat.groupId, name: '', openGift: giftId });
  };
  return (
    <Animated.View style={[styles.wrap, place]} pointerEvents="box-none" onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))}>
      <Banner key={banner.giftId} onGone={() => setBanner(null)} testID="gift-banner">
        {(leave) => <GiftBanner event={banner} onOpen={open} onLater={leave} />}
      </Banner>
    </Animated.View>
  );
}

function GiftBanner({
  event,
  onOpen,
  onLater,
}: {
  event: Received;
  onOpen: () => void;
  onLater: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const count = giftQuantity(event.card);
  // Hevalo+ says how long it is, since its notice already did
  const term = event.plus?.gift ?? event.card.plus ?? plusTermOf(event.card.sku);
  const text = term
    ? t(term === 'year' ? 'gift.banner.plus.year' : 'gift.banner.plus.month', { name: event.from.name })
    : count > 1
      ? t('gift.banner.bodyMany', { name: event.from.name, count: formatNumber(count, locale) })
      : t('gift.banner.body', { name: event.from.name });
  // A live region speaks on Android only; VoiceOver is told in words, once.
  useEffect(() => {
    if (Platform.OS !== 'android') AccessibilityInfo.announceForAccessibility?.(text);
  }, [text, event.giftId]);
  return (
    <View style={[styles.banner, { flexDirection: dir.row }]} accessibilityRole="summary">
      {term ? (
        <PlusGiftArt term={term} path={event.card.assetUrl} size={44} play={false} testID="gift-banner-plus" />
      ) : (
        <GiftBox size={44} tier={event.card.tier} motion="idle" seed={event.giftId} />
      )}
      <Text style={[styles.text, dir.text, { color: colors.textPrimary }]} numberOfLines={2}>
        {text}
      </Text>
      <Pressable onPress={onLater} accessibilityRole="button" style={({ pressed }) => [styles.later, pressed && heldDim]} hitSlop={4}>
        <Text style={[styles.laterText, { color: colors.textSecondary }]}>{t('gift.banner.later')}</Text>
      </Pressable>
      <PressableScale
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${t('gift.banner.open')}: ${text}`}
        style={[styles.open, { flexDirection: dir.row, backgroundColor: colors.primary }]}
      >
        <Icon name="gift" size={16} color={colors.textOnPrimary} grows />
        <Text style={[styles.openText, { color: colors.textOnPrimary }]}>{t('gift.banner.open')}</Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.md, right: spacing.md, alignItems: 'center', zIndex: 104 },
  banner: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.ms },
  text: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  later: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.xs },
  laterText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  open: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  openText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
