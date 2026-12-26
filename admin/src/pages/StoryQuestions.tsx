/** The story editor's Questions section: the bank with its tally, and each question as a card that opens. */
import { useContext, type Dispatch, type SetStateAction } from 'react';
import {
  MAX_OPTIONS,
  MAX_QUESTION_BANK,
  MIN_OPTIONS,
  QUESTION_EXPLANATION_MAX,
  QUESTION_KINDS,
  storyTextDirection,
  type QuestionKind,
  type StoryDialect,
} from '@kurda/shared';
import {
  KIND_HINT,
  LENGTH_NAME,
  bankNeeds,
  blankQuestion,
  fieldId,
  kindTally,
  opening,
  type EditorAction,
  type ParagraphFacts,
  type QuestionForm,
  type StoryForm,
  type TextFacts,
} from '../stories';
import { LineInput, useDialogs } from '../ui';
import { Field, ProblemList, ReadOnly, described, type FieldProblems, type ProblemsAt } from './StoryEditorFields';

/** The bank: what the story's length needs of it, the tally of kinds, and a card per question. */
export function QuestionsSection({
  form,
  dispatch,
  at,
  facts,
  open,
  setOpen,
  focusSoon,
}: {
  form: StoryForm;
  dispatch: (a: EditorAction) => void;
  at: ProblemsAt;
  facts: TextFacts;
  /** The cards open, by question key. */
  open: Set<string>;
  setOpen: Dispatch<SetStateAction<Set<string>>>;
  focusSoon: (target: string) => void;
}): React.JSX.Element {
  const ro = useContext(ReadOnly);
  const needs = bankNeeds(facts.length);
  return (
    <section className="card st-section" aria-labelledby="st-questions" id={fieldId('questions')} tabIndex={-1}>
      <div className="row st-section-head">
        <h2 className="st-h2" id="st-questions">
          Questions <span className="subtle">({form.questions.length})</span>
        </h2>
        <div className="spacer" />
        <button type="button" className="ghost" onClick={() => setOpen(new Set(form.questions.map((q) => q.key)))}>
          Open all
        </button>
        <button type="button" className="ghost" onClick={() => setOpen(new Set())}>
          Close all
        </button>
      </div>
      <p className="subtle st-hint">
        {needs
          ? `A ${LENGTH_NAME[facts.length!].toLowerCase()} story needs at least ${needs.min} questions; a game on it asks ${needs.counts.join(', ')}, chosen from all of them.`
          : 'How many questions a story needs depends on its length.'}{' '}
        A game asks them in the order of the text, with the gist question last.
      </p>
      {form.questions.length > 0 && (
        <div className="row st-tally">
          {kindTally(form.questions).map(({ kind, count }) => (
            <span key={kind} className="badge">
              {kind} {count}
            </span>
          ))}
        </div>
      )}
      <ProblemList id={`${fieldId('questions')}-problems`} problems={at('questions')} />
      {form.questions.map((q, i) => (
        <QuestionCard
          key={q.key}
          index={i}
          total={form.questions.length}
          q={q}
          paragraphs={facts.paragraphs}
          dialect={form.dialect}
          open={open.has(q.key)}
          onToggle={(next) =>
            setOpen((o) => {
              const s = new Set(o);
              if (next) s.add(q.key);
              else s.delete(q.key);
              return s;
            })
          }
          at={at}
          dispatch={dispatch}
        />
      ))}
      <button
        type="button"
        disabled={ro || form.questions.length >= MAX_QUESTION_BANK}
        onClick={() => {
          const question = blankQuestion();
          dispatch({ type: 'q/add', question });
          setOpen((o) => new Set(o).add(question.key));
          focusSoon(fieldId(`questions[${form.questions.length}].kind`));
        }}
      >
        Add a question
      </button>
    </section>
  );
}

function QuestionCard({
  index,
  total,
  q,
  paragraphs,
  dialect,
  open,
  onToggle,
  at,
  dispatch,
}: {
  index: number;
  total: number;
  q: QuestionForm;
  paragraphs: ParagraphFacts[];
  dialect: StoryDialect;
  open: boolean;
  onToggle: (open: boolean) => void;
  at: (path: string, exact?: boolean) => FieldProblems;
  dispatch: (a: EditorAction) => void;
}): React.JSX.Element {
  const ro = useContext(ReadOnly);
  const dialogs = useDialogs();
  const script = storyTextDirection(dialect);
  const base = `questions[${index}]`;
  const inside = at(base, false);
  const right = q.options[q.correctIndex];
  const ep = q.evidenceParagraph;
  const para = ep !== null ? paragraphs[ep] : undefined;
  const sentences = para?.sentences ?? [];
  const es = q.evidenceSentence;
  const hasContent = q.prompt.trim() !== '' || q.options.some((o) => o.trim() !== '');

  return (
    <details
      className="st-q"
      id={fieldId(base)}
      tabIndex={-1}
      open={open}
      onToggle={(e) => {
        const now = (e.currentTarget as HTMLDetailsElement).open;
        if (now !== open) onToggle(now);
      }}
    >
      <summary>
        <span className="st-q-n">{index + 1}</span>
        <span className="badge">{q.kind}</span>
        <span className="st-q-prompt" lang={script.lang} dir={script.dir}>
          {q.prompt.trim() ? opening(q.prompt, 90) : <span className="subtle">No question yet</span>}
        </span>
        {right?.trim() && (
          <span className="subtle st-q-right" lang={script.lang} dir={script.dir}>
            ✓ {opening(right, 40)}
          </span>
        )}
        {inside.error.length > 0 && <span className="badge danger">{inside.error.length} to fix</span>}
        {inside.error.length === 0 && inside.publish.length > 0 && (
          <span className="badge mid">{inside.publish.length} before publishing</span>
        )}
        {inside.warning.length > 0 && <span className="badge">{inside.warning.length} to check</span>}
      </summary>

      <div className="st-q-body">
        <div className="row st-q-tools">
          <Field path={`${base}.kind`} label="Asks about" problems={at(`${base}.kind`)}>
            <select
              {...described(`${base}.kind`, at(`${base}.kind`))}
              disabled={ro}
              value={q.kind}
              onChange={(e) => dispatch({ type: 'q/kind', index, value: e.target.value as QuestionKind })}
            >
              {QUESTION_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_HINT[k]}
                </option>
              ))}
            </select>
          </Field>
          <div className="spacer" />
          <button
            type="button"
            className="ghost"
            disabled={ro || index === 0}
            aria-label={`Move question ${index + 1} up`}
            onClick={() => dispatch({ type: 'q/move', index, step: -1 })}
          >
            ↑ Up
          </button>
          <button
            type="button"
            className="ghost"
            disabled={ro || index === total - 1}
            aria-label={`Move question ${index + 1} down`}
            onClick={() => dispatch({ type: 'q/move', index, step: 1 })}
          >
            ↓ Down
          </button>
          <button
            type="button"
            className="danger"
            disabled={ro}
            onClick={async () => {
              if (
                hasContent &&
                !(await dialogs.confirm({
                  title: `Remove question ${index + 1}?`,
                  body: 'Its answers and explanation go with it.',
                  confirmLabel: 'Remove',
                  tone: 'danger',
                }))
              ) {
                return;
              }
              dispatch({ type: 'q/remove', index });
            }}
          >
            Remove
          </button>
        </div>

        <Field path={`${base}.prompt`} label="Question" problems={at(`${base}.prompt`)}>
          <textarea
            {...described(`${base}.prompt`, at(`${base}.prompt`))}
            readOnly={ro}
            rows={2}
            lang={script.lang}
            dir={script.dir}
            value={q.prompt}
            onChange={(e) => dispatch({ type: 'q/text', index, field: 'prompt', value: e.target.value })}
          />
        </Field>
        <Field
          path={`${base}.promptEn`}
          label="In English"
          hint="Shown under the question to beginners, and to anyone who asks for it."
          problems={at(`${base}.promptEn`)}
        >
          <LineInput
            {...described(`${base}.promptEn`, at(`${base}.promptEn`))}
            readOnly={ro}
            lang="en"
            dir="ltr"
            value={q.promptEn}
            onChange={(e) => dispatch({ type: 'q/text', index, field: 'promptEn', value: e.target.value })}
          />
        </Field>

        <fieldset className="st-options" id={fieldId(`${base}.options`)} tabIndex={-1}>
          <legend>Options: choose the right one</legend>
          {q.options.map((option, o) => {
            const path = `${base}.options[${o}]`;
            return (
              <div key={o} className="st-option">
                <div className="row">
                  <input
                    type="radio"
                    id={o === 0 ? fieldId(`${base}.correctIndex`) : undefined}
                    name={`correct-${q.key}`}
                    disabled={ro}
                    checked={q.correctIndex === o}
                    onChange={() => dispatch({ type: 'q/correct', index, option: o })}
                    aria-label={`Option ${o + 1} is the right answer`}
                  />
                  <LineInput
                    {...described(path, at(path))}
                    aria-label={`Option ${o + 1}`}
                    readOnly={ro}
                    lang={script.lang}
                    dir={script.dir}
                    value={option}
                    onChange={(e) => dispatch({ type: 'q/option', index, option: o, value: e.target.value })}
                  />
                  <button
                    type="button"
                    className="ghost"
                    disabled={ro || q.options.length <= MIN_OPTIONS}
                    aria-label={`Remove option ${o + 1}`}
                    onClick={() => dispatch({ type: 'q/option-remove', index, option: o })}
                  >
                    ✕
                  </button>
                </div>
                <ProblemList id={`${fieldId(path)}-problems`} problems={at(path)} />
              </div>
            );
          })}
          {q.options.length < MAX_OPTIONS && !ro && (
            <button type="button" className="ghost" onClick={() => dispatch({ type: 'q/option-add', index })}>
              Add an option
            </button>
          )}
          <ProblemList id={`${fieldId(`${base}.options`)}-problems`} problems={at(`${base}.options`)} />
          <ProblemList id={`${fieldId(`${base}.correctIndex`)}-problems`} problems={at(`${base}.correctIndex`)} />
        </fieldset>

        <div className="st-grid2">
          <Field
            path={`${base}.explanation`}
            label="Explanation"
            optional
            hint="One line, shown with the answer."
            counter={{ n: q.explanation.trim().length, max: QUESTION_EXPLANATION_MAX, soft: 120 }}
            problems={at(`${base}.explanation`)}
          >
            <textarea
              {...described(`${base}.explanation`, at(`${base}.explanation`))}
              readOnly={ro}
              rows={2}
              lang={script.lang}
              dir={script.dir}
              value={q.explanation}
              onChange={(e) => dispatch({ type: 'q/text', index, field: 'explanation', value: e.target.value })}
            />
          </Field>
          <Field
            path={`${base}.explanationEn`}
            label="Explanation in English"
            optional
            counter={{ n: q.explanationEn.trim().length, max: QUESTION_EXPLANATION_MAX, soft: 120 }}
            problems={at(`${base}.explanationEn`)}
          >
            <textarea
              {...described(`${base}.explanationEn`, at(`${base}.explanationEn`))}
              readOnly={ro}
              rows={2}
              lang="en"
              dir="ltr"
              value={q.explanationEn}
              onChange={(e) => dispatch({ type: 'q/text', index, field: 'explanationEn', value: e.target.value })}
            />
          </Field>
        </div>

        <div className="st-evidence-pick">
          <div className="st-grid2">
            <Field
              path={`${base}.evidenceParagraph`}
              label="Where the answer is"
              hint={
                q.kind === 'gist'
                  ? 'A gist question is about the whole story and needs none.'
                  : 'Quoted with the answer, and in the review at the end.'
              }
              problems={at(`${base}.evidenceParagraph`)}
            >
              <select
                {...described(`${base}.evidenceParagraph`, at(`${base}.evidenceParagraph`))}
                disabled={ro}
                value={ep ?? ''}
                onChange={(e) =>
                  dispatch({ type: 'q/evidence', index, paragraph: e.target.value === '' ? null : Number(e.target.value) })
                }
              >
                <option value="">Not set</option>
                {paragraphs.map((p, i) => (
                  <option key={i} value={i}>
                    Paragraph {i + 1}: {opening(p.text, 50)}
                  </option>
                ))}
                {ep !== null && !para && <option value={ep}>Paragraph {ep + 1}: not in the text any more</option>}
              </select>
            </Field>
            <Field path={`${base}.evidenceSentence`} label="Sentence" optional problems={at(`${base}.evidenceSentence`)}>
              <select
                {...described(`${base}.evidenceSentence`, at(`${base}.evidenceSentence`))}
                value={es ?? ''}
                disabled={ro || !para}
                onChange={(e) =>
                  dispatch({ type: 'q/evidence-sentence', index, sentence: e.target.value === '' ? null : Number(e.target.value) })
                }
              >
                <option value="">The whole paragraph</option>
                {sentences.map((s, i) => (
                  <option key={i} value={i}>
                    Sentence {i + 1}: {opening(s.text, 50)}
                  </option>
                ))}
                {es !== null && para && es >= sentences.length && (
                  <option value={es}>Sentence {es + 1}: not in this paragraph any more</option>
                )}
              </select>
            </Field>
          </div>
          {para && (
            <blockquote className="st-evidence" lang={script.lang} dir={script.dir}>
              {sentences.map((s, i) => (
                <span key={i}>
                  {i > 0 && ' '}
                  {i === es ? <mark>{s.text}</mark> : s.text}
                </span>
              ))}
            </blockquote>
          )}
        </div>
      </div>
    </details>
  );
}
