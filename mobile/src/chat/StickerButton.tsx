import { useState } from 'react';
import { Keyboard, StyleSheet } from 'react-native';
import type { AnySticker } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { StickerSheet } from '../letters/StickerTray';
import { Icon } from '../theme/Icon';
import { PressAtOnce, Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { pressedDim } from '../theme/motion';

/**
 * The stickers inside a field that sends, in a chat and under a post: it opens them over the page, and a tap on one sends
 * it at once, so nothing has to be written or read. It stands there while nothing is typed.
 */
export function StickerButton({ onPick, made, color, size = 22, testID }: {
  onPick: (kind: AnySticker) => void;
  /** Whether one this person made can be sent here. */
  made?: boolean;
  color?: string;
  size?: number;
  testID: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PressAtOnce>
        <Pressable
          onPress={() => {
            Keyboard.dismiss();
            setOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={t('letters.paper.stickers')}
          style={({ pressed }) => [styles.button, { opacity: pressed ? pressedDim : 1 }]}
          testID={testID}
        >
          <Icon name="sticker" size={size} color={color ?? colors.textPrimary} />
        </Pressable>
      </PressAtOnce>
      <StickerSheet visible={open} onClose={() => setOpen(false)} onPick={onPick} made={made} alone testID={`${testID}-tray`} />
    </>
  );
}

const styles = StyleSheet.create({
  button: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
});
