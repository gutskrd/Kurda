import { describe, it, expect } from 'vitest';
import { translator } from '../i18n/I18nProvider';
import { en } from '../i18n/en';
import { ckb } from '../i18n/ckb';
import { togetherNotification } from './notifications';
import { noteKind } from '../notifications/rows';

const t = translator(en);
const note = (data: Record<string, unknown> | null) => ({ title: 'English from the server', body: 'body', data });

describe('togetherNotification', () => {
  it('names the friend who asked and opens Learn together', () => {
    const view = togetherNotification(note({ kind: 'together_ask', fromName: 'Rojîn', circleId: 'c1' }), t);
    expect(view).toMatchObject({ title: en['notify.togetherAsked.title'], to: '/app/together' });
    expect(view?.body).toContain('Rojîn');
  });

  it('tells the whole circle the goal is met, with or without a name', () => {
    expect(togetherNotification(note({ kind: 'together_reached', circleId: 'c1' }), t)).toEqual({
      title: en['notify.togetherReached.title'],
      body: en['notify.togetherReached.body'],
      to: '/app/together',
    });
  });

  it('tells the circle what it built is finished', () => {
    expect(togetherNotification(note({ kind: 'together_built', circleId: 'c1' }), t)).toEqual({
      title: en['notify.togetherBuilt.title'],
      body: en['notify.togetherBuilt.body'],
      to: '/app/together',
    });
  });

  it('says a cheer in the reader’s language', () => {
    const view = togetherNotification(note({ kind: 'together_cheer', fromName: 'Rojîn' }), translator({ ...en, ...ckb }));
    expect(view).toMatchObject({ title: ckb['notify.togetherCheered.title'], to: '/app/together' });
    expect(view?.body).toContain('Rojîn');
  });

  it('leaves other notices and nameless asks to the server’s words', () => {
    expect(togetherNotification(note({ kind: 'garden_visit', what: 'watered', fromName: 'Rojîn' }), t)).toBeNull();
    expect(togetherNotification(note({ kind: 'together_ask' }), t)).toBeNull();
    expect(togetherNotification(note({ kind: 'together_cheer', fromName: '  ' }), t)).toBeNull();
    expect(togetherNotification(note(null), t)).toBeNull();
  });

  it('wears the friends glyph in the list', () => {
    expect(noteKind({ category: 'friends', data: { kind: 'together_ask' } })).toBe('friends');
  });
});
