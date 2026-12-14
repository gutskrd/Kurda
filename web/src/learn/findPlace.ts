/**
 * Whether this browser has already offered a learner the test that finds their place on the road (shared
 * `findsPlaceFirst`), so Learn opens it by itself once per account and leaves it to the path's own offers after.
 */
const KEY = 'hevalo.learn.placeOffered';

export function placeOffered(userId: string): boolean {
  try {
    return (localStorage.getItem(KEY) ?? '').split(' ').includes(userId);
  } catch {
    // A browser that will not remember offers nothing by itself, rather than the same test on every visit.
    return true;
  }
}

export function notePlaceOffered(userId: string): void {
  try {
    const kept = (localStorage.getItem(KEY) ?? '').split(' ').filter((id) => id && id !== userId);
    // a shared computer keeps the last few accounts it offered the test to
    localStorage.setItem(KEY, [...kept.slice(-4), userId].join(' '));
  } catch {
    // nothing kept
  }
}
