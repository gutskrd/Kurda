/** Learn offers the find-your-place test by itself once per account in a browser, and never again after that. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { notePlaceOffered, placeOffered } from './findPlace';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('the find-your-place offer', () => {
  it('is made once per account, and a shared browser keeps the last few accounts', () => {
    expect(placeOffered('u1')).toBe(false);
    notePlaceOffered('u1');
    expect(placeOffered('u1')).toBe(true);
    for (const id of ['u2', 'u3', 'u4', 'u5', 'u6']) notePlaceOffered(id);
    expect(placeOffered('u6')).toBe(true);
    expect(placeOffered('u2')).toBe(true);
    expect(placeOffered('u1')).toBe(false);
  });

  it('is not made by itself in a browser that remembers nothing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(placeOffered('u1')).toBe(true);
  });
});
