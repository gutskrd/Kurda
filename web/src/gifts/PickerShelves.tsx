/** The gift sheet's shelves once read: Hevalo+, the box's bouquets, the bag, then the gifts by shelf, cheapest first. */
import { giftLockFor, giftMeaning, giftShelves, numberText, type BagEntry, type GiftCatalogItem, type GiftGroup, type PlusGift } from '@kurda/shared';
import { useI18n, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { PLUS_HOLD, plusFits, plusItem, type Choice, type Shelf } from './picker';
import { BagTile, GiftTile, PlusTile } from './PickerTiles';

const GROUP_LABEL: Record<GiftGroup, MessageKey> = {
  warm: 'gift.group.warm',
  flowers: 'gift.group.flowers',
  animals: 'gift.group.animals',
  music: 'gift.group.music',
  sky: 'gift.group.sky',
  boats: 'gift.group.boats',
  houses: 'gift.group.houses',
  legends: 'gift.group.legends',
};

export function PickerShelves({
  shelf,
  pluses,
  person,
  group,
  onPost,
  nameOf,
  dayNote,
  picked,
  recipients,
  onChoose,
}: {
  shelf: Shelf;
  /** the Hevalo+ gifts this send shows (`plusShelf`) */
  pluses: Array<{ gift: PlusGift; entry: BagEntry | undefined }>;
  /** the friend in a DM or the post's author, as the Hevalo+ hold names them */
  person: string;
  group: boolean;
  onPost: boolean;
  nameOf: ReadonlyMap<string, string>;
  /** the day's caps in one line, when they need saying */
  dayNote: string | null;
  picked: Choice | null;
  /** who of the chosen would be given this item */
  recipients: (item: GiftCatalogItem) => string[];
  onChoose: (next: Choice | null) => void;
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const fmt = (n: number): string => numberText(n, locale);
  const items = shelf.items;
  // The bag's gifts that can be given here, in the order the shelf has them.
  const bag = (shelf.bag ?? []).filter((b) => b.count > 0 && items.some((i) => i.sku === b.sku));
  const freeLeft = shelf.freeGifts ?? 0;
  // A member's bouquets of roses from their box, while there are some and the bouquet is on the shelf.
  const bouquet = freeLeft > 0 ? items.find((i) => i.freeGiftEligible) : undefined;
  const plusOffer = shelf.plus;
  const paid = picked !== null && !picked.fromBag && !picked.free;
  return (
    <div className="gift-shelves">
      {shelf.limits?.left != null && <p className="gift-limit-line">{t('gift.limit.leftLine', { zer: fmt(shelf.limits.left) })}</p>}
      {dayNote && <p className="gift-limit-line">{dayNote}</p>}
      {plusOffer && pluses.length > 0 && (
        <section className="gift-shelf-section gift-plus" aria-labelledby="gift-plus-title">
          <h3 className="gift-shelf-title" id="gift-plus-title">
            {t('profile.premium')}
          </h3>
          {plusOffer.hold && <p className="gift-limit-line gift-plus-hold">{t(PLUS_HOLD[plusOffer.hold], { name: person })}</p>}
          <ul className="gift-shelf" aria-labelledby="gift-plus-title">
            {pluses.map(({ gift, entry }) => {
              const fits = plusFits(plusOffer, gift.id);
              return (
                <PlusTile
                  key={gift.id}
                  gift={gift}
                  entry={entry}
                  fits={fits}
                  // a length that would take their gifted time too far, while the other still fits
                  tooLong={plusOffer.hold === null && !fits}
                  selected={picked?.plus === gift.id}
                  onChoose={(on) => onChoose(on ? { item: plusItem(gift, entry), fromBag: true, plus: gift.id } : null)}
                />
              );
            })}
          </ul>
        </section>
      )}
      {bouquet && (
        <section className="gift-shelf-section gift-bag gift-members-box" aria-labelledby="gift-box-title">
          <h3 className="gift-shelf-title" id="gift-box-title">
            {t('gift.free.title')}
          </h3>
          <ul className="gift-shelf" aria-labelledby="gift-box-title">
            <BagTile
              entry={{ sku: bouquet.sku, name: bouquet.name, assetUrl: bouquet.assetUrl, count: freeLeft }}
              countKey="gift.free.count"
              meaning={giftMeaning(bouquet.sku, locale)}
              selected={picked?.free === true}
              onChoose={(on) => onChoose(on ? { item: bouquet, fromBag: false, free: true } : null)}
            />
          </ul>
        </section>
      )}
      {bag.length > 0 || pluses.every((p) => p.entry === undefined) ? (
        <section className="gift-shelf-section gift-bag" aria-labelledby="gift-bag-title">
          <h3 className="gift-shelf-title" id="gift-bag-title">
            {t('gift.bag.title')}
          </h3>
          {bag.length === 0 ? (
            <p className="muted gift-bag-empty">{t('gift.bag.empty')}</p>
          ) : (
            <ul className="gift-shelf" aria-labelledby="gift-bag-title">
              {bag.map((entry) => {
                const item = items.find((i) => i.sku === entry.sku)!;
                return (
                  <BagTile
                    key={entry.sku}
                    entry={entry}
                    meaning={giftMeaning(entry.sku, locale)}
                    selected={picked?.fromBag === true && picked.item.sku === entry.sku}
                    onChoose={(on) => onChoose(on ? { item, fromBag: true } : null)}
                  />
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
      {giftShelves(items).map((s) => (
        <section key={s.group} className="gift-shelf-section" aria-labelledby={`gift-group-${s.group}`}>
          <h3 className="gift-shelf-title" id={`gift-group-${s.group}`}>
            {t(GROUP_LABEL[s.group])}
          </h3>
          <ul className="gift-shelf" aria-labelledby={`gift-group-${s.group}`}>
            {s.items.map((item) => (
              <GiftTile
                key={item.sku}
                item={item}
                meaning={giftMeaning(item.sku, locale)}
                lock={giftLockFor(item, recipients(item).length, shelf.limits)}
                maxPrice={shelf.limits?.maxPrice ?? null}
                everyoneHasIt={recipients(item).length === 0}
                ownedNote={
                  item.alreadyOwnedBy.length > 0 && !onPost
                    ? group
                      ? t('gift.picker.someHaveIt', { names: item.alreadyOwnedBy.map((id) => nameOf.get(id) ?? '').join(', ') })
                      : t('gift.picker.hasIt')
                    : null
                }
                selected={paid && picked?.item.sku === item.sku}
                onChoose={(on) => onChoose(on ? { item, fromBag: false } : null)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
