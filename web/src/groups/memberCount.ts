import { compactCount } from '@kurda/shared';
import type { Translate } from '../i18n/I18nProvider';

/**
 * How many people are in a group, in words and short as every count is ("1.2K members"), with its own wording for one,
 * since every new group starts with one.
 */
export function membersLine(t: Translate, count: number, locale: string): string {
  return count === 1 ? t('groups.memberCount.one') : t('groups.memberCount', { count: compactCount(count, locale) });
}
