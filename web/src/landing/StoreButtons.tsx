import { AndroidIcon, IosIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import { AppSoonButton } from './AppSoon';

/** The way to Hevalo: a button for each phone. Until the apps are out, each opens the card that says so (AppSoon.tsx). */
export function StoreButtons(): React.JSX.Element {
  const t = useT();
  return (
    <div className="soon-stores">
      <AppSoonButton platform="ios" look="store">
        <IosIcon size={20} />
        {t('landing.hero.ios')}
      </AppSoonButton>
      <AppSoonButton platform="android" look="store">
        <AndroidIcon size={20} />
        {t('landing.hero.android')}
      </AppSoonButton>
    </div>
  );
}
