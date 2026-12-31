import { newrozFirePicture, soldOn, type GardenFestival, type MyGarden, type NewrozStage } from '@kurda/shared';
import { Button } from '../components/Button';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { pictureUrl } from './GardenScene';
import { Keeper } from './Keeper';

/** What Hevalo says of the fire at each stage. */
const STAGE_WORDS: Record<NewrozStage, MessageKey> = {
  0: 'garden.newroz.gathering',
  1: 'garden.newroz.burning',
  2: 'garden.newroz.glowing',
};

/**
 * Newroz beside the garden: the fire as it stands, what the festival is, the fire bowl a lesson brings, the pieces at
 * Hamo's stall and how many gardens have come to the fire this year. It tells and never hurries: no time left is shown,
 * since the fire comes back every spring.
 */
export function GardenNewroz({
  garden,
  festival,
  number,
  onStall,
}: {
  garden: MyGarden;
  festival: GardenFestival;
  number: (n: number) => string;
  onStall: () => void;
}): React.JSX.Element {
  const t = useT();
  const holds = garden.things.some((x) => x.kind === 'fireBowl');
  return (
    <div className="garden-sheet garden-newroz">
      <img className="garden-newroz-fire" src={pictureUrl(newrozFirePicture(festival.stage))} alt="" />
      <h2 className="garden-sheet-title">{t('garden.newroz.title')}</h2>
      <p className="garden-newroz-meaning">{t('garden.newroz.meaning')}</p>
      <Keeper who="hevalo">
        <p className="garden-sheet-sub">{t(STAGE_WORDS[festival.stage])}</p>
      </Keeper>
      <p className="garden-newroz-about">{t('garden.newroz.about')}</p>
      <div className="garden-newroz-row">
        <img className="garden-shop-picture" src={pictureUrl('fireBowl')} alt="" />
        <p>{holds ? t('garden.newroz.bowlHeld') : t('garden.newroz.bowl')}</p>
      </div>
      {soldOn('anvil', garden.today) && (
        <div className="garden-newroz-row">
          <img className="garden-shop-picture" src={pictureUrl('anvil')} alt="" />
          <p>{t('garden.newroz.pieces')}</p>
          <Button size="sm" variant="secondary" onClick={onStall}>
            {t('garden.newroz.stall')}
          </Button>
        </div>
      )}
      {festival.gardens > 0 && <p className="garden-newroz-count">{t('garden.newroz.gardens', { count: number(festival.gardens) })}</p>}
    </div>
  );
}
