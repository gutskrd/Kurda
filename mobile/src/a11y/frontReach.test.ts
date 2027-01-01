import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const phone = vi.hoisted(() => ({ moving: false, settle: vi.fn(async () => {}) }));
vi.mock('../../modules/hevalo-front', () => ({ front: { settleAsync: phone.settle, movingAsync: async () => phone.moving } }));
import { settleFront } from './frontReach';

describe('what stands in front once a page or a sheet has closed', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    phone.moving = false;
    phone.settle.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('is put back in the screen reader’s reach at once, and twice more once the phone stands still', async () => {
    settleFront();
    expect(phone.settle).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(phone.settle).toHaveBeenCalledTimes(3);
  });

  it('is put back for as long as a slow phone is still moving something, and not for ever', async () => {
    phone.moving = true;
    settleFront();
    await vi.advanceTimersByTimeAsync(5000);
    const so = phone.settle.mock.calls.length;
    expect(so).toBe(5);
    phone.moving = false;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(phone.settle).toHaveBeenCalledTimes(so + 2);

    phone.moving = true;
    settleFront();
    await vi.advanceTimersByTimeAsync(20_000);
    const at = phone.settle.mock.calls.length;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(phone.settle).toHaveBeenCalledTimes(at);
  });

  it('is looked after once when two close one after the other', async () => {
    settleFront();
    settleFront();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(phone.settle).toHaveBeenCalledTimes(4);
  });
});
