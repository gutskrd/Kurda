import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { isShopView, itemFilterParams, readItemFilter, type ItemSort, type ShopView } from '@kurda/shared';

/**
 * Where the Shop is: which section, which side of it (for sale, or yours), and that section's search and order, with
 * the wallet's two narrowings, which hold across sections.
 */
export interface ShopPlace {
  view: ShopView;
  /** The section a link or a press asked for; null leaves it to the one last chosen on this device, or the first. */
  section: string | null;
  query: string;
  sort: ItemSort;
  /** Only what the balance reaches, each item against its own currency. */
  afford: boolean;
  /** Only what costs nothing. */
  free: boolean;
}

export const DEFAULT_SHOP_PLACE: ShopPlace = { view: 'shop', section: null, query: '', sort: 'featured', afford: false, free: false };

/** A section's own search and order, kept while another is open. */
type SectionFilter = Pick<ShopPlace, 'query' | 'sort'>;

/** Where this device keeps the section last chosen. */
const SECTION_KEY = 'hevalo_shop_section';

/** The section last chosen on this device; nothing when the store cannot be read. */
export function rememberedSection(): string | null {
  try {
    return localStorage.getItem(SECTION_KEY);
  } catch {
    return null;
  }
}

function rememberSection(section: string): void {
  try {
    localStorage.setItem(SECTION_KEY, section);
  } catch {
    // Remembering is a convenience; a blocked store opens the first section next time.
  }
}

/**
 * A place read from the address (`?section=&view=yours`, or `?section=&q=&sort=&afford=1&free=1`); anything unknown
 * stays at its default. An old link's `?kind=` names a kind, which is a section of its own now, and a `?view=yours`
 * naming no section leaves the Shop to choose one.
 */
export function readShopPlace(params: URLSearchParams): ShopPlace {
  const filter = readItemFilter((key) => params.get(key));
  const view = params.get('view');
  return {
    view: isShopView(view) ? view : 'shop',
    section: params.get('section') || (filter.category === 'all' ? null : filter.category),
    query: filter.query,
    sort: filter.sort,
    afford: params.get('afford') === '1',
    free: params.get('free') === '1',
  };
}

/** A place as the address keeps it: only what differs from the default, so a plain Shop has a plain address. */
export function shopPlaceSearch(place: ShopPlace): string {
  const params = new URLSearchParams();
  if (place.section) params.set('section', place.section);
  if (place.view === 'yours') {
    params.set('view', 'yours');
    return params.toString();
  }
  // The shared helper leaves out defaults, so every entry has a value.
  for (const [key, value] of Object.entries(itemFilterParams({ category: 'all', query: place.query, sort: place.sort }))) params.set(key, value!);
  if (place.afford) params.set('afford', '1');
  if (place.free) params.set('free', '1');
  return params.toString();
}

/** Whether the open section is narrowed at all, so the page knows to offer "Clear filters". */
export const shopPlaceFiltered = (place: ShopPlace): boolean => place.query.trim() !== '' || place.sort !== 'featured' || place.afford || place.free;

const canonical = (search: string): string => new URLSearchParams(search).toString();

export interface ShopPlaceState {
  place: ShopPlace;
  /** The section last chosen on this device as the Shop opened, for when the address names none. */
  remembered: string | null;
  /** Goes somewhere: pushed for a choice, replaced while typing. */
  go: (next: ShopPlace, how?: { replace?: boolean }) => void;
  /**
   * Opens another section on the side asked for, keeping the one left's search and order for coming back, and
   * remembers the choice.
   */
  openSection: (from: string, to: string, view: ShopView) => void;
}

/**
 * The Shop's place, kept in the address so it survives a reload, can be linked, and works with Back and Forward. The
 * page reads its own state rather than the address, since the router navigates inside a transition and a bound
 * search box would lose letters. The address follows: pushed for a choice, replaced while typing. An address this page
 * did not write (Back, Forward, a link) is read back into the state.
 */
export function useShopView(): ShopPlaceState {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [place, setPlace] = useState<ShopPlace>(() => readShopPlace(params));
  // Read once: going Back to a plain address should land where the Shop first opened, not on the latest choice.
  const [remembered] = useState(rememberedSection);
  const latest = useRef(place);
  latest.current = place;
  const kept = useRef(new Map<string, SectionFilter>());
  /** The address last seen, so arriving at it twice is not news. */
  const seen = useRef(canonical(location.search));
  /** Addresses written here that the router has not reached yet, oldest first. */
  const pending = useRef<string[]>([]);

  useEffect(() => {
    const now = canonical(location.search);
    if (now === seen.current) return;
    seen.current = now;
    const mine = pending.current.indexOf(now);
    if (mine >= 0) {
      // One of ours: it and anything older have landed or been overtaken.
      pending.current.splice(0, mine + 1);
      return;
    }
    // Not ours (Back, Forward or a link), so the page follows the address.
    pending.current = [];
    setPlace(readShopPlace(new URLSearchParams(location.search)));
  }, [location.search]);

  const go = useCallback(
    (next: ShopPlace, how: { replace?: boolean } = {}) => {
      setPlace(next);
      latest.current = next;
      const search = shopPlaceSearch(next);
      const last = pending.current[pending.current.length - 1] ?? seen.current;
      if (search === last) return;
      pending.current.push(search);
      setParams(new URLSearchParams(search), { replace: how.replace ?? false });
    },
    [setParams],
  );

  const openSection = useCallback(
    (from: string, to: string, view: ShopView) => {
      const now = latest.current;
      kept.current.set(from, { query: now.query, sort: now.sort });
      rememberSection(to);
      go({ ...now, view, section: to, ...(kept.current.get(to) ?? { query: '', sort: 'featured' }) });
    },
    [go],
  );

  return { place, remembered, go, openSection };
}
