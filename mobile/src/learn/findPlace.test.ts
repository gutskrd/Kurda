import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { memoryStore, type DeviceStore } from '../keyboard/deviceStore';
import { notePlaceOffered, placeOffered } from './findPlace';

describe('the find-your-place offer', () => {
  it('is made once per account on a phone', async () => {
    const store = memoryStore();
    expect(await placeOffered('a', store)).toBe(false);
    await notePlaceOffered('a', store);
    expect(await placeOffered('a', store)).toBe(true);
    expect(await placeOffered('b', store)).toBe(false);
  });

  it('keeps only the last few accounts on a shared phone', async () => {
    const store = memoryStore();
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) await notePlaceOffered(id, store);
    expect(await placeOffered('a', store)).toBe(false);
    expect(await placeOffered('f', store)).toBe(true);
    expect(await placeOffered('b', store)).toBe(true);
  });

  it('offers nothing by itself when the phone cannot remember', async () => {
    const broken: DeviceStore = {
      get: () => Promise.reject(new Error('locked')),
      set: () => Promise.reject(new Error('locked')),
      remove: () => Promise.reject(new Error('locked')),
    };
    expect(await placeOffered('a', broken)).toBe(true);
    await expect(notePlaceOffered('a', broken)).resolves.toBeUndefined();
  });
});
