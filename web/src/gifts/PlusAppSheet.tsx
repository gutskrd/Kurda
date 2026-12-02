import { Sheet } from '../components/Sheet';
import { useT } from '../i18n/I18nProvider';
import { AppStoreLinks } from './ZerShortSheet';

/**
 * What Send says when a Hevalo+ gift is chosen with none in the bag, in a small sheet over the gift sheet, which keeps
 * the choice. The website sells nothing: a Hevalo+ gift is bought in the Hevalo app on the phone, lands in the gift bag
 * and is given from there or from here. Only a known adult, while Hevalo+ is on sale, is ever shown this (GiftPicker.tsx).
 * It closes as any sheet does, back to the gift as chosen.
 */
export function PlusAppSheet({ open, onClose }: { open: boolean; onClose: () => void }): React.JSX.Element {
  const t = useT();
  const title = t('gift.plus.app.title');
  return (
    <Sheet open={open} onClose={onClose} label={title} className="zer-short plus-app">
      <h2 className="gift-picker-title zer-short-title">{title}</h2>
      <p className="zer-short-app">{t('gift.plus.app.body')}</p>
      <AppStoreLinks />
    </Sheet>
  );
}
