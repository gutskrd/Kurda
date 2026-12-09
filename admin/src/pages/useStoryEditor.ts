/**
 * The story editor's state machine: the story as loaded and as edited, the live checks, and every request (save,
 * the steps to published, one language's save or review, a review, a feature), each carrying the loaded version so a
 * story changed by someone else since is reloaded, never overwritten.
 */
import { useEffect, useMemo, useReducer, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { StoryCategory, StoryTranslationReviewStatus, StoryValidation } from '@kurda/shared';
import {
  blankForm,
  changedBesidesTranslations,
  changedLocales,
  dedupeProblems,
  draftFromForm,
  editorReducer,
  fieldIdsFor,
  formFromStory,
  glossPlaces,
  isDirty,
  isEditable,
  kurdishChanged,
  liveChecks,
  localeTranslationPayload,
  problemsAt,
  questionsOpenAtFirst,
  textFacts,
  translatedLocales,
  withLocaleFrom,
  type AdminStory,
  type EditorAction,
  type LiveChecks,
  type StoryAction,
  type StoryForm,
  type StoryStatus,
  type TextFacts,
} from '../stories';
import { setLeaveGuard } from '../nav';
import {
  featureStory,
  getStory,
  listCategories,
  reviewStory,
  reviewStoryTranslation,
  runStoryAction,
  saveStoryTranslation,
  storyFailure,
  type StoryFailure,
} from '../storiesApi';
import { localeName } from '../format';
import { reducedMotion, useDialogs, useLoad, type Loaded } from '../ui';
import type { FieldProblems, ProblemsAt } from './StoryEditorFields';
import { DONE, LEAVE, NOT_DONE, RELOAD, actionQuestion, localeReviewPrompt, reviewPrompt } from './storyEditorDialogs';

/** What the editor was doing while a request was out: an action, a reload, a review, a feature change, or one language's save or review. */
export type Busy = StoryAction | 'reload' | 'review' | 'feature' | 'translation' | null;

export interface StoryEditorProps {
  /** Null for a new story. */
  id: string | null;
  /** The story as just saved, when the page was opened by creating it. */
  initial: AdminStory | null;
  onCreated: (story: AdminStory) => void;
  onDeleted: (title: string) => void;
}

/** What the editor's page reads and does. */
export interface StoryEditing {
  phase: 'loading' | 'ready' | 'failed';
  loadProblem: string | null;
  /** The story as stored, null for a new one. */
  story: AdminStory | null;
  setStory: Dispatch<SetStateAction<AdminStory | null>>;
  form: StoryForm;
  dispatch: (action: EditorAction) => void;
  categories: Loaded<StoryCategory[]>;
  status: StoryStatus | null;
  /** The fields are locked: not editable in this status, or a request is out. */
  ro: boolean;
  dirty: boolean;
  busy: Busy;
  /** The language a save or review of its own is out for. */
  busyLocale: string | null;
  notice: { tone: 'ok' | 'error'; text: string } | null;
  conflict: { kind: 'stale' | 'state'; message: string } | null;
  /** What the server refused, until the next edit. */
  server: StoryValidation | null;
  checks: LiveChecks;
  facts: TextFacts;
  /** By glossary row, the paragraphs the reader marks it in. */
  places: number[][];
  at: ProblemsAt;
  /** The question cards open, by key. */
  open: Set<string>;
  setOpen: Dispatch<SetStateAction<Set<string>>>;
  previewOpen: boolean;
  setPreviewOpen: Dispatch<SetStateAction<boolean>>;
  canSave: boolean;
  canSubmit: boolean;
  canPublish: boolean;
  /** A reviewer has approved the story as saved. */
  approved: boolean;
  /** The unsaved edits change what was approved. */
  reapprove: boolean;
  /** The languages with unsaved translations. */
  changed: string[];
  /** Something besides translations is unsaved. */
  besides: boolean;
  /** The languages the saved story has some translation in. */
  savedLocales: string[];
  /** The text differs from the saved one, so the recordings are of the saved text. */
  textChanged: boolean;
  /** Take the editor to the field a problem is about. */
  go: (path: string) => void;
  /** Focus an element once it is on the page. */
  focusSoon: (target: string) => void;
  act: (action: StoryAction) => Promise<void>;
  reload: () => Promise<void>;
  saveLocale: (locale: string) => Promise<void>;
  reviewLocale: (locale: string, status: StoryTranslationReviewStatus) => Promise<void>;
  review: (approve: boolean) => Promise<void>;
  feature: (on: boolean) => Promise<void>;
}

export function useStoryEditor({ id, initial, onCreated, onDeleted }: StoryEditorProps): StoryEditing {
  const dialogs = useDialogs();
  const [start] = useState(() => (initial ? formFromStory(initial) : blankForm()));
  const [story, setStory] = useState<AdminStory | null>(initial);
  const [loaded, setLoaded] = useState<StoryForm>(start);
  const [form, dispatchForm] = useReducer(editorReducer, start);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'failed'>(id && !initial ? 'loading' : 'ready');
  const [loadProblem, setLoadProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  /** The language a save or review of its own is out for. */
  const [busyLocale, setBusyLocale] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(
    initial ? { tone: 'ok', text: 'Saved.' } : null,
  );
  const [conflict, setConflict] = useState<{ kind: 'stale' | 'state'; message: string } | null>(null);
  const [server, setServer] = useState<StoryValidation | null>(null);
  const [open, setOpen] = useState<Set<string>>(() => questionsOpenAtFirst(start));
  const [previewOpen, setPreviewOpen] = useState(true);
  const categories = useLoad(listCategories, []);

  const dispatch = (action: EditorAction): void => {
    dispatchForm(action);
    // What the server said was about the story as it was sent, not as it is now.
    setServer(null);
  };

  /** Show a story as stored: the form, what counts as unsaved, and the version to send back. */
  const show = (next: AdminStory, previous?: StoryForm): StoryForm => {
    const f = formFromStory(next, { previous });
    setStory(next);
    setLoaded(f);
    dispatchForm({ type: 'load', form: f });
    return f;
  };

  useEffect(() => {
    if (!id || initial) return;
    let live = true;
    getStory(id)
      .then((s) => {
        if (!live) return;
        setOpen(questionsOpenAtFirst(show(s)));
        setPhase('ready');
      })
      .catch((err: unknown) => {
        if (!live) return;
        const failure = storyFailure(err);
        setLoadProblem(
          // An address that is not a story's id at all is refused as a bad request.
          failure.kind === 'not_found' || failure.kind === 'invalid'
            ? 'There is no such story. It may have been deleted.'
            : failure.kind === 'forbidden'
              ? 'Writing stories needs the content_editor, admin or superadmin role.'
              : `Could not load the story: ${failure.message}`,
        );
        setPhase('failed');
      });
    return () => {
      live = false;
    };
  }, [id, initial]);

  const status = story?.status ?? null;
  const editable = isEditable(status);
  const ro = !editable || busy !== null;
  const dirty = isDirty(form, loaded);
  const checks = useMemo(
    () => liveChecks(form, { publishedBefore: Boolean(story?.publishedAt), savedSlug: story?.slug }),
    [form, story],
  );
  const facts = useMemo(() => textFacts(form.dialect, form.body), [form.dialect, form.body]);
  const places = useMemo(() => glossPlaces(form), [form]);

  const errors = useMemo(() => dedupeProblems([...checks.blocking, ...(server?.errors ?? [])]), [checks, server]);
  const warnings = useMemo(() => dedupeProblems([...checks.warnings, ...(server?.warnings ?? [])]), [checks, server]);
  const at = (path: string, exact = true): FieldProblems => ({
    error: problemsAt(errors, path, exact),
    publish: problemsAt(checks.beforePublish, path, exact),
    warning: problemsAt(warnings, path, exact),
  });

  // Leaving with unsaved work asks first: a closed or reloaded tab, and any change of address in the console's own
  // dialog (nav.ts waits for its answer).
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent): void => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    setLeaveGuard(() => dialogs.confirm(LEAVE));
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      setLeaveGuard(null);
    };
  }, [dirty, dialogs]);

  /** The editor moves on by its own doing: it has asked already, or nothing is lost, so the guard must not ask. */
  const leaving = (): void => setLeaveGuard(null);

  // A request can come back after the editor was left (Back while saving): by
  // then the page, and the leave guard, may be another story's.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const canSave = editable && !busy && !conflict && checks.blocking.length === 0 && (dirty || story === null);
  const canSubmit = editable && !busy && !conflict && checks.blocking.length === 0 && checks.beforePublish.length === 0;
  // The languages with unsaved translations, and whether anything else is unsaved: a language is saved on its own
  // only against the story as it is stored, and a save of translations alone keeps the approval.
  const changed = useMemo(() => changedLocales(form, loaded), [form, loaded]);
  const besides = useMemo(() => changedBesidesTranslations(form, loaded), [form, loaded]);
  const savedLocales = useMemo(() => translatedLocales(draftFromForm(loaded)), [loaded]);
  const translationsOnly = story !== null && dirty && !besides && changed.length > 0;
  // Publishing waits for a reviewer, and an approval is of the words as they are: edits to the Kurdish need it again.
  const approved = story?.reviewStatus === 'approved';
  const reapprove = approved && kurdishChanged(form, loaded);
  const canPublish = canSubmit && approved && !reapprove;
  const textChanged = story !== null && draftFromForm(form).body !== draftFromForm(loaded).body;

  // Ctrl/⌘+S saves, as in any editor.
  const saveRef = useRef<() => void>(() => undefined);
  saveRef.current = () => {
    if (canSave) void act('save');
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** Take the editor to the field a problem is about, opening what hides it. */
  const go = (path: string): void => {
    const q = /^questions\[(\d+)\]/.exec(path);
    const question = q ? form.questions[Number(q[1])] : undefined;
    if (question) setOpen((o) => new Set(o).add(question.key));
    if (path.startsWith('body.paragraphs')) setPreviewOpen(true);
    requestAnimationFrame(() => {
      for (const target of fieldIdsFor(path)) {
        const el = document.getElementById(target);
        if (!el) continue;
        // A translation folded away, say: what hides the field is opened first.
        for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
        el.scrollIntoView?.({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
        el.focus({ preventScroll: true });
        break;
      }
    });
  };

  const focusSoon = (target: string): void => {
    requestAnimationFrame(() => document.getElementById(target)?.focus());
  };

  async function reload(): Promise<void> {
    if (!story) return;
    if (dirty && !(await dialogs.confirm(RELOAD))) return;
    setBusy('reload');
    try {
      const fresh = await getStory(story.id);
      // Someone else's version may have other questions: open what a first load would.
      setOpen(questionsOpenAtFirst(show(fresh)));
      setConflict(null);
      setServer(null);
      setNotice({ tone: 'ok', text: 'Reloaded: this is the story as it is saved now.' });
    } catch (err) {
      setNotice({ tone: 'error', text: `Could not reload: ${storyFailure(err).message}` });
    } finally {
      setBusy(null);
    }
  }

  /** The story after a change that is not a save (a review, a feature): the form and its unsaved edits stay. */
  const refresh = (next: AdminStory): void => setStory(next);

  /** A refusal of a review or a feature change: a stale copy is a conflict, anything else a notice. */
  const refused = (what: string, err: unknown): void => {
    const failure = storyFailure(err);
    if (failure.kind === 'stale' || failure.kind === 'state') setConflict({ kind: failure.kind, message: failure.message });
    else {
      if (failure.kind === 'invalid' && failure.validation) setServer(failure.validation);
      setNotice({ tone: 'error', text: `${what}: ${failure.message}.${failure.kind === 'invalid' && failure.validation ? ' The problems are listed under Checks.' : ''}` });
    }
  };

  /** One language as the server saved it, taken into the form and the saved copy; other unsaved edits stay. */
  const savedLocale = (next: AdminStory, locales: readonly string[]): void => {
    const from = formFromStory(next, { previous: form });
    setStory(next);
    setLoaded((l) => locales.reduce((f, locale) => withLocaleFrom(f, from, locale), l));
    for (const locale of locales) dispatchForm({ type: 'tr/merge', locale, from });
  };

  /**
   * Save each language in `locales` in turn from version `start`, keeping the Kurdish approval and a published story
   * online. Stops at the first refusal, keeping what was saved before it.
   */
  async function saveLocales(start: AdminStory, locales: readonly string[]): Promise<{ story: AdminStory; failure: StoryFailure | null }> {
    let current = start;
    const done: string[] = [];
    for (const locale of locales) {
      try {
        current = await saveStoryTranslation(current, locale, localeTranslationPayload(form, locale));
        done.push(locale);
      } catch (err) {
        if (done.length > 0 && mounted.current) savedLocale(current, done);
        return { story: current, failure: storyFailure(err) };
      }
    }
    return { story: current, failure: null };
  }

  /** "Save this language": one language's translation, on a published story too. */
  async function saveLocale(locale: string): Promise<void> {
    if (!story) return;
    setBusy('translation');
    setBusyLocale(locale);
    setNotice(null);
    setServer(null);
    const { story: next, failure } = await saveLocales(story, [locale]);
    if (!mounted.current) return;
    setBusy(null);
    setBusyLocale(null);
    if (failure) {
      if (failure.kind === 'stale' || failure.kind === 'state') setConflict({ kind: failure.kind, message: failure.message });
      else {
        if (failure.kind === 'invalid' && failure.validation) setServer(failure.validation);
        setNotice({ tone: 'error', text: `The ${localeName(locale)} translation was not saved: ${failure.message}.` });
      }
      return;
    }
    savedLocale(next, [locale]);
    setNotice({
      tone: 'ok',
      text: `Saved the ${localeName(locale)} translation${next.status === 'published' ? ': learners reading in it have it now' : ''}. It is marked as needing review until a native speaker has read it.`,
    });
  }

  /** "Mark reviewed" / "Needs review": a native speaker's verdict on one language, with a note for the record. */
  async function reviewLocale(locale: string, status: StoryTranslationReviewStatus): Promise<void> {
    if (!story) return;
    const name = localeName(locale);
    const note = await dialogs.prompt(localeReviewPrompt(name, status));
    if (note === null || !mounted.current) return;
    setBusy('translation');
    setBusyLocale(locale);
    setNotice(null);
    try {
      refresh(await reviewStoryTranslation(story, locale, status, note.trim() || null));
      setNotice({ tone: 'ok', text: status === 'reviewed' ? `The ${name} translation is marked reviewed.` : `The ${name} translation is marked as needing review.` });
    } catch (err) {
      refused(`The ${name} review was not recorded`, err);
    } finally {
      if (mounted.current) {
        setBusy(null);
        setBusyLocale(null);
      }
    }
  }

  /** Approve the story, or withdraw its approval, with a note for the record if the reviewer wants one. */
  async function review(approve: boolean): Promise<void> {
    if (!story) return;
    const title = story.title || 'this story';
    const note = await dialogs.prompt(reviewPrompt(approve, title));
    if (note === null || !mounted.current) return;
    setBusy('review');
    setNotice(null);
    try {
      refresh(await reviewStory(story, approve, note.trim() || null));
      setNotice({ tone: 'ok', text: approve ? 'Approved: it can be published.' : 'Approval withdrawn.' });
    } catch (err) {
      refused(approve ? 'Not approved' : 'Approval not withdrawn', err);
    } finally {
      if (mounted.current) setBusy(null);
    }
  }

  /** Put the story in the library's Featured row, or take it out: a library decision, saved at once. */
  async function feature(on: boolean): Promise<void> {
    if (!story) return;
    setBusy('feature');
    setNotice(null);
    try {
      refresh(await featureStory(story, on));
      setNotice({ tone: 'ok', text: on ? 'Featured: it is in the library’s Featured row.' : 'No longer featured.' });
    } catch (err) {
      refused(on ? 'Not featured' : 'Still featured', err);
    } finally {
      if (mounted.current) setBusy(null);
    }
  }

  /** What an action asks first, in the admin's dialog; true goes ahead. */
  async function confirmed(action: StoryAction, title: string): Promise<boolean> {
    const question = actionQuestion(action, { title, dirty, status, story, slug: form.slug.trim() });
    return question ? dialogs.confirm(question) : true;
  }

  async function act(action: StoryAction): Promise<void> {
    const title = form.title.trim() || story?.title || 'this story';
    if (!(await confirmed(action, title))) return;
    if (!mounted.current) return;
    setBusy(action);
    setNotice(null);
    setServer(null);
    let base = { story, form, dirty };
    // Translations alone changed: each language is saved on its own, which keeps the approval (and the action goes on from there).
    if (story && translationsOnly && (action === 'save' || action === 'submit' || action === 'publish')) {
      const saved = await saveLocales(story, changed);
      if (!mounted.current) return;
      if (saved.failure) {
        setBusy(null);
        report(action, saved.failure, saved.story !== story);
        return;
      }
      const f = show(saved.story, form);
      if (action === 'save') {
        setBusy(null);
        setNotice({ tone: 'ok', text: 'Saved. Only translations changed, so each language was saved on its own and the approval stays.' });
        return;
      }
      base = { story: saved.story, form: f, dirty: false };
    }
    const outcome = await runStoryAction(action, base);
    if (!mounted.current) return;
    setBusy(null);
    if (outcome.ok) {
      if (!outcome.story) {
        leaving();
        onDeleted(title);
        return;
      }
      if (!story) {
        // What was typed is saved: going to the new story's own address loses nothing.
        leaving();
        onCreated(outcome.story);
        return;
      }
      show(outcome.story, form);
      setNotice({ tone: 'ok', text: DONE[action as Exclude<StoryAction, 'delete'>] });
      return;
    }
    // "save and publish" may have saved before it was refused.
    if (outcome.story) {
      if (!story) {
        leaving();
        onCreated(outcome.story);
        return;
      }
      show(outcome.story, form);
    }
    report(action, outcome.failure, Boolean(outcome.story));
  }

  function report(action: StoryAction, failure: StoryFailure, savedFirst: boolean): void {
    const prefix = savedFirst ? `Saved, but ${NOT_DONE[action].toLowerCase()}` : NOT_DONE[action];
    switch (failure.kind) {
      case 'stale':
      case 'state':
        setConflict({ kind: failure.kind, message: failure.message });
        return;
      case 'invalid':
        if (failure.validation) setServer(failure.validation);
        setNotice({
          tone: 'error',
          text: `${prefix}: ${failure.message}.${failure.validation ? ' The problems are listed under Checks.' : ''}`,
        });
        return;
      case 'slug_taken':
        setServer({ errors: [{ code: 'SLUG_TAKEN', path: 'slug', message: failure.message }], warnings: [] });
        setNotice({ tone: 'error', text: `${prefix}: ${failure.message}.` });
        return;
      case 'not_reviewed':
        setNotice({ tone: 'error', text: `${prefix}: ${failure.message}. Approve it under Review first.` });
        return;
      case 'not_found':
        setNotice({ tone: 'error', text: `${prefix}: this story no longer exists. It may have been deleted.` });
        return;
      default:
        setNotice({ tone: 'error', text: `${prefix}: ${failure.message}.` });
    }
  }

  return {
    phase, loadProblem, story, setStory, form, dispatch, categories, status, ro, dirty, busy, busyLocale, notice, conflict, server, checks, facts, places, at,
    open, setOpen, previewOpen, setPreviewOpen, canSave, canSubmit, canPublish, approved, reapprove, changed, besides, savedLocales, textChanged, go, focusSoon,
    act, reload, saveLocale, reviewLocale, review, feature,
  };
}
