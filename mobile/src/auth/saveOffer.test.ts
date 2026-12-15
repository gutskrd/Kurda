import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { memoryStore as memory } from '../keyboard/deviceStore';
import { SAVE_OFFERS, markSaveOffered, saveOfferDue } from './saveOffer';

describe('the offer to save a guest’s progress', () => {
  it('comes after the first lesson, then once on each later learning day, three times in all', async () => {
    const store = memory();
    const seen: boolean[] = [];
    for (const day of ['2026-11-02', '2026-11-02', '2026-11-03', '2026-11-03', '2026-11-06', '2026-11-09', '2026-11-12']) {
      const due = await saveOfferDue('g1', day, store);
      seen.push(due);
      if (due) await markSaveOffered('g1', day, store);
    }
    expect(seen).toEqual([true, false, true, false, true, false, false]);
    expect(seen.filter(Boolean)).toHaveLength(SAVE_OFFERS);
  });

  it('counts an older phone’s single offer as the first, and comes back on the next learning day', async () => {
    const store = memory({ 'hevalo_save_offer_v1:g1': '1' });
    expect(await saveOfferDue('g1', '2026-11-03', store)).toBe(true);
    await markSaveOffered('g1', '2026-11-03', store);
    expect(await saveOfferDue('g1', '2026-11-03', store)).toBe(false);
  });

  it('asks no more when what the phone kept cannot be read', async () => {
    expect(await saveOfferDue('g1', '2026-11-03', memory({ 'hevalo_save_offer_v1:g1': '{' }))).toBe(false);
  });

  it('keeps each guest’s offers apart', async () => {
    const store = memory();
    await markSaveOffered('g1', '2026-11-02', store);
    expect(await saveOfferDue('g2', '2026-11-02', store)).toBe(true);
  });
});
