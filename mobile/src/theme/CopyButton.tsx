import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, type StyleProp, type ViewStyle } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { haptic, stayStill } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { ClayButton } from './glass';
import type { IconName } from './Icon';

/** How long the button says "Copied" before it is itself again. */
export const COPIED_MS = 1500;

/**
 * A button that copies and says so itself: for a moment its words read "Copied" beside a check, with a light tap felt,
 * where a toast would cover what was just copied. For a button that stays on screen; a menu that closes on its press
 * keeps its short notice. A refused clipboard leaves it as it was.
 */
export function CopyButton({
  text,
  label,
  icon = 'copy',
  variant = 'outline',
  disabled,
  style,
  testID,
}: {
  /** What to copy, read at the press. */
  text: string | (() => string | null);
  label: string;
  icon?: IconName;
  variant?: 'solid' | 'outline';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}): React.JSX.Element {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = async (): Promise<void> => {
    const value = typeof text === 'function' ? text() : text;
    if (!value) return;
    try {
      await Clipboard.setStringAsync(value);
    } catch {
      return;
    }
    haptic('tap');
    AccessibilityInfo.announceForAccessibility?.(t('share.copied'));
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  return (
    <ClayButton
      label={copied ? t('share.copied') : label}
      icon={copied ? 'check' : icon}
      variant={variant}
      disabled={disabled}
      onPress={() => {
        // The copy is felt as it lands, a moment later, rather than twice.
        stayStill();
        void copy();
      }}
      style={style}
      testID={testID}
    />
  );
}
