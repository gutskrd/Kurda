import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { ApiClient } from './client';
import { FIRST_QUESTIONS, firstQuestionsFor, rememberSessionKind, rememberedSessionKind, sessionKindOf } from './firstQuestions';
import { todayPath } from '../daily/todayPath';
import { FIRST_HOME } from '../feed/api';
import { memoryStore as memory } from '../keyboard/deviceStore';
import { MemoryTokenStorage } from './types';

const ok = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

/** An access token whose payload says it runs out `inSeconds` from now; the signature is never read here. */
const token = (inSeconds: number): string =>
  `x.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + inSeconds })).replace(/=+$/, '')}.y`;

async function signedIn(fetchFn: ReturnType<typeof vi.fn>, accessToken: string) {
  const storage = new MemoryTokenStorage();
  await storage.set({ accessToken, refreshToken: 'ref-1' });
  return new ApiClient({ baseUrl: 'https://api.test', storage, onLogout: vi.fn(), fetchFn: fetchFn as never });
}

describe('the first questions, asked beside the session check', () => {
  it('are answered once from what was already asked, with the same token', async () => {
    const fetchFn = vi.fn(async (url: string, _init?: RequestInit) => ok({ url }));
    const access = token(900);
    const client = await signedIn(fetchFn, access);
    client.prefetch(FIRST_QUESTIONS, access);
    expect(fetchFn).toHaveBeenCalledTimes(FIRST_QUESTIONS.length);
    expect(fetchFn.mock.calls[0]![1]).toMatchObject({ method: 'GET', headers: { authorization: `Bearer ${access}` } });
    const res = await client.get<{ url: string }>('/me/social');
    expect(res).toEqual({ ok: true, data: { url: 'https://api.test/me/social' } });
    expect(fetchFn).toHaveBeenCalledTimes(FIRST_QUESTIONS.length);
    // A second ask is the screen's own.
    await client.get('/me/social');
    expect(fetchFn).toHaveBeenCalledTimes(FIRST_QUESTIONS.length + 1);
  });

  it('are not handed to a request sent with another token, nor once they have waited too long', async () => {
    const fetchFn = vi.fn(async () => ok({}));
    const access = token(900);
    const client = await signedIn(fetchFn, 'another-token');
    client.prefetch(['/me/quests'], access);
    await client.get('/me/quests');
    expect(fetchFn).toHaveBeenCalledTimes(2);

    const fresh = await signedIn(fetchFn, access);
    fresh.prefetch(['/me/league'], access);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const later = Date.now() + 6000;
    const now = vi.spyOn(Date, 'now').mockReturnValue(later);
    await fresh.get('/me/league');
    now.mockRestore();
    expect(fetchFn).toHaveBeenCalledTimes(4);
  });
});

describe('the first questions by who signed in last', () => {
  const tokenFor = (sub: string): string => `x.${btoa(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 900 })).replace(/=+$/, '')}.y`;
  it('asks a child’s profile only what it may read, and a guest nothing meant for an account', async () => {
    const store = memory();
    await rememberSessionKind('kid-1', sessionKindOf({ kind: 'child' }), store);
    expect(firstQuestionsFor(tokenFor('kid-1'), await rememberedSessionKind(store), 'en')).toEqual(['/me', '/me/badges/unseen', '/me/inventory', '/events/active']);
    await rememberSessionKind('guest-1', sessionKindOf({ guest: true }), store);
    const guest = firstQuestionsFor(tokenFor('guest-1'), await rememberedSessionKind(store), 'en');
    expect(guest).toContain('/me/quests');
    expect(guest).not.toContain('/roj');
    expect(guest.filter((path) => path.startsWith('/me/today'))).toEqual([]);
    expect(guest).not.toContain('/me/social');
    expect(guest).not.toContain('/me/league');
  });

  it('asks the full set for an account, for another account than the one remembered, and with nothing remembered', async () => {
    const store = memory();
    const all = [...FIRST_QUESTIONS, '/me/today?weekStart=6'].sort();
    const asked = async (sub: string) => [...firstQuestionsFor(tokenFor(sub), await rememberedSessionKind(store), 'ku')].sort();
    expect(await asked('a')).toEqual(all);
    await rememberSessionKind('kid-1', 'child', store);
    expect(await asked('parent-1')).toEqual(all);
    await rememberSessionKind('p', sessionKindOf({ kind: 'person', guest: false }), store);
    expect(await asked('p')).toEqual(all);
  });

  it('ignores a remembered value it cannot read', async () => {
    const store = memory();
    await store.set('hevalo:first-questions:kind', '{not json');
    expect(await rememberedSessionKind(store)).toBeNull();
    await store.set('hevalo:first-questions:kind', JSON.stringify({ id: 'x', kind: 'admin' }));
    expect(await rememberedSessionKind(store)).toBeNull();
  });

  it('asks who is signed in first, then what Home shows, with the week as the reader’s language has it', async () => {
    const first = (locale: string) => firstQuestionsFor(tokenFor('a'), null, locale).slice(0, 4);
    expect(first('ku')).toEqual(['/me', FIRST_HOME, todayPath('ku'), '/roj']);
    expect(first('de')[2]).toBe(todayPath('de'));
    expect(first('de')[2]).not.toBe(first('ku')[2]);
  });

  it('asks what the app was opened for before Home, of a guest too and never of a child', async () => {
    const store = memory();
    const asked = async (sub: string) => firstQuestionsFor(tokenFor(sub), await rememberedSessionKind(store), 'en', { asks: ['/users/u2'], home: true });
    expect((await asked('a')).slice(0, 4)).toEqual(['/me', '/users/u2', FIRST_HOME, todayPath('en')]);
    await rememberSessionKind('g', 'guest', store);
    expect((await asked('g')).slice(0, 3)).toEqual(['/me', '/users/u2', FIRST_HOME]);
    await rememberSessionKind('k', 'child', store);
    expect(await asked('k')).not.toContain('/users/u2');
  });

  it('asks nothing of Home’s where another tab opens the app, and all that stands round every tab', () => {
    const asked = firstQuestionsFor(tokenFor('a'), null, 'en', { asks: ['/courses'], home: false });
    expect(asked.slice(0, 2)).toEqual(['/me', '/courses']);
    for (const path of [FIRST_HOME, todayPath('en'), '/roj', '/me/quests']) expect(asked).not.toContain(path);
    expect(asked).toContain('/chat/unread');
  });
});
