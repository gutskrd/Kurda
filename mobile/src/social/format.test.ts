import { describe, expect, it } from 'vitest';
import {
  VISIBILITY_HINT,
  VISIBILITIES,
  friendActionLabel,
  isActionable,
  isUndo,
  mutualText,
  undoAction,
  VISIBILITY_LABEL,
  visibilityOffered,
} from './format';
import { TRANSLATIONS, LOCALES } from '../i18n/translations';

describe('friendActionLabel', () => {
  it('labels each relationship state', () => {
    expect(friendActionLabel('none')).toBe('profile.addFriend');
    expect(friendActionLabel('pending_out')).toBe('friends.requested');
    expect(friendActionLabel('pending_in')).toBe('profile.acceptRequest');
    expect(friendActionLabel('friends')).toBe('profile.friends');
    expect(friendActionLabel('blocked')).toBe('profile.blocked');
    expect(friendActionLabel('self')).toBeNull();
  });

  // A key with nothing behind it renders as the key, which the type cannot catch.
  it('names a key every language actually has', () => {
    for (const status of ['none', 'pending_out', 'pending_in', 'friends', 'blocked'] as const) {
      const key = friendActionLabel(status)!;
      for (const loc of LOCALES) expect(TRANSLATIONS[loc][key], `${loc} ${key}`).toBeTruthy();
    }
  });
});

describe('isActionable', () => {
  it('is true when the user can act — add, accept, or take one back', () => {
    expect(isActionable('none')).toBe(true);
    expect(isActionable('pending_in')).toBe(true);
    expect(isActionable('pending_out')).toBe(true);
    expect(isActionable('friends')).toBe(true);
  });

  /* The two that are not actions: `blocked` is undone from the block list, and `self` has no relationship to change. */
  it('is false where there is nothing to do', () => {
    expect(isActionable('blocked')).toBe(false);
    expect(isActionable('self')).toBe(false);
  });
});

describe('isUndo', () => {
  it('marks the two states whose action takes something back', () => {
    expect(isUndo('pending_out')).toBe(true);
    expect(isUndo('friends')).toBe(true);
  });

  it('leaves the offers alone', () => {
    expect(isUndo('none')).toBe(false);
    expect(isUndo('pending_in')).toBe(false);
    expect(isUndo('blocked')).toBe(false);
    expect(isUndo('self')).toBe(false);
  });

  /*
   * The invariant: anything that undoes something must also be pressable, or the button confirms an action it cannot
   * perform, or performs one without asking.
   */
  it('never marks a state the button cannot act on', () => {
    for (const status of ['none', 'pending_out', 'pending_in', 'friends', 'blocked', 'self'] as const) {
      if (isUndo(status)) expect(isActionable(status), status).toBe(true);
    }
  });
});

describe('undoAction', () => {
  it('asks about the thing being undone, and only for those', () => {
    expect(undoAction('pending_out')).toEqual({ label: 'friends.cancel', ask: 'friends.cancelAsk', confirm: 'groups.standing.withdraw' });
    expect(undoAction('friends')).toEqual({ label: 'friends.remove', ask: 'friends.removeAsk', confirm: 'friends.remove' });
    expect(undoAction('none')).toBeNull();
    expect(undoAction('pending_in')).toBeNull();
    expect(undoAction('blocked')).toBeNull();
    expect(undoAction('self')).toBeNull();
  });

  it('names keys every language actually has', () => {
    for (const status of ['pending_out', 'friends'] as const) {
      const undo = undoAction(status)!;
      for (const loc of LOCALES) {
        for (const key of [undo.label, undo.ask, undo.confirm]) {
          expect(TRANSLATIONS[loc][key], `${loc} ${key}`).toBeTruthy();
        }
      }
    }
  });

  /*
   * The question has to say who, and its yes must not read like the way out: a request's own button is "Cancel", which
   * beside the alert's Cancel would leave two buttons with the same word.
   */
  it('asks about a named person in every language, with a yes that differs from Cancel', () => {
    for (const status of ['pending_out', 'friends'] as const) {
      const { ask, confirm } = undoAction(status)!;
      for (const loc of LOCALES) {
        expect(TRANSLATIONS[loc][ask], `${loc} ${ask}`).toContain('{name}');
        expect(TRANSLATIONS[loc][confirm], `${loc} ${confirm}`).not.toBe(TRANSLATIONS[loc]['common.cancel']);
      }
    }
  });
});

describe('VISIBILITY_LABEL', () => {
  it('maps every visibility option', () => {
    expect(VISIBILITY_LABEL.everyone).toBe('settings.visibility.everyone');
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
  it('offers every value the server stores', () => {
    // All four, so a fresh account at the default 'members' sees its own setting selected.
    expect([...VISIBILITIES]).toEqual(['everyone', 'members', 'friends', 'nobody']);
  });

  it('has a label and a meaning for each', () => {
    for (const v of VISIBILITIES) {
      expect(VISIBILITY_LABEL[v]).toBeTruthy();
      expect(VISIBILITY_HINT[v]).toBeTruthy();
    }
  });
});

describe('visibilityOffered', () => {
  it('offers every rung to an adult', () => {
    for (const v of VISIBILITIES) expect(visibilityOffered(v, false)).toBe(true);
  });

  it('never offers a minor the open web, and every other rung', () => {
    expect(visibilityOffered('everyone', true)).toBe(false);
    expect(visibilityOffered('members', true)).toBe(true);
    expect(visibilityOffered('friends', true)).toBe(true);
    expect(visibilityOffered('nobody', true)).toBe(true);
  });

  it('keeps a profile below 16 to friends, or nobody', () => {
    expect(visibilityOffered('everyone', true, true)).toBe(false);
    expect(visibilityOffered('members', true, true)).toBe(false);
    expect(visibilityOffered('friends', true, true)).toBe(true);
    expect(visibilityOffered('nobody', true, true)).toBe(true);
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
