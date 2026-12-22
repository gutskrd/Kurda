/**
 * The Shop's catalogue grid (pages/Shop.tsx): every card led by its picture, with the Zêr price as a pill on the
 * picture's lower edge that buys it, then the Kurdish name, what it is and what its price is worth in money, so a row
 * lines up; the gem price, where an item takes gems too, is a small pill at the card's foot.
 */
import { compactCount, isWordTag, itemCategory, itemRarity, numberText } from '@kurda/shared';
import { useLocale, useT } from '../i18n/I18nProvider';
import { useMediaQuery } from '../lib/useMediaQuery';
import { Button } from '../components/Button';
import { CoinIcon, EyeIcon, GemIcon, GiftIcon } from '../components/icons';
import { canPreview } from './ProfilePreview';
import { RarityMark } from './Rarity';
import { TileArt } from './TileArt';
import { ZerValue } from './ZerValue';
import './sections.css';

/** A catalogue tile: the item plus whether the viewer already owns it. */
export interface Tile {
  sku: string;
  name: string;
  description: string | null;
  category: string;
  price: number;
  /** the price in gems, for the cheaper items gems can buy; null where only Zêr does */
  gewherPrice: number | null;
  assetUrl: string | null;
  owned: boolean;
}

/** Whether an item sits on a dear step of the price ladder, the only ones a tile marks. */
function notable(tile: Tile): boolean {
  const rarity = itemRarity(tile);
  return rarity === 'rare' || rarity === 'masterwork';
}

/**
 * One section's items as picture-led cards: the picture tries a worn item on (the eye in its corner says so on a wide
 * card), "New" for an item new to this device or else a dear step of the price ladder sits in its other corner, the
 * gift button in its lower corner, and the Zêr price on its edge buys it. One pill only ever sits on the edge: the gem
 * price goes to the card's foot. Short of a price, its pill turns quiet and a press says how many more are needed.
 */
export function ShopGrid({
  tiles,
  canAfford,
  zer,
  gems,
  busy,
  celebrating,
  fresh,
  onBuy,
  onBuyGems,
  onGift,
  onPreview,
}: {
  tiles: Tile[];
  canAfford: (tile: Tile) => boolean;
  zer: number | null;
  /** the gems held, for the items gems can buy too */
  gems: number | null;
  busy: string | null;
  celebrating: string | null;
  /** the items new to this device on this visit */
  fresh: ReadonlySet<string>;
  onBuy: (tile: Tile) => void;
  onBuyGems: (tile: Tile) => void;
  onGift: (tile: Tile) => void;
  /** tries a worn item on your own profile */
  onPreview: (tile: Tile) => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  // A frame is drawn at a fixed size, so three cards across on a phone draw it smaller to fit its well whole.
  const narrow = useMediaQuery('(max-width: 640px)');
  return (
    <div className="shop-grid">
      {tiles.map((tile) => {
        const kind = itemCategory(tile.category);
        const affordable = canAfford(tile);
        const missing = !affordable && zer !== null ? tile.price - zer : null;
        const gemsShort = tile.gewherPrice !== null && gems !== null ? Math.max(0, tile.gewherPrice - gems) : 0;
        const gemPill = !tile.owned && tile.gewherPrice !== null && tile.price > 0 && (
          <Button
            size="sm"
            variant="secondary"
            className="price-pill alt-pill"
            disabled={busy !== null || gems === null || gemsShort > 0}
            whyDisabled={gemsShort > 0 && busy === null ? t('garden.shop.short', { count: numberText(gemsShort, locale) }) : null}
            aria-label={t('shop.buyWithGems', { name: tile.name, count: numberText(tile.gewherPrice, locale) })}
            onClick={() => onBuyGems(tile)}
          >
            <GemIcon size={14} />
            {compactCount(tile.gewherPrice, locale)}
          </Button>
        );
        // Free items cannot be gifted (the API refuses: a notification at no cost), nor can what you cannot pay for.
        const giftButton = !tile.owned && tile.price > 0 && affordable && (
          <button
            type="button"
            className="shop-gift-btn"
            disabled={busy !== null}
            onClick={() => onGift(tile)}
            title={t('shop.giftTo', { name: tile.name })}
            aria-label={t('shop.giftTo', { name: tile.name })}
          >
            <GiftIcon size={17} />
          </button>
        );
        const art = (
          <>
            <TileArt
              assetUrl={tile.assetUrl}
              category={tile.category}
              frameSize={narrow ? 64 : 104}
              tag={isWordTag(tile) ? { label: tile.name, meaning: tile.description } : undefined}
            />
            {celebrating === tile.sku && <span className="shop-shine" aria-hidden />}
          </>
        );
        return (
          <figure className={`shop-tile shop-tile-${kind}${celebrating === tile.sku ? ' shop-tile-won' : ''}`} key={tile.sku}>
            <div className="shop-pic">
              {/* Anything worn is tried on your own profile by tapping its picture. */}
              {canPreview(tile) ? (
                <button
                  type="button"
                  className={`shop-thumb shop-thumb-${kind} shop-thumb-try`}
                  onClick={() => onPreview(tile)}
                  title={t('shop.previewNamed', { name: tile.name })}
                  aria-label={t('shop.previewNamed', { name: tile.name })}
                >
                  {art}
                  <span className="shop-try-mark" aria-hidden="true">
                    <EyeIcon size={15} />
                  </span>
                </button>
              ) : (
                <div className={`shop-thumb shop-thumb-${kind}`}>{art}</div>
              )}
              {/* One mark at most in the picture's corner; something new outranks its rarity. */}
              {fresh.has(tile.sku) ? <span className="shop-new">{t('shop.new')}</span> : notable(tile) && <RarityMark item={tile} />}
              {giftButton}
              <div className="price-edge">
                {tile.owned ? (
                  <span className="edge-note shop-owned">{t('shop.owned')}</span>
                ) : (
                  <>
                    {/* The price stays on the pill when it cannot be paid, so it still says what to save for. */}
                    <Button
                      size="sm"
                      className="price-pill"
                      disabled={busy !== null || !affordable}
                      whyDisabled={missing !== null && busy === null ? t('garden.shop.shortZer', { count: numberText(missing, locale) }) : null}
                      aria-label={tile.price === 0 ? t('edit.getFree') : t('garden.shop.buyNamedZer', { name: tile.name, price: numberText(tile.price, locale) })}
                      onClick={() => onBuy(tile)}
                    >
                      {/* What the Free filter calls it, rather than "0 Zêr", with no coin. */}
                      {tile.price === 0 ? (
                        t('items.free')
                      ) : (
                        <>
                          <CoinIcon size={14} />
                          {compactCount(tile.price, locale)}
                        </>
                      )}
                    </Button>
                  </>
                )}
              </div>
            </div>
            {/* Every card has the same lines: the Kurdish name, what it is, and what its price is worth in money. */}
            <figcaption className="shop-caption">
              <span className="shop-words">
                <span className="shop-name" title={tile.name}>
                  {tile.name}
                </span>
                <span className="shop-desc" title={tile.description ?? undefined}>
                  {tile.description}
                </span>
                {tile.price > 0 && <ZerValue zer={tile.price} />}
              </span>
            </figcaption>
            {gemPill && <div className="card-foot">{gemPill}</div>}
          </figure>
        );
      })}
    </div>
  );
}
