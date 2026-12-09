import { describe, expect, it } from 'vitest';
import type { StoryProblem } from '@kurda/shared';
import { storyFixture } from '../test/stories';
import { dedupeProblems, questionsOpenAtFirst } from './checks';
import { editorReducer, type EditorAction } from './editing';
import { formFromStory, type StoryForm } from './form';

function edit(form: StoryForm, ...actions: EditorAction[]): StoryForm {
  return actions.reduce(editorReducer, form);
}

describe('the checks shown', () => {
  it('names a problem once when the live checks and the server both find it', () => {
    const title: StoryProblem = { code: 'TITLE_EMPTY', path: 'title', message: 'is required' };
    const slug: StoryProblem = { code: 'SLUG', path: 'slug', message: 'use 3 to 80 lower-case Latin letters, digits and dashes' };
    const other: StoryProblem = { ...title, message: 'is too long' };
    expect(dedupeProblems([title, slug, { ...title }, other, slug])).toEqual([title, slug, other]);
  });

  it('opens every question of a short bank, and of a longer one only those a save would be refused for', () => {
    const form = formFromStory(storyFixture());
    expect(form.questions).toHaveLength(6);
    expect(questionsOpenAtFirst(form)).toEqual(new Set());
    const broken = edit(form, { type: 'q/evidence', index: 3, paragraph: 7 });
    expect(questionsOpenAtFirst(broken)).toEqual(new Set([form.questions[3]!.key]));
    const short = edit(form, { type: 'q/remove', index: 0 }, { type: 'q/remove', index: 0 }, { type: 'q/remove', index: 0 });
    expect(questionsOpenAtFirst(short)).toEqual(new Set(short.questions.map((q) => q.key)));
  });
});
