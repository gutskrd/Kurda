import { describe, expect, it, vi } from 'vitest';
import { DAILY_NUDGES, PushService, redisNudgeCap, type NudgeCap } from './service.js';
import { StubPushProvider, type PushPlatform } from './provider.js';
import type { DeviceToken, DeviceTokenService } from './tokens-service.js';

function fakeTokens(devices: DeviceToken[], locale: string | null = 'en', timeZone: string | null = 'UTC') {
  const prune = vi.fn(async (_tokens: readonly string[]) => _tokens.length);
  const svc = {
    recipient: async () => ({ devices, locale, timeZone }),
    prune,
  } as unknown as DeviceTokenService;
  return { svc, prune };
}

const dev = (token: string, platform: PushPlatform = 'android'): DeviceToken => ({ token, platform });

describe('PushService.deliver', () => {
  it('sends to every device and reports the count', async () => {
    const provider = new StubPushProvider();
    const { svc } = fakeTokens([dev('a1'), dev('i1', 'ios')]);
    const report = await new PushService(svc, provider).deliver('u1', { category: 'events', title: 'Hi', body: 'there' });
    expect(report).toEqual({ sent: 2, pruned: 0 });
    expect(provider.sent).toHaveLength(2);
    expect(provider.sent[0]).toMatchObject({ title: 'Hi', body: 'there' });
  });

  it('tells the phone the category beside the data, so a push naming no screen still opens somewhere', async () => {
    const provider = new StubPushProvider();
    const { svc } = fakeTokens([dev('a1')]);
    await new PushService(svc, provider).deliver('u1', {
      category: 'progress',
      title: 'A new badge',
      body: 'You earned Ders today.',
      data: { kind: 'badge', day: '2026-10-21' },
    });
    await new PushService(svc, provider).deliver('u1', { category: 'events', title: 't', body: 'b' });
    expect(provider.sent[0]!.data).toEqual({ kind: 'badge', day: '2026-10-21', category: 'progress' });
    expect(provider.sent[1]!.data).toEqual({ category: 'events' });
  });

  it('words the push in the reader’s language, English for one it does not speak, and keeps a kind it has no words for as written', async () => {
    const notice = {
      category: 'friends' as const,
      title: 'Removed from a group',
      body: 'You were removed from Pirtûkxane. An admin can add you again.',
      data: { kind: 'group_removed', groupId: 'g1', groupName: 'Pirtûkxane' },
    };
    const deliver = async (locale: string | null, n: Parameters<PushService['deliver']>[1] = notice) => {
      const provider = new StubPushProvider();
      await new PushService(fakeTokens([dev('a1')], locale).svc, provider).deliver('u1', n);
      return provider.sent[0]!;
    };
    expect(await deliver('de')).toMatchObject({ title: 'Aus einer Gruppe entfernt', body: 'Du wurdest aus Pirtûkxane entfernt. Ein Admin kann dich wieder hinzufügen.' });
    expect((await deliver('de')).data).toEqual({ ...notice.data, category: 'friends' });
    expect(await deliver('it')).toMatchObject({ title: notice.title, body: notice.body });
    expect(await deliver(null)).toMatchObject({ title: notice.title, body: notice.body });
    expect(await deliver('de', { category: 'letters', title: 'Ein Vogel ist an deinem Fenster', body: 'Azad hat dir einen Brief geschrieben.', data: { kind: 'letter' } }))
      .toMatchObject({ title: 'Ein Vogel ist an deinem Fenster', body: 'Azad hat dir einen Brief geschrieben.' });
  });

  it('lets a streak reminder lapse within hours, and leaves other news to the service default', async () => {
    const provider = new StubPushProvider();
    const { svc } = fakeTokens([dev('a1')]);
    await new PushService(svc, provider).deliver('u1', { category: 'streak', title: 't', body: 'b' });
    await new PushService(svc, provider).deliver('u1', { category: 'progress', title: 't', body: 'b' });
    expect(provider.sent[0]!.ttlSeconds).toBe(2 * 60 * 60);
    expect(provider.sent[1]!.ttlSeconds).toBeUndefined();
  });

  it('prunes tokens the provider rejects', async () => {
    const provider = new StubPushProvider(new Set(['bad']));
    const { svc, prune } = fakeTokens([dev('good'), dev('bad')]);
    const report = await new PushService(svc, provider).deliver('u1', { category: 'games', title: 't', body: 'b' });
    expect(report.sent).toBe(1);
    expect(report.pruned).toBe(1);
    expect(prune).toHaveBeenCalledWith(['bad']);
  });

  it('suppresses delivery when the preference gate denies', async () => {
    const provider = new StubPushProvider();
    const { svc } = fakeTokens([dev('a1')]);
    const gate = { allows: vi.fn(async () => false) };
    const report = await new PushService(svc, provider, gate).deliver('u1', {
      category: 'marketing',
      title: 't',
      body: 'b',
    });
    expect(report).toEqual({ sent: 0, pruned: 0, suppressed: true });
    expect(gate.allows).toHaveBeenCalledWith('u1', 'marketing');
    expect(provider.sent).toHaveLength(0);
  });

  it('holds a letter back until quiet hours end, and drops anything else they stop', async () => {
    const provider = new StubPushProvider();
    const { svc } = fakeTokens([dev('a1')]);
    const morning = new Date('2026-11-18T07:00:00Z');
    const gate = { allows: vi.fn(async () => false), quietUntil: vi.fn(async () => morning) };
    const service = new PushService(svc, provider, gate);
    expect(await service.deliver('u1', { category: 'letters', title: 't', body: 'b' })).toEqual({ sent: 0, pruned: 0, suppressed: true, heldUntil: morning });
    expect(await service.deliver('u1', { category: 'friends', title: 't', body: 'b' })).toEqual({ sent: 0, pruned: 0, suppressed: true });
    expect(gate.quietUntil).toHaveBeenCalledTimes(1);
    // letters turned off are never sent, so nothing is held for them
    gate.quietUntil.mockResolvedValueOnce(null as unknown as Date);
    expect(await service.deliver('u1', { category: 'letters', title: 't', body: 'b' })).toEqual({ sent: 0, pruned: 0, suppressed: true });
    expect(provider.sent).toHaveLength(0);
  });

  it('holds a letter for the end of a parent’s rest, and drops anything else it stops', async () => {
    const provider = new StubPushProvider();
    const { svc } = fakeTokens([dev('a1')]);
    const rested = new Date('2026-11-19T00:00:00Z');
    const muted = vi.fn(async (): Promise<boolean | Date> => rested);
    const service = new PushService(svc, provider, undefined, muted);
    expect(await service.deliver('u1', { category: 'letters', title: 't', body: 'b' })).toEqual({ sent: 0, pruned: 0, suppressed: true, heldUntil: rested });
    expect(await service.deliver('u1', { category: 'messages', title: 't', body: 'b' })).toEqual({ sent: 0, pruned: 0, suppressed: true });
    muted.mockResolvedValueOnce(false);
    expect(await service.deliver('u1', { category: 'messages', title: 't', body: 'b' })).toMatchObject({ sent: 1 });
    expect(provider.sent).toHaveLength(1);
  });

  it('is a no-op when the user has no devices', async () => {
    const provider = new StubPushProvider();
    const { svc, prune } = fakeTokens([]);
    expect(await new PushService(svc, provider).deliver('u1', { category: 'games', title: 't', body: 'b' })).toEqual({ sent: 0, pruned: 0 });
    expect(provider.sent).toHaveLength(0);
    expect(prune).not.toHaveBeenCalled();
  });

  it('lets a person hear only a few of Hevalo’s own nudges a day, while people reaching them always get through', async () => {
    const provider = new StubPushProvider();
    const { svc } = fakeTokens([dev('a1')], 'en', 'Asia/Baghdad');
    const counts = new Map<string, number>();
    const take = vi.fn(async (userId: string, day: string) => {
      const n = (counts.get(`${userId}|${day}`) ?? 0) + 1;
      counts.set(`${userId}|${day}`, n);
      return n <= DAILY_NUDGES;
    });
    const service = new PushService(svc, provider, undefined, undefined, { take });
    const nudges = ['streak', 'progress', 'garden', 'events'] as const;
    const reports = [];
    for (const category of nudges) reports.push(await service.deliver('u1', { category, title: 't', body: 'b' }));
    expect(reports.map((r) => r.sent)).toEqual([1, 1, 1, 0]);
    expect(reports[3]).toEqual({ sent: 0, pruned: 0, suppressed: true });
    // messages, letters, friends and game invites are people, never counted
    for (const category of ['messages', 'letters', 'friends', 'games'] as const) {
      expect((await service.deliver('u1', { category, title: 't', body: 'b' })).sent, category).toBe(1);
    }
    expect(take).toHaveBeenCalledTimes(4);
    // friends' posts and reactions have a count of their own
    await service.deliver('u1', { category: 'posts', title: 't', body: 'b' });
    expect(take.mock.lastCall).toEqual(['u1', expect.any(String), 'posts']);
    // counted on the person's own calendar day
    expect(take.mock.calls[0]![1]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('counts no nudge that could reach no phone', async () => {
    const take = vi.fn<NudgeCap['take']>(async () => true);
    const service = new PushService(fakeTokens([]).svc, new StubPushProvider(), undefined, undefined, { take });
    await service.deliver('u1', { category: 'streak', title: 't', body: 'b' });
    expect(take).not.toHaveBeenCalled();
  });
});

describe('redisNudgeCap', () => {
  /** A Redis stand-in that keeps counters, or fails every command. */
  function fakeRedis(fail = false) {
    const values = new Map<string, number>();
    const ttl = new Map<string, number>();
    const multi = () => {
      const ops: Array<() => [null, number]> = [];
      const chain = {
        incr(key: string) {
          ops.push(() => {
            values.set(key, (values.get(key) ?? 0) + 1);
            return [null, values.get(key)!];
          });
          return chain;
        },
        expire(key: string, seconds: number) {
          ops.push(() => {
            ttl.set(key, seconds);
            return [null, 1];
          });
          return chain;
        },
        exec: async () => {
          if (fail) throw new Error('connection lost');
          return ops.map((op) => op());
        },
      };
      return chain;
    };
    return { redis: { multi } as unknown as Parameters<typeof redisNudgeCap>[0], values, ttl };
  }

  it('allows the day’s few and refuses the rest, per person and day, and lets the counter lapse', async () => {
    const { redis, ttl } = fakeRedis();
    const cap = redisNudgeCap(redis, 2);
    expect([await cap.take('u1', '2026-12-14'), await cap.take('u1', '2026-12-14'), await cap.take('u1', '2026-12-14')]).toEqual([true, true, false]);
    expect(await cap.take('u2', '2026-12-14')).toBe(true);
    expect(await cap.take('u1', '2026-12-15')).toBe(true);
    expect(ttl.get('push:nudges:u1:2026-12-14')).toBe(2 * 24 * 60 * 60);
  });

  it('counts friends’ posts and reactions apart from the nudges, with a few of their own', async () => {
    const cap = redisNudgeCap(fakeRedis().redis, 1, 2);
    const day = '2026-12-14';
    expect([await cap.take('u1', day), await cap.take('u1', day)]).toEqual([true, false]);
    expect([await cap.take('u1', day, 'posts'), await cap.take('u1', day, 'posts'), await cap.take('u1', day, 'posts')]).toEqual([true, true, false]);
  });

  it('lets a push through when the counter cannot be reached', async () => {
    expect(await redisNudgeCap(fakeRedis(true).redis).take('u1', '2026-12-14')).toBe(true);
  });
});
