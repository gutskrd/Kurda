import { useEffect, useEffectEvent } from 'react';
import { Animated } from 'react-native';
import { isAnySticker, type AnySticker } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { StickerArt, stickerName } from '../letters/StickerArt';
import { springTo } from '../theme/animate';
import { useAnimated } from '../theme/useAnimated';

/** The sticker a message or a comment is, if it is one this app has or one somebody made. */
export const stickerOf = (said: { sticker?: AnySticker | null }): AnySticker | null => (isAnySticker(said.sticker) ? said.sticker : null);

/** A sticker somebody sent: large and on its own, read out by its name. One that has just come lands with a little spring. */
export function SentSticker({ kind, size = 148, landing = false }: { kind: AnySticker; size?: number; landing?: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const scale = useAnimated(landing && !reduce ? 0.6 : 1);
  const land = useEffectEvent(() => {
    if (landing && !reduce) springTo(scale, 1, 'bouncy').start();
  });
  useEffect(() => land(), []);
  return (
    <Animated.View accessible accessibilityRole="image" accessibilityLabel={t('chat.sticker', { name: stickerName(t, kind) })} style={{ transform: [{ scale }] }} testID={`sticker-${kind}`}>
      <StickerArt kind={kind} size={size} mark />
    </Animated.View>
  );
}
