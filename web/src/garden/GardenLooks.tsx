import { useState } from 'react';
import {
  GARDEN_THEMES,
  GARDEN_THEME_KINDS,
  hillPicture,
  themeZerPrice,
  type GardenPay,
  type GardenThemeKey,
  type GardenTile,
  type MyGarden,
} from '@kurda/shared';
import { Button } from '../components/Button';
import { CheckIcon, CoinIcon, GemIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { prefersReducedMotion } from '../lib/motion';
import { GardenScene, pictureUrl, type SceneThing } from './GardenScene';

const LOOK_NAME: Record<GardenThemeKey, MessageKey> = {
  default: 'garden.look.default',
  spring: 'garden.look.spring',
  autumn: 'garden.look.autumn',
  winter: 'garden.look.winter',
  candy: 'garden.look.candy',
  volcano: 'garden.look.volcano',
  night: 'garden.look.night',
  diamond: 'garden.look.diamond',
};

export const lookName = (t: ReturnType<typeof useT>, key: GardenThemeKey): string => t(LOOK_NAME[key]);

/**
 * The garden's looks: the learner's own garden shown in the look chosen below, so it can be tried on before it is
 * bought, then a row of every look, each saying whether it is on, already theirs, or what it costs. A look of theirs is put
 * on with one tap; one to buy costs gems, or Zêr for an adult, and goes on once bought.
 */
export function GardenLooks({
  garden,
  things,
  tiles,
  busy,
  failed,
  number,
  onUse,
  onBuy,
}: {
  garden: MyGarden;
  things: readonly SceneThing[];
  tiles: readonly GardenTile[];
  busy: string | null;
  /** why the last change was refused, said here where the eye is rather than behind the sheet */
  failed: string | null;
  number: (n: number) => string;
  onUse: (key: GardenThemeKey) => void;
  onBuy: (key: GardenThemeKey, pay: GardenPay) => void;
}): React.JSX.Element {
  const t = useT();
  const wearing = garden.theme ?? 'default';
  const owned = new Set<GardenThemeKey>(garden.themes ?? ['default']);
  const [chosen, setChosen] = useState<GardenThemeKey>(wearing);
  const look = GARDEN_THEME_KINDS[chosen];
  const name = lookName(t, chosen);
  const inZer = garden.zerBuys ? themeZerPrice(chosen) : null;
  const short = Math.max(0, look.gewher - garden.gewher);
  const zerShort = inZer === null ? 0 : Math.max(0, inZer - garden.zer);

  return (
    <div className="garden-sheet garden-looks">
      <h2 className="garden-sheet-title">{t('garden.looks.title')}</h2>
      <p className="garden-sheet-sub">{t('garden.looks.sub')}</p>
      <GardenScene level={garden.level} theme={chosen} things={things} tiles={tiles} label={t('garden.looks.preview', { name })} className="is-glimpse garden-looks-preview" />
      <div className="garden-looks-chosen">
        <div className="garden-looks-named">
          <span className="garden-looks-name">{name}</span>
          {look.family && <span className="garden-looks-family">{t(look.family === 'season' ? 'garden.looks.season' : 'garden.looks.style')}</span>}
        </div>
        {chosen === wearing ? (
          <span className="garden-looks-on">
            <CheckIcon size={16} />
            {t('garden.looks.wearing')}
          </span>
        ) : owned.has(chosen) ? (
          <Button size="sm" busy={busy === `theme:${chosen}`} onClick={() => onUse(chosen)}>
            {t('garden.looks.use')}
          </Button>
        ) : (
          <div className="garden-shop-prices">
            <Button
              size="sm"
              variant={short === 0 ? 'primary' : 'secondary'}
              busy={busy === `buyTheme:${chosen}`}
              disabled={short > 0}
              whyDisabled={t('garden.shop.short', { count: number(short) })}
              aria-label={t('garden.looks.buyGems', { name, price: number(look.gewher) })}
              onClick={() => onBuy(chosen, 'gewher')}
            >
              <GemIcon size={16} />
              {number(look.gewher)}
            </Button>
            {inZer !== null && (
              <Button
                size="sm"
                variant={short > 0 && zerShort === 0 ? 'primary' : 'secondary'}
                busy={busy === `buyTheme:${chosen}:zer`}
                disabled={zerShort > 0}
                whyDisabled={t('garden.shop.shortZer', { count: number(zerShort) })}
                aria-label={t('garden.looks.buyZer', { name, price: number(inZer) })}
                onClick={() => onBuy(chosen, 'zer')}
              >
                <CoinIcon size={16} />
                {number(inZer)}
              </Button>
            )}
          </div>
        )}
      </div>
      <ul className="garden-looks-row" aria-label={t('garden.looks.title')}>
        {GARDEN_THEMES.map((key) => {
          const mine = owned.has(key);
          return (
            <li key={key}>
              <button
                type="button"
                className={`garden-looks-swatch${key === chosen ? ' is-chosen' : ''}`}
                aria-pressed={key === chosen}
                onClick={(e) => {
                  setChosen(key);
                  e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
                }}
              >
                <span className="garden-looks-thumb" style={{ background: GARDEN_THEME_KINDS[key].sky }}>
                  <img src={pictureUrl(hillPicture(1, key))} alt="" loading="lazy" draggable={false} />
                </span>
                <span className="garden-looks-swatch-name">{lookName(t, key)}</span>
                <span className={`garden-looks-swatch-state${mine ? ' is-mine' : ''}`}>
                  {key === wearing ? (
                    <>
                      <CheckIcon size={12} />
                      {t('garden.looks.wearingShort')}
                    </>
                  ) : mine ? (
                    t('garden.looks.owned')
                  ) : (
                    <>
                      <GemIcon size={12} />
                      {number(GARDEN_THEME_KINDS[key].gewher)}
                    </>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {failed && (
        <p className="garden-failed" role="alert">
          {failed}
        </p>
      )}
      <p className="garden-shop-note">{t('garden.looks.note')}</p>
    </div>
  );
}
