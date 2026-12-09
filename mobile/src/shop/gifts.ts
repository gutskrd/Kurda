import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';

/** A cosmetic somebody sent you. */
export interface ReceivedGift {
  id: string;
  sku: string;
  name: string;
  category: string;
  assetUrl: string | null;
  /** how many of it came in the one gift; absent from an API older than several at once, which means one */
  quantity?: number;
  /** null for "a Hevalo learner": a closed account, or one with a block either way */
  from: { id: string; username: string; displayName?: string | null } | null;
  seenAt: string | null;
  createdAt: string;
}

/**
 * Buy an item for somebody else. `expectedPrice` is the price shown when tapped; the server refuses on a mismatch
 * rather than quietly charging the difference. `idempotencyKey` stops a double tap or a retry after a dropped
 * connection from sending (and charging for) two gifts.
 */
export function giftItem(
  client: ApiClient,
  input: { sku: string; toUserId: string; expectedPrice: number; idempotencyKey: string },
): Promise<ApiResult<{ balance: number }>> {
  return client.post<{ balance: number }>('/shop/gift', input);
}

export function receivedGifts(client: ApiClient): Promise<ApiResult<{ gifts: ReceivedGift[]; unseen: number }>> {
  return client.get<{ gifts: ReceivedGift[]; unseen: number }>('/me/gifts');
}

/** Clears the badge. Sent once the list has actually been on screen. */
export function markGiftsSeen(client: ApiClient): Promise<ApiResult<{ seen: number }>> {
  return client.post<{ seen: number }>('/me/gifts/seen');
}
