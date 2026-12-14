import { useEffect, useRef, useState } from 'react';
import {
  GARDEN_KEYS,
  GARDEN_KINDS,
  GARDEN_MOST,
  POTION_CAP,
  POTION_GEWHER,
  gardenUse,
  grownPictureOf,
  hasUnlocked,
  onShelf,
  soldOn,
  zerPriceOf,
  type GardenFamily,
  type GardenKey,
  type GardenUse,
  type KeepsakeKey,
  type GardenPay,
  type MyGarden,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { CoinIcon, GemIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { PotionArt } from '../learn/HeartArt';
import { describeError, requestId } from '../lib/api';
import { playLessonSound } from '../lib/sounds';
import { pictureUrl } from './GardenScene';
import { Keeper } from './Keeper';
import { familyName, kindAbout, kindNamed } from './names';

/** The shop's two groups, what gathers gems and then what makes the hill beautiful, each by family in the order shown. */
const GROUPS: readonly { use: GardenUse; title: MessageKey; sub: MessageKey; families: readonly GardenFamily[] }[] = [
  { use: 'harvest', title: 'garden.use.harvest', sub: 'garden.shop.harvestSub', families: ['vegetable', 'fruit', 'thing'] },
  { use: 'decoration', title: 'garden.use.decoration', sub: 'garden.shop.decorationSub', families: ['flower', 'tree', 'thing', 'rare', 'keepsake'] },
];

/** What earns each keepsake, said plainly. */
const EARNED_BY: Record<KeepsakeKey, MessageKey> = {
  flag: 'garden.keepsake.flag',
  kilim: 'garden.keepsake.kilim',
  sunStone: 'garden.keepsake.sunStone',
  awardCup: 'garden.keepsake.awardCup',
  appleCup: 'garden.keepsake.appleCup',
  fireBowl: 'garden.keepsake.fireBowl',
};

/**
 * Hamo's seed shop, bought with gems: harvest kinds with the gems each gathers a day once grown, decorations by family,
 * and potions for lessons. Adults may pay for a decoration in Zêr instead, a tenth as many, and only they are offered the
 * rare trees, which cost Zêr alone; keepsakes are shown with what earns them. Each kind says how many the garden has of
 * the most it may hold, standing or in the shed. Through the first week of learning the stall keeps a few cheap kinds.
 */
export function SeedShop({
  garden,
  busy,
  failed,
  number,
  onBuy,
  onGems,
}: {
  garden: MyGarden;
  busy: string | null;
  /** why the last purchase was refused, said here where the eye is rather than behind the sheet */
  failed: string | null;
  number: (n: number) => string;
  onBuy: (kind: GardenKey, pay: GardenPay) => void;
  /** The gem balance after a potion was bought here. */
  onGems: (gewher: number) => void;
}): React.JSX.Element {
  const t = useT();
  const held = new Set(garden.things.map((x) => x.kind));
  return (
    <div className="garden-sheet garden-shop">
      <h2 className="garden-sheet-title">{t('garden.shop.title')}</h2>
      <Keeper who="hamo">
        <p className="garden-sheet-sub">{t('garden.shop.sub')}</p>
        {!hasUnlocked(garden.days, 'shop') && <p className="garden-sheet-sub">{t('garden.shop.starter')}</p>}
      </Keeper>
      <p className="garden-shop-purse">
        <GemIcon size={18} />
        {t('garden.gems', { count: number(garden.gewher) })}
        {garden.zerBuys && (
          <>
            <CoinIcon size={18} />
            {t('garden.zer', { count: number(garden.zer) })}
          </>
        )}
      </p>
      {failed && (
        <p className="garden-failed" role="alert">
          {failed}
        </p>
      )}
      {GROUPS.map((group) => (
        <section key={group.use} className="garden-shop-group" aria-labelledby={`garden-shop-${group.use}`}>
          <h3 id={`garden-shop-${group.use}`} className="garden-shop-group-title">
            {t(group.title)}
          </h3>
          <p className="garden-shop-group-sub">{t(group.sub)}</p>
          {group.use === 'decoration' && garden.zerBuys && <p className="garden-shop-group-sub">{t('garden.shop.orZer')}</p>}
          {group.families
            .filter((f) => f !== 'rare' || garden.zerBuys)
            .map((family) => {
              const keys = GARDEN_KEYS.filter((k) => GARDEN_KINDS[k].family === family && gardenUse(k) === group.use && onShelf(k, garden.days) && soldOn(k, garden.today));
              if (keys.length === 0) return null;
              const id = `garden-shop-${group.use}-${family}`;
              return (
                <section key={family} className="garden-shop-section" aria-labelledby={id}>
                  <h4 id={id} className="garden-shop-family">
                    {familyName(t, family)}
                  </h4>
                  <ul className="garden-shop-list">
                    {keys.map((key) => {
                      const kind = GARDEN_KINDS[key];
                      const named = kindNamed(t, key);
                      const keepsake = family === 'keepsake';
                      const purse = kind.currency === 'zer' ? garden.zer : garden.gewher;
                      const short = Math.max(0, kind.price - purse);
                      const owned = garden.things.filter((x) => x.kind === key).length;
                      const enough = owned >= GARDEN_MOST[key];
                      const inZer = garden.zerBuys ? zerPriceOf(key) : null;
                      const zerShort = inZer === null ? 0 : Math.max(0, inZer - garden.zer);
                      return (
                        <li key={key} className="garden-shop-item">
                          <img src={pictureUrl(grownPictureOf(key))} alt="" className="garden-shop-picture" loading="lazy" />
                          <div className="garden-shop-words">
                            <span className="garden-shop-name">{named.name}</span>
                            {named.meaning && <span className="garden-shop-meaning">{named.meaning}</span>}
                            <span className="garden-shop-about">{keepsake ? t(EARNED_BY[key as KeepsakeKey]) : kindAbout(t, key)}</span>
                            {!keepsake && kind.drops > 0 && <span className="garden-shop-about">{t('garden.shop.drops', { count: number(kind.drops) })}</span>}
                            {kind.yields > 0 && (
                              <span className="garden-shop-yield">
                                <GemIcon size={14} />
                                {t('garden.daily.chip', { count: number(kind.yields) })}
                              </span>
                            )}
                            {!keepsake && (
                              <span className={`garden-shop-owned${enough ? ' is-enough' : ''}`}>
                                {enough ? t('garden.shop.enough') : t('garden.shop.owned', { count: number(owned), most: number(GARDEN_MOST[key]) })}
                              </span>
                            )}
                          </div>
                          {keepsake ? (
                            <span className={`garden-shop-earned${held.has(key) ? ' is-held' : ''}`}>{held.has(key) ? t('garden.keepsake.held') : t('garden.keepsake.earn')}</span>
                          ) : (
                            <div className="garden-shop-prices">
                              <Button
                                size="sm"
                                variant={short === 0 && !enough ? 'primary' : 'secondary'}
                                busy={busy === `buy:${key}`}
                                disabled={enough || short > 0}
                                whyDisabled={
                                  enough
                                    ? t('garden.shop.enough')
                                    : kind.currency === 'zer'
                                      ? t('garden.shop.shortZer', { count: number(short) })
                                      : t('garden.shop.short', { count: number(short) })
                                }
                                aria-label={
                                  kind.currency === 'zer'
                                    ? t('garden.shop.buyNamedZer', { name: named.name, price: number(kind.price) })
                                    : t('garden.shop.buyNamedGems', { name: named.name, price: number(kind.price) })
                                }
                                onClick={() => onBuy(key, kind.currency === 'zer' ? 'zer' : 'gewher')}
                              >
                                {kind.currency === 'zer' ? <CoinIcon size={16} /> : <GemIcon size={16} />}
                                {number(kind.price)}
                              </Button>
                              {inZer !== null && (
                                <Button
                                  size="sm"
                                  variant={short > 0 && zerShort === 0 && !enough ? 'primary' : 'secondary'}
                                  busy={busy === `buy:${key}:zer`}
                                  disabled={enough || zerShort > 0}
                                  whyDisabled={enough ? t('garden.shop.enough') : t('garden.shop.shortZer', { count: number(zerShort) })}
                                  aria-label={t('garden.shop.buyNamedZer', { name: named.name, price: number(inZer) })}
                                  onClick={() => onBuy(key, 'zer')}
                                >
                                  <CoinIcon size={16} />
                                  {number(inZer)}
                                </Button>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
        </section>
      ))}
      <PotionShelf gewher={garden.gewher} number={number} onGems={onGems} />
      {/* Rules that hold whatever is bought, so nobody wonders whether something can die. */}
      <p className="garden-shop-note">{t('garden.shop.note')}</p>
    </div>
  );
}

/** Potions for lessons, bought with gems up to a full shelf; the count is the server's, fetched when the shop opens. */
function PotionShelf({ gewher, number, onGems }: { gewher: number; number: (n: number) => string; onGems: (gewher: number) => void }): React.JSX.Element {
  const t = useT();
  const { client } = useAuth();
  const [potions, setPotions] = useState<number | null>(null);
  const [buying, setBuying] = useState(false);
  const [said, setSaid] = useState('');
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    void client.get<{ potions: number }>('/me/potions').then((res) => {
      if (live.current && res.ok) setPotions(res.data.potions);
    });
    return () => {
      live.current = false;
    };
  }, [client]);

  const buy = async (): Promise<void> => {
    setBuying(true);
    setSaid('');
    const res = await client.post<{ potions: number; gewher: number }>('/me/potions/buy', { requestId: requestId() });
    if (!live.current) return;
    setBuying(false);
    if (!res.ok) {
      setSaid(describeError(res.error, t));
      return;
    }
    playLessonSound('reward');
    setPotions(res.data.potions);
    onGems(res.data.gewher);
    setSaid(t('garden.shop.potionBought'));
  };

  const full = potions !== null && potions >= POTION_CAP;
  const short = Math.max(0, POTION_GEWHER - gewher);
  return (
    <section className="garden-shop-group" aria-labelledby="garden-shop-lessons">
      <h3 id="garden-shop-lessons" className="garden-shop-group-title">
        {t('garden.shop.lessons')}
      </h3>
      <ul className="garden-shop-list">
        <li className="garden-shop-item">
          <span className="garden-shop-picture garden-shop-potion" aria-hidden="true">
            <PotionArt size={48} />
          </span>
          <div className="garden-shop-words">
            <span className="garden-shop-name">{t('potions.name')}</span>
            <span className="garden-shop-about">{t('potions.does')}</span>
            {potions !== null && <span className="garden-shop-about">{t('garden.shop.potionHeld', { count: number(potions), most: number(POTION_CAP) })}</span>}
          </div>
          <Button
            size="sm"
            variant={!full && short === 0 ? 'primary' : 'secondary'}
            busy={buying}
            disabled={potions === null || full || short > 0}
            whyDisabled={potions === null ? undefined : full ? t('garden.shop.potionFull') : t('garden.shop.short', { count: number(short) })}
            aria-label={t('garden.shop.buyPotion', { price: number(POTION_GEWHER) })}
            onClick={() => void buy()}
          >
            <GemIcon size={16} />
            {number(POTION_GEWHER)}
          </Button>
        </li>
      </ul>
      <p className="garden-shop-said" role="status">
        {said}
      </p>
    </section>
  );
}
