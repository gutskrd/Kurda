import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/I18nProvider';
import { Button } from './Button';
import { IconSwap } from './IconSwap';
import { CheckIcon, CopyIcon } from './icons';

/** How long the button says "Copied" before it is itself again. */
export const COPIED_MS = 1500;

/**
 * A button that copies and says so itself: for a moment its words read "Copied" beside a check, where a notice would
 * cover what was just copied. For a button that stays on screen; a menu that closes on its press keeps its notice.
 */
export function CopyButton({
  text,
  label,
  icon,
  variant = 'secondary',
  size,
  className,
  onRefused,
}: {
  /** What to copy, read at the press. */
  text: string | (() => string | null);
  label: string;
  /** Its own picture when it copies something other than words, such as a link. */
  icon?: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  /** A refused clipboard, for a page with no other way to the words. */
  onRefused?: () => void;
}): React.JSX.Element {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  async function copy(): Promise<void> {
    const value = typeof text === 'function' ? text() : text;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      onRefused?.();
      return;
    }
    setCopied(true);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <Button variant={variant} size={size} className={[className, copied ? 'is-copied' : ''].filter(Boolean).join(' ') || undefined} onClick={() => void copy()}>
      <IconSwap swapped={copied} from={icon ?? <CopyIcon size={18} />} to={<CheckIcon size={18} />} />
      <span aria-live="polite">{copied ? t('share.copied') : label}</span>
    </Button>
  );
}
