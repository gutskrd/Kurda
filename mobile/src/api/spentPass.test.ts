import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { ApiClient } from './client';
import { FIRST_QUESTIONS } from './firstQuestions';
import { MemoryTokenStorage } from './types';

const LASTS_S = 900;
const answer = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** An access token given `ago` seconds ago by Hevalo's clock; the signature is never read here. */
const pass = (ago: number, name = 'x'): string => {
  const iat = Math.floor(Date.now() / 1000) - ago;
  return `${name}.${btoa(JSON.stringify({ sub: 'u1', iat, exp: iat + LASTS_S })).replace(/=+$/, '')}.y`;
};

type Refusal = () => Response;

/** A phone signed in with `access`, and a Hevalo that refuses every pass but `good`, which a renewal gives. */
async function phone(access: string, good: string, renewal: Refusal = () => answer(200, { accessToken: good, refreshToken: 'ref-2' })) {
  const storage = new MemoryTokenStorage();
  await storage.set({ accessToken: access, refreshToken: 'ref-1' });
  const asked: string[] = [];
  const fetchFn = async (url: string, init: RequestInit): Promise<Response> => {
    const path = url.replace('https://api.test', '');
    const refused = path !== '/auth/refresh' && (init.headers as Record<string, string>).authorization !== `Bearer ${good}`;
    asked.push(refused ? `${path} refused` : path);
    if (path === '/auth/refresh') return renewal();
    return refused ? answer(401, { code: 'UNAUTHORIZED' }) : answer(200, { path });
  };
  const told = { onLogout: vi.fn(), onEnded: vi.fn(), onReach: vi.fn() };
  return { client: new ApiClient({ baseUrl: 'https://api.test', storage, fetchFn: fetchFn as never, ...told }), asked, storage, told };
}

beforeEach(() => void vi.useFakeTimers({ now: new Date('2027-01-01T12:00:00Z'), toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

describe('a session whose pass has run out', () => {
  it('is renewed first as the app opens, and then everything goes out together, each question once', async () => {
    const good = pass(0, 'good');
    const { client, asked } = await phone(pass(3600), good);
    const open = client.open('/me', () => FIRST_QUESTIONS);
    const aScreen = client.get('/me/social');
    expect(await open).toEqual({ ok: true, data: { path: '/me' } });
    expect(await aScreen).toEqual({ ok: true, data: { path: '/me/social' } });
    expect(asked).toEqual(['/auth/refresh', ...FIRST_QUESTIONS]);
  });

  it('is left alone while the pass lasts', async () => {
    const good = pass(300, 'good');
    const { client, asked } = await phone(good, good);
    await client.open('/me', () => FIRST_QUESTIONS);
    expect(asked).toEqual(FIRST_QUESTIONS);
  });

  it('is renewed once for all that is asked after a pause, and nothing is refused', async () => {
    const first = pass(0, 'first');
    const { client, asked } = await phone(first, first);
    await client.get('/me');
    vi.setSystemTime(Date.now() + 3600_000);
    const later = pass(0, 'later');
    const back = await phone(first, later);
    await Promise.all(['/chat/unread', '/me/social', '/play/invites'].map((path) => back.client.get(path)));
    expect(asked).toEqual(['/me']);
    expect(back.asked).toEqual(['/auth/refresh', '/chat/unread', '/me/social', '/play/invites']);
  });

  it('is renewed once, not at every question, on a phone whose clock is a day ahead', async () => {
    const good = pass(86_400, 'good');
    const { client, asked } = await phone(pass(86_500), good);
    for (const path of ['/me', '/me/social', '/chat/unread']) expect(await client.get(path)).toMatchObject({ ok: true });
    expect(asked).toEqual(['/auth/refresh', '/me', '/me/social', '/chat/unread']);
  });

  it('is renewed before a file goes up, rather than after it was refused', async () => {
    const good = pass(0, 'good');
    const { client, asked } = await phone(pass(3600), good);
    expect(await client.getAccessToken()).toBe(good);
    expect(asked).toEqual(['/auth/refresh']);
  });

  it('stays signed in without a connection, and the app hears that nobody was reached', async () => {
    const { client, asked, storage, told } = await phone(pass(3600), pass(0, 'good'), () => {
      throw new TypeError('no route');
    });
    expect(await client.get('/me')).toMatchObject({ ok: false, error: { kind: 'network' } });
    expect(asked).toEqual(['/auth/refresh']);
    expect(told.onReach).toHaveBeenCalledWith(false);
    expect(await storage.get()).not.toBeNull();
  });

  it('asks anyway where Hevalo cannot renew it just now, so the answer says why', async () => {
    const { client, asked, storage } = await phone(pass(3600), pass(0, 'good'), () => answer(503, { code: 'X' }));
    expect(await client.get('/me')).toMatchObject({ ok: false });
    expect(asked.slice(0, 2)).toEqual(['/auth/refresh', '/me refused']);
    expect(await storage.get()).not.toBeNull();
  });

  it('ends once where Hevalo has ended it', async () => {
    const { client, asked, storage, told } = await phone(pass(3600), pass(0, 'good'), () => answer(401, { code: 'INVALID_REFRESH_TOKEN' }));
    expect(await client.open('/me', () => FIRST_QUESTIONS)).toMatchObject({ ok: false, error: { kind: 'unauthorized' } });
    expect(asked).toEqual(['/auth/refresh']);
    expect(told.onEnded).toHaveBeenCalledTimes(1);
    expect(told.onLogout).toHaveBeenCalledTimes(1);
    expect(await storage.get()).toBeNull();
  });
});
