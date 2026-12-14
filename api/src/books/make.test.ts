/** The book made in a worker thread (make.ts), as the server makes it: the same PDF bytes as one made in place. */
import { describe, expect, it } from 'vitest';
import { makeRoadBook, makeRoadBookInWorker } from './make.js';

describe('the book made in a worker', () => {
  it('sends back the edition asked for, and ends', async () => {
    // Tests run without the loader the server starts with, so the worker is told to use it.
    const pdf = await makeRoadBookInWorker('de', [1], ['--import', 'tsx']);
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(/\/Lang \(([^)]*)\)/.exec(pdf.toString('latin1'))?.[1]).toBe('de');
    const here = await makeRoadBook('de', [1]);
    expect(pdf.byteLength).toBe(here.byteLength);
  }, 120_000);

  it('fails, rather than waiting, when the worker cannot make the book', async () => {
    await expect(makeRoadBookInWorker('en', [1], [])).rejects.toThrow();
  }, 60_000);
});
