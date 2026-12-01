import { describe, expect, it } from 'vitest';
import { APP_LOCALE_CODES } from '@kurda/shared';
import { z } from 'zod';
import { defineJob, JobRegistry } from './registry.js';
import { sendEmailJob } from './email.js';

describe('JobRegistry', () => {
  it('registers and retrieves job definitions', () => {
    const registry = new JobRegistry();
    registry.register(sendEmailJob);
    expect(registry.get('send-email')?.name).toBe('send-email');
    expect(registry.names()).toEqual(['send-email']);
  });

  it('rejects duplicate job names', () => {
    const registry = new JobRegistry();
    registry.register(sendEmailJob);
    expect(() => registry.register(sendEmailJob)).toThrow(/already registered/);
  });
});

describe('sendEmailJob schema', () => {
  it('accepts a valid payload', () => {
    const parsed = sendEmailJob.schema.safeParse({
      to: 'rojda@example.com',
      template: 'verify-email',
      vars: { token: 'abc' },
    });
    expect(parsed.success).toBe(true);
  });

  // an email queued in a language the schema refused would never be sent
  it('accepts every app language, and no other', () => {
    for (const locale of APP_LOCALE_CODES) {
      expect(sendEmailJob.schema.safeParse({ to: 'a@b.co', template: 'password-reset', locale }).success, locale).toBe(true);
    }
    expect(sendEmailJob.schema.safeParse({ to: 'a@b.co', template: 'password-reset', locale: 'it' }).success).toBe(false);
  });

  it('rejects bad emails and unknown templates', () => {
    expect(sendEmailJob.schema.safeParse({ to: 'nope', template: 'verify-email' }).success).toBe(false);
    expect(
      sendEmailJob.schema.safeParse({ to: 'a@b.co', template: 'spam-everyone' }).success,
    ).toBe(false);
  });
});

describe('defineJob typing', () => {
  it('preserves payload types through the definition', async () => {
    const job = defineJob({
      name: 'typed',
      schema: z.object({ n: z.number() }),
      handler: async (payload) => {
        // compile-time check: payload.n is number
        void payload.n.toFixed(0);
      },
    });
    expect(job.name).toBe('typed');
  });
});
