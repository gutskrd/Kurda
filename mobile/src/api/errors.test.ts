import { describe, expect, it } from 'vitest';
import type { ApiError } from './types';
import { CODE_COPY, describeError, describeErrorOr, isMaintenance, isOffline, isRetryable, isUpdateRequired, lockedFor } from './errors';
import { TRANSLATIONS, type TranslationKey } from '../i18n/translations';
import { interpolate } from '../i18n/format';
import { SUPPORT_EMAIL } from '../legal/support';

const err = (e: Partial<ApiError> & Pick<ApiError, 'kind'>): ApiError => ({ message: 'raw technical detail', ...e });

/** A real translator over the real catalogue, so a missing key fails the test rather than passing as a stub would. */
const translator =
  (locale: 'en' | 'ku') =>
  (key: TranslationKey, vars?: Record<string, string | number>): string => {
    const value = TRANSLATIONS[locale][key];
    expect(value, `missing ${locale} ${key}`).toBeTruthy();
    return interpolate(value, vars);
  };

const t = translator('en');

describe('describeError', () => {
  it('rewrites a network error as an offline message, in the reader’s language', () => {
    expect(describeError(err({ kind: 'network' }), t)).not.toContain('raw technical detail');
    expect(describeError(err({ kind: 'network' }), t)).toBe(TRANSLATIONS.en['error.offline']);
    expect(describeError(err({ kind: 'network' }), translator('ku'))).toBe(TRANSLATIONS.ku['error.offline']);
  });

  it('says plainly when the server does not have something yet, instead of "route not found"', () => {
    // An API older than the app, e.g. a game invite before the play routes are deployed.
    const missing = err({ kind: 'client', status: 404, code: 'NOT_FOUND', message: 'route not found' });
    expect(describeError(missing, t)).toBe(TRANSLATIONS.en['error.notOnServer']);
    expect(describeError(missing, translator('ku'))).toBe(TRANSLATIONS.ku['error.notOnServer']);
    // Any other NOT_FOUND keeps the server's own words.
    expect(describeError({ ...missing, message: 'no such image' }, t)).toBe('no such image');
  });

  it('rewrites a 5xx as an "our end" message rather than the raw one', () => {
    const message = describeError(err({ kind: 'server', status: 500 }), t);
    expect(message).toBe(TRANSLATIONS.en['error.server']);
    expect(message).not.toContain('raw technical detail');
  });

  it('includes the retry-after hint for rate limits, and rounds up', () => {
    expect(describeError(err({ kind: 'rate_limited', retryAfterSec: 30 }), t)).toContain('30');
    expect(describeError(err({ kind: 'rate_limited', retryAfterSec: 0.2 }), t)).toContain('1');
    expect(describeError(err({ kind: 'rate_limited' }), t)).toBe(TRANSLATIONS.en['error.tooMany']);
  });

  it('says when the next free round of a game comes, not that there were too many tries', () => {
    const played = err({ kind: 'rate_limited', status: 429, code: 'DAILY_PLAY_USED', details: { game: 'race', retryAfterSec: 5 * 3600 }, retryAfterSec: 5 * 3600 });
    expect(describeError(played, t)).toBe('You’ve played today’s free round of this game. The next one comes in 5h\u00a00m.');
  });

  it('passes the server message through for client errors', () => {
    expect(describeError(err({ kind: 'client', status: 422, message: 'title and body are required' }), t)).toBe(
      'title and body are required',
    );
  });

  it('passes the server message through for unauthorized (so a bad login is not "session expired")', () => {
    expect(describeError(err({ kind: 'unauthorized', status: 401, message: 'incorrect email or password' }), t)).toBe(
      'incorrect email or password',
    );
  });

  it('falls back to session-expired only when the server says nothing useful', () => {
    expect(describeError(err({ kind: 'unauthorized', message: 'session expired' }), t)).toBe(
      TRANSLATIONS.en['error.sessionExpired'],
    );
  });

  it('falls back to a generic message when the server sends none', () => {
    expect(describeError({ kind: 'client', message: '' }, t)).toBe(TRANSLATIONS.en['error.generic']);
    // A proxy's own error page carries no message, and the client's placeholder for it is no sentence for a reader.
    expect(describeError({ kind: 'client', status: 413, message: 'request failed (413)' }, t)).toBe(TRANSLATIONS.en['error.generic']);
  });

  it('says an unactivated account is an instruction, not a refusal', () => {
    const e = err({ kind: 'client', status: 403, code: 'ACCOUNT_NOT_ACTIVATED' });
    expect(describeError(e, t)).toBe(TRANSLATIONS.en['error.notActivated']);
  });
});

describe('describeErrorOr', () => {
  it('says the screen’s own sentence where the server’s words would have passed through', () => {
    // A refusal with no code the phone can read: "request failed (409)" is no sentence for a reader.
    const uncoded = err({ kind: 'client', status: 409, message: 'request failed (409)' });
    expect(describeErrorOr(uncoded, t, 'error.code.oauthFailed')).toBe(TRANSLATIONS.en['error.code.oauthFailed']);
    expect(describeErrorOr(uncoded, translator('ku'), 'error.code.oauthFailed')).toBe(TRANSLATIONS.ku['error.code.oauthFailed']);
  });

  it('keeps what describeError already says in the reader’s words', () => {
    expect(describeErrorOr(err({ kind: 'network' }), t, 'error.code.oauthFailed')).toBe(TRANSLATIONS.en['error.offline']);
    const taken = err({ kind: 'client', status: 409, code: 'USERNAME_TAKEN', message: 'username already in use' });
    expect(describeErrorOr(taken, t, 'username.updateFailed')).toBe(TRANSLATIONS.en['error.code.usernameTaken']);
  });
});

describe('Hevalo offline for a while', () => {
  const offline = err({ kind: 'server', status: 503, code: 'MAINTENANCE', message: 'Hevalo is offline for a while; try again later' });

  it('is said calmly in the reader’s language, never as a server failure', () => {
    expect(describeError(offline, t)).toBe(TRANSLATIONS.en['maintenance.title']);
    expect(describeError(offline, translator('ku'))).toBe(TRANSLATIONS.ku['maintenance.title']);
  });

  it('is told apart from any other failure, so a screen does not alert over the notice', () => {
    expect(isMaintenance(offline)).toBe(true);
    expect(isMaintenance(err({ kind: 'server', status: 503 }))).toBe(false);
    expect(isMaintenance(err({ kind: 'network' }))).toBe(false);
  });
});

describe('a sign-up from a country Hevalo is not offered in', () => {
  it('says so in the reader’s language, never as a server failure', () => {
    const closed = err({ kind: 'server', status: 451, code: 'REGION_UNAVAILABLE', message: 'Hevalo is not offered in this country' });
    expect(describeError(closed, t)).toBe(TRANSLATIONS.en['region.unavailable']);
    expect(describeError(closed, translator('ku'))).toBe(TRANSLATIONS.ku['region.unavailable']);
  });
});

describe('an app too old to be used', () => {
  const tooOld = err({ kind: 'client', status: 426, code: 'UPDATE_REQUIRED', message: 'This version of Hevalo is too old; update it from the store' });

  it('is said in the reader’s language', () => {
    expect(describeError(tooOld, t)).toBe(TRANSLATIONS.en['update.required.title']);
    expect(describeError(tooOld, translator('ku'))).toBe(TRANSLATIONS.ku['update.required.title']);
  });

  it('is told apart, so a screen does not alert over the update screen', () => {
    expect(isUpdateRequired(tooOld)).toBe(true);
    expect(isMaintenance(tooOld)).toBe(true);
    expect(isUpdateRequired(err({ kind: 'server', status: 503, code: 'MAINTENANCE' }))).toBe(false);
  });
});

describe('isOffline / isRetryable', () => {
  it('treats only a network failure as offline', () => {
    expect(isOffline(err({ kind: 'network' }))).toBe(true);
    for (const kind of ['server', 'rate_limited', 'client', 'unauthorized'] as const) {
      expect(isOffline(err({ kind }))).toBe(false);
    }
  });

  it('retries the infrastructure kinds and nothing else', () => {
    for (const kind of ['network', 'server', 'rate_limited'] as const) {
      expect(isRetryable(err({ kind }))).toBe(true);
    }
    for (const kind of ['client', 'unauthorized'] as const) {
      expect(isRetryable(err({ kind }))).toBe(false);
    }
  });
});

describe('CODE_COPY', () => {
  /** Codes that are answered in the reader's own language instead of the server's English message. */
  it('answers every mapped code in both languages, and never with the server’s English', () => {
    for (const [code, key] of Object.entries(CODE_COPY)) {
      for (const locale of ['en', 'ku'] as const) {
        const said = describeError(err({ kind: 'client', code, status: 400 }), translator(locale));
        expect(said, `${locale} ${code}`).toBe(interpolate(TRANSLATIONS[locale][key], { email: SUPPORT_EMAIL }));
        expect(said, `${locale} ${code} leaked the server message`).not.toBe('raw technical detail');
      }
    }
  });

  it('says a wrong password in Kurmancî, not in the API’s English', () => {
    const wrong = err({ kind: 'unauthorized', code: 'INVALID_CREDENTIALS', message: 'invalid email or password', status: 401 });
    expect(describeError(wrong, translator('ku'))).toBe(TRANSLATIONS.ku['error.code.invalidCredentials']);
  });

  /*
   * Every refusal the sign-up, sign-in and email-check routes can give (api/src/auth/routes.ts and service.ts),
   * with their details: none may show as the server's English or "Something went wrong".
   */
  it('answers every sign-up, sign-in and verification refusal in the reader’s words', () => {
    const refusals: ApiError[] = [
      err({ kind: 'client', status: 409, code: 'REGISTRATION_FAILED' }),
      err({ kind: 'client', status: 409, code: 'USERNAME_TAKEN' }),
      err({ kind: 'client', status: 400, code: 'SIGNUP_REJECTED' }),
      err({ kind: 'client', status: 400, code: 'INVALID_USERNAME', details: { reason: 'reserved' } }),
      err({ kind: 'client', status: 400, code: 'INVALID_USERNAME', details: { reason: 'too-short' } }),
      err({ kind: 'client', status: 400, code: 'WEAK_PASSWORD', details: { reason: 'needs-number' } }),
      err({ kind: 'client', status: 400, code: 'WEAK_PASSWORD' }),
      err({ kind: 'client', status: 400, code: 'VALIDATION_ERROR' }),
      err({ kind: 'client', status: 400, code: 'VALIDATION_ERROR', details: [{ path: ['email'], message: 'Invalid email address' }] }),
      err({ kind: 'client', status: 400, code: 'INVALID_BIRTH_MONTH' }),
      err({ kind: 'client', status: 403, code: 'UNDER_MINIMUM_AGE' }),
      err({ kind: 'client', status: 401, code: 'INVALID_CREDENTIALS' }),
      err({ kind: 'client', status: 403, code: 'LOGIN_VERIFICATION_REQUIRED' }),
      err({ kind: 'client', status: 403, code: 'ACCOUNT_DISABLED' }),
      err({ kind: 'client', status: 401, code: 'INVALID_OAUTH_TOKEN' }),
      err({ kind: 'server', status: 503, code: 'OAUTH_NOT_CONFIGURED' }),
      err({ kind: 'client', status: 400, code: 'INVALID_TOKEN' }),
      err({ kind: 'client', status: 400, code: 'INVALID_CODE' }),
      err({ kind: 'client', status: 400, code: 'CODE_EXPIRED' }),
      err({ kind: 'rate_limited', status: 429, code: 'TOO_MANY_ATTEMPTS' }),
      err({ kind: 'rate_limited', status: 429, code: 'LOCKED' }),
      err({ kind: 'rate_limited', status: 429, code: 'RATE_LIMITED' }),
      err({ kind: 'client', status: 401, code: 'UNAUTHORIZED' }),
    ];
    for (const locale of ['en', 'ku'] as const) {
      for (const refusal of refusals) {
        const said = describeError(refusal, translator(locale));
        expect(said, `${locale} ${refusal.code}`).not.toBe('raw technical detail');
        expect(said, `${locale} ${refusal.code}`).not.toBe(TRANSLATIONS[locale]['error.generic']);
        expect(said, `${locale} ${refusal.code}`).not.toMatch(/\{\w+\}/);
      }
    }
  });

  /*
   * The server does not say whether an address has an account, so neither does the phone: one sentence either
   * way, naming both ways forward.
   */
  it('words an address that may already have an account without confirming it', () => {
    const said = describeError(err({ kind: 'client', status: 409, code: 'REGISTRATION_FAILED', message: 'unable to register with these details' }), t);
    expect(said).toBe('We couldn’t create an account with these details. If you already have one, sign in or reset your password.');
    expect(said).not.toMatch(/already (registered|in use|exists)/i);
  });

  it('says an account switched off can write to support, with the address', () => {
    expect(describeError(err({ kind: 'client', status: 403, code: 'ACCOUNT_DISABLED' }), t)).toBe(
      'This account is switched off. To ask about it, write to support at support@hevalo.app.',
    );
  });

  it('names the broken password or username rule from the reason the server gives', () => {
    expect(describeError(err({ kind: 'client', code: 'WEAK_PASSWORD', details: { reason: 'needs-letter' } }), t)).toBe(
      TRANSLATIONS.en['field.passwordNeedsLetter'],
    );
    // The username's in the words the phone's own check says them in (username/validate.ts).
    expect(describeError(err({ kind: 'client', code: 'INVALID_USERNAME', details: { reason: 'numbers-only' } }), t)).toBe(
      TRANSLATIONS.en['username.rule.numbersOnly'],
    );
    expect(describeError(err({ kind: 'client', code: 'INVALID_USERNAME', details: { reason: 'reserved' } }), t)).toBe(
      'That username isn’t available. Try another one.',
    );
    expect(describeError(err({ kind: 'client', code: 'INVALID_USERNAME', details: { reason: 'too-long' } }), t)).toBe('At most 30 characters.');
    expect(describeError(err({ kind: 'client', code: 'INVALID_USERNAME', details: { reason: 'edge-punctuation' } }), t)).toBe(TRANSLATIONS.en['username.rule.edge']);
    // The characters the server would not take are named.
    expect(describeError(err({ kind: 'client', code: 'INVALID_USERNAME', details: { reason: 'invalid-chars', chars: ['#', ' '] } }), t)).toBe('“#” can’t be in a username.');
  });

  it('names the email when that is the field the server could not accept, and asks for another look otherwise', () => {
    expect(describeError(err({ kind: 'client', code: 'VALIDATION_ERROR', details: [{ path: ['email'] }] }), t)).toBe(
      'That email address doesn’t look complete. Check it and try again.',
    );
    expect(describeError(err({ kind: 'client', code: 'VALIDATION_ERROR', details: [{ path: ['username'] }] }), t)).toBe(
      TRANSLATIONS.en['error.code.checkDetails'],
    );
  });

  it('falls through to the server message for a code it does not know', () => {
    expect(describeError(err({ kind: 'client', code: 'BAD_ROSTER', status: 409 }), t)).toBe('raw technical detail');
  });

  /** A rate limiter's wait: long ones in minutes, short ones in seconds, since "try again in 792s" is unreadable. */
  it('counts a long wait in minutes and a short one in seconds', () => {
    const limited = (retryAfterSec: number) => err({ kind: 'rate_limited', code: 'RATE_LIMITED', retryAfterSec, status: 429 });
    expect(describeError(limited(792), t)).toBe(
      interpolate(TRANSLATIONS.en['error.tooManyRetryInMin'], { minutes: 14 }),
    );
    expect(describeError(limited(45), t)).toBe(interpolate(TRANSLATIONS.en['error.tooManyRetryIn'], { seconds: 45 }));
  });

  it('prefers a countdown to a sentence when the server sent one', () => {
    const limited = err({ kind: 'rate_limited', code: 'TOO_MANY_ATTEMPTS', retryAfterSec: 30, status: 429 });
    expect(describeError(limited, t)).toBe(interpolate(TRANSLATIONS.en['error.tooManyRetryIn'], { seconds: 30 }));
  });
});

/*
 * A sign-in locked after failed attempts says how long in words ("about 15 minutes"), never seconds, whether the
 * body or Retry-After carried it.
 */
describe('a locked sign-in', () => {
  const locked = (over: Partial<ApiError> = {}) => err({ kind: 'rate_limited', code: 'LOCKED', status: 429, ...over });

  it('says about how long to wait, from the details the server sent', () => {
    expect(describeError(locked({ details: { retryAfterSec: 900 } }), t)).toBe(
      'There have been several failed sign-in attempts. For your safety, wait about 15 minutes and try again, or reset your password.',
    );
    // What is left of a lock rounds up to the next five minutes past ten.
    expect(describeError(locked({ details: { retryAfterSec: 792 } }), t)).toBe(
      'There have been several failed sign-in attempts. For your safety, wait about 15 minutes and try again, or reset your password.',
    );
    expect(describeError(locked({ details: { retryAfterSec: 3600 } }), t)).toBe(
      'There have been several failed sign-in attempts. For your safety, wait about an hour and try again, or reset your password.',
    );
  });

  it('reads the Retry-After header when the body has no number', () => {
    expect(describeError(locked({ retryAfterSec: 7200 }), t)).toBe('There have been several failed sign-in attempts. For your safety, wait about 2 hours and try again, or reset your password.');
  });

  it('never says seconds, however short or long the lock', () => {
    for (const seconds of [1, 45, 61, 299, 600, 792, 1700, 3599, 5400, 86_400]) {
      for (const locale of ['en', 'ku'] as const) {
        const said = describeError(locked({ details: { retryAfterSec: seconds } }), translator(locale));
        expect(said, `${locale} ${seconds}`).not.toContain(String(seconds));
        expect(said, `${locale} ${seconds}`).not.toMatch(/\{\w+\}/);
      }
    }
    expect(lockedFor(45, t)).toBe(TRANSLATIONS.en['error.code.lockedMinute']);
    expect(lockedFor(299, t)).toBe(interpolate(TRANSLATIONS.en['error.code.lockedMinutes'], { count: 5 }));
    expect(lockedFor(1700, t)).toBe(interpolate(TRANSLATIONS.en['error.code.lockedMinutes'], { count: 30 }));
    expect(lockedFor(3599, t)).toBe(TRANSLATIONS.en['error.code.lockedHour']);
    expect(lockedFor(86_400, t)).toBe(interpolate(TRANSLATIONS.en['error.code.lockedHours'], { count: 24 }));
  });

  it('says it in Kurmancî too', () => {
    expect(describeError(locked({ details: { retryAfterSec: 900 } }), translator('ku'))).toBe(
      interpolate(TRANSLATIONS.ku['error.code.lockedMinutes'], { count: 15 }),
    );
  });

  it('falls back to the plain sentence when no wait came with it', () => {
    expect(describeError(locked(), t)).toBe(TRANSLATIONS.en['error.code.locked']);
  });
});

describe('signing in safely', () => {
  it('words a password found in a data leak', () => {
    const breached = err({ kind: 'client', status: 400, code: 'PASSWORD_BREACHED', details: { reason: 'breached' } });
    expect(describeError(breached, t)).toBe('This password has shown up in a data leak, so it isn’t safe. Choose a different one.');
  });

  /* No challenge is configured yet, so the answer is a pause and a way round it, whichever count asked for it. */
  it('asks calmly for a pause, or a reset, when sign-in wants the challenge', () => {
    for (const reason of ['attempts', 'network', 'surge']) {
      const said = describeError(err({ kind: 'client', status: 403, code: 'CAPTCHA_REQUIRED', details: { captchaRequired: true, reason } }), t);
      expect(said).toBe('There have been several failed sign-in attempts. For your safety, wait a few minutes and try again, or reset your password.');
    }
  });

  it('words the refusals of a password change and of signing a device out', () => {
    expect(describeError(err({ kind: 'client', status: 400, code: 'WRONG_PASSWORD' }), t)).toBe('Your current password isn’t right.');
    expect(describeError(err({ kind: 'client', status: 400, code: 'NO_PASSWORD' }), t)).toBe('Your account doesn’t have a password yet.');
    expect(describeError(err({ kind: 'client', status: 404, code: 'SESSION_NOT_FOUND' }), t)).toBe('That device is already signed out.');
  });

  /* A wrong address and a wrong password get one answer; anything else reveals which addresses have accounts. */
  it('never says which of the email and the password was wrong', () => {
    const wrongEmail = describeError(err({ kind: 'client', status: 401, code: 'INVALID_CREDENTIALS', message: 'no such user' }), t);
    const wrongPassword = describeError(err({ kind: 'client', status: 401, code: 'INVALID_CREDENTIALS', message: 'wrong password' }), t);
    expect(wrongEmail).toBe(wrongPassword);
    expect(wrongEmail).toMatch(/email/i);
    expect(wrongEmail).toMatch(/password/i);
  });

  it('has every new sentence in every language', () => {
    for (const locale of ['en', 'ku'] as const) {
      for (const code of ['PASSWORD_BREACHED', 'CAPTCHA_REQUIRED', 'WRONG_PASSWORD', 'NO_PASSWORD', 'SESSION_NOT_FOUND']) {
        const said = describeError(err({ kind: 'client', code }), translator(locale));
        expect(said, `${locale} ${code}`).not.toBe('raw technical detail');
      }
    }
    // And none is English left standing in another language.
    for (const locale of Object.keys(TRANSLATIONS) as Array<keyof typeof TRANSLATIONS>) {
      if (locale === 'en') continue;
      for (const code of ['PASSWORD_BREACHED', 'CAPTCHA_REQUIRED', 'WRONG_PASSWORD', 'NO_PASSWORD', 'SESSION_NOT_FOUND']) {
        const key = CODE_COPY[code]!;
        expect(TRANSLATIONS[locale][key], `${locale} ${code}`).not.toBe(TRANSLATIONS.en[key]);
      }
    }
  });
});
