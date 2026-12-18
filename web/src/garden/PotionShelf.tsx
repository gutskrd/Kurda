import { useEffect, useRef, useState } from 'react';
import { POTION_CAP, POTION_GEWHER } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { GemIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import { PotionArt } from '../learn/HeartArt';
import { describeError, requestId } from '../lib/api';
import { playLessonSound } from '../lib/sounds';
import { SeedStat } from './SeedCard';

/**
 * Potions for lessons on Hamo's stall, one card in the seed shop's grid with its gem price on the picture's edge, bought
 * up to a full shelf. The count is the server's, fetched when the section opens.
 */
export function PotionShelf({ gewher, number, onGems }: { gewher: number; number: (n: number) => string; onGems: (gewher: number) => void }): React.JSX.Element {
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
    <>
      <ul className="garden-shop-grid">
        <li className="garden-shop-card">
          <div className="garden-shop-pic">
            <span className="garden-shop-tile" aria-hidden="true">
              <PotionArt size={56} />
            </span>
            <div className="price-edge">
              <Button
                size="sm"
                className="price-pill"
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
            </div>
          </div>
          <div className="garden-shop-words">
            <span className="garden-shop-name">{t('potions.name')}</span>
            {potions !== null && (
              <p className="garden-shop-line">
                <SeedStat shown={`${number(potions)}/${number(POTION_CAP)}`} words={t('garden.shop.potionHeld', { count: number(potions), most: number(POTION_CAP) })} />
              </p>
            )}
          </div>
        </li>
      </ul>
      <p className="garden-shop-said" role="status">
        {said}
      </p>
    </>
  );
}
