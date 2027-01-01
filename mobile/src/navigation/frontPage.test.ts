import { describe, expect, it, vi } from 'vitest';
const settle = vi.hoisted(() => vi.fn());
vi.mock('../a11y/frontReach', () => ({ settleFront: settle }));
import { pagesOpen } from './frontPage';

describe('the page left in front once another closes', () => {
  it('is put back in the screen reader’s reach', () => {
    pagesOpen(1);
    pagesOpen(2);
    pagesOpen(3);
    expect(settle).not.toHaveBeenCalled();
    pagesOpen(2);
    pagesOpen(1);
    expect(settle).toHaveBeenCalledTimes(2);
    // One page taking another's place closes nothing under it.
    pagesOpen(1);
    expect(settle).toHaveBeenCalledTimes(2);
  });
});
