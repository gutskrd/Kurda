import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gewherPaidToday } from './gewher.js';

/** The day a source's payments are counted in is the learner's own, as the app says "tomorrow" by. */
describe('gems paid today', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-24T23:30:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts by the learner’s own midnight, not one for everybody', async () => {
    const paid = ['2026-12-24T22:15:00Z', '2026-12-24T23:10:00Z'].map((at) => ({ at: new Date(at) }));
    const client = { query: vi.fn().mockResolvedValue({ rows: paid }) } as unknown as Parameters<typeof gewherPaidToday>[0];
    // half past midnight in Amsterdam, where the first was still yesterday
    expect(await gewherPaidToday(client, 'someone', 'crop', 'Europe/Amsterdam')).toBe(1);
    expect(await gewherPaidToday(client, 'someone', 'crop', 'UTC')).toBe(2);
  });
});
