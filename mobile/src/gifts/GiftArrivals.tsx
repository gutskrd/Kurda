import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { MenuIn, PressableScale, heldDim } from '../theme/MotionParts';
import { useNavigation } from '@react-navigation/native';
import { giftQuantity, type GiftUserEvent } from '@kurda/shared';
import { useUserEvents, type UserEvent } from '../realtime/useUserEvents';
import type { RootNavigation } from '../navigation/rootStack';
import { useScreenTopInset } from '../navigation/tabBarLayout';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from '../theme/Icon';
import { radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { refreshGiftBadge } from '../shop/useUnseenGifts';
import { useDirection } from '../reports/direction';
import { GiftBox } from './art';
import { emitGiftEvent, isChatOpen } from './events';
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
 * focus and stays until answered. It arrives growing a little and fading in (a fade alone under Reduce Motion), each
 * gift's banner its own, so a second gift is seen to arrive.
 */
export function GiftArrivals(): React.JSX.Element | null {
  const navigation = useNavigation<RootNavigation>();
  const [banner, setBanner] = useState<Received | null>(null);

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
  return <GiftBanner key={banner.giftId} event={banner} onOpen={open} onLater={() => setBanner(null)} />;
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
  const top = useScreenTopInset();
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
    <View style={[styles.wrap, { top: top + spacing.xs }]} pointerEvents="box-none">
      <MenuIn
        style={[styles.banner, { flexDirection: dir.row, backgroundColor: colors.background, borderColor: colors.gold, shadowColor: colors.softShadow }]}
        accessibilityRole="summary"
        accessibilityLiveRegion="polite"
      >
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
          <Icon name="gift" size={16} color={colors.textOnPrimary} />
          <Text style={[styles.openText, { color: colors.textOnPrimary }]}>{t('gift.banner.open')}</Text>
        </PressableScale>
      </MenuIn>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.md, right: spacing.md, alignItems: 'center' },
  banner: {
    width: '100%',
    maxWidth: 520,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  text: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  later: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.xs },
  laterText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  open: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  openText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
