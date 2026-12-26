import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  numberText,
  PAPER_W,
  paperLay,
  POST_BODY_MAX_PLUS,
  SLIDESHOW_MAX_PICTURES_PLUS,
  DEFAULT_PAPER,
  DEFAULT_REPLY_RULE,
  emptyPollDraft,
  inOneRun,
  isEmptyDraft,
  pageDecor,
  postBodyLength,
  postBodyMax,
  postTextLength,
  slideshowMaxPictures,
  splitPages,
  toCreatePostRequest,
  withPageWords,
  type PaperSticker,
  type PollDraft,
  type PostQuoteView,
  type ReplyRule,
  type StickerKind,
  type WrittenPostType,
} from '@kurda/shared';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Avatar } from '../components/Avatar';
import { useNudge } from '../components/Button';
import { PictureEditor } from '../images/PostPicture';
import { useLocale, useT } from '../i18n/I18nProvider';
import { CloseConfirm } from './CloseConfirm';
import { ComposerDialog } from './ComposerDialog';
import { ComposerFoot, ComposerTools } from './ComposerFoot';
import { ComposerHead } from './ComposerHead';
import { OldDrafts, useOldDrafts } from './OldDrafts';
import { PictureDetails, PictureRefusals, PictureTiles } from './PictureTiles';
import { SourceField, TitleField } from './PostFields';
import { clearDraft, loadDraft, saveDraft } from './draftStore';
import { initialPictures, initialType, stickerIds } from './initial';
import { draftOf, editChanged, editRequest, postCheck, quoteViewOf, type Written } from './postCheck';
import { PollEditor, PollLocked } from './PollEditor';
import { usePictureUploads } from './usePictureUploads';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { ParentalNote, useParentalOff } from '../parental/ParentalNote';
import { textDir } from './textDir';
import { isPlusMember, plusOfferAllowed } from '../gifts/nudges';
import { PostOnPaper, decorated, drawnOn, paperWordsStyle } from '../feed/PostPaper';
import { useScheme } from '../letters/PaperSheet';
import { PAGE_FOOT } from '../letters/paper';
import { StickerBoard, StickerTray, newSticker } from '../letters/Stickers';
import { StickerPicture } from './StickerPicture';
import { QuoteCard } from '../feed/QuoteCard';
import { ReplyRuleSheet } from '../feed/ReplyRuleSheet';
import { keepReplyRule, lastReplyRule } from '../feed/replyRule';
import { useApiGet } from '../lib/useApi';
import { decorWith, joinStickers, splitStickers, type PostStickers } from './stickers';
import type { ComposedPost } from './types';
import type { ApiError } from '../lib/types';
import './composer.css';

/** How long typing has to pause before the draft is written to the device. */
const SAVE_DELAY_MS = 400;

interface ComposerProps {
  onClose: () => void;
  /** Called with the post as the server now has it. */
  onPosted: (post: ComposedPost) => void;
  /** A post to edit or a server draft to finish; omitted to write a new one. */
  editing?: ComposedPost | null;
  /** Pictures chosen before it opened, from the wall's "+", added as it opens. */
  startFiles?: readonly File[];
  /** The prompt the way in showed ("What’s new?" and its kin), carried on as the empty box's placeholder. */
  prompt?: string;
  /** The post to quote, from its repost menu; it takes the place of any quote in a kept draft. */
  quoteOf?: string;
}

/**
 * Writing a post: one box for words and a slideshow of pictures, ten or, with Hevalo+, thirty. A title is optional and
 * makes the post a çîrok (or a helbest when chosen); without one it is a gotin. The posting rules are the API's own
 * (`@kurda/shared` post-composer), so the Post button and the server agree.
 *
 * - Pictures chosen together first set aside the day's checks they need, all or none, so the daily limit never leaves
 *   a slideshow half uploaded; then they upload a few at a time, each with its own progress and error, and Post waits
 *   for all of them. They can be dragged into order, or moved with buttons from the keyboard. A picture the check holds for
 *   a person can still be posted, and only its author sees the post until then; a refused one says why (pictures/).
 * - At everyone's limit, a known adult who may be offered Hevalo+ is told members can add more (gifts/nudges.ts).
 * - The draft is kept on this device as you write (draftStore.ts); closing with something written asks to keep it.
 * - The counter counts as the server does and shows only near the limit.
 * - Ctrl/Cmd+Enter posts. Fields are at least 16px so iOS does not zoom on focus.
 *
 * With `editing`, the box edits that post (words, title, alt text and pictures) and saves with PATCH; a draft saved by
 * the old phone app is finished the same way and then published. A post written on paper is edited on its paper and in
 * its face, which this box cannot change, so the PATCH leaves them out and the post keeps them.
 *
 * Stickers go on the post's paper when it has no pictures, or on a picture opened large; those on a picture are kept by
 * the picture's id, so moving or removing it takes them along. An edit sends them only once they have been changed, and
 * otherwise the server moves them with their pictures itself.
 *
 * A new post may carry a poll instead of pictures, its words asking the question; an edit shows a kept poll as it
 * stands. Who may reply and quote starts at the writer's last choice on this device and is changed from the foot's
 * chip or the ⋯ menu; an edit sends it only once changed. A quoted post shows as its card under the words and pictures.
 */
export function Composer({ onClose, onPosted, editing = null, startFiles, prompt, quoteOf: quoteAsked }: ComposerProps): React.JSX.Element {
  const { client, user } = useAuth();
  const t = useT();
  const locale = useLocale();
  const navigate = useNavigate();
  // A held account is told before writing anything, rather than when Post is refused.
  const held = useAccountHeld();
  // A teen whose parent switched posting off is told so before writing anything, as a held account is.
  const postsOff = useParentalOff('posts');
  const titleId = useId();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const sourceRef = useRef<HTMLInputElement>(null);
  const pollFirst = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const trayFirst = useRef<HTMLButtonElement>(null);
  const stickerHintId = useId();
  const userId = user?.id ?? null;

  // The post being edited, if any.
  const [target, setTarget] = useState<ComposedPost | null>(editing);
  const mode: 'create' | 'edit' | 'finish' = !target ? 'create' : target.status === 'draft' ? 'finish' : 'edit';

  const restored = useMemo(() => (!editing && userId ? loadDraft(userId) : null), [editing, userId]);
  const start = restored?.draft;

  const [type, setType] = useState<WrittenPostType | null>(() => initialType(editing) ?? start?.type ?? null);
  const [title, setTitle] = useState(() => editing?.title ?? start?.title ?? '');
  const [written, setBody] = useState(() => editing?.body ?? start?.body ?? '');
  /** The page in hand of a post the phone app wrote over several; a new one here has one page. */
  const [turned, setTurned] = useState(0);
  const [meme, setMeme] = useState(() => editing?.meme ?? start?.meme ?? false);
  const [source, setSource] = useState(() => editing?.sourceCredit ?? start?.sourceCredit ?? '');
  const [note, setNote] = useState<string | null>(() =>
    restored ? (restored.droppedPictures > 0 ? t('composer.restoredWithoutPictures') : t('composer.restored')) : null,
  );
  // Only a new post takes a poll or a quote; an edited post shows its own as they stand.
  const [poll, setPoll] = useState<PollDraft | null>(() => (editing ? null : (start?.poll ?? null)));
  const [quoteOf, setQuoteOf] = useState<string | null>(() => (editing ? null : (quoteAsked ?? start?.quoteOf ?? null)));
  const [replyRule, setReplyRule] = useState<ReplyRule>(() => editing?.replyRule ?? start?.replyRule ?? lastReplyRule(userId));
  const [choosingRule, setChoosingRule] = useState(false);

  // Hevalo+ now gives the bigger slideshow and longer text; a post made with it keeps both if membership has ended since.
  const member = isPlusMember(user);
  const kept = target ? target.media.filter((m) => m.state !== 'removed').length : 0;
  const maxPictures = Math.max(slideshowMaxPictures(member), kept);
  const maxBody = Math.max(postBodyMax(member), target ? postBodyLength(target.body) : 0);

  /** The paper's tray is open, for a post without pictures. */
  const [sheetOpen, setSheetOpen] = useState(false);
  const { pictures, setPictures, reserving, patchPicture, addFiles, movePicture, ...slideshow } = usePictureUploads({
    initial: () => initialPictures(editing, start),
    maxPictures,
    onNote: setNote,
    // With pictures, stickers go on them rather than on the paper.
    onAdded: () => setSheetOpen(false),
    // A meme needs pictures.
    onEmptied: () => setMeme(false),
  });
  // Pictures go with one page, so a text of several is then one caption.
  const body = pictures.length > 0 ? inOneRun(written) : written;
  const pages = splitPages(body);
  const page = Math.min(turned, pages.length - 1);
  const words = pages[page]!;
  // Read once the pictures have their ids, so each sticker on a picture is kept by the picture it is on.
  const [stuck, setStuck] = useState<PostStickers>(() => splitStickers(editing ? editing.decor : start?.decor, stickerIds(editing, pictures)));
  const [stickersTouched, setStickersTouched] = useState(false);
  /** The picture opened large to put stickers on. */
  const [stickerPicture, setStickerPicture] = useState<string | null>(null);
  const [stuckChosen, setStuckChosen] = useState<number | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);
  const [showTitle, setShowTitle] = useState(() => postTextLength(editing?.title ?? start?.title) > 0 || !!start?.type);
  const [showSource, setShowSource] = useState(() => postTextLength(editing?.sourceCredit ?? start?.sourceCredit) > 0);

  const [openPicture, setOpenPicture] = useState<string | null>(null);
  const [editingPicture, setEditingPicture] = useState<string | null>(null);
  const [view, setView] = useState<'write' | 'drafts'>('write');
  const [confirmClose, setConfirmClose] = useState(false);
  const [busy, setBusy] = useState(false);
  /** A refused post; SendError shows an account limit with a link to Account standing. */
  const [error, setError] = useState<ApiError | null>(null);
  // The paper the post being edited is written on, if any; only the phone app can choose it.
  const scheme = useScheme();
  const decor = target && decorated(target.decor) ? target.decor : null;
  const drawn = drawnOn(decor);
  // The poll an edited post keeps, which cannot change.
  const keptPoll = useMemo(() => target?.poll?.choices.map((c) => c.text) ?? null, [target]);

  // ---- The pictures --------------------------------------------------------

  function removePicture(id: string): void {
    slideshow.removePicture(id);
    setStuck((s) => {
      if (!s.on[id]) return s;
      const on = { ...s.on };
      delete on[id];
      return { ...s, on };
    });
    if (openPicture === id) setOpenPicture(null);
    // Return focus to the text box, not the top of the page.
    requestAnimationFrame(() => bodyRef.current?.focus());
  }

  function replaceEdited(id: string, edited: File): void {
    setEditingPicture(null);
    slideshow.replaceFile(id, edited);
  }

  // ---- Stickers ------------------------------------------------------------

  const stickers = joinStickers(stuck, pictures.map((p) => p.id));

  function setPaperStickers(next: PaperSticker[]): void {
    setStuck((s) => ({ ...s, paper: next }));
    setStickersTouched(true);
  }

  function setPictureStickers(id: string, next: PaperSticker[]): void {
    setStuck((s) => ({ ...s, on: { ...s.on, [id]: next } }));
    setStickersTouched(true);
  }

  /** Where stickers go on the paper: around the middle of the part of the sheet in view. */
  function paperSpot(): { x: number; y: number } {
    const r = sheetRef.current?.querySelector('.paper-sheet')?.getBoundingClientRect();
    if (!r || r.width === 0) {
      const { first, rule } = paperLay(decor?.paper ?? DEFAULT_PAPER);
      return { x: PAPER_W / 2, y: first + rule * 3 };
    }
    const top = Math.max(r.top, 0);
    const bottom = Math.min(r.bottom, typeof innerHeight === 'number' ? innerHeight : r.bottom);
    const middle = bottom > top ? (top + bottom) / 2 : r.top + r.height / 4;
    return { x: PAPER_W / 2, y: ((middle - r.top) * PAPER_W) / r.width };
  }

  function stickOnPaper(kind: StickerKind): void {
    setPaperStickers([...stuck.paper, newSticker(kind, paperSpot(), { w: PAPER_W, h: PAGE_FOOT }, stuck.paper.length)]);
    setStuckChosen(stuck.paper.length);
    setFresh(stuck.paper.length);
  }

  /** The Stickers tool: the paper's tray on a post without pictures, or else a picture opened large. */
  function stickersTool(): void {
    if (pictures.length === 0) {
      const next = !sheetOpen;
      setSheetOpen(next);
      if (!next) setStuckChosen(null);
      else requestAnimationFrame(() => sheetRef.current?.scrollIntoView?.({ block: 'nearest' }));
      return;
    }
    const first = pictures.find((p) => p.id === openPicture && p.previewUrl) ?? pictures.find((p) => p.previewUrl);
    if (first) setStickerPicture(first.id);
  }

  // ---- A poll, who may reply, and the quoted post ---------------------------

  /** A post carries pictures or a poll, so pictures arriving beside a poll are turned away with why. */
  function addPictures(files: File[]): void {
    if (poll || keptPoll) {
      setNote(poll ? t('composer.removePollFirst') : t('composer.poll.locked'));
      return;
    }
    void addFiles(files);
  }

  function removePoll(): void {
    setPoll(null);
    requestAnimationFrame(() => bodyRef.current?.focus());
  }

  /** The Poll tool: opens a poll, focused where the writer goes next (the question, or the first choice), or takes it away. */
  function pollTool(): void {
    if (poll) {
      removePoll();
      return;
    }
    setPoll(emptyPollDraft());
    setSheetOpen(false);
    requestAnimationFrame(() => (postTextLength(body) > 0 ? pollFirst.current : bodyRef.current)?.focus());
  }

  function pickRule(rule: ReplyRule): void {
    setReplyRule(rule);
    // A new post's choice is where the next one starts; an edit's is that post's alone.
    if (mode === 'create') keepReplyRule(userId, rule);
  }

  // The quoted post as its own page has it; a refusal or a post since taken down shows the gone card.
  const quoted = useApiGet<ComposedPost>(mode === 'create' && quoteOf ? `/library/posts/${quoteOf}` : null);
  const quoteView: PostQuoteView | null =
    mode !== 'create'
      ? (target?.quoted ?? null)
      : quoteOf
        ? quoted.data && quoted.data.id === quoteOf
          ? quoteViewOf(quoted.data)
          : { gone: true, id: quoteOf }
        : null;

  // ---- What it is, and whether it can be posted ---------------------------

  const content: Written = { type, title, body, source, meme, showTitle, showSource, pictures, poll, keptPoll, replyRule, quoteOf };
  const check = postCheck(content, { drawn, stuckOnPaper: stuck.paper.length > 0, maxPictures, maxBody }, t, locale);
  const { blocker } = check;
  const ready = check.ready && !busy && !held && !postsOff;
  // An empty box keeps Post in reach, and a press says what it waits for and points at the box; every other blocker
  // is said in the line under the box.
  const emptyWhy = check.empty && !busy && !held && !postsOff ? t('press.why.writeFirst') : null;
  const { nudged, nudge } = useNudge();
  const bodyUsed = postBodyLength(body);
  const bodyLeft = maxBody - bodyUsed;

  // ---- The draft on this device --------------------------------------------

  const draft = useMemo(
    () => draftOf({ type, title, body, source, meme, showTitle, showSource, pictures, poll, replyRule, quoteOf }, stuck),
    [type, title, body, source, meme, showTitle, showSource, pictures, poll, replyRule, quoteOf, stuck],
  );

  useEffect(() => {
    if (mode !== 'create' || !userId) return;
    const timer = setTimeout(() => saveDraft(userId, draft), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [mode, userId, draft]);

  // ---- Drafts the old phone app saved --------------------------------------

  const oldDrafts = useOldDrafts(editing ? null : userId);

  function finishOldDraft(post: ComposedPost): void {
    setTarget(post);
    setType(initialType(post));
    setTitle(post.title ?? '');
    setBody(post.body);
    setTurned(0);
    setMeme(post.meme);
    setSource(post.sourceCredit ?? '');
    const pics = initialPictures(post, undefined);
    setPictures(pics);
    setStuck(splitStickers(post.decor, stickerIds(post, pics)));
    setStickersTouched(false);
    setShowTitle(postTextLength(post.title) > 0);
    setShowSource(postTextLength(post.sourceCredit) > 0);
    setPoll(null);
    setQuoteOf(null);
    setReplyRule(post.replyRule ?? DEFAULT_REPLY_RULE);
    setNote(null);
    setError(null);
    setView('write');
    requestAnimationFrame(() => bodyRef.current?.focus());
  }

  // ---- Posting -------------------------------------------------------------

  async function submit(): Promise<void> {
    if (!ready) return;
    setBusy(true);
    setError(null);
    let res;
    if (!target) {
      // Every uploaded picture, whether or not the server gave it a display address.
      const request = toCreatePostRequest({
        ...draft,
        pictures: pictures.map((p) => ({ mediaKey: p.mediaKey, localUri: p.serverUrl, altText: p.altText })),
      });
      if (!request) {
        setBusy(false);
        return;
      }
      const decor = decorWith(null, stickers);
      res = await client.post<ComposedPost>('/library/posts', decor ? { ...request, decor } : request);
    } else {
      const patch = editRequest(target, content, stickersTouched ? stickers : null);
      res = await client.patch<ComposedPost>(`/library/posts/${target.id}`, patch);
      // A draft from the old app is saved, then published.
      if (res.ok && target.status === 'draft') res = await client.post<ComposedPost>(`/library/posts/${target.id}/publish`);
    }
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (!target && userId) clearDraft(userId);
    onPosted(res.data);
  }

  // ---- Leaving -------------------------------------------------------------

  const changed = target ? editChanged(target, content, stickersTouched) : !isEmptyDraft(draft) || pictures.length > 0;

  /** Whether `requestClose` would do something other than close. */
  const staysOpen = busy || Boolean(editingPicture || stickerPicture || openPicture) || (changed && !confirmClose);

  function requestClose(): void {
    if (busy) return;
    if (editingPicture) {
      setEditingPicture(null);
      return;
    }
    if (stickerPicture) {
      setStickerPicture(null);
      return;
    }
    if (openPicture) {
      setOpenPicture(null);
      return;
    }
    if (confirmClose || !changed) {
      onClose();
      return;
    }
    setConfirmClose(true);
  }

  function discard(): void {
    if (mode === 'create' && userId) clearDraft(userId);
    onClose();
  }

  /** A new post from nothing: the kept draft goes, and with it everything written, the poll and any quote it held. */
  function startOver(): void {
    if (userId) clearDraft(userId);
    setType(null);
    setTitle('');
    setBody('');
    setMeme(false);
    setSource('');
    setPictures([]);
    setStuck({ paper: [], on: {} });
    setSheetOpen(false);
    setShowTitle(false);
    setShowSource(false);
    setPoll(null);
    // A quote the way in asked for stays: it is what this composer was opened to write.
    setQuoteOf(quoteAsked ?? null);
    setReplyRule(lastReplyRule(userId));
    setNote(null);
    setError(null);
    bodyRef.current?.focus();
  }

  // ---- The box -------------------------------------------------------------

  function onBodyKeyDown(e: React.KeyboardEvent<HTMLElement>): void {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void submit();
    }
  }

  function onPaste(e: React.ClipboardEvent<HTMLTextAreaElement>): void {
    const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    e.preventDefault();
    addPictures(files);
  }

  // Pictures chosen from the wall's "+" before the box opened go in once, as if chosen here; not for an account that may not post.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !startFiles?.length || held || postsOff) return;
    started.current = true;
    addPictures([...startFiles]);
  });

  // The box grows with its text, up to the panel's own scroll, and starts two lines tall so the tools sit close under it.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 52)}px`;
  }, [body, view]);

  /** Shows or removes the title; removing it makes the post a saying again. */
  const toggleTitle = (): void => {
    const next = !showTitle;
    setShowTitle(next);
    if (!next) {
      setTitle('');
      setType(null);
    }
  };

  /** From the ⋯ menu, which moves the writer to a field it adds. */
  const menuTitle = (): void => {
    toggleTitle();
    requestAnimationFrame(() => (showTitle ? bodyRef.current : titleRef.current)?.focus());
  };
  const menuSource = (): void => {
    const next = !showSource;
    setShowSource(next);
    if (!next) setSource('');
    requestAnimationFrame(() => (next ? sourceRef.current : bodyRef.current)?.focus());
  };

  const heading = mode === 'create' ? t('composer.title.new') : mode === 'finish' ? t('composer.title.finish') : t('composer.title.edit');
  const pictureEditing = editingPicture ? pictures.find((p) => p.id === editingPicture) : null;
  const openIndex = pictures.findIndex((p) => p.id === openPicture);
  const stickerIndex = pictures.findIndex((p) => p.id === stickerPicture);
  const stickering = stickerIndex >= 0 ? pictures[stickerIndex]! : null;
  // The paper shows while stickers are being put on it, and while it has any, so they can be taken off again.
  const sheetShown = stuck.paper.length > 0 || (sheetOpen && pictures.length === 0);
  const sheetDecor = { ...(decor ? pageDecor(decor, page) : { paper: DEFAULT_PAPER, strokes: [], notes: [] }), ...(page === 0 ? { stickers: stuck.paper } : {}) };

  // The words and their tools, as opposed to a picture's editor, its stickers, the old drafts or a notice.
  const writing = !held && !postsOff && !pictureEditing && !stickering && !confirmClose && view === 'write';
  // The way to Hevalo+ from a limit; only a new post's draft can be kept on the way, so an edit gives the words alone.
  const plusLink = mode === 'create' && (
    <>
      {' '}
      <button
        type="button"
        className="link-button"
        onClick={() => {
          if (userId) saveDraft(userId, draft);
          onClose();
          navigate('/app/plus?from=composer');
        }}
      >
        {t('composer.plusMoreLink')}
      </button>
    </>
  );

  return (
    <ComposerDialog labelledBy={titleId} onRequestClose={requestClose} asks={staysOpen} initialFocus={bodyRef}>
      <ComposerHead
        titleId={titleId}
        title={pictureEditing ? t('photo.title') : stickering ? t('composer.stickersOn', { n: stickerIndex + 1 }) : heading}
        back={Boolean(pictureEditing || stickering)}
        busy={busy}
        onCancel={requestClose}
        drafts={writing && mode === 'create' && oldDrafts.length > 0 ? { count: oldDrafts.length, onOpen: () => setView('drafts') } : null}
        menu={
          writing
            ? {
                rule: replyRule,
                onReplyRule: () => setChoosingRule(true),
                title: showTitle,
                onTitle: menuTitle,
                source: showSource,
                onSource: menuSource,
                onStartOver: mode === 'create' ? startOver : undefined,
              }
            : null
        }
      />

      {pictureEditing?.file ? (
        <div className="cmp-scroll">
          <PictureEditor
            file={pictureEditing.file}
            onDone={(edited) => replaceEdited(pictureEditing.id, edited)}
            onCancel={() => setEditingPicture(null)}
          />
        </div>
      ) : stickering ? (
        <div className="cmp-scroll">
          <StickerPicture
            picture={stickering}
            n={stickerIndex + 1}
            stickers={stuck.on[stickering.id] ?? []}
            count={stickers.length}
            onChange={(next) => setPictureStickers(stickering.id, next)}
            onDone={() => setStickerPicture(null)}
          />
        </div>
      ) : confirmClose ? (
        <CloseConfirm
          mode={mode}
          labelId={`${titleId}-confirm`}
          onKeep={() => {
            // The last few keystrokes may still be waiting for the save timer.
            if (userId) saveDraft(userId, draft);
            onClose();
          }}
          onDiscard={discard}
          onStay={() => setConfirmClose(false)}
        />
      ) : held || postsOff ? (
        <div className="cmp-scroll">{held ? <HeldNotice /> : <ParentalNote control="posts" />}</div>
      ) : view === 'drafts' ? (
        <div className="cmp-scroll">
          <OldDrafts drafts={oldDrafts} onChoose={finishOldDraft} onBack={() => setView('write')} />
        </div>
      ) : (
        <div
          className="cmp-scroll"
          onDragOver={(e) => {
            if ([...e.dataTransfer.types].includes('Files')) e.preventDefault();
          }}
          onDrop={(e) => {
            const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/') || f.type === '');
            if (files.length === 0) return;
            e.preventDefault();
            addPictures(files);
          }}
        >
          {mode === 'create' && oldDrafts.length > 0 && (
            <p className="cmp-banner">
              {t('composer.oldDrafts.banner', { count: oldDrafts.length })}{' '}
              <button type="button" className="link-button" onClick={() => setView('drafts')}>
                {t('composer.oldDrafts.open')}
              </button>
            </p>
          )}

          {note && (
            <p className="cmp-note" role="status">
              {note}
              {restored && mode === 'create' && (
                <>
                  {' '}
                  <button type="button" className="link-button" onClick={startOver}>
                    {t('composer.startOver')}
                  </button>
                </>
              )}
            </p>
          )}

          {/* As a thread starts: your picture with a line down from it, your name and the kind of post, the words, then the tools. */}
          <div className="cmp-author">
            <span className="cmp-rail" aria-hidden="true">
              <Avatar url={user?.avatarUrl} glyphSize={20} />
              <span className="cmp-thread" />
            </span>
            <div className="cmp-main">
              <p className="cmp-byline">
                <span className="cmp-who" dir="auto">
                  {user?.username}
                </span>
                <span className="cmp-byline-sep" aria-hidden="true">
                  ›
                </span>
                <button
                  type="button"
                  className={`cmp-kind-chip${showTitle ? ' is-on' : ''}`}
                  aria-pressed={showTitle}
                  aria-label={t('composer.addTitle')}
                  title={t('composer.addTitle')}
                  onClick={toggleTitle}
                >
                  {showTitle ? (type === 'poem' ? t('civak.kind.poem') : t('civak.kind.story')) : t('composer.addTitle')}
                </button>
              </p>
              {showTitle && <TitleField title={title} onTitle={setTitle} type={type} onType={setType} onKeyDown={onBodyKeyDown} inputRef={titleRef} />}
              <div className={`cmp-write${decor ? ' is-written' : ''}`} style={decor ? paperWordsStyle(decor, scheme, words) : undefined}>
                <textarea
                  ref={bodyRef}
                  dir={textDir(words)}
                  className={`cmp-body ${nudged}`.trim()}
                  value={words}
                  rows={2}
                  placeholder={
                    poll || keptPoll ? t('composer.askQuestion') : pictures.length > 0 ? t('composer.placeholderPictures') : (prompt ?? t('whatsNew.p1'))
                  }
                  aria-label={t('composer.bodyLabel')}
                  aria-invalid={bodyLeft < 0}
                  onChange={(e) => setBody(withPageWords(body, page, e.target.value))}
                  onKeyDown={onBodyKeyDown}
                  onPaste={onPaste}
                />
              </div>
              {pages.length > 1 && (
                <div className="cmp-pages" role="group" aria-label={t('composer.pages')}>
                  {pages.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      className="cmp-page"
                      aria-label={t('post.pageOf', { n: i + 1, total: pages.length })}
                      aria-current={i === page ? 'page' : undefined}
                      onClick={() => {
                        setTurned(i);
                        requestAnimationFrame(() => bodyRef.current?.focus());
                      }}
                    >
                      {numberText(i + 1, locale)}
                    </button>
                  ))}
                </div>
              )}
              {poll && <PollEditor poll={poll} onChange={setPoll} onRemove={removePoll} onKeyDown={onBodyKeyDown} firstRef={pollFirst} />}
              {keptPoll && <PollLocked choices={keptPoll} />}
              {writing && (
                <ComposerTools
                  pictures={pictures}
                  maxPictures={maxPictures}
                  busy={busy}
                  reserving={reserving}
                  sheetOpen={sheetOpen}
                  onStickers={stickersTool}
                  onFiles={addPictures}
                  poll={poll ? 'open' : keptPoll ? 'kept' : 'none'}
                  onPoll={mode === 'create' ? pollTool : undefined}
                />
              )}
            </div>
          </div>
          {bodyLeft <= 0 && maxBody < POST_BODY_MAX_PLUS && !member && plusOfferAllowed(user) && (
            // As with pictures: a calm word at the limit, only to a known adult who may be offered Hevalo+.
            <p className="cmp-plus" data-testid="composer-plus-longer">
              {t('composer.plusLonger', { max: numberText(POST_BODY_MAX_PLUS, locale) })}
              {plusLink}
            </p>
          )}
          {drawn && pictures.length === 0 && <p className="cmp-kept">{t('composer.drawingKept')}</p>}

          {sheetShown && (
            <div className="cmp-sheet" ref={sheetRef}>
              <PostOnPaper
                body={words}
                decor={sheetDecor}
                board={page > 0 ? undefined : (
                  <StickerBoard
                    stickers={stuck.paper}
                    room={{ w: PAPER_W, h: PAGE_FOOT }}
                    chosen={stuckChosen !== null && stuckChosen < stuck.paper.length ? stuckChosen : null}
                    onChoose={setStuckChosen}
                    onChange={(next) => setPaperStickers(next)}
                    onSettle={() => undefined}
                    fresh={fresh}
                    onPopped={() => setFresh(null)}
                    hintId={stickerHintId}
                    label={t('letters.stickers.board')}
                    onEmptied={() => (sheetOpen ? trayFirst.current?.focus() : bodyRef.current?.focus())}
                  />
                )}
              />
              {sheetOpen && pictures.length === 0 && <StickerTray count={stickers.length} onPick={stickOnPaper} firstRef={trayFirst} />}
              <p id={stickerHintId} className="paper-hint">
                {t('letters.stickers.hint')}
              </p>
            </div>
          )}

          <PictureTiles
            pictures={pictures}
            stickers={stuck.on}
            max={maxPictures}
            openId={openPicture}
            onOpen={setOpenPicture}
            onRemove={removePicture}
            onMove={movePicture}
            onRetry={slideshow.retry}
          />
          {pictures.length >= maxPictures && !member && plusOfferAllowed(user) && (
            // A calm word at the limit, only to a known adult who may be offered Hevalo+; the draft is kept on the way.
            <p className="cmp-plus">
              {t('composer.plusMore', { max: SLIDESHOW_MAX_PICTURES_PLUS })}
              {plusLink}
            </p>
          )}
          <PictureRefusals pictures={pictures} />

          {quoteView && (
            <QuoteCard
              quote={quoteView}
              linked={false}
              busy={mode === 'create' && quoted.loading}
              onRemove={
                mode === 'create'
                  ? () => {
                      setQuoteOf(null);
                      bodyRef.current?.focus();
                    }
                  : undefined
              }
            />
          )}

          {openIndex >= 0 && (
            <PictureDetails
              picture={pictures[openIndex]!}
              index={openIndex}
              total={pictures.length}
              onMove={(to) => movePicture(openIndex, to)}
              onAltChange={(text) => patchPicture(pictures[openIndex]!.id, { altText: text })}
              onEdit={pictures[openIndex]!.file ? () => setEditingPicture(pictures[openIndex]!.id) : undefined}
              onStickers={pictures[openIndex]!.previewUrl ? () => setStickerPicture(pictures[openIndex]!.id) : undefined}
              onDone={() => setOpenPicture(null)}
            />
          )}

          {pictures.length > 0 && (
            <div className="cmp-switch-row cmp-meme">
              <input
                id={`${titleId}-meme`}
                type="checkbox"
                role="switch"
                className="cmp-switch"
                checked={meme}
                onChange={(e) => setMeme(e.target.checked)}
              />
              <label htmlFor={`${titleId}-meme`} className="cmp-switch-label">
                {t('composer.meme')}
              </label>
            </div>
          )}

          {showSource && <SourceField source={source} onSource={setSource} onKeyDown={onBodyKeyDown} inputRef={sourceRef} />}

          <p className="cmp-hint cmp-own">{t('composer.ownHint')}</p>
        </div>
      )}

      {writing && (
        <ComposerFoot
          whyId={`${titleId}-why`}
          titleId={titleId}
          maxPictures={maxPictures}
          busy={busy}
          blocker={blocker}
          error={error}
          count={{ used: bodyUsed, max: maxBody }}
          reply={{ rule: replyRule, onOpen: () => setChoosingRule(true) }}
          post={{
            label: mode === 'edit' ? t('composer.save') : t('post.submit'),
            ready,
            emptyWhy,
            onPost: () => void submit(),
            onEmpty: () => {
              nudge();
              bodyRef.current?.focus();
            },
          }}
        />
      )}
      <ReplyRuleSheet open={choosingRule} value={replyRule} onPick={pickRule} onClose={() => setChoosingRule(false)} />
    </ComposerDialog>
  );
}
