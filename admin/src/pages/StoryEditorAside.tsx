/**
 * The story editor's side column: the buttons for the steps to published, with why one is off, and the checks, each
 * taking the editor to the field it is about.
 */
import type { StoryProblem, StoryValidation } from '@kurda/shared';
import { availableActions, describePath, type AdminStory, type LiveChecks, type StoryAction } from '../stories';
import type { ProblemTone } from './StoryEditorFields';
import type { Busy } from './useStoryEditor';

export function Actions({
  status,
  dirty,
  busy,
  conflict,
  checks,
  canSave,
  canSubmit,
  canPublish,
  approved,
  reapprove,
  onAct,
}: {
  status: AdminStory['status'] | null;
  dirty: boolean;
  busy: Busy;
  conflict: boolean;
  checks: LiveChecks;
  canSave: boolean;
  canSubmit: boolean;
  canPublish: boolean;
  /** A reviewer has approved the story as saved. */
  approved: boolean;
  /** The unsaved edits change what was approved. */
  reapprove: boolean;
  onAct: (a: StoryAction) => void;
}): React.JSX.Element {
  const actions = availableActions(status);
  const blocking = checks.blocking.length;
  const before = checks.beforePublish.length;
  const label: Record<StoryAction, string> = {
    save: busy === 'save' ? 'Saving…' : status === 'in_review' ? 'Save' : 'Save draft',
    submit: busy === 'submit' ? 'Submitting…' : dirty ? 'Save and submit for review' : 'Submit for review',
    publish: busy === 'publish' ? 'Publishing…' : dirty ? 'Save and publish' : 'Publish',
    unpublish: busy === 'unpublish' ? 'Unpublishing…' : 'Unpublish',
    archive: busy === 'archive' ? 'Archiving…' : 'Archive',
    delete: busy === 'delete' ? 'Deleting…' : 'Delete',
  };
  const enabled: Record<StoryAction, boolean> = {
    save: canSave,
    submit: canSubmit,
    publish: canPublish,
    unpublish: !busy && !conflict,
    archive: !busy && !conflict,
    delete: !busy && !conflict,
  };
  const reasons: string[] = [];
  if (conflict) reasons.push('Reload the story first.');
  else if (actions.includes('save')) {
    if (blocking > 0) reasons.push(`Fix the ${blocking === 1 ? 'problem' : `${blocking} problems`} marked “Must fix” to save.`);
    else if (before > 0) {
      reasons.push(
        `${before === 1 ? 'One problem' : `${before} problems`} to fix before it can be ${actions.includes('submit') ? 'submitted or ' : ''}published.`,
      );
    } else if (actions.includes('publish') && !approved) {
      reasons.push('A reviewer has to approve the story before it can be published (Review, below the text).');
    } else if (actions.includes('publish') && reapprove) {
      reasons.push('The unsaved edits change what was approved: save, then have it approved again to publish.');
    } else if (!dirty && status !== null) reasons.push('No unsaved changes.');
  }
  return (
    <div className="card st-actions">
      <div className="st-actions-main">
        {actions
          .filter((a) => a === 'save' || a === 'submit' || a === 'publish' || a === 'unpublish')
          .map((a) => (
            <button
              key={a}
              type="button"
              className={a === 'publish' || (a === 'save' && !actions.includes('publish')) ? 'primary' : undefined}
              disabled={!enabled[a]}
              onClick={() => onAct(a)}
            >
              {label[a]}
            </button>
          ))}
      </div>
      {reasons.map((r) => (
        <div key={r} className="subtle st-reason">
          {r}
        </div>
      ))}
      {(actions.includes('archive') || actions.includes('delete')) && (
        <div className="row st-actions-rest">
          {actions.includes('archive') && (
            <button type="button" disabled={!enabled.archive} onClick={() => onAct('archive')}>
              {label.archive}
            </button>
          )}
          {actions.includes('delete') && (
            <button type="button" className="danger" disabled={!enabled.delete} onClick={() => onAct('delete')}>
              {label.delete}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function Checks({
  checks,
  server,
  onGo,
}: {
  checks: LiveChecks;
  server: StoryValidation | null;
  onGo: (path: string) => void;
}): React.JSX.Element {
  // What the server refused is not cleared by the live checks agreeing: it is cleared by the next edit.
  const clear = checks.blocking.length === 0 && checks.beforePublish.length === 0 && !server?.errors.length;
  return (
    <section className="card st-checks" aria-labelledby="st-checks-title">
      <h2 className="st-h2" id="st-checks-title">
        Checks
      </h2>
      {server && server.errors.length > 0 && (
        <CheckGroup title="The server refused it" tone="error" list={server.errors} onGo={onGo} />
      )}
      {checks.blocking.length > 0 && <CheckGroup title="Must fix to save" tone="error" list={checks.blocking} onGo={onGo} />}
      {checks.beforePublish.length > 0 && (
        <CheckGroup title="Before it can be published" tone="publish" list={checks.beforePublish} onGo={onGo} />
      )}
      {checks.warnings.length > 0 && <CheckGroup title="Worth a look" tone="warning" list={checks.warnings} onGo={onGo} />}
      {clear && (
        <div className="st-clear">
          ✓ {checks.warnings.length > 0 ? 'Nothing stops it being published.' : 'Nothing to fix.'}
        </div>
      )}
    </section>
  );
}

function CheckGroup({
  title,
  tone,
  list,
  onGo,
}: {
  title: string;
  tone: ProblemTone;
  list: readonly StoryProblem[];
  onGo: (path: string) => void;
}): React.JSX.Element {
  return (
    <details className={`st-check-group is-${tone}`} open>
      <summary>
        {title} ({list.length})
      </summary>
      <ul>
        {list.map((p, i) => (
          <li key={i}>
            <button type="button" className="ghost st-go" onClick={() => onGo(p.path)}>
              <span className="st-where">{describePath(p.path)}</span>
              <span>{p.message}</span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
