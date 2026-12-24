import type { Translate } from '../i18n/I18nProvider';

/**
 * The server's own rules for an email address and a password (api/src/auth/password-policy.ts), checked before
 * sending so every field at fault is said at once. The server stays the authority.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

/** An address as meant: without surrounding spaces, or the full stop or comma a copied sentence leaves at its end. */
export function cleanEmail(value: string): string {
  return value.trim().replace(/[.,\s]+$/, '');
}

/** Why an email address cannot be sent, in the reader's words, or null. */
export function emailFault(value: string, t: Translate): string | null {
  const email = cleanEmail(value);
  if (!email) return t('auth.emailRequired');
  return EMAIL_PATTERN.test(email) ? null : t('error.code.badEmail');
}

/** Why a new password would be refused, in the reader's words, or null. */
export function newPasswordFault(value: string, t: Translate): string | null {
  if (!value) return t('auth.passwordRequired');
  if (value.length < PASSWORD_MIN) return t('error.code.passwordTooShort', { count: PASSWORD_MIN });
  if (value.length > PASSWORD_MAX) return t('error.code.passwordTooLong', { count: PASSWORD_MAX });
  if (!/\p{L}/u.test(value)) return t('error.code.passwordNeedsLetter');
  if (!/\p{Nd}/u.test(value)) return t('error.code.passwordNeedsNumber');
  return null;
}
