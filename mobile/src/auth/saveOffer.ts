import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/**
 * Whether a guest's lesson ends on the offer to save their progress (lesson/components/SaveProgressOffer.tsx): once
 * per guest on this phone, after their first finished lesson, since asking after every lesson would be nagging. The
 * guest's profile and the account gate keep the way to an account open after that.
 */
const key = (guestId: string): string => `hevalo_save_offer_v1:${guestId}`;

export async function saveOfferDue(guestId: string, store: DeviceStore = deviceStore): Promise<boolean> {
  return (await store.get(key(guestId))) === null;
}

export async function markSaveOffered(guestId: string, store: DeviceStore = deviceStore): Promise<void> {
  await store.set(key(guestId), '1');
}
