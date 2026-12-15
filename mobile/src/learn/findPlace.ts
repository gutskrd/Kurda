import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/**
 * Whether this phone has already offered a learner the test that finds their place on the road (shared
 * `findsPlaceFirst`), so Learn opens it by itself once per account and leaves it to the path's own offers after.
 */
const KEY = 'hevalo.learn.place-offered.v1';

export async function placeOffered(userId: string, store: DeviceStore = deviceStore): Promise<boolean> {
  try {
    return ((await store.get(KEY)) ?? '').split(' ').includes(userId);
  } catch {
    // A phone that will not remember offers nothing by itself, rather than the same test on every visit.
    return true;
  }
}

export async function notePlaceOffered(userId: string, store: DeviceStore = deviceStore): Promise<void> {
  try {
    const kept = ((await store.get(KEY)) ?? '').split(' ').filter((id) => id && id !== userId);
    // a shared phone keeps the last few accounts it offered the test to
    await store.set(KEY, [...kept.slice(-4), userId].join(' '));
  } catch {
    // nothing kept
  }
}
