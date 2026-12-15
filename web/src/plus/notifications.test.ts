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

  it('names six months renewing, and a monthly plan’s yearly note, in their own words', () => {
    const at = '2027-01-09T10:00:00.000Z';
    expect(plusNotification(note({ kind: 'plus_renews', at, plan: 'halfyear', platform: 'ios' }), t, 'en')).toEqual({
      title: `Your six months of Hevalo+ renew on ${day}`,
      body: en['notify.plusRenews.body'],
    });
    expect(plusNotification(note({ kind: 'plus_anniversary', at, plan: 'monthly', platform: 'ios' }), t, 'en')).toEqual({
      title: `Your Hevalo+ renews every month, next on ${day}`,
      body: en['notify.plusAnniversary.body'],
    });
  });

  it('words the note after a first week-long streak and opens the Hevalo+ page from it, under the streak’s glyph', () => {
    const view = plusNotification(note({ kind: 'plus_week' }), translator({ ...en, ...ku }), 'ku');
    expect(view).toEqual({ title: ku['notify.plusWeek.title'], body: ku['notify.plusWeek.body'], to: '/app/plus?from=week' });
    expect(noteKind({ category: 'streak', data: { kind: 'plus_week' } })).toBe('streak');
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
    expect(noteKind({ category: 'events', data: { kind: 'plus_anniversary' } })).toBe('plus');
  });
});
