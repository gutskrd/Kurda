import { describe, expect, it } from 'vitest';
import { LOCALES, TRANSLATIONS } from '../i18n/translations';
import { DIMEN_KINDS, SECTIONS, kindWithin } from './types';

describe('the wall’s sections and kinds', () => {
  it('keeps a kind only inside its own half', () => {
    expect(kindWithin('dimen', 'mim')).toBe('mim');
    // Writing has no kinds to choose from: its tags say what it is about.
    expect(kindWithin('gotin', 'helbest')).toBeNull();
    // Switching half with the other half's kind still selected would ask the server for a contradiction, so it is
    // dropped rather than sent.
    expect(kindWithin('gotin', 'wene')).toBeNull();
    // "everything" narrows to nothing, and neither does a missing kind.
    expect(kindWithin('all', 'mim')).toBeNull();
    expect(kindWithin('gotin', null)).toBeNull();
    expect(kindWithin('dimen', 'all')).toBeNull();
  });

  it('gives every section and kind a label the catalogues actually hold', () => {
    const keys = [
      ...SECTIONS.map((s) => s.labelKey),
      ...DIMEN_KINDS.map((k) => k.labelKey),
    ];
    for (const locale of LOCALES) {
      for (const key of keys) {
        expect(TRANSLATIONS[locale][key], `${locale} ${key}`).toBeTruthy();
      }
    }
  });
});
