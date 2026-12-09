// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/dom';
import { STORY_REVIEW_NOTE_MAX } from '@kurda/shared';
import { renderUi } from '../test/render';
import { storyFixture } from '../test/stories';
import { actionQuestion, localeReviewPrompt, reviewPrompt } from './storyEditorDialogs';

const at = { title: 'Rêya Dibistanê', dirty: false, status: 'draft' as const, story: storyFixture(), slug: 'reya-dibistane' };

describe('what the story editor asks first', () => {
  it('goes ahead without asking to save, submit, or publish a story at a real address', () => {
    expect(actionQuestion('save', at)).toBeNull();
    expect(actionQuestion('submit', at)).toBeNull();
    expect(actionQuestion('publish', at)).toBeNull();
  });

  it('asks before publishing a starter or an address in random letters, giving each reason', () => {
    const starter = storyFixture({ origin: 'starter', publishedAt: null });
    const question = actionQuestion('publish', { ...at, story: starter, slug: 'sorani-k3m9xq' });
    expect(question).toMatchObject({ title: 'Publish “Rêya Dibistanê”?', confirmLabel: 'Publish' });
    renderUi(<>{question!.body}</>, { kit: false });
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText(/starter story that no native speaker has published/)).toBeInTheDocument();
    expect(screen.getByText(/ends in random letters \(sorani-k3m9xq\)/)).toBeInTheDocument();
  });

  it('says when archiving takes a story out at once, and that unsaved changes are not kept', () => {
    expect(actionQuestion('archive', at)?.body).not.toMatch(/at once|not kept/);
    expect(actionQuestion('archive', { ...at, dirty: true, status: 'published' })?.body).toMatch(/leaves the app at once.*not kept\.$/);
    expect(actionQuestion('delete', { ...at, dirty: true })).toMatchObject({ title: 'Delete “Rêya Dibistanê”?', tone: 'danger' });
    expect(actionQuestion('unpublish', at)).toMatchObject({ confirmLabel: 'Unpublish' });
  });

  it('asks for a note that may be left empty when approving or reviewing a language', () => {
    const approve = reviewPrompt(true, 'Rêya Dibistanê');
    expect(approve).toMatchObject({ title: 'Approve “Rêya Dibistanê”?', maxLength: STORY_REVIEW_NOTE_MAX, multiline: true });
    expect(approve.validate!('')).toBeNull();
    expect(reviewPrompt(false, 'Rêya Dibistanê').confirmLabel).toBe('Withdraw approval');
    expect(localeReviewPrompt('German', 'reviewed').title).toBe('Mark the German translation reviewed?');
    expect(localeReviewPrompt('German', 'unreviewed')).toMatchObject({ confirmLabel: 'Needs review', maxLength: STORY_REVIEW_NOTE_MAX });
  });
});
