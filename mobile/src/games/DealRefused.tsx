/** Why a one-phone deal could not be made, in the sentence its game gives, said as the screen's other failures are. */
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { Note } from '../stories/ui';

/** A refused deal: the sentence to show for it. */
export type DealRefusal = TranslationKey;

export function DealRefused({ refusal }: { refusal: DealRefusal }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <Note tone="danger" live>
      {t(refusal)}
    </Note>
  );
}
