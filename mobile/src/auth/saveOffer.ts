import { localDay } from '../garden/visits';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/**
 * Whether a guest's lesson ends on the offer to save their progress (lesson/components/SaveProgressOffer.tsx): after
 * their first finished lesson, then on a later learning day, up to three times in all. A guest who keeps coming back
 * has more to lose each time, but asking after every lesson would be nagging. The guest's profile and the account gate
 * keep the way to an account open after that.
 */
export const SAVE_OFFERS = 3;

const key = (guestId: string): string => `hevalo_save_offer_v1:${guestId}`;

/** How often the offer was seen and on which of the learner's days last; an older phone kept only '1' for once. */
type Offered = { times: number; day: string };

function read(raw: string | null): Offered {
  if (raw === null) return { times: 0, day: '' };
  if (raw === '1') return { times: 1, day: '' };
  try {
    const seen = JSON.parse(raw) as Partial<Offered>;
    if (typeof seen.times === 'number' && typeof seen.day === 'string') return { times: seen.times, day: seen.day };
  } catch {
    // Unreadable: asked enough already.
  }
  return { times: SAVE_OFFERS, day: '' };
}

export async function saveOfferDue(guestId: string, today: string = localDay(), store: DeviceStore = deviceStore): Promise<boolean> {
  const seen = read(await store.get(key(guestId)));
  return seen.times === 0 || (seen.times < SAVE_OFFERS && seen.day !== today);
}

export async function markSaveOffered(guestId: string, today: string = localDay(), store: DeviceStore = deviceStore): Promise<void> {
  const seen = read(await store.get(key(guestId)));
  await store.set(key(guestId), JSON.stringify({ times: seen.times + 1, day: today }));
}
