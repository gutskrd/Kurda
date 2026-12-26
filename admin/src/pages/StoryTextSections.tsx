/** The story editor's Text and Glossary sections: the text with how the reader cuts it, and the words it explains. */
import { useContext } from 'react';
import { GLOSSARY_MAX, STORY_LENGTHS, localeDir, storyTextDirection, type AppLocale, type StoryDialect } from '@kurda/shared';
import {
  DIALECT_NAME,
  LENGTH_NAME,
  bandLabel,
  blankGloss,
  fieldId,
  glossLocalesLeft,
  sameTerm,
  type AdminStory,
  type EditorAction,
  type GlossRow,
  type ParagraphFacts,
  type StoryForm,
  type TextFacts,
} from '../stories';
import { localeName } from '../format';
import { Badge, LineInput } from '../ui';
import { Field, ProblemList, ReadOnly, described, type FieldProblems, type ProblemsAt } from './StoryEditorFields';

/** The text, its length and sections, and each paragraph's sentences as the reader and the audio studio cut them. */
export function TextSection({
  form,
  dispatch,
  at,
  facts,
  previewOpen,
  setPreviewOpen,
}: {
  form: StoryForm;
  dispatch: (a: EditorAction) => void;
  at: ProblemsAt;
  facts: TextFacts;
  previewOpen: boolean;
  setPreviewOpen: (open: boolean) => void;
}): React.JSX.Element {
  const ro = useContext(ReadOnly);
  const script = storyTextDirection(form.dialect);
  return (
    <section className="card st-section" aria-labelledby="st-text">
      <h2 className="st-h2" id="st-text">
        Text
      </h2>
      <Field
        path="body"
        label="The story"
        problems={at('body')}
        hint="Paragraphs are separated by an empty line. A paragraph of its own starting with “## ” heads a section (a saga needs at least two). Write numbers and abbreviations out: the reader and the audio studio cut sentences at every full stop."
      >
        <textarea
          {...described('body', at('body'))}
          readOnly={ro}
          className="st-body"
          rows={14}
          lang={script.lang}
          dir={script.dir}
          value={form.body}
          onChange={(e) => dispatch({ type: 'text', field: 'body', value: e.target.value })}
        />
      </Field>
      <div className="st-facts" aria-live="polite">
        <strong>{facts.words} words</strong>
        {' · '}
        {facts.length ? <span>{LENGTH_NAME[facts.length]}</span> : <span className="st-nolength">no length yet</span>}
        {' · '}about {facts.minutes} min to read
        {facts.sections.length > 0 && (
          <>
            {' · '}
            {facts.sections.length} section{facts.sections.length === 1 ? '' : 's'}
          </>
        )}
      </div>
      {facts.sections.length > 0 && (
        <ol className="st-sections" aria-label="Sections" lang={script.lang} dir={script.dir}>
          {facts.sections.map((sec) => (
            <li key={sec.paragraph}>
              {sec.title} <span className="subtle">(paragraph {sec.paragraph + 1})</span>
            </li>
          ))}
        </ol>
      )}
      <div className="row st-bands" aria-label={`${DIALECT_NAME[form.dialect]} lengths`}>
        {STORY_LENGTHS.map((l) => (
          <span key={l} className={`badge${facts.length === l ? ' ok' : ''}`}>
            {bandLabel(form.dialect, l)}
          </span>
        ))}
      </div>
      {facts.paragraphs.length > 0 && (
        <details
          className="st-preview"
          open={previewOpen}
          onToggle={(e) => setPreviewOpen((e.currentTarget as HTMLDetailsElement).open)}
        >
          <summary>
            Paragraphs and sentences ({facts.paragraphs.length} paragraph{facts.paragraphs.length === 1 ? '' : 's'})
          </summary>
          <p className="subtle st-hint">
            How the reader and the audio studio cut the text: each sentence is played, and recorded, on its own.
          </p>
          {facts.paragraphs.map((p, i) => (
            <ParagraphPreview key={i} index={i} paragraph={p} dialect={form.dialect} problems={at(`body.paragraphs[${i}]`)} />
          ))}
        </details>
      )}
    </section>
  );
}

/** The glossary: each word, where the reader marks it, and its meanings. */
export function GlossarySection({
  form,
  dispatch,
  at,
  places,
  story,
  focusSoon,
}: {
  form: StoryForm;
  dispatch: (a: EditorAction) => void;
  at: ProblemsAt;
  /** By row, the paragraphs the reader marks it in. */
  places: number[][];
  story: AdminStory | null;
  focusSoon: (target: string) => void;
}): React.JSX.Element {
  const ro = useContext(ReadOnly);
  return (
    <section className="card st-section" aria-labelledby="st-gloss" id={fieldId('glossary')} tabIndex={-1}>
      <div className="row st-section-head">
        <h2 className="st-h2" id="st-gloss">
          Glossary <span className="subtle">({form.glossary.length} of {GLOSSARY_MAX})</span>
        </h2>
        <div className="spacer" />
        <button
          type="button"
          disabled={ro || form.glossary.length >= GLOSSARY_MAX}
          onClick={() => {
            const row = blankGloss();
            dispatch({ type: 'gloss/add', row });
            focusSoon(fieldId(`glossary[${form.glossary.length}].term`));
          }}
        >
          Add a word
        </button>
      </div>
      <p className="subtle st-hint">
        Words a learner at this level may not know. The reader marks the first place each one appears in a paragraph, as a
        whole word; a word the text does not have is never shown, so it has to be written as the text writes it.
      </p>
      <ProblemList id={`${fieldId('glossary')}-problems`} problems={at('glossary')} />
      {form.glossary.map((row, g) => (
        <GlossaryRow
          key={row.key}
          index={g}
          row={row}
          found={places[g] ?? []}
          dialect={form.dialect}
          matched={story ? story.glossaryMatches.some((m) => sameTerm(m.term, row.term)) : null}
          at={at}
          dispatch={dispatch}
        />
      ))}
    </section>
  );
}

function ParagraphPreview({
  index,
  paragraph,
  dialect,
  problems,
}: {
  index: number;
  paragraph: ParagraphFacts;
  dialect: StoryDialect;
  problems: FieldProblems;
}): React.JSX.Element {
  const script = storyTextDirection(dialect);
  const path = `body.paragraphs[${index}]`;
  const n = paragraph.sentences.length;
  return (
    <div className={`st-para${paragraph.heading !== null ? ' is-heading' : ''}`} id={fieldId(path)} tabIndex={-1}>
      <div className="st-para-head subtle">
        {paragraph.heading !== null
          ? `Paragraph ${index + 1} · section heading, not read aloud`
          : `Paragraph ${index + 1} · ${n} sentence${n === 1 ? '' : 's'} · ${paragraph.words} words`}
      </div>
      <ol className="st-sentences" dir={script.dir}>
        {paragraph.sentences.map((s, i) => (
          <li key={i}>
            <span lang={script.lang} dir={script.dir}>
              {s.text}
            </span>
            {s.tooLong ? (
              <span className="badge danger">{s.chars} characters: too long to record</span>
            ) : s.long ? (
              <span className="badge mid">{s.chars} characters: may not fit 15 seconds</span>
            ) : null}
            {!s.recordable && <span className="badge">not read aloud</span>}
          </li>
        ))}
      </ol>
      <ProblemList id={`${fieldId(path)}-problems`} problems={problems} />
    </div>
  );
}

function GlossaryRow({
  index,
  row,
  found,
  dialect,
  matched,
  at,
  dispatch,
}: {
  index: number;
  row: GlossRow;
  found: number[];
  dialect: StoryDialect;
  /** Whether the saved story's term is a dictionary headword; null for a story not saved yet. */
  matched: boolean | null;
  at: (path: string, exact?: boolean) => FieldProblems;
  dispatch: (a: EditorAction) => void;
}): React.JSX.Element {
  const ro = useContext(ReadOnly);
  const script = storyTextDirection(dialect);
  const base = `glossary[${index}]`;
  const left = glossLocalesLeft(row);
  const termProblems = at(`${base}.term`);
  return (
    <div className="st-gloss" id={fieldId(base)} tabIndex={-1}>
      <div className="st-gloss-line">
        <div className="st-field">
          <div className="st-label-row">
            <label htmlFor={fieldId(`${base}.term`)}>Word {index + 1}</label>
            {matched !== null && row.term.trim() !== '' && (
              <Badge tone={matched ? 'ok' : 'neutral'} title="Matched against the dictionary’s headwords when the story is saved">
                {matched ? 'In the dictionary' : 'Not in the dictionary — cannot be saved by learners'}
              </Badge>
            )}
          </div>
          <LineInput
            {...described(`${base}.term`, termProblems)}
            readOnly={ro}
            lang={script.lang}
            dir={script.dir}
            value={row.term}
            onChange={(e) => dispatch({ type: 'gloss/set', index, field: 'term', value: e.target.value })}
          />
          {row.term.trim() && found.length > 0 && (
            <div className="subtle st-hint">Marked in paragraph {found.map((p) => p + 1).join(', ')}</div>
          )}
          <ProblemList id={`${fieldId(`${base}.term`)}-problems`} problems={termProblems} />
        </div>
        <div className="st-field">
          <label htmlFor={fieldId(`${base}.meanings.en`)}>Meaning in English</label>
          <LineInput
            {...described(`${base}.meanings.en`, at(`${base}.meanings.en`))}
            readOnly={ro}
            lang="en"
            dir="ltr"
            value={row.en}
            onChange={(e) => dispatch({ type: 'gloss/set', index, field: 'en', value: e.target.value })}
          />
          <ProblemList id={`${fieldId(`${base}.meanings.en`)}-problems`} problems={at(`${base}.meanings.en`)} />
        </div>
        <button
          type="button"
          className="danger st-remove"
          disabled={ro}
          aria-label={`Remove word ${index + 1}`}
          onClick={() => dispatch({ type: 'gloss/remove', index })}
        >
          Remove
        </button>
      </div>
      {row.extra.map(({ locale, text }) => {
        const path = `${base}.meanings.${locale}`;
        return (
          <div key={locale} className="st-gloss-extra">
            <div className="st-field">
              <label htmlFor={fieldId(path)}>Meaning in {localeName(locale)}</label>
              <LineInput
                {...described(path, at(path))}
                readOnly={ro}
                lang={locale}
                dir={localeDir(locale as AppLocale)}
                value={text}
                onChange={(e) => dispatch({ type: 'gloss/extra-set', index, locale, value: e.target.value })}
              />
              <ProblemList id={`${fieldId(path)}-problems`} problems={at(path)} />
            </div>
            <button
              type="button"
              className="ghost"
              disabled={ro}
              aria-label={`Remove the ${localeName(locale)} meaning`}
              onClick={() => dispatch({ type: 'gloss/extra-remove', index, locale })}
            >
              Remove
            </button>
          </div>
        );
      })}
      {left.length > 0 && !ro && (
        <select
          className="st-add-locale"
          aria-label={`Add a meaning of word ${index + 1} in another language`}
          value=""
          onChange={(e) => {
            if (e.target.value) dispatch({ type: 'gloss/extra-add', index, locale: e.target.value });
          }}
        >
          <option value="">Add a meaning in another language (optional)…</option>
          {left.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
