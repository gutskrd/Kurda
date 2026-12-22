import { numberText } from '@kurda/shared';
import { Sheet } from '../components/Sheet';
import { Button } from '../components/Button';
import { AndroidIcon, IosIcon } from '../components/icons';
import { useI18n, useT } from '../i18n/I18nProvider';
import { APP_STORE_LINKS } from '../lib/appStores';

/**
 * What Send says when a gift needs more Zêr than there are, in a small sheet over the gift sheet, which keeps the gift
 * as chosen. The website sells nothing: someone who may buy (a known adult, as the server says, while Zêr is on sale)
 * is told Zêr is bought in the Hevalo app on their phone, with the way to it in each store, and the way to earn it by
 * learning; anyone else is shown only the way to earn it.
 */
export function ZerShortSheet({
  open,
  need,
  buyable,
  onClose,
  onEarn,
}: {
  open: boolean;
  /** the Zêr the gift needs beyond the purse */
  need: number;
  buyable: boolean;
  onClose: () => void;
  onEarn: () => void;
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const title = t('gift.short.title', { zer: numberText(need, locale) });
  return (
    <Sheet open={open} onClose={onClose} label={title} className="zer-short">
      <h2 className="gift-picker-title zer-short-title">{title}</h2>
      {buyable && (
        <>
          <p className="zer-short-app">{t('gift.short.app')}</p>
          <AppStoreLinks />
        </>
      )}
      <Button block size="lg" variant={buyable ? 'secondary' : 'primary'} onClick={onEarn}>
        {t('gift.short.earn')}
      </Button>
    </Sheet>
  );
}

/** The way to the Hevalo app in each store, side by side: for a known adult only, where something is bought there. */
export function AppStoreLinks(): React.JSX.Element {
  return (
    <div className="zer-short-stores">
      <StoreLink platform="ios" />
      <StoreLink platform="android" />
    </div>
  );
}

/** The way to the app in one store, or word that it is coming while the listing has no address yet. */
function StoreLink({ platform }: { platform: 'ios' | 'android' }): React.JSX.Element {
  const t = useT();
  const href = APP_STORE_LINKS[platform];
  const icon = platform === 'ios' ? <IosIcon size={20} /> : <AndroidIcon size={20} />;
  if (!href) {
    return (
      <span className="zer-store is-soon">
        {icon}
        {t(platform === 'ios' ? 'footer.iosSoon' : 'footer.androidSoon')}
      </span>
    );
  }
  return (
    <a className="btn btn-secondary zer-store" href={href} target="_blank" rel="noopener noreferrer">
      {icon}
      {t(platform === 'ios' ? 'landing.hero.ios' : 'landing.hero.android')}
    </a>
  );
}
