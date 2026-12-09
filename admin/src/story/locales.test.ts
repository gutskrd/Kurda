import { describe, expect, it } from 'vitest';
import { storyFixture } from '../test/stories';
import { editorReducer, type EditorAction } from './editing';
import { draftFromForm, formFromStory, type StoryForm } from './form';
import { localeReview, translatedLocales } from './locales';

function edit(form: StoryForm, ...actions: EditorAction[]): StoryForm {
  return actions.reduce(editorReducer, form);
}

describe('one language', () => {
  it('lists every language some part of the story is translated into, once each and in order', () => {
    const form = formFromStory(storyFixture());
    expect(translatedLocales(draftFromForm(form))).toEqual([]);
    const translated = edit(
      form,
      { type: 'translation', locale: 'de', value: 'Rojîn ist zehn Jahre alt.' },
      { type: 'tr/meta', locale: 'fr', field: 'title', value: 'Le chemin de l’école' },
      { type: 'tr/question', locale: 'tr', index: 0, field: 'prompt', value: 'Rojîn kaç yaşında?' },
      { type: 'tr/question', locale: 'de', index: 1, field: 'prompt', value: 'Wo wohnt Rojîn?' },
      { type: 'reflection/add' },
      { type: 'tr/reflection', locale: 'nl', index: 0, value: 'Wat zou jij doen?' },
      { type: 'note/add' },
      { type: 'tr/note', locale: 'es', index: 0, field: 'title', value: 'La escuela' },
    );
    expect(translatedLocales(draftFromForm(translated))).toEqual(['de', 'es', 'fr', 'nl', 'tr']);
  });

  it('reads a language with no review on record as unreviewed', () => {
    const reviewed = { status: 'reviewed' as const, by: '7d3c2b1a-0000-4000-8000-000000000001', at: '2026-10-02T09:00:00.000Z' };
    const story = storyFixture({ translationReview: { de: reviewed } });
    expect(localeReview(story, 'de')).toEqual(reviewed);
    expect(localeReview(story, 'fr')).toEqual({ status: 'unreviewed' });
    expect(localeReview(null, 'de')).toEqual({ status: 'unreviewed' });
  });
});
