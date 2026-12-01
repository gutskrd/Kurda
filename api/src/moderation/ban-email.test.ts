import { describe, expect, it } from 'vitest';
import { APP_LOCALE_CODES } from '@kurda/shared';
import { banEmail, type BanEmailFacts } from './ban-email.js';

/** The statement of reasons is written in the reader's language throughout, not only around the filled-in parts. */
describe('the emailed statement of reasons for a ban', () => {
  const facts: BanEmailFacts = {
    kind: 'suspension',
    policy: 'harassment',
    statement: 'You sent the same\n  insult to three people.',
    endsAt: new Date('2026-12-14T18:00:00Z'),
    origin: 'report',
    reviewedByPerson: true,
    username: 'rojda',
    content: { choice: 'hide', includeMessages: true },
  };

  it('says it in English as the in-app notice does', () => {
    const { template, vars } = banEmail(facts, 'en', 'https://hevalo.app/settings/standing');
    expect(template).toBe('account-suspended');
    expect(vars).toMatchObject({
      statement: 'You sent the same insult to three people.',
      until: '14 Dec 2026, 18:00 UTC',
      rule: 'Bullying or harassment',
      content: 'Your posts, comments, pictures and profile are hidden from everyone until the suspension ends. Your private messages show as removed too.',
      review: 'This came from a report by another member, and a person reviewed it.',
    });
  });

  it('names the rule as each language’s app does, and dates the end in it', () => {
    expect(banEmail(facts, 'de', '').vars).toMatchObject({ rule: 'Mobbing oder Belästigung', until: '14. Dezember 2026, 18:00 UTC' });
    expect(banEmail(facts, 'ku', '').vars).toMatchObject({ rule: 'Zordarî an tengavkirin', until: '14.12.2026, 18:00 UTC' });
    expect(banEmail(facts, 'ar', '').vars).toMatchObject({ rule: 'تنمّر أو مضايقة', until: '14.12.2026, 18:00 UTC' });
  });

  it('writes every part in every language, different from every other language', () => {
    const seen = new Map<string, string>();
    for (const locale of APP_LOCALE_CODES) {
      for (const choice of ['keep', 'hide', 'remove'] as const) {
        for (const origin of ['report', 'automatic', 'moderator'] as const) {
          for (const reviewedByPerson of [true, false]) {
            const { vars } = banEmail({ ...facts, origin, reviewedByPerson, content: { choice, includeMessages: true } }, locale, '');
            for (const part of [vars.rule, vars.content, vars.review]) {
              expect(part, `${locale} ${choice} ${origin}`).toBeTruthy();
              const other = seen.get(part!);
              expect(other === undefined || other === locale, `${locale} repeats ${other}: ${part}`).toBe(true);
              seen.set(part!, locale);
            }
          }
        }
      }
    }
  });

  it('says what happens to private messages only when something was hidden or removed', () => {
    const keep = banEmail({ ...facts, content: { choice: 'keep', includeMessages: true } }, 'fr', '').vars.content;
    const hide = banEmail(facts, 'fr', '').vars.content;
    expect(keep).not.toContain('messages privés');
    expect(hide).toContain('messages privés');
    // a closed account is not waiting for an end
    expect(banEmail({ ...facts, kind: 'permanent_ban', endsAt: null }, 'fr', '').vars.content).not.toContain('suspension');
  });
});
