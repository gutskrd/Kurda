import { describe, expect, it, vi } from 'vitest';
import { Cache, type CacheClient } from '../cache/cache.js';
import { GameAvailabilityService, bustGames } from './availability.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A store that forgets a key once its time is over, as the real one does. */
function forgetful(): CacheClient {
  const store = new Map<string, { value: string; until: number }>();
  return {
    get: async (key) => {
      const kept = store.get(key);
      return kept && Date.now() < kept.until ? kept.value : null;
    },
    set: async (key: string, value: string, _ex: 'EX', seconds: number) => {
      store.set(key, { value, until: Date.now() + seconds * 1000 });
    },
    del: async (key) => {
      store.delete(key);
    },
  };
}

describe('which games can be played', () => {
  it('is said at once even after days on which nobody asked, and counted again behind it', async () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 5, 1, 12), toFake: ['Date'] });
    try {
      const none = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      let goOn = (): void => undefined;
      let counts = 0;
      const query = vi.fn(async () => {
        counts += 1;
        if (counts > 1) await new Promise<void>((done) => (goOn = done));
        return { rows: [] };
      });
      const counter = { count: async () => ({ levels: none }) };
      const cache = new Cache(forgetful());
      const games = new GameAvailabilityService(
        { query } as never,
        { vocabulary: async () => [] } as never,
        { levels: async () => none } as never,
        { 'memory-thief': counter, 'hear-it': counter, 'last-letter': counter },
        cache,
      );
      const first = await games.forDialect('kmr');
      vi.setSystemTime(Date.now() + 5 * DAY_MS);
      // the second count never ends here: an answer that waited for it would never come
      expect(await games.forDialect('kmr')).toEqual(first);
      expect(query).toHaveBeenCalledTimes(2);
      goOn();
      await new Promise((done) => setTimeout(done));
      // once something is published, the next answer waits for its own count
      await bustGames(cache);
      counts = 0;
      await games.forDialect('kmr');
      expect(query).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
