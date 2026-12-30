import { describe, expect, it } from 'vitest';
import { VISIBILITY_HINT, VISIBILITIES, followLabel, mutualText, VISIBILITY_LABEL, visibilityOffered } from './format';
import { TRANSLATIONS, LOCALES } from '../i18n/translations';

describe('followLabel', () => {
  it('offers to follow, to follow back on a profile, and says where you stand', () => {
    expect(followLabel('none')).toBe('follow.do');
    expect(followLabel('follower')).toBe('follow.back');
    expect(followLabel('follower', true)).toBe('follow.do');
    expect(followLabel('following')).toBe('follow.on');
    expect(followLabel('friends')).toBe('follow.friends');
  });

  it('says nothing about yourself or somebody blocked', () => {
    expect(followLabel('self')).toBeNull();
    expect(followLabel('blocked')).toBeNull();
  });
});

describe('VISIBILITY_LABEL', () => {
  it('maps every visibility option', () => {
    expect(VISIBILITY_LABEL.members).toBe('settings.visibility.members');
    expect(VISIBILITY_LABEL.friends).toBe('settings.visibility.friends');
    expect(VISIBILITY_LABEL.nobody).toBe('settings.visibility.nobody');
  });

  it('names a key every language actually has', () => {
    for (const key of Object.values(VISIBILITY_LABEL)) {
      for (const loc of LOCALES) expect(TRANSLATIONS[loc][key], `${loc} ${key}`).toBeTruthy();
    }
  });
});

describe('profile visibility', () => {
  it('offers every value the server answers', () => {
    // A fresh account stands at 'members' and sees its own setting selected.
    expect([...VISIBILITIES]).toEqual(['members', 'friends', 'nobody']);
  });

  it('has a label and a meaning for each', () => {
    for (const v of VISIBILITIES) {
      expect(VISIBILITY_LABEL[v]).toBeTruthy();
      expect(VISIBILITY_HINT[v]).toBeTruthy();
    }
  });
});

describe('visibilityOffered', () => {
  it('offers every rung from 16 on', () => {
    for (const v of VISIBILITIES) expect(visibilityOffered(v, false)).toBe(true);
  });

  it('keeps a profile below 16 to friends, or nobody', () => {
    expect(visibilityOffered('members', true)).toBe(false);
    expect(visibilityOffered('friends', true)).toBe(true);
    expect(visibilityOffered('nobody', true)).toBe(true);
  });
});

describe('mutualText', () => {
  const t = (key: string, vars?: Record<string, string | number>) => {
    const value = TRANSLATIONS.en[key as keyof typeof TRANSLATIONS.en];
    return vars ? value.replace('{count}', String(vars.count)) : value;
  };

  it('says one friend, and more than one friends', () => {
    expect(mutualText(t as never, 1, 'en')).toBe('1 mutual friend');
    expect(mutualText(t as never, 2, 'en')).toBe('2 mutual friends');
    expect(mutualText(t as never, 0, 'en')).toBe('0 mutual friends');
  });

  it('shortens a large count as every count is shown', () => {
    expect(mutualText(t as never, 1233, 'en')).toBe('1.2K mutual friends');
    expect(mutualText(t as never, 999, 'en')).toBe('999 mutual friends');
  });

  it('has the one-friend form in every language', () => {
    for (const locale of LOCALES) {
      expect(TRANSLATIONS[locale]['friends.mutualOne'], locale).toBeTruthy();
      expect(TRANSLATIONS[locale]['friends.mutualOne'], locale).not.toContain('{count}');
    }
  });
});
