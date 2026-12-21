import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { requireAuth, requireRoles, markPrivileged } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { capabilitiesFor, hasCapability, isAdmin, isAdminRole, PRIVILEGED_ROLES, type AdminRole, type Capability } from './roles.js';
import type { AdminTotpService, TotpState } from './totp-service.js';
import { consoleNetworkHashOf } from '../net/network-key.js';
import { voicesOf } from '../recording/links.js';
import { assertionAnswerSchema, passkeyNameSchema, PasskeyError, registrationAnswerSchema } from './passkeys.js';
import type { AssertionAnswer, RegistrationAnswer } from './webauthn.js';

const codeBody = z.object({ code: z.string().regex(/^\d{6}$/) });
const recoveryBody = z.object({ code: z.string().min(16).max(40) });
const passkeyAnswerBody = z.object({ answer: assertionAnswerSchema });
const stepUpBody = z.union([z.object({ answer: assertionAnswerSchema }), z.object({ code: z.string().regex(/^\d{6}$/) })]);
const newPasskeyBody = z.object({ answer: registrationAnswerSchema, name: passkeyNameSchema });
const renameBody = z.object({ name: passkeyNameSchema });
const passkeyParams = z.object({ id: z.string().uuid() });

/**
 * Attempts per person at every route that checks a code, a recovery code or a passkey answer. Kept in the process
 * when the shared store is down, so an outage of the store never lifts the limit on guessing.
 */
const CODE_RATE_LIMIT = { max: 10, windowMs: 5 * 60_000, per: 'user-or-ip' as const, onStoreDown: 'local' as const };

/** Too many wrong codes: the second factor is locked for a while (AdminTotpService). */
function codeLocked(retryAfterSec: number): AppError {
  return new AppError('TOTP_LOCKED', 429, 'too many wrong codes, try again later', { retryAfterSec });
}

/**
 * Refuse and wait until the refusal has gone out. The app's onSend hooks are async, so the reply is not finished when a
 * guard returns, and Fastify runs the handler unless the hook awaits (or returns) the reply.
 */
async function forbid(reply: FastifyReply, req: FastifyRequest, code: string, message: string): Promise<void> {
  await reply.code(403).send({ code, message, requestId: req.id });
}

/**
 * Guard for admin routes: an admin role (optionally a specific one) AND a confirmed TOTP enrollment. Roles are re-read
 * from the DB on every request by `setupAuth`, so a demotion takes effect on the next call.
 */
export function requireAdmin(totp: AdminTotpService, ...roles: AdminRole[]) {
  return markPrivileged(async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const userRoles = req.user?.roles ?? [];
    const roleOk = roles.length > 0 ? roles.some((r) => userRoles.includes(r)) : isAdmin(userRoles);
    if (!req.user || !roleOk) {
      await forbid(reply, req, 'FORBIDDEN', 'insufficient permissions');
      return;
    }
    if (!(await totp.isConfirmed(req.user.id))) {
      await forbid(reply, req, 'TOTP_REQUIRED', 'admin 2FA enrollment required');
    }
  });
}

/**
 * Guard for a capability rather than a role list, so `roles.ts` alone says who may do what. Marked privileged so the
 * 2FA gate covers it. Put `requireAuth` before it so a signed-out caller gets 401, not 403.
 */
export function requireCapability(capability: Capability) {
  return markPrivileged(async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!req.user || !hasCapability(req.user.roles, capability)) {
      await forbid(reply, req, 'FORBIDDEN', 'insufficient permissions');
    }
  });
}

/** The answer when a sensitive action needs a fresh proof: which ways the console can offer to give one. */
async function askStepUp(reply: FastifyReply, req: FastifyRequest, totp: AdminTotpService): Promise<void> {
  const passkeys = req.user ? await totp.passkeys.count(req.user.id) : 0;
  await reply.code(403).send({
    code: 'STEP_UP_REQUIRED',
    message: 'confirm it is you to continue',
    details: { methods: passkeys > 0 ? ['passkey'] : ['code'] },
    requestId: req.id,
  });
}

/**
 * Guard for a sensitive action: the session must have proved its second factor within the last few minutes
 * (STEP_UP_WINDOW_MS), on this network, as a bank asks again before a transfer. A stolen session that is already open
 * cannot add a passkey, hand out a role or take Hevalo offline without the person's own passkey or code. Signing in
 * counts as a proof, so the first minutes after sign-in ask nothing more. Put it after the role guard.
 */
export function requireStepUp(totp: AdminTotpService) {
  return markPrivileged(async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!req.user) {
      await forbid(reply, req, 'FORBIDDEN', 'insufficient permissions');
      return;
    }
    if (!(await totp.provedRecently(req.user.id, req.user.familyId, consoleNetworkHashOf(req.ip)))) await askStepUp(reply, req, totp);
  });
}

/**
 * The console's own security routes: setting up and passing the second factor (a passkey, or an authenticator code on an
 * account without one), recovery codes, step-up proofs, the account's passkeys, and an identity probe.
 */
export function registerAdminRoutes(server: FastifyInstance, totp: AdminTotpService): void {
  const app = zodRoutes(server);
  // The legacy 'admin' role is included on purpose: an account holding only it reaches the panel, and must be able to
  // enroll in the 2FA the gate demands.
  const adminOnly = [requireAuth, requireRoles(...PRIVILEGED_ROLES)];
  const stepUp = requireStepUp(totp);
  const networkOf = (req: FastifyRequest) => consoleNetworkHashOf(req.ip);

  /** A wrong code goes in the security log; a wrong code that locks the codes is critical there. */
  const recordWrongCode = (userId: string, res: { reason: string; retryAfterSec?: number }, step: 'setup' | 'sign-in' | 'step-up' | 'recovery') =>
    app.securityLog.record(res.reason === 'locked' ? 'console.2fa_locked' : 'console.2fa_failed', {
      userId,
      staff: true,
      details: { step, ...(res.reason === 'locked' ? { retryAfterSec: res.retryAfterSec } : {}) },
    });

  /** A refused passkey answer: logged, and answered without saying which check refused it. */
  const passkeyRefused = async (req: FastifyRequest, reply: FastifyReply, err: unknown, step: string) => {
    if (!(err instanceof PasskeyError)) throw err;
    await app.securityLog.record('console.passkey_failed', { userId: req.user?.id ?? null, staff: true, details: { step, why: err.reason } });
    return reply.code(401).send({ code: 'PASSKEY_INVALID', message: 'that passkey could not be checked, try again', requestId: req.id });
  };

  /**
   * This session's second-factor state, or a refusal sent when it was not opened by the console's own sign-in: a
   * session from the app, however it was got, can never set up or pass the console's second factor.
   */
  const consoleState = async (req: FastifyRequest, reply: FastifyReply): Promise<TotpState | null> => {
    const state = await totp.state(req.user!.id, req.user!.familyId, networkOf(req));
    if (state.console) return state;
    await forbid(reply, req, 'CONSOLE_SIGN_IN_REQUIRED', 'sign in on the console to continue');
    return null;
  };

  /**
   * May this session change how the account signs in? An account with no second factor yet may set its first one up
   * straight after the password; one that has a factor needs this session to have passed it and proved it again just
   * now. Sends the refusal and answers false otherwise.
   */
  const mayChangeFactors = async (req: FastifyRequest, reply: FastifyReply, state: TotpState): Promise<boolean> => {
    if (!state.enrolled) return true;
    if (!state.verified) {
      await app.securityLog.record('console.2fa_reset_refused', { userId: req.user!.id, staff: true });
      await forbid(reply, req, 'TOTP_REQUIRED', 'pass your passkey or code first');
      return false;
    }
    if (await totp.provedRecently(req.user!.id, req.user!.familyId, networkOf(req))) return true;
    await askStepUp(reply, req, totp);
    return false;
  };

  /**
   * A first set of recovery codes for an account that has none, shown once with the factor that made them useful. The
   * factor's own event in the security log says so, rather than a second alert for the same moment.
   */
  const firstRecoveryCodes = async (userId: string): Promise<string[] | undefined> => {
    if ((await totp.recovery.left(userId)) > 0) return undefined;
    return totp.recovery.replace(userId);
  };

  /**
   * Start setting up an authenticator: returns the secret and otpauth URI (shown once as a QR code). Only for an account
   * without passkeys, since codes are off once it has one. Replacing a confirmed secret needs a session that passed its
   * code and proved it again just now: otherwise anyone with the password could swap in a secret they control.
   * Recovering a lost device is the recovery codes' job, or another admin's.
   */
  app.post('/admin/2fa/enroll', { config: { skipValidation: true }, preHandler: adminOnly }, async (req, reply) => {
    const state = await consoleState(req, reply);
    if (!state) return reply;
    if (state.passkeys > 0) {
      return reply.code(409).send({ code: 'PASSKEY_IN_USE', message: 'this account signs in with passkeys; codes are off', requestId: req.id });
    }
    if (!(await mayChangeFactors(req, reply, state))) return reply;
    const enrolled = await totp.enroll(req.user!.id);
    // a fresh secret for an account without one; replacing a confirmed one is the "enrolled" event
    if (!state.enrolled) await app.securityLog.record('console.2fa_enroll_started', { userId: req.user!.id, staff: true });
    return enrolled;
  });

  /**
   * What the admin panel needs first: whether this account has a second factor, which kind, and whether THIS session
   * passed it. Exempt from the gate, since it decides which screen to show.
   */
  app.get('/admin/session', { config: { skipValidation: true }, preHandler: adminOnly }, async (req, reply) => {
    const state = await consoleState(req, reply);
    if (!state) return reply;
    const cleared = state.enrolled && state.verified;
    const userId = req.user!.id;
    return {
      roles: req.user!.roles.filter(isAdminRole),
      needsEnrollment: !state.enrolled,
      needsVerification: state.enrolled && !state.verified,
      /** how this account passes: its passkey, or an authenticator code where it has no passkey */
      verifyWith: state.passkeys > 0 ? 'passkey' : 'code',
      /** unused recovery codes, so the console can say when the set runs low */
      recoveryCodesLeft: await totp.recovery.left(userId),
      capabilities: cleared ? capabilitiesFor(req.user!.roles) : [],
      /**
       * Every staff role the account holds, including the legacy `admin` and `founder` that `roles` leaves out, because
       * many routes are still guarded by role lists. Empty until 2FA is done, like the capabilities.
       */
      staffRoles: cleared ? req.user!.roles.filter((r) => PRIVILEGED_ROLES.includes(r)) : [],
      /**
       * The voices this account records (recording/links.ts), so the console opens on that person's lines. A failed
       * read leaves none; the console must still open.
       */
      voices: cleared
        ? await voicesOf(app.db, userId).catch((err: unknown) => {
            req.log.warn({ err }, 'could not read the voices linked to this account');
            return [];
          })
        : [],
    };
  });

  /**
   * Confirm enrollment with a live code. Both code routes are rate-limited per person on top of the service's
   * wrong-code count (AdminTotpService.checkCode): bursts stop here, slow guessing stops there.
   */
  app.post(
    '/admin/2fa/confirm',
    { schema: { body: codeBody }, config: { rateLimit: CODE_RATE_LIMIT }, preHandler: adminOnly },
    async (req, reply) => {
      const state = await consoleState(req, reply);
      if (!state) return reply;
      // confirming proves possession right now, so it also clears the gate for
      // this session — otherwise enrollment would end by asking for a second code
      const res = await totp.confirm(req.user!.id, req.body.code, req.user!.familyId, networkOf(req));
      if (!res.ok) {
        await recordWrongCode(req.user!.id, res, 'setup');
        if (res.reason === 'locked') throw codeLocked(res.retryAfterSec);
        return reply.code(400).send({ code: 'INVALID_CODE', message: 'invalid or expired code' });
      }
      // a secret already confirmed: the right code only passed this session
      if (state.enrolled) {
        await app.securityLog.record('console.2fa_passed', { userId: req.user!.id, staff: true, details: { method: 'code' } });
        return { confirmed: true };
      }
      // a new way in: any other session must pass it before it is let in again
      await totp.clearOtherVerifications(req.user!.id, req.user!.familyId);
      const recoveryCodes = await firstRecoveryCodes(req.user!.id);
      await app.securityLog.record('console.2fa_enrolled', { userId: req.user!.id, staff: true, details: { recoveryCodes: recoveryCodes !== undefined } });
      return { confirmed: true, ...(recoveryCodes ? { recoveryCodes } : {}) };
    },
  );

  /** Login 2FA step: verify a code against the confirmed secret. Refused for an account with a passkey. */
  app.post(
    '/admin/auth/verify',
    { schema: { body: codeBody }, config: { rateLimit: CODE_RATE_LIMIT }, preHandler: adminOnly },
    async (req, reply) => {
      // no family id means nothing can be recorded, so the gate would refuse
      // straight after a "successful" check — fail loudly instead
      if (!req.user!.familyId) {
        return reply.code(400).send({ code: 'SESSION_UNVERIFIABLE', message: 'sign in again, then enter your code' });
      }
      const state = await consoleState(req, reply);
      if (!state) return reply;
      if (state.passkeys > 0) {
        return reply.code(400).send({ code: 'USE_PASSKEY', message: 'this account signs in with its passkey', requestId: req.id });
      }
      const res = await totp.verify(req.user!.id, req.body.code, req.user!.familyId, networkOf(req));
      if (!res.ok) {
        await recordWrongCode(req.user!.id, res, 'sign-in');
        if (res.reason === 'locked') throw codeLocked(res.retryAfterSec);
        return reply.code(401).send({ code: 'INVALID_CODE', message: 'invalid or expired code' });
      }
      await app.securityLog.record('console.2fa_passed', { userId: req.user!.id, staff: true, details: { method: 'code' } });
      return { ok: true, capabilities: capabilitiesFor(req.user!.roles) };
    },
  );

  /** The second step with a passkey, after the password: the challenge, bound to this account and session. */
  app.post('/admin/2fa/passkey/options', { config: { skipValidation: true, rateLimit: CODE_RATE_LIMIT }, preHandler: adminOnly }, async (req, reply) => {
    const state = await consoleState(req, reply);
    if (!state) return reply;
    if (state.passkeys === 0) return reply.code(400).send({ code: 'NO_PASSKEY', message: 'this account has no passkey', requestId: req.id });
    return totp.passkeys.startAssertion('second-factor', req.user!.id, req.user!.familyId ?? null);
  });

  /** The second step with a passkey: its answer marks this session verified, like a right code. */
  app.post(
    '/admin/2fa/passkey',
    { schema: { body: passkeyAnswerBody }, config: { rateLimit: CODE_RATE_LIMIT }, preHandler: adminOnly },
    async (req, reply) => {
      if (!req.user!.familyId) {
        return reply.code(400).send({ code: 'SESSION_UNVERIFIABLE', message: 'sign in again, then use your passkey' });
      }
      const state = await consoleState(req, reply);
      if (!state) return reply;
      try {
        await totp.passkeys.finishAssertion('second-factor', req.user!.id, req.body.answer as AssertionAnswer);
      } catch (err) {
        return passkeyRefused(req, reply, err, 'sign-in');
      }
      await totp.markVerified(req.user!.id, req.user!.familyId, networkOf(req));
      await app.securityLog.record('console.2fa_passed', { userId: req.user!.id, staff: true, details: { method: 'passkey' } });
      return { ok: true, capabilities: capabilitiesFor(req.user!.roles) };
    },
  );

  /**
   * The second step with a one-time recovery code, for someone who has lost their passkey or phone. It ends every other
   * session's verification, and the console asks the person to add a new passkey straight away.
   */
  app.post(
    '/admin/2fa/recovery',
    { schema: { body: recoveryBody }, config: { rateLimit: CODE_RATE_LIMIT }, preHandler: adminOnly },
    async (req, reply) => {
      if (!req.user!.familyId) {
        return reply.code(400).send({ code: 'SESSION_UNVERIFIABLE', message: 'sign in again, then enter a recovery code' });
      }
      const state = await consoleState(req, reply);
      if (!state) return reply;
      if (!state.enrolled || !(await totp.recovery.spend(req.user!.id, req.body.code))) {
        await recordWrongCode(req.user!.id, { reason: 'invalid' }, 'recovery');
        return reply.code(401).send({ code: 'INVALID_CODE', message: 'that recovery code is not right or was already used', requestId: req.id });
      }
      await totp.markVerified(req.user!.id, req.user!.familyId, networkOf(req));
      await totp.clearOtherVerifications(req.user!.id, req.user!.familyId);
      const left = await totp.recovery.left(req.user!.id);
      await app.securityLog.record('console.recovery_code_used', { userId: req.user!.id, staff: true, details: { left } });
      return { ok: true, left, capabilities: capabilitiesFor(req.user!.roles) };
    },
  );

  /** A step-up challenge for this session's own passkeys. Behind the gate: only a session that passed may prove again. */
  app.post('/admin/step-up/options', { config: { skipValidation: true, rateLimit: CODE_RATE_LIMIT }, preHandler: adminOnly }, async (req, reply) => {
    if ((await totp.passkeys.count(req.user!.id)) === 0) {
      return reply.code(400).send({ code: 'USE_CODE', message: 'this account proves it with a code', requestId: req.id });
    }
    return totp.passkeys.startAssertion('step-up', req.user!.id, req.user!.familyId ?? null);
  });

  /** Prove it again for a sensitive action, with the passkey (or the code on an account without one). */
  app.post(
    '/admin/step-up',
    { schema: { body: stepUpBody }, config: { rateLimit: CODE_RATE_LIMIT }, preHandler: adminOnly },
    async (req, reply) => {
      const userId = req.user!.id;
      const body = req.body;
      if ('answer' in body) {
        try {
          await totp.passkeys.finishAssertion('step-up', userId, body.answer as AssertionAnswer);
        } catch (err) {
          return passkeyRefused(req, reply, err, 'step-up');
        }
        if (!(await totp.markProved(userId, req.user!.familyId, networkOf(req)))) {
          return forbid(reply, req, 'TOTP_REQUIRED', 'pass your passkey or code first');
        }
      } else {
        const res = await totp.proveWithCode(userId, body.code, req.user!.familyId, networkOf(req));
        if (!res.ok) {
          await recordWrongCode(userId, res, 'step-up');
          if (res.reason === 'locked') throw codeLocked(res.retryAfterSec);
          return reply.code(401).send({ code: 'INVALID_CODE', message: 'invalid or expired code', requestId: req.id });
        }
      }
      await app.securityLog.record('console.step_up', { userId, staff: true, details: { method: 'answer' in body ? 'passkey' : 'code' } });
      return { ok: true };
    },
  );

  /** The account's own sign-in methods, for the Security page. */
  app.get('/admin/account/security', { config: { skipValidation: true }, preHandler: adminOnly }, async (req) => {
    const userId = req.user!.id;
    const [passkeys, recoveryCodesLeft, state] = await Promise.all([
      totp.passkeys.list(userId),
      totp.recovery.left(userId),
      totp.state(userId, req.user!.familyId, networkOf(req)),
    ]);
    return {
      passkeys,
      /** an authenticator app gives this account codes; false once it has a passkey */
      codes: state.enrolled && state.passkeys === 0,
      recoveryCodesLeft,
      /** whether a sensitive action now would go through without asking again */
      provedRecently: await totp.provedRecently(userId, req.user!.familyId, networkOf(req)),
    };
  });

  /**
   * Make a passkey: the options for the browser. Open straight after the password to an account with no second factor
   * (its first one, like the authenticator setup), and otherwise only with a fresh step-up proof.
   */
  app.post('/admin/passkeys/new/options', { config: { skipValidation: true, rateLimit: CODE_RATE_LIMIT }, preHandler: adminOnly }, async (req, reply) => {
    const state = await consoleState(req, reply);
    if (!state || !(await mayChangeFactors(req, reply, state))) return reply;
    const who = await app.db.query<{ email: string; username: string }>(`SELECT email, username FROM users WHERE id = $1`, [req.user!.id]);
    const row = who.rows[0];
    if (!row) return forbid(reply, req, 'FORBIDDEN', 'insufficient permissions');
    try {
      return await totp.passkeys.startRegistration({ id: req.user!.id, email: row.email, username: row.username }, req.user!.familyId ?? null);
    } catch (err) {
      if (err instanceof PasskeyError && err.code === 'PASSKEY_LIMIT') {
        return reply.code(409).send({ code: 'PASSKEY_LIMIT', message: 'remove a passkey before adding another', requestId: req.id });
      }
      throw err;
    }
  });

  /**
   * Keep the passkey the browser made. The first passkey turns authenticator codes off for good and, for an account that
   * had no factor, passes this session. Every other session must pass again, and a first set of recovery codes comes
   * back with it when the account has none.
   */
  app.post(
    '/admin/passkeys/new',
    { schema: { body: newPasskeyBody }, config: { rateLimit: CODE_RATE_LIMIT }, preHandler: adminOnly },
    async (req, reply) => {
      const state = await consoleState(req, reply);
      if (!state || !(await mayChangeFactors(req, reply, state))) return reply;
      const userId = req.user!.id;
      let passkey;
      try {
        passkey = await totp.passkeys.finishRegistration(userId, req.body.answer as RegistrationAnswer, req.body.name);
      } catch (err) {
        if (err instanceof PasskeyError && err.code === 'PASSKEY_LIMIT') {
          return reply.code(409).send({ code: 'PASSKEY_LIMIT', message: 'remove a passkey before adding another', requestId: req.id });
        }
        return passkeyRefused(req, reply, err, 'add');
      }
      const first = state.passkeys === 0;
      if (first) await totp.dropCodes(userId);
      if (!state.enrolled) await totp.markVerified(userId, req.user!.familyId, networkOf(req));
      await totp.clearOtherVerifications(userId, req.user!.familyId);
      const recoveryCodes = await firstRecoveryCodes(userId);
      await app.securityLog.record('console.passkey_added', {
        userId,
        staff: true,
        details: { name: passkey.name, synced: passkey.synced, first, recoveryCodes: recoveryCodes !== undefined },
      });
      return { passkey, ...(recoveryCodes ? { recoveryCodes } : {}) };
    },
  );

  /** Rename a passkey; nothing about how the account signs in changes. */
  app.patch('/admin/passkeys/:id', { schema: { params: passkeyParams, body: renameBody }, preHandler: adminOnly }, async (req, reply) => {
    try {
      await totp.passkeys.rename(req.user!.id, req.params.id, req.body.name);
    } catch (err) {
      if (err instanceof PasskeyError) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such passkey', requestId: req.id });
      throw err;
    }
    return { ok: true };
  });

  /** Remove a passkey, never the last; every other session must pass again. */
  app.delete('/admin/passkeys/:id', { schema: { params: passkeyParams }, preHandler: [...adminOnly, stepUp] }, async (req, reply) => {
    let removed;
    try {
      removed = await totp.passkeys.remove(req.user!.id, req.params.id);
    } catch (err) {
      if (err instanceof PasskeyError && err.code === 'PASSKEY_LAST') {
        return reply.code(409).send({ code: 'PASSKEY_LAST', message: 'add another passkey before removing this one', requestId: req.id });
      }
      if (err instanceof PasskeyError) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such passkey', requestId: req.id });
      throw err;
    }
    await totp.clearOtherVerifications(req.user!.id, req.user!.familyId);
    await app.securityLog.record('console.passkey_removed', { userId: req.user!.id, staff: true, details: { name: removed.name } });
    return { ok: true };
  });

  /** A new set of recovery codes, ending the old set; shown this once. */
  app.post('/admin/recovery-codes', { config: { skipValidation: true }, preHandler: [...adminOnly, stepUp] }, async (req) => {
    const codes = await totp.recovery.replace(req.user!.id);
    await app.securityLog.record('console.recovery_codes_made', { userId: req.user!.id, staff: true, details: { first: false } });
    return { codes };
  });

  /**
   * Sign out of the admin panel: forget this login's 2FA so the next visit needs a code. Exempt from the gate so
   * sign-out works after the window expires.
   */
  app.post('/admin/session/end', { config: { skipValidation: true }, preHandler: adminOnly }, async (req) => {
    await totp.clearVerification(req.user!.id, req.user!.familyId);
    return { ok: true };
  });

  /** Admin identity + effective capabilities (requires role + confirmed 2FA). */
  app.get(
    '/admin/me',
    { config: { skipValidation: true }, preHandler: [requireAuth, requireAdmin(totp)] },
    async (req) => ({
      userId: req.user!.id,
      roles: req.user!.roles.filter(isAdminRole),
      capabilities: capabilitiesFor(req.user!.roles),
    }),
  );
}
