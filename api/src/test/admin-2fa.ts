import type { FastifyInstance } from 'fastify';
import { totpCode } from '../admin/totp.js';

/** The refresh-token family an access token belongs to (its `fam` claim). */
export function familyOf(token: string): string {
  const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as { fam?: string };
  if (!payload.fam) throw new Error('the token names no session');
  return payload.fam;
}

/**
 * Mark the session behind an access token as opened by the console's own sign-in, as `/admin/auth/login` does, for
 * suites that sign staff in through the app's routes. Only such a session can pass the console's second factor.
 */
export async function markConsole(app: FastifyInstance, token: string): Promise<void> {
  await app.db.query(`UPDATE refresh_tokens SET console = true WHERE family_id = $1`, [familyOf(token)]);
}

/**
 * Takes an admin's token through the real 2FA flow so a suite can reach /admin, which requires confirmed and
 * session-verified 2FA. It walks the actual endpoints, so suites break if enrollment does. Returns the secret for
 * further codes, such as a re-verify after expiry.
 */
export async function pass2fa(app: FastifyInstance, token: string, remoteAddress = '10.99.9.1'): Promise<string> {
  const post = (url: string, payload?: unknown) =>
    app.inject({
      method: 'POST',
      url,
      headers: { authorization: `Bearer ${token}` },
      payload: payload as object,
      remoteAddress,
    });

  await markConsole(app, token);
  const enrolled = await post('/admin/2fa/enroll');
  if (enrolled.statusCode !== 200) {
    throw new Error(`2FA enroll failed (${enrolled.statusCode}): ${enrolled.body}`);
  }
  const { secret } = enrolled.json() as { secret: string };

  const confirmed = await post('/admin/2fa/confirm', { code: totpCode(secret) });
  if (confirmed.statusCode !== 200) {
    throw new Error(`2FA confirm failed (${confirmed.statusCode}): ${confirmed.body}`);
  }
  return secret;
}
