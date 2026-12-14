import { describe, it, expect } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import { membersLine } from './memberCount';

const t = (key: string, vars?: Record<string, string | number>): string => {
  const value = TRANSLATIONS.en[key as keyof typeof TRANSLATIONS.en];
  return vars ? value.replace('{count}', String(vars.count)) : value;
};

describe('membersLine', () => {
  it('words one member on its own and shortens a large group as every count is shown', () => {
    expect(membersLine(t as never, 1, 'en')).toBe('1 member');
    expect(membersLine(t as never, 999, 'en')).toBe('999 members');
    expect(membersLine(t as never, 1233, 'en')).toBe('1.2K members');
  });
});
