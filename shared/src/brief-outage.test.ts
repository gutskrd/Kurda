import { describe, expect, it } from 'vitest';
import { BRIEF_OUTAGE_RETRY_SECONDS, briefOutageWaitMs } from './brief-outage.js';

describe('briefOutageWaitMs', () => {
  it('waits at least as long as the server asks, and spreads the returns over as long again', () => {
    expect(briefOutageWaitMs(() => 0)).toBe(BRIEF_OUTAGE_RETRY_SECONDS * 1000);
    expect(briefOutageWaitMs(() => 0.5)).toBe(BRIEF_OUTAGE_RETRY_SECONDS * 1500);
    expect(briefOutageWaitMs(() => 0.999)).toBeLessThanOrEqual(BRIEF_OUTAGE_RETRY_SECONDS * 2000);
  });
});
