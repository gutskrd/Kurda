import { describe, expect, it } from 'vitest';
import { UNKNOWN_JOB_PATIENCE_MS, UNKNOWN_JOB_RETRY_MS, unknownJobWait } from './worker.js';

describe('a job no handler knows', () => {
  it('is put back for a newer worker while a deploy could still be under way', () => {
    expect(unknownJobWait(1_000, 1_000)).toBe(UNKNOWN_JOB_RETRY_MS);
    expect(unknownJobWait(1_000, 1_000 + UNKNOWN_JOB_PATIENCE_MS - 1)).toBe(UNKNOWN_JOB_RETRY_MS);
  });

  it('fails once it is too old to be waiting on a deploy', () => {
    expect(unknownJobWait(1_000, 1_000 + UNKNOWN_JOB_PATIENCE_MS)).toBeNull();
  });
});
