import { afterEach, describe, expect, it, vi } from 'vitest';
import { getJson } from './ferheng-source.js';

const reply = (status: number, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

/** Records the waits instead of sleeping, so the tests run instantly and can check how long each pause would be. */
function waits(): { wait: (ms: number) => Promise<void>; asked: number[] } {
  const asked: number[] = [];
  return { asked, wait: async (ms) => void asked.push(ms) };
}

afterEach(() => vi.unstubAllGlobals());

describe('getJson', () => {
  it('reads a file on the first try without waiting', async () => {
    const fetch = vi.fn().mockResolvedValue(reply(200, { a: 1 }));
    vi.stubGlobal('fetch', fetch);
    const { wait, asked } = waits();
    await expect(getJson('https://x/a.json', wait)).resolves.toEqual({ a: 1 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(asked).toEqual([]);
  });

  it('tries again after a rate limit or a server error, waiting longer each time', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(reply(429)).mockResolvedValueOnce(reply(503)).mockResolvedValue(reply(200, [1]));
    vi.stubGlobal('fetch', fetch);
    const { wait, asked } = waits();
    await expect(getJson('https://x/a.json', wait)).resolves.toEqual([1]);
    expect(asked).toEqual([2000, 4000]);
  });

  it('waits as long as the host asks, up to a minute', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(reply(429, {}, { 'retry-after': '5' }))
      .mockResolvedValueOnce(reply(429, {}, { 'retry-after': '600' }))
      .mockResolvedValue(reply(200, []));
    vi.stubGlobal('fetch', fetch);
    const { wait, asked } = waits();
    await getJson('https://x/a.json', wait);
    expect(asked).toEqual([5000, 60_000]);
  });

  it('tries again when the connection fails', async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValue(reply(200, 'ok'));
    vi.stubGlobal('fetch', fetch);
    const { wait } = waits();
    await expect(getJson('https://x/a.json', wait)).resolves.toBe('ok');
  });

  it('gives up after four tries and says why', async () => {
    const fetch = vi.fn().mockResolvedValue(reply(502));
    vi.stubGlobal('fetch', fetch);
    const { wait, asked } = waits();
    await expect(getJson('https://x/a.json', wait)).rejects.toThrow('502');
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(asked).toHaveLength(3);
  });

  it('does not retry a missing file', async () => {
    const fetch = vi.fn().mockResolvedValue(reply(404));
    vi.stubGlobal('fetch', fetch);
    const { wait } = waits();
    await expect(getJson('https://x/gone.json', wait)).rejects.toThrow('404');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
