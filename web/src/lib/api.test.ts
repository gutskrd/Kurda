import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRIEF_OUTAGE_CODE } from '@kurda/shared';
import { describeError, post, read, type ApiError } from './api';
import { translator, englishOnly as t } from '../i18n/I18nProvider';
import { fr } from '../i18n/fr';
import { en } from '../i18n/en';
import { jsonResponse } from '../test/utils';
import { API_URL } from './config';

const french = translator(fr, 'fr');

let server: ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;
beforeEach(() => {
  server = vi.fn(async () => jsonResponse(200, {}));
  vi.stubGlobal('fetch', server);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('asking the server', () => {
  it('reads and sends with nothing that says who asks', async () => {
    server.mockResolvedValueOnce(jsonResponse(200, { displayName: 'Hamo' }));
    expect(await read('/users/u1')).toEqual({ ok: true, data: { displayName: 'Hamo' } });
    expect(await post('/auth/password/forgot', { email: 'a@example.com' })).toEqual({ ok: true, data: {} });
    const [[url, get], [, sent]] = server.mock.calls as [[string, RequestInit], [string, RequestInit]];
    expect(url).toBe(`${API_URL}/users/u1`);
    expect(get.headers).toBeUndefined();
    expect(JSON.parse(String(sent.body))).toEqual({ email: 'a@example.com' });
    expect(Object.keys(sent.headers as object).sort()).toEqual(['content-type', 'idempotency-key']);
  });

  it('says what kind of refusal it was, with the server’s code, details and wait', async () => {
    server.mockResolvedValueOnce(jsonResponse(400, { code: 'WEAK_PASSWORD', message: 'weak', details: { reason: 'too-short' } }));
    expect(await post('/x', {})).toEqual({ ok: false, error: { kind: 'client', code: 'WEAK_PASSWORD', message: 'weak', status: 400, details: { reason: 'too-short' } } });
    server.mockResolvedValueOnce(new Response('{}', { status: 429, headers: { 'retry-after': '12' } }));
    expect(await post('/x', {})).toMatchObject({ ok: false, error: { kind: 'rate_limited', retryAfterSec: 12 } });
    server.mockResolvedValueOnce(new Response('<html>', { status: 502 }));
    expect(await read('/x')).toMatchObject({ ok: false, error: { kind: 'server', status: 502 } });
  });

  it('answers rather than throws when the server is out of reach', async () => {
    server.mockRejectedValue(new TypeError('offline'));
    expect(await read('/x')).toMatchObject({ ok: false, error: { kind: 'network' } });
  });

  it('asks once more when the server’s database was away for a moment, and only then', async () => {
    vi.useFakeTimers();
    server.mockResolvedValueOnce(jsonResponse(503, { code: BRIEF_OUTAGE_CODE, message: 'a moment' }));
    const answer = read('/x');
    await vi.runAllTimersAsync();
    expect(await answer).toEqual({ ok: true, data: {} });
    expect(server).toHaveBeenCalledTimes(2);
    server.mockResolvedValue(jsonResponse(503, { code: 'OTHER', message: 'no' }));
    await read('/x');
    expect(server).toHaveBeenCalledTimes(3);
  });

  // What an address such as /join/quiz/ABC234?from=..%2F..%2Fadmin would put into `/users/${id}`.
  it('sends nothing to a path that leads to another place than it names', async () => {
    for (const id of ['../../groups/g1/join', '%2e%2e/admin', '..\\admin']) expect(await read(`/users/${id}`), id).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(server).not.toHaveBeenCalled();
  });
});

describe('describeError', () => {
  const refusal = (error: Partial<ApiError>): ApiError => ({ kind: 'client', message: 'the server’s English', ...error });

  it('has a sentence for each kind, in the reader’s language', () => {
    expect(describeError(refusal({ kind: 'network' }), t)).toBe(en['error.offline']);
    expect(describeError(refusal({ kind: 'network' }), french)).toBe(fr['error.offline']);
    expect(describeError(refusal({ kind: 'server' }), french)).toBe(fr['error.server']);
    expect(describeError(refusal({ code: 'SOMETHING' }), french)).toBe(fr['error.generic']);
  });

  it('says how long to wait, in minutes once it is long', () => {
    expect(describeError(refusal({ kind: 'rate_limited' }), t)).toBe(en['error.tooMany']);
    expect(describeError(refusal({ kind: 'rate_limited', retryAfterSec: 5 }), t)).toContain('5');
    expect(describeError(refusal({ kind: 'rate_limited', retryAfterSec: 170 }), t)).toContain('3');
  });

  it('says what a password lacks, and why a link no longer works', () => {
    expect(describeError(refusal({ code: 'WEAK_PASSWORD', details: { reason: 'too-short' } }), t)).toContain('8');
    expect(describeError(refusal({ code: 'WEAK_PASSWORD' }), t)).toBe(en['auth.passwordHint']);
    expect(describeError(refusal({ code: 'PASSWORD_BREACHED' }), t)).toBe(en['error.code.passwordBreached']);
    expect(describeError(refusal({ code: 'INVALID_TOKEN' }), t)).toBe(en['error.code.invalidLink']);
  });
});
