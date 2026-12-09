/** The story editor's words around its requests: what each asks first, and what it says once done or refused. */
import { STORY_REVIEW_NOTE_MAX, type StoryTranslationReviewStatus } from '@kurda/shared';
import { looksRandomSlug, needsNativeReview, type AdminStory, type StoryAction, type StoryStatus } from '../stories';
import type { ConfirmOptions, PromptOptions } from '../ui';

export const DONE: Record<Exclude<StoryAction, 'delete'>, string> = {
  save: 'Saved.',
  submit: 'Submitted for review.',
  publish: 'Published: learners can read it now.',
  unpublish: 'Unpublished: it is a draft again, and learners no longer see it.',
  archive: 'Archived.',
};

export const NOT_DONE: Record<StoryAction, string> = {
  save: 'Not saved',
  submit: 'Not submitted',
  publish: 'Not published',
  unpublish: 'Not unpublished',
  archive: 'Not archived',
  delete: 'Not deleted',
};

export const LEAVE: ConfirmOptions = {
  title: 'Leave without saving?',
  body: 'Your changes here will be lost.',
  confirmLabel: 'Leave',
  cancelLabel: 'Stay',
  tone: 'danger',
};

export const RELOAD: ConfirmOptions = {
  title: 'Reload the story as it is saved now?',
  body: 'Your changes here will be lost.',
  confirmLabel: 'Reload',
  tone: 'danger',
};

/** What an action asks first, or null when it goes ahead without asking. */
export function actionQuestion(
  action: StoryAction,
  { title, dirty, status, story, slug }: { title: string; dirty: boolean; status: StoryStatus | null; story: AdminStory | null; slug: string },
): ConfirmOptions | null {
  const lost = dirty ? ' Your unsaved changes here are not kept.' : '';
  switch (action) {
    case 'unpublish':
      return {
        title: `Unpublish “${title}”?`,
        body: 'Learners stop seeing it at once; games already under way keep their own copy. It becomes a draft you can edit, and comes back when it is published again.',
        confirmLabel: 'Unpublish',
      };
    case 'archive':
      return {
        title: `Archive “${title}”?`,
        body: `It leaves the app${status === 'published' ? ' at once' : ''} and can no longer be edited or published; games already under way keep their own copy. The panel cannot bring it back.${lost}`,
        confirmLabel: 'Archive',
        tone: 'danger',
      };
    case 'delete':
      return {
        title: `Delete “${title}”?`,
        body: `This cannot be undone. A story a game has used cannot be deleted: archive it instead.${lost}`,
        confirmLabel: 'Delete',
        tone: 'danger',
      };
    case 'publish': {
      const reasons = [
        story && needsNativeReview(story)
          ? 'This is a starter story that no native speaker has published yet. Publish it only once a native speaker has read the text and every question.'
          : null,
        // The address is the story's for good once learners have it: changing it later breaks their links.
        looksRandomSlug(slug)
          ? `Its address ends in random letters (${slug}). Once it is published, changing it breaks the links learners have to it.`
          : null,
      ].filter((r) => r !== null);
      if (reasons.length === 0) return null;
      return {
        title: `Publish “${title}”?`,
        body: (
          <ul className="plain-list dialog-text">
            {reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        ),
        confirmLabel: 'Publish',
      };
    }
    default:
      return null;
  }
}

/** Approving the story, or withdrawing its approval, with a note for the record if the reviewer wants one. */
export function reviewPrompt(approve: boolean, title: string): PromptOptions {
  return {
    title: approve ? `Approve “${title}”?` : `Withdraw the approval of “${title}”?`,
    body: approve
      ? 'You have read every paragraph and every question as they are saved now, and the story may be published.'
      : 'It cannot be published again until someone approves it anew.',
    label: 'Note (optional)',
    placeholder: approve ? 'Read against the source; two typos fixed.' : 'Why the approval is taken back.',
    confirmLabel: approve ? 'Approve' : 'Withdraw approval',
    multiline: true,
    maxLength: STORY_REVIEW_NOTE_MAX,
    // A note is welcome, not required.
    validate: () => null,
  };
}

/** A native speaker's verdict on one language (`name`, in English), with a note for the record. */
export function localeReviewPrompt(name: string, status: StoryTranslationReviewStatus): PromptOptions {
  return {
    title: status === 'reviewed' ? `Mark the ${name} translation reviewed?` : `Mark the ${name} translation as needing review?`,
    body:
      status === 'reviewed'
        ? `A native speaker of ${name} has read all of it as it is saved now: the text, the title, the questions and what comes after reading.`
        : 'It stays online; this is the record that someone should read it again.',
    label: 'Note (optional)',
    confirmLabel: status === 'reviewed' ? 'Mark reviewed' : 'Needs review',
    multiline: true,
    maxLength: STORY_REVIEW_NOTE_MAX,
    validate: () => null,
  };
}
