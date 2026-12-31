import { describe, it, expect } from 'vitest';
import { translator } from '../i18n/I18nProvider';
import { en } from '../i18n/en';
import { ku } from '../i18n/ku';
import { gardenNotification } from './notifications';
import { noteKind } from '../notifications/rows';

const t = translator(en);
const note = (data: Record<string, unknown> | null) => ({ title: 'English from the server', body: 'body', data });

describe('gardenNotification', () => {
  it('names the friend who watered and opens the garden', () => {
    expect(gardenNotification(note({ kind: 'garden_visit', what: 'watered', fromName: 'Rojîn', fromId: 'x' }), t)).toEqual({
      title: 'Help in your garden',
      body: 'Rojîn came by and watered your garden.',
      to: '/app/garden',
    });
  });

  it('says a kind word in the reader’s language', () => {
    const view = gardenNotification(note({ kind: 'garden_visit', what: 'word', fromName: 'Rojîn' }), translator({ ...en, ...ku }));
    expect(view).toMatchObject({ title: ku['notify.gardenWord.title'], to: '/app/garden' });
    expect(view?.body).toContain('Rojîn');
  });

  it('leaves other notices and nameless visits to the server’s words', () => {
    expect(gardenNotification(note({ kind: 'badge', key: 'agir' }), t)).toBeNull();
    expect(gardenNotification(note({ kind: 'garden_visit', what: 'watered' }), t)).toBeNull();
    expect(gardenNotification(note({ kind: 'garden_visit', what: 'dug', fromName: 'Rojîn' }), t)).toBeNull();
  });

  it('wears the friends glyph in the list', () => {
    expect(noteKind({ category: 'garden', data: { kind: 'garden_visit' } })).toBe('friends');
  });
});
