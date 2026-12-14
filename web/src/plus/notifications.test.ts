import { describe, expect, it } from 'vitest';
import { translator } from '../i18n/I18nProvider';
import { en } from '../i18n/en';
import { ku } from '../i18n/ku';
import { noteKind } from '../notifications/rows';
import { plusNotification } from './notifications';

const t = translator(en);
const note = (data: Record<string, unknown> | null) => ({ title: 'English from the server', body: 'body', data });
const day = new Date('2027-01-09T10:00:00.000Z').toLocaleDateString('en', { dateStyle: 'long' });

describe('plusNotification', () => {
  it('names the day a free week ends and says nothing needs doing to stay', () => {
    const view = plusNotification(note({ kind: 'plus_trial_ends', at: '2027-01-09T10:00:00.000Z', plan: 'yearly', platform: 'ios' }), t, 'en');
    expect(view).toEqual({ title: `Your free week ends on ${day}`, body: en['notify.plusTrialEnds.body'] });
  });

  it('names the day a year renews, in the reader’s language', () => {
    const view = plusNotification(note({ kind: 'plus_renews', at: '2027-01-09T10:00:00.000Z', plan: 'yearly', platform: 'android' }), translator({ ...en, ...ku }), 'ku');
    expect(view?.title).toContain('Hevalo+');
    expect(view?.body).toBe(ku['notify.plusRenews.body']);
    expect(view?.to).toBeUndefined();
  });

  it('leaves other notices, and a reminder without a readable day, to the server’s words', () => {
    expect(plusNotification(note({ kind: 'gift' }), t, 'en')).toBeNull();
    expect(plusNotification(note({ kind: 'plus_renews', at: 'soon' }), t, 'en')).toBeNull();
    expect(plusNotification(note({ kind: 'plus_trial_ends' }), t, 'en')).toBeNull();
    expect(plusNotification(note(null), t, 'en')).toBeNull();
  });

  it('wears the Hevalo+ glyph in the list', () => {
    expect(noteKind({ category: 'events', data: { kind: 'plus_trial_ends' } })).toBe('plus');
    expect(noteKind({ category: 'events', data: { kind: 'plus_renews' } })).toBe('plus');
  });
});
