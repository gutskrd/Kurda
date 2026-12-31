import { describe, it, expect } from 'vitest';
import { englishOnly as t, translator } from '../i18n/I18nProvider';
import { ku } from '../i18n/ku';
import { membersLine } from './memberCount';

describe('membersLine', () => {
  it('words one member on its own and shortens a large group as every count is shown', () => {
    expect(membersLine(t, 1, 'en')).toBe('1 member');
    expect(membersLine(t, 999, 'en')).toBe('999 members');
    expect(membersLine(t, 1233, 'en')).toBe('1.2K members');
    expect(membersLine(translator(ku), 1233, 'ku')).toBe('1,2K endam');
  });
});
