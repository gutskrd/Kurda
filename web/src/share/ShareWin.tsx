import { useEffect, useRef, useState } from 'react';
import { CheckIcon, ShareIcon } from '../components/icons';
import { APP_NAME, useT } from '../i18n/I18nProvider';
import './share.css';
import { IconSwap } from '../components/IconSwap';
import { shareOrCopy } from '../lib/shareOrCopy';

/** How long the button says "Copied" before it is itself again. */
const COPIED_MS = 2000;

/**
 * A quiet Share button for a win, such as a finished lesson, a streak milestone, a badge, a good league week or the
 * word game's result. It never prompts or rewards; where it copies instead of sharing, it says "Copied" for a moment.
 */
export function ShareWin({ text, className }: { text: string; className?: string }): React.JSX.Element {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function share(): Promise<void> {
    // The link stays inside the text, since some apps drop or move a separate link.
    if ((await shareOrCopy({ title: APP_NAME, text })) !== 'copied') return;
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <button type="button" className={`btn btn-secondary share-win${copied ? ' is-done' : ''}${className ? ` ${className}` : ''}`} onClick={() => void share()}>
      <IconSwap swapped={copied} from={<ShareIcon size={18} />} to={<CheckIcon size={18} />} />
      <span aria-live="polite">{copied ? t('share.copied') : t('share.title')}</span>
    </button>
  );
}
