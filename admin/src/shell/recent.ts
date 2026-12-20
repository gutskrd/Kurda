/**
 * The pages this person opened last, newest first, so search can offer them before anything is typed. Only nav ids are
 * kept, on this device: never a user, a case or anything a page showed.
 */
const KEY = 'hevalo-admin-recent';
const KEEP = 5;

export function recentPages(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string').slice(0, KEEP) : [];
  } catch {
    return [];
  }
}

export function rememberPage(id: string): void {
  const next = [id, ...recentPages().filter((x) => x !== id)].slice(0, KEEP);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // A private window may refuse storage; search then simply has nothing recent to offer.
  }
}
