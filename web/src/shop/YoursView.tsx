import { isWordTag, itemCategory, numberText, type ItemCategory } from '@kurda/shared';
import { useLocale, useT } from '../i18n/I18nProvider';
import { Button, LinkButton } from '../components/Button';
import { EmptyState, ErrorState } from '../components/states';
import { Skeleton } from '../components/Skeleton';
import type { InventoryItem } from '../lib/types';
import { VaultEntry } from '../vault/VaultEntry';
import { GiftsReceived } from './GiftsReceived';
import { RefreshedNotice, type InventoryWithNotice } from './RefreshedItems';
import { TileArt } from './TileArt';
import './sections.css';

/**
 * A section's other side, what of its kind is yours: the gifts friends sent and the vault a member sells them back to
 * on the gifts' side, the notice about refreshed art, then the things of that kind you own, with the way to Edit
 * profile where they are worn.
 */

/** The kinds worn on a profile, whose side offers the way to wear them. */
const WORN: ReadonlySet<ItemCategory> = new Set(['background', 'icon', 'frame', 'tag']);

export function YoursView({
  kind,
  inventory,
  onBrowse,
}: {
  kind: ItemCategory;
  /** `GET /me/inventory`, which the Shop reads for ownership too */
  inventory: { data: InventoryWithNotice | null; loading: boolean; error: string | null; reload: () => void };
  /** flips back to what is for sale */
  onBrowse: () => void;
}): React.JSX.Element {
  return (
    <>
      {kind === 'sticker' && (
        <>
          <GiftsReceived />
          <VaultEntry className="vault-entry-shop" />
        </>
      )}
      <RefreshedNotice inventory={inventory.data} />
      <YourItems kind={kind} inventory={inventory} onBrowse={onBrowse} />
    </>
  );
}

function YourItems({
  kind,
  inventory,
  onBrowse,
}: {
  kind: ItemCategory;
  inventory: React.ComponentProps<typeof YoursView>['inventory'];
  onBrowse: () => void;
}): React.JSX.Element {
  const t = useT();
  if (!inventory.data) {
    if (inventory.error) return <ErrorState message={inventory.error} onRetry={inventory.reload} />;
    return <YourItemsSkeleton label={t('common.loading')} />;
  }
  // A gift sold back to the vault can leave a row with none left.
  const items = inventory.data.items.filter((item) => item.quantity > 0 && itemCategory(item.category) === kind);
  if (items.length === 0) {
    return (
      <EmptyState
        title={t('shop.yours.empty')}
        message={t('shop.yours.emptyBody')}
        action={
          <Button variant="secondary" onClick={onBrowse}>
            {t('shop.yours.browse')}
          </Button>
        }
      />
    );
  }
  return (
    <div className="yours-items">
      {WORN.has(kind) && (
        <div className="yours-items-head">
          <LinkButton to="/app/profile/edit" variant="secondary" size="sm">
            {t('shop.yours.wear')}
          </LinkButton>
        </div>
      )}
      <ul className="yours-item-grid">
        {items.map((item) => (
          <YourItem key={item.sku} item={item} />
        ))}
      </ul>
    </div>
  );
}

/** One thing you own, compact: its picture, its name and, when there are several, how many. */
function YourItem({ item }: { item: InventoryItem }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const kind = itemCategory(item.category);
  return (
    <li className="yours-item">
      <span className={`shop-thumb shop-thumb-${kind} yours-item-art`}>
        <TileArt
          assetUrl={item.assetUrl}
          category={item.category}
          tag={isWordTag(item) ? { label: item.name, meaning: null } : undefined}
          frameSize={64}
          glyphSize={26}
        />
      </span>
      <span className="yours-item-name" title={item.name}>
        {item.name}
      </span>
      {item.quantity > 1 && (
        <span className="yours-item-count">
          <span aria-hidden="true">{`×${numberText(item.quantity, locale)}`}</span>
          <span className="sr-only">{t('vault.item.have', { count: numberText(item.quantity, locale) })}</span>
        </span>
      )}
    </li>
  );
}

/** Your items' place while the inventory is read, in the cards' own shape. */
function YourItemsSkeleton({ label }: { label: string }): React.JSX.Element {
  return (
    <div className="yours-items" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <ul className="yours-item-grid" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <li className="yours-item" key={i}>
            <Skeleton className="shop-thumb yours-item-art" style={{ height: 'auto' }} />
            <span className="yours-item-name">
              <Skeleton line w="70%" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
