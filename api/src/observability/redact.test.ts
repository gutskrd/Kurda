import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import pino from 'pino';
import { LOG_REDACT, maskEmail } from './redact.js';
import { makeSendEmailJob, sendEmailJob } from '../jobs/email.js';
import type { EmailService } from '../email/service.js';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';

/** A logger that writes its lines to an array, so a test can read what would be stored. */
function capture(redact?: typeof LOG_REDACT): { log: pino.Logger; lines: () => string } {
  const out: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, done) {
      out.push(String(chunk));
      done();
    },
  });
  return { log: pino({ level: 'info', ...(redact ? { redact } : {}) }, stream), lines: () => out.join('') };
}

describe('log redaction', () => {
  it('redacts credentials and addresses logged at the top of the object, not only one level down', () => {
    const { log, lines } = capture(LOG_REDACT);
    log.info({ email: 'top@x.test', password: 'pw-top', token: 'tok-top', refreshToken: 'rt-top' }, 'top');
    log.info({ user: { email: 'nested@x.test', password: 'pw-nested' } }, 'nested');
    log.info({ req: { headers: { authorization: 'Bearer abc', cookie: 'c=1' } } }, 'headers');
    const text = lines();
    for (const secret of ['top@x.test', 'pw-top', 'tok-top', 'rt-top', 'nested@x.test', 'pw-nested', 'Bearer abc', 'c=1']) {
      expect(text, secret).not.toContain(secret);
    }
    expect(text).toContain('[redacted]');
  });

  it('redacts a password change and a second-factor secret too', () => {
    const { log, lines } = capture(LOG_REDACT);
    log.info({ body: { currentPassword: 'old-pw', newPassword: 'new-pw' }, secret: 'totp-secret' }, 'change');
    const out = lines();
    for (const secret of ['old-pw', 'new-pw', 'totp-secret']) expect(out).not.toContain(secret);
  });

  it('masks an address to its first letter and its domain', () => {
    expect(maskEmail('rojda@example.com')).toBe('r***@example.com');
    expect(maskEmail('a@b.test')).toBe('a***@b.test');
    expect(maskEmail('not-an-address')).toBe('***');
    expect(maskEmail('@nobody.test')).toBe('***');
  });
});

describe('the request log line', () => {
  /** What the app’s own logger writes for an incoming request, as Fastify hands it the request. */
  function logged(url: string): string {
    const app = buildApp(loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'fatal' }));
    const serialize = (app.log as unknown as Record<symbol, { req: (req: unknown) => unknown }>)[pino.symbols.serializersSym]!.req;
    return JSON.stringify(serialize({ method: 'POST', url, headers: {}, host: 'api.test', ip: '10.0.0.1', socket: { remotePort: 4000 } }));
  }

  it('keeps which posts Home sent its reader out of the log', () => {
    const line = logged('/home?scope=all&cursor=eyJwIjo2fQ.b3Jyb2o&sort=foryou');
    expect(line).not.toContain('b3Jyb2o');
    expect(line).toContain('/home?scope=all&cursor=[redacted]&sort=foryou');
  });

  it('keeps what somebody looked for out of the log', () => {
    expect(logged('/home/search?words=dil%C5%9Fikest%C3%AE&cursor=next')).toContain('/home/search?words=[redacted]&cursor=[redacted]');
    expect(logged('/users/search?q=dilan')).toContain('/users/search?q=[redacted]');
  });

  it('keeps the store notification address’s token out of the log, and the rest of the address in it', () => {
    const line = logged('/iap/notifications/apple?token=store-secret-0123456789abcdef&x=1');
    expect(line).not.toContain('store-secret-0123456789abcdef');
    expect(line).toContain('/iap/notifications/apple?token=[redacted]&x=1');
    expect(logged('/shop?Token=a1b2c3&secret=s3&page=2')).toContain('/shop?Token=[redacted]&secret=[redacted]&page=2');
    expect(logged('/health')).toContain('"url":"/health"');
  });

  it('keeps the live connection’s ticket and resume key out of the log', () => {
    const line = logged('/realtime?ticket=one-time-ticket&resume=resume-key');
    expect(line).not.toMatch(/one-time-ticket|resume-key/);
    expect(line).toContain('/realtime?ticket=[redacted]&resume=[redacted]');
  });

  it('keeps the client’s network address and port out of the log', () => {
    const line = logged('/me');
    expect(line).not.toContain('10.0.0.1');
    expect(line).not.toContain('4000');
    expect(line).not.toMatch(/remoteAddress|remotePort/);
    expect(line).toContain('"method":"POST"');
  });
});

describe('the send-email job’s log lines', () => {
  const payload = { to: 'rojda@example.com', template: 'password-reset' as const, vars: { link: 'https://x/reset?token=t' } };

  it('name the recipient only masked, whatever logger the worker was given', async () => {
    const email = { send: async () => ({ sent: true, suppressed: false, messageId: 'm1' }) } as unknown as EmailService;
    const { log, lines } = capture(); // a logger with no redaction of its own
    await makeSendEmailJob(email).handler(payload, { log, attempt: 1 });
    await sendEmailJob.handler(payload, { log, attempt: 1 });
    expect(lines()).not.toContain('rojda@example.com');
    expect(lines()).toContain('r***@example.com');
    // nor the link, which carries the reset token
    expect(lines()).not.toContain('token=t');
  });
});
