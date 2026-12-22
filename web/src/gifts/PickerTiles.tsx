/** The gift sheet's tiles: a gift on a shelf, one in the bag or the box, a Hevalo+ length, and the shelf while it loads. */
import { numberText, PLUS_GIFT_CATEGORY, type BagEntry, type GiftCatalogItem, type GiftLock, type PlusGift } from '@kurda/shared';
import { CheckIcon, CoinIcon, LockIcon } from '../components/icons';
import { Skeleton, SkeletonRegion } from '../components/Skeleton';
import { CountWords, useCountForms } from '../components/Count';
import { useI18n, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { ZerValue } from '../shop/ZerValue';
import { GiftItemArt, plusGiftArtUrl } from './GiftArt';
import { PLUS_LENGTH } from './picker';

const TIER_LABEL: Record<'rare' | 'legendary' | 'grand', MessageKey> = {
  rare: 'gift.tier.rare',
  legendary: 'gift.tier.legendary',
  grand: 'gift.tier.grand',
};

/**
 * One kind of gift in the bag, or the box's bouquets: free to give, with how many are left; Send says when there are too
 * few for everyone.
 */
export function BagTile({
  entry,
  countKey = 'gift.bag.count',
  meaning,
  selected,
  onChoose,
}: {
  entry: BagEntry;
  countKey?: 'gift.bag.count' | 'gift.free.count';
  meaning: string | null;
  selected: boolean;
  onChoose: (on: boolean) => void;
}): React.JSX.Element {
  const t = useT();
  const { short, whole } = useCountForms();
  return (
    <li>
      <button
        type="button"
        className={`gift-tile gift-tile-bag${selected ? ' is-picked' : ''}`}
        aria-pressed={selected}
        onClick={() => onChoose(!selected)}
      >
        <GiftItemArt assetUrl={entry.assetUrl} category="gift" size={64} />
        <span className="gift-tile-name" lang="ku">
          {entry.name}
        </span>
        {meaning && <span className="gift-tile-desc">{meaning}</span>}
        <span className="gift-tile-price">
          <CountWords shown={t(countKey, { count: short(entry.count) })} said={t(countKey, { count: whole(entry.count) })} />
        </span>
        {selected && (
          <span className="gift-tile-check" aria-hidden>
            <CheckIcon size={14} />
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * A Hevalo+ gift, in the gold of its own row: its Kurmancî name and how long it lasts, and how many are in the bag; for a
 * known adult with none, that it comes from the Hevalo app, never a price. A length that may not go here now rests,
 * with the reason where it is this length alone that does not fit.
 */
export function PlusTile({
  gift,
  entry,
  fits,
  tooLong,
  selected,
  onChoose,
}: {
  gift: PlusGift;
  entry: BagEntry | undefined;
  fits: boolean;
  tooLong: boolean;
  selected: boolean;
  onChoose: (on: boolean) => void;
}): React.JSX.Element {
  const t = useT();
  const { short, whole } = useCountForms();
  const art = entry?.assetUrl ?? plusGiftArtUrl(gift.id);
  return (
    <li>
      <button
        type="button"
        className={`gift-tile gift-tile-plus${selected ? ' is-picked' : ''}${fits ? '' : ' is-locked'}`}
        aria-pressed={selected}
        disabled={!fits}
        onClick={() => onChoose(!selected)}
      >
        <GiftItemArt assetUrl={art} category={PLUS_GIFT_CATEGORY} size={72} loop={selected} plus={gift.id} />
        <span className="gift-tile-name" lang="ku">
          {entry?.name ?? gift.name}
        </span>
        <span className="gift-tile-desc">{t(PLUS_LENGTH[gift.id])}</span>
        <span className="gift-tile-price">
          {entry ? (
            <CountWords shown={t('gift.bag.count', { count: short(entry.count) })} said={t('gift.bag.count', { count: whole(entry.count) })} />
          ) : (
            t('gift.plus.inApp')
          )}
        </span>
        {tooLong && <span className="gift-tile-owned gift-tile-lock">{t('gift.plus.tooLong')}</span>}
        {selected && (
          <span className="gift-tile-check" aria-hidden>
            <CheckIcon size={14} />
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * A gift on a shelf: its Kurmancî name and meaning, its price and worth, and a lock with the reason where the safeguards
 * rule it out. One beyond the purse looks like the rest; Send says what to do about it.
 */
export function GiftTile({
  item,
  meaning,
  lock,
  maxPrice,
  everyoneHasIt,
  ownedNote,
  selected,
  onChoose,
}: {
  item: GiftCatalogItem;
  meaning: string | null;
  lock: GiftLock | null;
  maxPrice: number | null;
  everyoneHasIt: boolean;
  ownedNote: string | null;
  selected: boolean;
  onChoose: (on: boolean) => void;
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const fmt = (n: number): string => numberText(n, locale);
  const why = lock === 'over_limit' ? t('gift.lock.overLimit', { zer: fmt(maxPrice ?? 0) }) : lock === 'spend_limit' ? t('gift.lock.spendLimit') : null;
  const blocked = everyoneHasIt || lock !== null;
  return (
    <li>
      <button
        type="button"
        className={`gift-tile gift-tile-${item.tier}${selected ? ' is-picked' : ''}${lock ? ' is-locked' : ''}`}
        aria-pressed={selected}
        disabled={blocked}
        onClick={() => onChoose(!selected)}
      >
        <GiftItemArt assetUrl={item.assetUrl} category={item.category} size={72} loop={selected} />
        <span className="gift-tile-name" lang="ku">
          {item.name}
        </span>
        {meaning && <span className="gift-tile-desc">{meaning}</span>}
        <span className="gift-tile-price">
          {lock ? <LockIcon size={13} /> : <CoinIcon size={13} />} {fmt(item.price)}
          <span className="sr-only">Zêr</span> <ZerValue zer={item.price} />
        </span>
        {item.tier !== 'common' && <span className={`gift-tier gift-tier-${item.tier}`}>{t(TIER_LABEL[item.tier])}</span>}
        {why && <span className="gift-tile-owned gift-tile-lock">{why}</span>}
        {ownedNote && <span className="gift-tile-owned">{ownedNote}</span>}
        {selected && (
          <span className="gift-tile-check" aria-hidden>
            <CheckIcon size={14} />
          </span>
        )}
      </button>
    </li>
  );
}

/** The shelf while loading: empty tiles with placeholders for picture, name, meaning and price. */
export function ShelfSkeleton({ count }: { count: number }): React.JSX.Element {
  const t = useT();
  return (
    <SkeletonRegion label={t('gift.picker.loading')} className="gift-shelf">
      {Array.from({ length: count }, (_, i) => (
        <span className="gift-tile is-skeleton" key={i}>
          <Skeleton w={72} h={72} radius="var(--r-md)" />
          <span className="gift-tile-name">
            <Skeleton line w={[64, 80, 56][i % 3]} />
          </span>
          <span className="gift-tile-desc">
            <Skeleton line w={[72, 56, 64][i % 3]} />
          </span>
          <span className="gift-tile-price">
            <Skeleton line w={40} />
          </span>
        </span>
      ))}
    </SkeletonRegion>
  );
}
