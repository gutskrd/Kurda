/**
 * The vault's words that depend on numbers and dates (shared vault.ts): who is shown the way in, a count's own wording
 * for one, the month's reset day as the server counts it, a share as a percentage, why a gift stays, and each refusal
 * in plain words.
 */
import { vaultEntry, type VaultEntry, type VaultKeep } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useCanBuy } from '../checkout/CheckoutProvider';
import type { Locale, TranslationKey } from '../i18n/translations';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { dateTag } from '../i18n/format';

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/** Whether this account is shown the way into the vault, and how; nothing at all for anyone who may not sell. */
export function useVaultEntry(): VaultEntry | null {
  const { user } = useAuth();
  const canJoin = useCanBuy('plus') && PLUS_PAGE_OPEN;
  return vaultEntry(user, canJoin);
}

/** Each count's words, and its own wording for one. */
const COUNTED = {
  have: ['vault.item.have', 'vault.item.have.one'],
  now: ['vault.item.now', 'vault.item.now.one'],
  onHold: ['vault.item.onHold', 'vault.item.onHold.one'],
  most: ['vault.sell.most', 'vault.sell.most.one'],
  allowance: ['vault.sell.allowance', 'vault.sell.allowance.one'],
  leave: ['vault.confirm.leave', 'vault.confirm.leave.one'],
  keep: ['vault.confirm.keep', 'vault.confirm.keep.one'],
} as const satisfies Record<string, readonly [TranslationKey, TranslationKey]>;

export function counted(t: Translate, kind: keyof typeof COUNTED, count: number, shown: string): string {
  return count === 1 ? t(COUNTED[kind][1]) : t(COUNTED[kind][0], { count: shown });
}

/** Why a kind of gift can never be sold, in one short line. */
export const KEEP_WORDS: Readonly<Record<VaultKeep, TranslationKey>> = {
  plus: 'vault.keep.plus',
  wearable: 'vault.keep.wearable',
  from_bag: 'vault.keep.from_bag',
  free_gift: 'vault.keep.free_gift',
  not_zer: 'vault.keep.not_zer',
  too_small: 'vault.keep.too_small',
  over_allowance: 'vault.keep.over_allowance',
};

/** Each refusal of a sale in words that never blame; anything else is said as a sale that did not go through. */
export function refusalWords(code: string | undefined): TranslationKey {
  switch (code) {
    case 'VAULT_NOT_ALLOWED':
      return 'vault.error.notAllowed';
    case 'VAULT_PAUSED':
      return 'vault.paused';
    case 'VAULT_MEMBERS_ONLY':
      return 'vault.error.membersOnly';
    case 'VAULT_NOT_HELD':
      return 'vault.error.notHeld';
    case 'VAULT_NOT_SELLABLE':
      return 'vault.error.notSellable';
    case 'VAULT_NOT_READY':
      return 'vault.error.notReady';
    case 'VAULT_OVER_ALLOWANCE':
      return 'vault.error.overAllowance';
    default:
      return 'vault.error.failed';
  }
}

/** A date in the reader's language, or the device's own where it has no data for theirs. */
function dated(iso: string, locale: Locale, options: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat(dateTag(locale), options).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat(undefined, options).format(new Date(iso));
  }
}

/** The day the allowance starts again, "1 January": the server's month is UTC, so the day is read in UTC too. */
export const resetDay = (iso: string, locale: Locale): string => dated(iso, locale, { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** A day a gift becomes sellable, "9 Dec", on the reader's own calendar. */
export const shortDay = (iso: string, locale: Locale): string => dated(iso, locale, { day: 'numeric', month: 'short' });

/** A sale's day, "20 Nov 2026". */
export const saleDay = (iso: string, locale: Locale): string => dated(iso, locale, { day: 'numeric', month: 'short', year: 'numeric' });

/** A share as a percentage in the reader's language: "70%", "%70", "70 %". */
export function percent(share: number, locale: Locale): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(share);
  } catch {
    return `${Math.round(share * 100)}%`;
  }
}
