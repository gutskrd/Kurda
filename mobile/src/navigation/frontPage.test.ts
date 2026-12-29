import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const settle = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../../modules/hevalo-front', () => ({ front: { settleAsync: settle } }));
import { pagesOpen } from './frontPage';

describe('the page left in front once another closes', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('is put back in the screen reader’s reach at once, and again when the closed one has slid away', () => {
    pagesOpen(1);
    pagesOpen(2);
    pagesOpen(3);
    vi.runAllTimers();
    expect(settle).not.toHaveBeenCalled();
    pagesOpen(2);
    expect(settle).toHaveBeenCalledTimes(1);
    pagesOpen(1);
    vi.runAllTimers();
    expect(settle).toHaveBeenCalledTimes(3);
    // One page taking another's place closes nothing under it.
    pagesOpen(1);
    vi.runAllTimers();
    expect(settle).toHaveBeenCalledTimes(3);
  });
});
