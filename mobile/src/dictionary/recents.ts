/** The recent-searches list, and how it is kept on this phone for the account that searched. */

export const MAX_RECENTS = 10;

/** Add a term to the front of the recents: trimmed, de-duplicated case-insensitively, capped. Blank terms are ignored. */
export function pushRecent(list: string[], term: string, max = MAX_RECENTS): string[] {
  const trimmed = term.trim();
  if (trimmed.length === 0) return list;
  const withoutDup = list.filter((t) => t.toLowerCase() !== trimmed.toLowerCase());
  return [trimmed, ...withoutDup].slice(0, max);
}

/** Where the search page keeps its recent searches on this phone. */
export const SEARCH_RECENTS_KEY = 'hevalo_search_recents_v1';

/**
 * The stored recents as they read for `who`: a list another account left on a shared phone is not theirs to see, and
 * the older form, a bare list, has no owner to show it to.
 */
export function recentsFor(raw: string | null, who: string | null): string[] {
  if (!raw || !who) return [];
  try {
    const kept = JSON.parse(raw) as { who?: unknown; terms?: unknown };
    if (kept?.who !== who || !Array.isArray(kept.terms)) return [];
    return kept.terms.filter((x): x is string => typeof x === 'string');
  } catch {
    return [];
  }
}

/** The recents as they are stored, under the account that searched. */
export function storedRecents(who: string, terms: string[]): string {
  return JSON.stringify({ who, terms });
}
