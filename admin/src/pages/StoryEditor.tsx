import { STORY_DIALECTS, STORY_SUMMARY_MAX, STORY_TITLE_MAX, storyTextDirection, type StoryDialect } from '@kurda/shared';
import { DIALECT_NAME, STATUS_NAME, availableActions, levelOptions, needsNativeReview } from '../stories';
import { Badge, Banner, Icon, LineInput, Loading, PageHeader, Time } from '../ui';
import { AudioSection } from './StoryAudioSection';
import { Actions, Checks } from './StoryEditorAside';
import { Field, ReadOnly, described } from './StoryEditorFields';
import { AfterReadingSection, AttributionSection, LibraryFields, TranslationsSection } from './StoryLibraryFields';
import { StoryPreview } from './StoryPreview';
import { QuestionsSection } from './StoryQuestions';
import { ReviewSection, VersionsSection } from './StoryReviewSections';
import { GlossarySection, TextSection } from './StoryTextSections';
import { STATUS_TONE, storyRecordHref } from './StoryList';
import { useStoryEditor, type StoryEditorProps } from './useStoryEditor';

const BACK = { href: '#/stories', label: 'All stories' };

/**
 * One story: its text, glossary and questions, checked while typed, and the steps from draft to published. The checks
 * are the API's own (`liveChecks`), so the buttons say ahead what the server would refuse; every change carries the
 * loaded version, so a story changed by someone else since is reloaded, never overwritten.
 */
export function StoryEditor(props: StoryEditorProps): React.JSX.Element {
  const {
    phase, loadProblem, story, setStory, form, dispatch, categories, status, ro, dirty, busy, busyLocale, notice, conflict, server, checks, facts, places, at,
    open, setOpen, previewOpen, setPreviewOpen, canSave, canSubmit, canPublish, approved, reapprove, changed, besides, savedLocales, textChanged, go, focusSoon,
    act, reload, saveLocale, reviewLocale, review, feature,
  } = useStoryEditor(props);
  const script = storyTextDirection(form.dialect);

  if (phase === 'loading') {
    return (
      <div>
        <PageHeader back={BACK} title="Story" />
        <Loading label="Loading the story…" rows={4} />
      </div>
    );
  }
  if (phase === 'failed') {
    return (
      <div>
        <PageHeader back={BACK} title="Story" />
        <Banner tone="bad" title={loadProblem} />
      </div>
    );
  }

  const title = form.title.trim();

  return (
    <div>
      <PageHeader
        back={BACK}
        title={
          <span lang={title ? script.lang : undefined} dir={title ? script.dir : undefined}>
            {title || (story ? 'Untitled story' : 'New story')}
          </span>
        }
        meta={
          <span className="badges st-badges">
            {status && <Badge tone={STATUS_TONE[status]}>{STATUS_NAME[status]}</Badge>}
            {story && status !== 'archived' && <Badge tone={approved ? 'ok' : 'warn'}>{approved ? 'Approved' : 'Unreviewed'}</Badge>}
            {story?.featured && <Badge tone="info">★ Featured</Badge>}
            {story && needsNativeReview(story) && <Badge tone="warn">Starter (needs native review)</Badge>}
            {dirty && <Badge>Unsaved changes</Badge>}
          </span>
        }
        subtitle={
          story ? (
            <>
              Saved <Time value={story.updatedAt} />
              {story.publishedAt && (
                <>
                  {' · first published '}
                  <Time value={story.publishedAt} mode="date" />
                </>
              )}
            </>
          ) : undefined
        }
        actions={
          // Its sentences are in the audio studio while it is not archived.
          story && status !== 'archived' ? (
            <a className="button-link" href={storyRecordHref(story.id)}>
              <Icon name="mic" />
              Record its sentences
            </a>
          ) : undefined
        }
      />

      {conflict && (
        <div className="card st-conflict" role="alert">
          <strong>This story changed since you opened it.</strong>
          <div className="subtle">
            {conflict.kind === 'stale'
              ? 'Someone else saved a change to it.'
              : `${conflict.message.charAt(0).toUpperCase()}${conflict.message.slice(1)}.`}{' '}
            Nothing of yours was saved over it. Reload to see it as it is now: your changes here are lost then, so copy
            anything you want to keep first.
          </div>
          <div>
            <button type="button" className="primary" onClick={() => void reload()} disabled={busy !== null}>
              Reload the story
            </button>
          </div>
        </div>
      )}
      {notice && (
        <div className={`card st-notice${notice.tone === 'error' ? ' is-error' : ''}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
          {notice.text}
        </div>
      )}
      {status === 'published' && (
        <div className="card st-banner">
          Published: learners can read it, so it cannot be edited. To change it, unpublish it first. It then leaves the app until
          it is published again; games already under way keep their own copy. Its translations can still be corrected, one language at a
          time, under Translations: the story stays online and approved.
        </div>
      )}
      {status === 'archived' && (
        <div className="card st-banner">
          Archived: it is not shown anywhere and can no longer be edited or published. It can be deleted if no game has used it.
        </div>
      )}
      {status === 'in_review' && (
        <div className="card st-banner">In review: waiting for someone to read it and publish it. It can still be edited.</div>
      )}

      <div className="st-layout">
        <ReadOnly.Provider value={ro}>
        <div className="st-main">
          <section className="card st-section" aria-labelledby="st-about">
            <h2 className="st-h2" id="st-about">
              About
            </h2>
            <div className="st-grid2">
              <Field path="dialect" label="Variety" problems={at('dialect')}>
                <select
                  {...described('dialect', at('dialect'))}
                  disabled={ro}
                  value={form.dialect}
                  onChange={(e) => dispatch({ type: 'dialect', value: e.target.value as StoryDialect })}
                >
                  {STORY_DIALECTS.map((d) => (
                    <option key={d} value={d}>
                      {DIALECT_NAME[d]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field path="level" label="Level" hint="Shown to learners as the CEFR letter, which is how they know their own level." problems={at('level')}>
                <select
                  {...described('level', at('level'))}
                  disabled={ro}
                  value={form.level}
                  onChange={(e) => dispatch({ type: 'level', value: Number(e.target.value) })}
                >
                  {levelOptions(form.level).map((o) => (
                    <option key={o.level} value={o.level}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field
              path="title"
              label="Title"
              problems={at('title')}
              counter={{ n: form.title.trim().length, max: STORY_TITLE_MAX }}
            >
              <LineInput
                {...described('title', at('title'))}
                readOnly={ro}
                lang={script.lang}
                dir={script.dir}
                value={form.title}
                onChange={(e) => dispatch({ type: 'text', field: 'title', value: e.target.value })}
              />
            </Field>
            <Field
              path="slug"
              label="Address"
              problems={at('slug')}
              hint={
                form.dialect === 'sorani'
                  ? 'Where the story lives: /app/learn/stories/' +
                    (form.slug || '…') +
                    '. A Soranî title cannot be spelled in an address, so it starts with random letters: replace them with a word or two in Latin letters.'
                  : 'Where the story lives: /app/learn/stories/' +
                    (form.slug || '…') +
                    (form.slugEdited ? '.' : '. Made from the title until you change it.')
              }
            >
              <input
                {...described('slug', at('slug'))}
                readOnly={ro}
                lang="en"
                dir="ltr"
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                value={form.slug}
                onChange={(e) => dispatch({ type: 'slug', value: e.target.value })}
              />
            </Field>
            <Field
              path="summary"
              label="Summary"
              optional
              problems={at('summary')}
              hint="One line under the title in the list of stories."
              counter={{ n: form.summary.trim().length, max: STORY_SUMMARY_MAX }}
            >
              <textarea
                {...described('summary', at('summary'))}
                readOnly={ro}
                rows={2}
                lang={script.lang}
                dir={script.dir}
                value={form.summary}
                onChange={(e) => dispatch({ type: 'text', field: 'summary', value: e.target.value })}
              />
            </Field>
            <LibraryFields
              form={form}
              dispatch={dispatch}
              at={at}
              facts={facts}
              categories={categories}
              story={story}
              featuring={busy === 'feature'}
              onFeature={(on) => void feature(on)}
            />
          </section>

          <AttributionSection form={form} dispatch={dispatch} at={at} />

          <TextSection form={form} dispatch={dispatch} at={at} facts={facts} previewOpen={previewOpen} setPreviewOpen={setPreviewOpen} />

          <TranslationsSection
            form={form}
            dispatch={dispatch}
            at={at}
            facts={facts}
            story={story}
            readOnly={busy !== null || status === 'archived'}
            locales={{
              changed,
              saved: savedLocales,
              blocked: !story
                ? 'Save the story first: then each language can be saved on its own.'
                : conflict
                  ? 'Reload the story first.'
                  : besides
                    ? 'The story has other unsaved changes: save them first, since a language is checked against the story as it is saved.'
                    : null,
              busy: busyLocale,
              blocking: checks.blocking,
              onSave: (locale) => void saveLocale(locale),
              onReview: (locale, status) => void reviewLocale(locale, status),
            }}
          />

          <GlossarySection form={form} dispatch={dispatch} at={at} places={places} story={story} focusSoon={focusSoon} />

          <QuestionsSection form={form} dispatch={dispatch} at={at} facts={facts} open={open} setOpen={setOpen} focusSoon={focusSoon} />

          <AfterReadingSection form={form} dispatch={dispatch} at={at} />
          <AudioSection story={story} textChanged={textChanged} onAudio={(audio) => setStory((s) => (s ? { ...s, audio } : s))} />
          <VersionsSection story={story} form={form} dispatch={dispatch} />
          <ReviewSection story={story} busy={busy !== null || conflict !== null} contentPending={Boolean(reapprove)} onReview={(a) => void review(a)} />
          <StoryPreview form={form} facts={facts} story={story} categories={categories.data} />
        </div>
        </ReadOnly.Provider>

        <aside className="st-aside">
          <Actions
            status={status}
            dirty={dirty}
            busy={busy}
            conflict={conflict !== null}
            checks={checks}
            canSave={canSave}
            canSubmit={canSubmit}
            canPublish={canPublish}
            approved={Boolean(approved)}
            reapprove={Boolean(reapprove)}
            onAct={(a) => void act(a)}
          />
          <Checks checks={checks} server={server} onGo={go} />
        </aside>
      </div>

      {/* On a phone the buttons are at the top, above a long form: once something changes, saving stays at the
          foot of the screen too, as in the lesson editor (CSS shows it only where the buttons are not beside the form). */}
      {dirty && availableActions(status).includes('save') && (
        <div className="editor-bar st-savebar">
          <span className="editor-bar-state">
            {checks.blocking.length > 0 ? `Fix ${checks.blocking.length === 1 ? 'the problem' : `${checks.blocking.length} problems`} marked “Must fix” to save.` : 'Unsaved changes'}
          </span>
          <button type="button" className="primary" disabled={!canSave} onClick={() => void act('save')}>
            {busy === 'save' ? 'Saving…' : status === 'in_review' ? 'Save' : 'Save draft'}
          </button>
        </div>
      )}
    </div>
  );
}
