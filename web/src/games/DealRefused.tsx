/** Why a one-phone deal could not be made, in the sentence its game gives, said like the page's other failed loads. */
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';

/** A refused deal: the sentence to show for it. */
export type DealRefusal = MessageKey;

/** `className` is the page's own style for a failed load, so that reads like the page's other notices. */
export function DealRefused({ refusal, className = 'party-hint' }: { refusal: DealRefusal; className?: string }): React.JSX.Element {
  const t = useT();
  return (
    <p className={className} role="alert">
      {t(refusal)}
    </p>
  );
}
