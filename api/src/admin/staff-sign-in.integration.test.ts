/**
 * Staff passkeys, recovery codes, step-up proofs and console-only sessions against real Postgres, driven by a software
 * passkey (test/passkey-kit.ts) that answers the way a phone does.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { familyOf } from '../test/admin-2fa.js';
import { TestPasskey } from '../test/passkey-kit.js';
import { totpCode } from './totp.js';

const DATABASE_URL = process.env.DATABASE_URL;
const ORIGIN = 'http://localhost:5173';

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT';

describe.skipIf(!DATABASE_URL)('staff sign-in with passkeys (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const password = 'a-strong-password1';
  let n = 0;

  const call = (method: Method, url: string, token: string | null, payload?: unknown, headers: Record<string, string> = {}) =>
    app.inject({
      method,
      url,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
      payload: payload as object,
      remoteAddress: '10.98.7.7',
    });

  /** A new staff account, signed up through the app, holding the given roles. */
  async function staff(name: string, roles = '{admin,superadmin}'): Promise<{ id: string; email: string; appToken: string }> {
    n += 1;
    const email = `${name}_${suffix}@it.kurda.app`;
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email, username: `${name}_${suffix}`.slice(0, 30), password, acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: `10.98.0.${n}`,
    });
    await activate(app, pool, res);
    const id = res.json().user.id as string;
    await pool.query(`UPDATE users SET roles = $2 WHERE id = $1`, [id, roles]);
    return { id, email, appToken: res.json().tokens.accessToken as string };
  }

  /** A password sign-in on the console's own page: a console session that has not passed its second factor yet. */
  async function consoleLogin(email: string): Promise<{ token: string; refreshToken: string }> {
    n += 1;
    const res = await app.inject({ method: 'POST', url: '/admin/auth/login', payload: { email, password }, remoteAddress: `10.98.1.${n}` });
    expect(res.statusCode, res.body).toBe(200);
    return { token: res.json().tokens.accessToken as string, refreshToken: res.json().tokens.refreshToken as string };
  }

  /** Add a passkey from a session allowed to: its first one straight after the password, later ones after a step-up. */
  async function addPasskey(token: string, key: TestPasskey, name = 'Phone') {
    const options = await call('POST', '/admin/passkeys/new/options', token);
    expect(options.statusCode, options.body).toBe(200);
    return call('POST', '/admin/passkeys/new', token, { answer: key.register(options.json()), name });
  }

  /** Pass the second factor of a console session with a passkey. */
  async function passWithPasskey(token: string, key: TestPasskey) {
    const options = await call('POST', '/admin/2fa/passkey/options', token);
    expect(options.statusCode, options.body).toBe(200);
    return call('POST', '/admin/2fa/passkey', token, { answer: key.assert(options.json()) });
  }

  async function stepUp(token: string, key: TestPasskey) {
    const options = await call('POST', '/admin/step-up/options', token);
    expect(options.statusCode, options.body).toBe(200);
    return call('POST', '/admin/step-up', token, { answer: key.assert(options.json()) });
  }

  /** Age this session's last proof past the step-up window, as ten quiet minutes would. */
  const ageProof = (token: string) =>
    pool.query(`UPDATE admin_totp_verifications SET proved_at = now() - interval '11 minutes' WHERE family_id = $1`, [familyOf(token)]);

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await pool?.end();
    await app?.close();
  });

  it('sets up a first passkey straight after the password and hands out recovery codes once', async () => {
    const who = await staff('pkFirst');
    const { token } = await consoleLogin(who.email);
    const before = await call('GET', '/admin/session', token);
    expect(before.json()).toMatchObject({ needsEnrollment: true, verifyWith: 'code', recoveryCodesLeft: 0 });

    const key = new TestPasskey('localhost', ORIGIN);
    const added = await addPasskey(token, key, 'Work phone');
    expect(added.statusCode, added.body).toBe(200);
    expect(added.json().passkey).toMatchObject({ name: 'Work phone', synced: true });
    const codes = added.json().recoveryCodes as string[];
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);

    // the session that made it is through, and the account now passes with its passkey
    const after = await call('GET', '/admin/session', token);
    expect(after.json()).toMatchObject({ needsEnrollment: false, needsVerification: false, verifyWith: 'passkey', recoveryCodesLeft: 10 });
    expect((await call('GET', '/admin/dictionary', token)).statusCode).not.toBe(403);

    // codes are off for an account with a passkey, so an authenticator cannot be set up beside it
    const enroll = await call('POST', '/admin/2fa/enroll', token);
    expect(enroll.statusCode).toBe(409);
    expect(enroll.json().code).toBe('PASSKEY_IN_USE');

    const events = await pool.query<{ kind: string }>(`SELECT kind FROM security_events WHERE user_id = $1 AND kind = 'console.passkey_added'`, [who.id]);
    expect(events.rowCount).toBe(1);
  });

  it('turns an authenticator off for good when the first passkey arrives', async () => {
    const who = await staff('pkSwitch');
    const { token } = await consoleLogin(who.email);
    const enrolled = await call('POST', '/admin/2fa/enroll', token);
    const secret = enrolled.json().secret as string;
    const confirmed = await call('POST', '/admin/2fa/confirm', token, { code: totpCode(secret) });
    expect(confirmed.statusCode).toBe(200);
    expect(confirmed.json().recoveryCodes).toHaveLength(10);

    // the session passed its code moments ago, so adding a passkey needs no second proof
    const key = new TestPasskey('localhost', ORIGIN);
    const added = await addPasskey(token, key);
    expect(added.statusCode, added.body).toBe(200);
    // the account already had recovery codes, so none come back
    expect(added.json().recoveryCodes).toBeUndefined();
    const left = await pool.query(`SELECT 1 FROM admin_totp WHERE user_id = $1`, [who.id]);
    expect(left.rowCount).toBe(0);

    // a new sign-in must use the passkey: the old code is refused even when right
    const second = await consoleLogin(who.email);
    const code = await call('POST', '/admin/auth/verify', second.token, { code: totpCode(secret) });
    expect(code.statusCode).toBe(400);
    expect(code.json().code).toBe('USE_PASSKEY');
    expect((await passWithPasskey(second.token, key)).statusCode).toBe(200);
  });

  it('passes the second step with the passkey and refuses a passkey made for another site', async () => {
    const who = await staff('pkSecond');
    const first = await consoleLogin(who.email);
    const key = new TestPasskey('localhost', ORIGIN);
    expect((await addPasskey(first.token, key)).statusCode).toBe(200);

    const { token } = await consoleLogin(who.email);
    const gated = await call('GET', '/admin/dictionary', token);
    expect(gated.statusCode).toBe(403);
    expect(gated.json().code).toBe('TOTP_REQUIRED');

    // an answer a look-alike page relayed carries that page's origin, and is refused
    const options = await call('POST', '/admin/2fa/passkey/options', token);
    const phished = await call('POST', '/admin/2fa/passkey', token, { answer: key.assert(options.json(), { origin: 'https://admin-hevalo.example' }) });
    expect(phished.statusCode).toBe(401);
    expect(phished.json().code).toBe('PASSKEY_INVALID');
    expect((await call('GET', '/admin/dictionary', token)).statusCode).toBe(403);

    // each challenge is good once: replaying the right answer to a spent challenge fails too
    const fresh = await call('POST', '/admin/2fa/passkey/options', token);
    const answer = key.assert(fresh.json());
    expect((await call('POST', '/admin/2fa/passkey', token, { answer })).statusCode).toBe(200);
    expect((await call('POST', '/admin/2fa/passkey', token, { answer })).statusCode).toBe(401);
    expect((await call('GET', '/admin/dictionary', token)).statusCode).not.toBe(403);
  });

  it('refuses a passkey that belongs to another staff account', async () => {
    const one = await staff('pkOne');
    const two = await staff('pkTwo');
    const keyOne = new TestPasskey('localhost', ORIGIN);
    expect((await addPasskey((await consoleLogin(one.email)).token, keyOne)).statusCode).toBe(200);
    expect((await addPasskey((await consoleLogin(two.email)).token, new TestPasskey('localhost', ORIGIN))).statusCode).toBe(200);

    const { token } = await consoleLogin(two.email);
    const res = await passWithPasskey(token, keyOne);
    expect(res.statusCode).toBe(401);
  });

  it('signs in without a password from the passkey alone, only for someone allowed in', async () => {
    const who = await staff('pkAlone');
    const key = new TestPasskey('localhost', ORIGIN);
    expect((await addPasskey((await consoleLogin(who.email)).token, key)).statusCode).toBe(200);

    const options = await call('POST', '/admin/auth/passkey/options', null);
    expect(options.statusCode).toBe(200);
    // a discoverable sign-in names no account, so the phone offers whichever passkeys it holds
    expect(options.json().allowCredentials ?? []).toEqual([]);
    const signedIn = await call('POST', '/admin/auth/passkey', null, { answer: key.assert(options.json()), deviceName: 'Test phone' });
    expect(signedIn.statusCode, signedIn.body).toBe(200);
    const token = signedIn.json().tokens.accessToken as string;
    const session = await call('GET', '/admin/session', token);
    expect(session.json()).toMatchObject({ needsEnrollment: false, needsVerification: false });
    expect((await call('GET', '/admin/dictionary', token)).statusCode).not.toBe(403);

    // a role taken away closes the door, with the same answer as a wrong passkey
    await pool.query(`UPDATE users SET roles = '{}' WHERE id = $1`, [who.id]);
    const again = await call('POST', '/admin/auth/passkey/options', null);
    const refused = await call('POST', '/admin/auth/passkey', null, { answer: key.assert(again.json()) });
    expect(refused.statusCode).toBe(401);
    expect(refused.json().code).toBe('PASSKEY_INVALID');
  });

  it('lets a recovery code through once and ends the other sessions’ pass', async () => {
    const who = await staff('pkRecover');
    const first = await consoleLogin(who.email);
    const key = new TestPasskey('localhost', ORIGIN);
    const added = await addPasskey(first.token, key);
    const [code] = added.json().recoveryCodes as string[];

    const second = await consoleLogin(who.email);
    // typed loosely, as people do: lower case, spaces for dashes, a letter O for a zero
    const typed = code!.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o');
    const used = await call('POST', '/admin/2fa/recovery', second.token, { code: typed });
    expect(used.statusCode, used.body).toBe(200);
    expect(used.json().left).toBe(9);
    expect((await call('GET', '/admin/dictionary', second.token)).statusCode).not.toBe(403);

    // the first session must pass again, since someone just came in by a recovery code
    expect((await call('GET', '/admin/dictionary', first.token)).json().code).toBe('TOTP_REQUIRED');

    const third = await consoleLogin(who.email);
    const reused = await call('POST', '/admin/2fa/recovery', third.token, { code: code! });
    expect(reused.statusCode).toBe(401);
    expect(reused.json().code).toBe('INVALID_CODE');
  });

  it('asks for a fresh proof before sensitive changes, and keeps the last passkey', async () => {
    const who = await staff('pkStep');
    const { token } = await consoleLogin(who.email);
    const key = new TestPasskey('localhost', ORIGIN);
    const added = await addPasskey(token, key);
    const passkeyId = added.json().passkey.id as string;

    await ageProof(token);
    const asked = await call('POST', '/admin/recovery-codes', token);
    expect(asked.statusCode).toBe(403);
    expect(asked.json()).toMatchObject({ code: 'STEP_UP_REQUIRED', details: { methods: ['passkey'] } });
    const another = await call('POST', '/admin/passkeys/new/options', token);
    expect(another.json().code).toBe('STEP_UP_REQUIRED');

    const proved = await stepUp(token, key);
    expect(proved.statusCode, proved.body).toBe(200);
    const made = await call('POST', '/admin/recovery-codes', token);
    expect(made.statusCode).toBe(200);
    expect(made.json().codes).toHaveLength(10);

    const last = await call('DELETE', `/admin/passkeys/${passkeyId}`, token);
    expect(last.statusCode).toBe(409);
    expect(last.json().code).toBe('PASSKEY_LAST');

    const backup = new TestPasskey('localhost', ORIGIN, 'EdDSA', false);
    expect((await addPasskey(token, backup, 'Key on the ring')).statusCode).toBe(200);
    const removed = await call('DELETE', `/admin/passkeys/${passkeyId}`, token);
    expect(removed.statusCode).toBe(200);
    const list = await call('GET', '/admin/account/security', token);
    expect(list.json().passkeys.map((p: { name: string }) => p.name)).toEqual(['Key on the ring']);
  });

  it('asks a code-only account for a fresh code before sensitive changes', async () => {
    const who = await staff('pkCode');
    const { token } = await consoleLogin(who.email);
    const enrolled = await call('POST', '/admin/2fa/enroll', token);
    const secret = enrolled.json().secret as string;
    expect((await call('POST', '/admin/2fa/confirm', token, { code: totpCode(secret) })).statusCode).toBe(200);

    await ageProof(token);
    const asked = await call('POST', '/admin/recovery-codes', token);
    expect(asked.json()).toMatchObject({ code: 'STEP_UP_REQUIRED', details: { methods: ['code'] } });
    expect((await call('POST', '/admin/step-up/options', token)).json().code).toBe('USE_CODE');
    // the code that confirmed the setup is spent, so wait for the next one rather than reuse it
    await pool.query(`UPDATE admin_totp SET last_used_step = NULL WHERE user_id = $1`, [who.id]);
    const proved = await call('POST', '/admin/step-up', token, { code: totpCode(secret) });
    expect(proved.statusCode, proved.body).toBe(200);
    expect((await call('POST', '/admin/recovery-codes', token)).statusCode).toBe(200);
  });

  it('keeps an app session out of the console, even with the right passkey', async () => {
    const who = await staff('pkApp');
    const key = new TestPasskey('localhost', ORIGIN);
    expect((await addPasskey((await consoleLogin(who.email)).token, key)).statusCode).toBe(200);

    for (const [method, url] of [
      ['GET', '/admin/session'],
      ['POST', '/admin/2fa/passkey/options'],
      ['POST', '/admin/passkeys/new/options'],
      ['GET', '/admin/dictionary'],
    ] as const) {
      const res = await call(method, url, who.appToken);
      expect(res.statusCode, url).toBe(403);
      expect(res.json().code, url).toBe('CONSOLE_SIGN_IN_REQUIRED');
    }
  });

  it('locks a console session left idle, and background polls do not keep it open', async () => {
    const who = await staff('pkIdle');
    const { token } = await consoleLogin(who.email);
    expect((await addPasskey(token, new TestPasskey('localhost', ORIGIN))).statusCode).toBe(200);
    const idle = () =>
      pool.query(`UPDATE admin_totp_verifications SET seen_at = now() - interval '31 minutes' WHERE family_id = $1`, [familyOf(token)]);
    const seen = async () =>
      (await pool.query<{ seen_at: Date }>(`SELECT seen_at FROM admin_totp_verifications WHERE family_id = $1`, [familyOf(token)])).rows[0]!.seen_at;

    // a person using the console keeps it open
    await pool.query(`UPDATE admin_totp_verifications SET seen_at = now() - interval '20 minutes' WHERE family_id = $1`, [familyOf(token)]);
    const quiet = await seen();
    expect((await call('GET', '/admin/dictionary', token, undefined, { 'x-background': '1' })).statusCode).not.toBe(403);
    expect((await seen()).getTime()).toBe(quiet.getTime());
    expect((await call('GET', '/admin/dictionary', token)).statusCode).not.toBe(403);
    expect((await seen()).getTime()).toBeGreaterThan(quiet.getTime());

    await idle();
    const locked = await call('GET', '/admin/dictionary', token);
    expect(locked.statusCode).toBe(403);
    expect(locked.json().code).toBe('TOTP_REQUIRED');
  });

  it('ends a console session after twelve hours however often it refreshes', async () => {
    const who = await staff('pkCap');
    const { token, refreshToken } = await consoleLogin(who.email);
    const row = await pool.query<{ expires_at: Date; session_started_at: Date }>(
      `SELECT expires_at, session_started_at FROM refresh_tokens WHERE family_id = $1 AND console`,
      [familyOf(token)],
    );
    expect(row.rowCount).toBe(1);
    expect(row.rows[0]!.expires_at.getTime() - row.rows[0]!.session_started_at.getTime()).toBeLessThanOrEqual(12 * 3_600_000 + 1000);

    // a refresh carries the console mark, so the new pair is still a console session
    const refreshed = await call('POST', '/auth/refresh', null, { refreshToken });
    expect(refreshed.statusCode, refreshed.body).toBe(200);
    const next = refreshed.json() as { accessToken?: string; refreshToken: string; tokens?: { accessToken: string; refreshToken: string } };
    const nextRefresh = next.tokens?.refreshToken ?? next.refreshToken;
    const nextAccess = next.tokens?.accessToken ?? next.accessToken!;
    expect((await call('GET', '/admin/session', nextAccess)).statusCode).toBe(200);

    await pool.query(`UPDATE refresh_tokens SET session_started_at = now() - interval '13 hours' WHERE family_id = $1`, [familyOf(token)]);
    const ended = await call('POST', '/auth/refresh', null, { refreshToken: nextRefresh });
    expect(ended.statusCode).toBe(401);
    expect(ended.json().code).toBe('REFRESH_EXPIRED');
  });
});
