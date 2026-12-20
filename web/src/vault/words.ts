/**
 * The vault's words that depend on numbers and dates (shared vault.ts): a count's own wording for one, the month's reset
 * day as the server counts it, a share as a percentage, why a gift stays, and each refusal in plain words.
 */
import { PLUS_ON_SALE, vaultEntry, type VaultEntry, type VaultKeep, dateTag } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import type { MessageKey } from '../i18n/en';
import type { Translate } from '../i18n/I18nProvider';
import { PLUS_PAGE_OPEN } from '../plus/open';

/** Whether this account is shown the way into the vault, and how; nothing at all for anyone who may not sell. */
export function useVaultEntry(): VaultEntry | null {
  const { user } = useAuth();
  return vaultEntry(user, PLUS_ON_SALE && PLUS_PAGE_OPEN);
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
} as const satisfies Record<string, readonly [MessageKey, MessageKey]>;

export function counted(t: Translate, kind: keyof typeof COUNTED, count: number, shown: string): string {
  return count === 1 ? t(COUNTED[kind][1]) : t(COUNTED[kind][0], { count: shown });
}

/** Why a kind of gift can never be sold, in one short line. */
export const KEEP_WORDS: Readonly<Record<VaultKeep, MessageKey>> = {
  plus: 'vault.keep.plus',
  wearable: 'vault.keep.wearable',
  from_bag: 'vault.keep.from_bag',
  free_gift: 'vault.keep.free_gift',
  not_zer: 'vault.keep.not_zer',
  too_small: 'vault.keep.too_small',
  over_allowance: 'vault.keep.over_allowance',
};

/** Each refusal of a sale in words that never blame; anything else is said as a sale that did not go through. */
export function refusalWords(code: string | undefined): MessageKey {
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

/** The day the allowance starts again, "1 January": the server's month is UTC, so the day is read in UTC too. */
export const resetDay = (iso: string, locale: string): string => new Date(iso).toLocaleDateString(dateTag(locale), { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** A day a gift becomes sellable, "9 Dec", on the reader's own calendar. */
export const shortDay = (iso: string, locale: string): string => new Date(iso).toLocaleDateString(dateTag(locale), { day: 'numeric', month: 'short' });

/** A share as a percentage in the reader's language: "70%", "%70", "70 %". */
export const percent = (share: number, locale: string): string => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(share);

/** The vault's name is Kurmancî wherever it is written in Latin letters. */
export const nameLang = (locale: string): string | undefined => (locale === 'ar' || locale === 'ckb' ? undefined : 'ku');
