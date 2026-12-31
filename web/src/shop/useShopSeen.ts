import { useEffect, useMemo, useRef, useState } from 'react';
import { itemCategory, readSeen, unseenByKind, withSeen, type ItemCategory } from '@kurda/shared';

/**
 * Which items on sale are new to this device, for the dot on a section and the "New" on a card (shared
 * shop-sections.ts). The list of items seen is kept in this browser under the same name the phone uses.
 */

export const SHOP_SEEN_KEY = 'hevalo_shop_seen_v1';

/** What this browser remembers seeing; nothing when the store cannot be read. */
function load(): string[] | null {
  try {
    return readSeen(localStorage.getItem(SHOP_SEEN_KEY));
  } catch {
    return null;
  }
}

function save(list: readonly string[]): void {
  try {
    localStorage.setItem(SHOP_SEEN_KEY, JSON.stringify(list));
  } catch {
    // Best effort: a store that refuses only means the same items count as new again next time.
  }
}

export interface ShopSeen {
  /** The kinds holding something this device had not seen when the Shop opened. */
  freshKinds: ReadonlySet<ItemCategory>;
  /** Those items themselves, marked "New" for this visit. */
  freshSkus: ReadonlySet<string>;
}

/**
 * The items on sale that are new to this device, worked out against what it had seen when the Shop opened, so a dot or
 * a "New" stays put while it is being looked at. A first visit marks nothing and remembers everything on sale; after
 * that, each kind shown is remembered, so its dot is gone the next time.
 */
export function useShopSeen(onSale: readonly { sku: string; category: string }[] | null, shown: ItemCategory | null): ShopSeen {
  const [before] = useState(load);
  const list = useRef(before);
  // A section's dot goes once it has been opened, as on the phone; its cards keep their "New" for the visit.
  const [opened, setOpened] = useState<ReadonlySet<ItemCategory>>(() => new Set());
  if (shown && !opened.has(shown)) setOpened(new Set([...opened, shown]));

  const fresh = useMemo(() => {
    const unseen = onSale ? unseenByKind(onSale, before ? new Set(before) : null) : {};
    return {
      freshKinds: new Set((Object.keys(unseen) as ItemCategory[]).filter((kind) => !opened.has(kind))),
      freshSkus: new Set(Object.values(unseen).flatMap((skus) => skus ?? [])),
    };
  }, [onSale, before, opened]);

  useEffect(() => {
    if (!onSale || list.current !== null) return;
    list.current = withSeen(null, onSale.map((item) => item.sku));
    save(list.current);
  }, [onSale]);

  useEffect(() => {
    if (!onSale || !shown || list.current === null) return;
    list.current = withSeen(
      list.current,
      onSale.filter((item) => itemCategory(item.category) === shown).map((item) => item.sku),
    );
    save(list.current);
  }, [onSale, shown]);

  return fresh;
}
