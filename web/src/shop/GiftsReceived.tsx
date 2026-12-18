import { useEffect, useState } from 'react';
import { giftQuantity, itemCategory } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { useT } from '../i18n/I18nProvider';
import { GiftName } from '../gifts/GiftArt';
import { giftsWereOpened } from './useUnseenGifts';
import { TileArt } from './TileArt';

/** A gift as `GET /me/gifts` lists it. */
interface ReceivedGift {
  id: string;
  sku: string;
  name: string;
  category: string;
  assetUrl: string | null;
  /** how many of it came in the one gift; absent from an API older than several at once, which means one */
  quantity?: number;
  /** Null when the sender's account is gone or a block stands between you, so they are not named. */
  from: { id: string; username: string; displayName?: string | null } | null;
  createdAt: string;
  seenAt: string | null;
}

/**
 * Gifts you have been sent, at the top of what is yours only when there are some, so a gift notification lands
 * somewhere that shows it. Showing them marks them seen, clearing the badge.
 */
export function GiftsReceived(): React.JSX.Element | null {
  const { client } = useAuth();
  const t = useT();
  const [gifts, setGifts] = useState<ReceivedGift[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await client.get<{ gifts: ReceivedGift[]; unseen: number }>('/me/gifts');
      if (cancelled || !res.ok) return;
      setGifts(res.data.gifts);
      // Reading the list is what opens them; otherwise the badge never clears.
      if (res.data.unseen > 0) {
        await client.post('/me/gifts/seen');
        // Tell the badge on the other screen now rather than at its next poll.
        giftsWereOpened();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client]);

  if (!gifts || gifts.length === 0) return null;

  return (
    <section className="friend-section">
      <h2 className="friend-heading">{t('shop.yourGifts')}</h2>
      <div className="shop-grid">
        {gifts.map((g) => {
          const kind = itemCategory(g.category);
          return (
            <figure className={`shop-tile shop-tile-${kind} gift-tile${g.seenAt ? '' : ' gift-new'}`} key={g.id}>
              <div className={`shop-thumb shop-thumb-${kind}`}>
                <TileArt assetUrl={g.assetUrl} category={g.category} />
              </div>
              <figcaption className="shop-caption">
                <span className="shop-name" title={g.name}>
                  <GiftName name={g.name} count={giftQuantity(g)} />
                </span>
              </figcaption>
              <span className="gift-from">
                {g.from ? t('gift.from', { name: g.from.displayName || g.from.username }) : t('gift.fromMember')}
              </span>
            </figure>
          );
        })}
      </div>
    </section>
  );
}
