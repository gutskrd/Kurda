import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  PAPER_RULE,
  PAPER_TOP,
  PAPER_W,
  PICTURE_CHECKS_PATH,
  POST_BODY_MAX_PLUS,
  POST_DRAFT_VERSION,
  POST_SOURCE_MAX,
  POST_TITLE_MAX,
  SLIDESHOW_MAX_PICTURES_PLUS,
  DEFAULT_PAPER,
  canPost,
  checksLeftOf,
  cleanPostText,
  limitConcurrency,
  derivePostType,
  isEmptyDraft,
  pictureUploadPath,
  postBodyMax,
  postTextLength,
  slideshowMaxPictures,
  toCreatePostRequest,
  type PaperSticker,
  type PictureCheckAllowance,
  type PostDraft,
  type StickerKind,
  type UpdatePostRequest,
  type WrittenPostType,
} from '@kurda/shared';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Avatar } from '../components/Avatar';
import { WhyBubble, useNudge } from '../components/Button';
import { LinkIcon, PhotoIcon, StickerIcon, TextIcon } from '../components/icons';
import { PictureEditor } from '../images/PostPicture';
import { sniffPictureFormat } from '../images/decode';
import { wholeCount } from '../components/Count';
import { useLocale, useT } from '../i18n/I18nProvider';
import { ComposerDialog } from './ComposerDialog';
import { OldDrafts } from './OldDrafts';
import { PictureDetails, PictureRefusals, PictureTiles, type ComposerPicture } from './PictureTiles';
import { clearDraft, loadDraft, saveDraft } from './draftStore';
import { accountLimitOf, composerErrorText, problemText } from './errors';
import { SendError } from '../reports/SendError';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { ParentalNote, useParentalOff } from '../parental/ParentalNote';
import { textDir } from './textDir';
import { isPlusMember, plusOfferAllowed } from '../gifts/nudges';
import { PostOnPaper, decorated, drawnOn, paperWordsStyle } from '../feed/PostPaper';
import { useScheme } from '../letters/PaperSheet';
import { PAGE_FOOT } from '../letters/paper';
import { StickerBoard, StickerTray, newSticker } from '../letters/Stickers';
import { StickerPicture } from './StickerPicture';
import { decorWith, joinStickers, splitStickers, type PostStickers } from './stickers';
import type { ComposedPost, UploadedPicture } from './types';
import type { ApiError } from '../lib/types';
import './composer.css';

/** How long typing has to pause before the draft is written to the device. */
const SAVE_DELAY_MS = 400;

/** Pictures uploading at once; the rest of a slideshow waits its turn. */
const UPLOADS_AT_ONCE = 3;

let seq = 0;
const localId = (): string => `p${Date.now().toString(36)}${(seq++).toString(36)}`;

interface ComposerProps {
  onClose: () => void;
  /** Called with the post as the server now has it. */
  onPosted: (post: ComposedPost) => void;
  /** A post to edit or a server draft to finish; omitted to write a new one. */
  editing?: ComposedPost | null;
  /** Pictures chosen before it opened, from the wall's "+", added as it opens. */
  startFiles?: readonly File[];
}

/**
 * Writing a post: one box for words and a slideshow of pictures, ten or, with Hevalo+, thirty. A title is optional and
 * makes the post a çîrok (or a helbest when chosen); without one it is a gotin. The posting rules are the API's own
 * (`@kurda/shared` post-composer), so the Post button and the server agree.
 *
 * - Pictures chosen together first set aside the day's checks they need, all or none, so the daily limit never leaves
 *   a slideshow half uploaded; then they upload a few at a time, each with its own progress and error, and Post waits
 *   for all of them. They can be dragged into order, or moved with buttons from the keyboard. "I made this" (on by
 *   default) adds the Hevalo signature at upload, so switching it uploads the picture again. A picture the check holds
 *   for a person can still be posted, and only its author sees the post until then; a refused one says why (pictures/).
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
 */
export function Composer({ onClose, onPosted, editing = null, startFiles }: ComposerProps): React.JSX.Element {
  const { client, user } = useAuth();
  const t = useT();
  const locale = useLocale();
  const navigate = useNavigate();
  // A held account is told before writing anything, rather than when Post is refused.
  const held = useAccountHeld();
  // A teen whose parent switched posting off is told so before writing anything, as a held account is.
  const postsOff = useParentalOff('posts');
  const titleId = useId();
  const titleFieldId = useId();
  const sourceFieldId = useId();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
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
  const [body, setBody] = useState(() => editing?.body ?? start?.body ?? '');
  const [meme, setMeme] = useState(() => editing?.meme ?? start?.meme ?? false);
  const [source, setSource] = useState(() => editing?.sourceCredit ?? start?.sourceCredit ?? '');
  const [pictures, setPictures] = useState<ComposerPicture[]>(() => initialPictures(editing, start));
  // Read once the pictures have their ids, so each sticker on a picture is kept by the picture it is on.
  const [stuck, setStuck] = useState<PostStickers>(() => splitStickers(editing ? editing.decor : start?.decor, stickerIds(editing, pictures)));
  const [stickersTouched, setStickersTouched] = useState(false);
  /** The paper's tray is open, for a post without pictures. */
  const [sheetOpen, setSheetOpen] = useState(false);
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
  const [note, setNote] = useState<string | null>(() =>
    restored ? (restored.droppedPictures > 0 ? t('composer.restoredWithoutPictures') : t('composer.restored')) : null,
  );
  const [oldDrafts, setOldDrafts] = useState<ComposedPost[]>([]);
  /** While the checks for pictures just chosen are being set aside, so a second choice waits for the first. */
  const [reserving, setReserving] = useState(false);

  // Hevalo+ now gives the bigger slideshow and longer text; a post made with it keeps both if membership has ended since.
  const member = isPlusMember(user);
  const kept = target ? target.media.filter((m) => m.state !== 'removed').length : 0;
  const maxPictures = Math.max(slideshowMaxPictures(member), kept);
  const maxBody = Math.max(postBodyMax(member), target ? postTextLength(target.body) : 0);
  // The paper the post being edited is written on, if any; only the phone app can choose it.
  const scheme = useScheme();
  const decor = target && decorated(target.decor) ? target.decor : null;
  const drawn = drawnOn(decor);

  // ---- The pictures --------------------------------------------------------

  const patchPicture = useCallback((id: string, patch: Partial<ComposerPicture>) => {
    setPictures((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);

  /** Object URLs made here, revoked with their picture and when the composer closes. */
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const made = urls.current;
    return () => {
      for (const u of made) URL.revokeObjectURL(u);
    };
  }, []);
  const previewOf = (file: File): string | null => {
    try {
      const u = URL.createObjectURL(file);
      urls.current.add(u);
      return u;
    } catch {
      return null;
    }
  };

  const queue = useMemo(() => limitConcurrency(UPLOADS_AT_ONCE), []);
  const upload = useCallback(
    async (id: string, file: File, ownWork: boolean): Promise<void> => {
      patchPicture(id, { status: 'uploading', progress: 0, error: null, mediaKey: null, serverUrl: null, review: null, rejection: null });
      const res = await queue(() =>
        client.uploadWithProgress<UploadedPicture>(pictureUploadPath(ownWork), file, (progress) => patchPicture(id, { progress })),
      );
      // The picture may have been removed or replaced while it uploaded.
      setPictures((list) =>
        list.map((p) => {
          if (p.id !== id || p.file !== file || p.ownWork !== ownWork) return p;
          return res.ok
            ? { ...p, status: 'ready', progress: 1, mediaKey: res.data.imageMediaId, serverUrl: res.data.url ?? null, review: res.data.review ?? 'clear' }
            : { ...p, status: 'failed', error: composerErrorText(res.error, t), rejection: res.error.rejection ?? null };
        }),
      );
    },
    [client, patchPicture, queue, t],
  );

  async function addFiles(chosen: File[]): Promise<void> {
    const room = maxPictures - pictures.length;
    if (chosen.length === 0 || reserving) return;
    if (room <= 0) {
      setNote(t('composer.picturesFull', { max: maxPictures }));
      return;
    }
    setReserving(true);
    // The server takes no GIFs, so they are left out here, before they spend a daily check or fail an upload.
    const formats = await Promise.all(chosen.map((f) => (f.type === 'image/gif' ? 'gif' : sniffPictureFormat(f))));
    const files = chosen.filter((_, i) => formats[i] !== 'gif');
    const gifNote = files.length < chosen.length ? t('composer.noGif') : null;
    if (files.length === 0) {
      setReserving(false);
      setNote(gifNote);
      return;
    }
    const taking = files.slice(0, room);
    // The day's checks for all of them, or none are added: a slideshow is never left half uploaded by the limit.
    const checks = await client.post<PictureCheckAllowance>(PICTURE_CHECKS_PATH, { count: taking.length });
    setReserving(false);
    const left = checks.ok ? null : checksLeftOf(checks.error.details);
    if (!checks.ok && checks.error.status === 429 && left !== null) {
      setNote(left > 0 ? t('composer.checksLeft', { n: left }) : t('composer.checksNone'));
      return;
    }
    // Any other answer leaves each upload to be counted on its own, as the server does anyway.
    setNote(files.length > room ? t('composer.picturesFull', { max: maxPictures }) : gifNote);
    const added: ComposerPicture[] = taking.map((file) => ({
      id: localId(),
      file,
      previewUrl: previewOf(file),
      mediaKey: null,
      serverUrl: null,
      altText: '',
      ownWork: true,
      status: 'uploading',
      progress: 0,
      error: null,
      review: null,
      rejection: null,
      existing: false,
    }));
    setPictures((list) => [...list, ...added]);
    // With pictures, stickers go on them rather than on the paper.
    setSheetOpen(false);
    for (const p of added) void upload(p.id, p.file!, p.ownWork);
  }

  /** Moves a picture to another place in the slideshow. */
  function movePicture(from: number, to: number): void {
    setPictures((list) => {
      if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
      const next = [...list];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved!);
      return next;
    });
  }

  function removePicture(id: string): void {
    setPictures((list) => {
      const gone = list.find((p) => p.id === id);
      if (gone?.previewUrl && urls.current.has(gone.previewUrl)) {
        URL.revokeObjectURL(gone.previewUrl);
        urls.current.delete(gone.previewUrl);
      }
      const next = list.filter((p) => p.id !== id);
      // A meme needs pictures.
      if (next.length === 0) setMeme(false);
      return next;
    });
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

  function setOwnWork(id: string, own: boolean): void {
    const p = pictures.find((x) => x.id === id);
    if (!p || !p.file || p.existing) return;
    patchPicture(id, { ownWork: own });
    // The signature is added at upload, so the picture uploads again.
    void upload(id, p.file, own);
  }

  function replaceEdited(id: string, edited: File): void {
    const p = pictures.find((x) => x.id === id);
    setEditingPicture(null);
    if (!p) return;
    patchPicture(id, { file: edited, previewUrl: previewOf(edited) ?? p.previewUrl, existing: false });
    void upload(id, edited, p.ownWork);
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
    if (!r || r.width === 0) return { x: PAPER_W / 2, y: PAPER_TOP + PAPER_RULE * 3 };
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

  // ---- What it is, and whether it can be posted ---------------------------

  const postType = derivePostType({ title, type });
  const content = {
    type,
    title: showTitle ? title : '',
    body,
    pictures: pictures.map((p) => ({ altText: p.altText })),
    meme: meme && pictures.length > 0,
    sourceCredit: showSource ? source : '',
    drawn,
    stuck: stuck.paper.length > 0,
  };
  const verdict = canPost(content, { maxPictures, maxBody });
  // A drawing or notes are refused over pictures, so a post that has them takes none.
  const drawingOverPictures = drawn && pictures.length > 0;
  // So are stickers on the paper: over pictures they go on the pictures themselves.
  const stuckOverPictures = stuck.paper.length > 0 && pictures.length > 0;
  const uploading = pictures.some((p) => p.status === 'uploading');
  const failed = pictures.some((p) => p.status === 'failed');
  const refused = pictures.some((p) => p.rejection);
  const empty = !postTextLength(body) && !postTextLength(title) && !postTextLength(source) && pictures.length === 0;
  const blocker = !verdict.ok
    ? empty
      ? null // An empty box needs no explanation.
      : problemText(verdict.problem, t)
    : drawingOverPictures
      ? t('composer.drawingNoPictures')
      : stuckOverPictures
        ? t('composer.stickersNoPictures')
        : uploading
          ? t('composer.waitUploads')
          : refused
            ? t('composer.removeRefused')
            : failed
              ? t('composer.fixFailed')
              : null;
  const ready = verdict.ok && !drawingOverPictures && !stuckOverPictures && !uploading && !failed && !busy && !held && !postsOff;
  // An empty box keeps Post in reach, and a press says what it waits for and points at the box; every other blocker
  // is said in the line under the box. A drawing alone is a post, so it is not empty.
  const emptyWhy = empty && !verdict.ok && !busy && !held && !postsOff ? t('press.why.writeFirst') : null;
  const postRef = useRef<HTMLButtonElement>(null);
  const [postAsked, setPostAsked] = useState(0);
  const { nudged, nudge } = useNudge();

  const bodyUsed = postTextLength(body);
  const bodyLeft = maxBody - bodyUsed;
  const titleLeft = POST_TITLE_MAX - postTextLength(title);
  const sourceLeft = POST_SOURCE_MAX - postTextLength(source);

  // ---- The draft on this device --------------------------------------------

  const draft = useMemo<PostDraft>(() => {
    // Only a picture the server has can be shown again after a reload, and only the stickers on those with it.
    const kept = pictures.filter((p) => p.status === 'ready' && p.mediaKey && p.serverUrl);
    return {
      version: POST_DRAFT_VERSION,
      type,
      title: showTitle ? title : '',
      body,
      pictures: kept.map((p) => ({ mediaKey: p.mediaKey, localUri: p.serverUrl, altText: p.altText, ownWork: p.ownWork })),
      meme: meme && pictures.length > 0,
      sourceCredit: showSource ? source : '',
      decor: decorWith(null, joinStickers(stuck, kept.map((p) => p.id))),
      savedAt: Date.now(),
    };
  }, [type, showTitle, title, body, pictures, meme, showSource, source, stuck]);

  useEffect(() => {
    if (mode !== 'create' || !userId) return;
    const timer = setTimeout(() => saveDraft(userId, draft), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [mode, userId, draft]);

  // ---- Drafts the old phone app saved --------------------------------------

  useEffect(() => {
    if (editing || !userId) return;
    let cancelled = false;
    void client.get<{ posts: ComposedPost[] }>('/me/library/drafts?limit=20').then((res) => {
      if (!cancelled && res.ok) setOldDrafts(res.data.posts ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [client, editing, userId]);

  function finishOldDraft(post: ComposedPost): void {
    setTarget(post);
    setType(initialType(post));
    setTitle(post.title ?? '');
    setBody(post.body);
    setMeme(post.meme);
    setSource(post.sourceCredit ?? '');
    const pics = initialPictures(post, undefined);
    setPictures(pics);
    setStuck(splitStickers(post.decor, stickerIds(post, pics)));
    setStickersTouched(false);
    setShowTitle(postTextLength(post.title) > 0);
    setShowSource(postTextLength(post.sourceCredit) > 0);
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
    const media = pictures.map((p) => {
      const alt = cleanPostText(p.altText);
      return alt ? { mediaKey: p.mediaKey!, altText: alt } : { mediaKey: p.mediaKey! };
    });

    let res;
    if (!target) {
      // Every uploaded picture, whether or not the server gave it a display address.
      const request = toCreatePostRequest({
        ...draft,
        pictures: pictures.map((p) => ({ mediaKey: p.mediaKey, localUri: p.serverUrl, altText: p.altText, ownWork: p.ownWork })),
      });
      if (!request) {
        setBusy(false);
        return;
      }
      const decor = decorWith(null, stickers);
      res = await client.post<ComposedPost>('/library/posts', decor ? { ...request, decor } : request);
    } else {
      // No decor unless the stickers changed, so the server keeps the post's paper, face and drawing as they are, and
      // moves its stickers with its pictures.
      const patch: UpdatePostRequest = {
        type: postType,
        title: showTitle && cleanPostText(title) ? cleanPostText(title) : null,
        body: cleanPostText(body),
        media,
        meme: meme && pictures.length > 0,
        sourceCredit: showSource && cleanPostText(source) ? cleanPostText(source) : null,
      };
      if (stickersTouched) patch.decor = decorWith(target.decor, stickers);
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

  const before = target ? target.media.filter((m) => m.state !== 'removed') : [];
  const changed = target
    ? cleanPostText(title) !== cleanPostText(target.title) ||
      cleanPostText(body) !== cleanPostText(target.body) ||
      cleanPostText(source) !== cleanPostText(target.sourceCredit) ||
      meme !== target.meme ||
      stickersTouched ||
      pictures.length !== before.length ||
      pictures.some((p, i) => p.mediaKey !== before[i]?.mediaKey || cleanPostText(p.altText) !== cleanPostText(before[i]?.altText))
    : !isEmptyDraft(draft) || pictures.length > 0;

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
    void addFiles(files);
  }

  // Pictures chosen from the wall's "+" before the box opened go in once, as if chosen here; not for an account that may not post.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !startFiles?.length || held || postsOff) return;
    started.current = true;
    void addFiles([...startFiles]);
  });

  // The box grows with its text, up to the panel's own scroll.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 96)}px`;
  }, [body, view]);

  const heading = mode === 'create' ? t('composer.title.new') : mode === 'finish' ? t('composer.title.finish') : t('composer.title.edit');
  const postLabel = mode === 'edit' ? t('composer.save') : t('post.submit');
  const pictureEditing = editingPicture ? pictures.find((p) => p.id === editingPicture) : null;
  const openIndex = pictures.findIndex((p) => p.id === openPicture);
  const stickerIndex = pictures.findIndex((p) => p.id === stickerPicture);
  const stickering = stickerIndex >= 0 ? pictures[stickerIndex]! : null;
  // The paper shows while stickers are being put on it, and while it has any, so they can be taken off again.
  const sheetShown = stuck.paper.length > 0 || (sheetOpen && pictures.length === 0);
  const sheetDecor = { ...(decor ?? { paper: DEFAULT_PAPER, strokes: [], notes: [] }), stickers: stuck.paper };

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
          navigate('/app/plus');
        }}
      >
        {t('composer.plusMoreLink')}
      </button>
    </>
  );

  return (
    <ComposerDialog labelledBy={titleId} onRequestClose={requestClose} initialFocus={bodyRef}>
      <header className="cmp-head">
        <button type="button" className="cmp-cancel" onClick={requestClose} disabled={busy}>
          {pictureEditing || stickering ? t('composer.back') : t('common.cancel')}
        </button>
        <div className="cmp-heading">
          <h2 className="cmp-title" id={titleId}>
            {pictureEditing ? t('photo.title') : stickering ? t('composer.stickersOn', { n: stickerIndex + 1 }) : heading}
          </h2>
          {writing && (
            // Always in sight while writing, as the server counts; read as what is left rather than as a fraction.
            <p className={`cmp-count${bodyLeft < 0 ? ' cmp-over' : ''}`} data-testid="composer-count">
              <span aria-hidden="true">{t('composer.charCount', { n: wholeCount(bodyUsed, locale), max: wholeCount(maxBody, locale) })}</span>
              <span className="sr-only">
                {bodyLeft < 0 ? t('composer.charsOver', { n: wholeCount(-bodyLeft, locale) }) : t('composer.charsLeft', { n: wholeCount(bodyLeft, locale) })}
              </span>
            </p>
          )}
        </div>
        {!pictureEditing && !stickering && (
          <>
            <button
              ref={postRef}
              type="button"
              className={`cmp-post${emptyWhy ? ' is-why' : ''}${busy ? ' is-busy' : ''}`}
              onClick={() => {
                if (emptyWhy) {
                  setPostAsked((n) => n + 1);
                  nudge();
                  bodyRef.current?.focus();
                  return;
                }
                void submit();
              }}
              disabled={!ready && !emptyWhy && !busy}
              aria-disabled={emptyWhy || busy ? true : undefined}
              aria-busy={busy ? true : undefined}
              aria-label={busy ? t('post.submitting') : undefined}
              aria-describedby={blocker ? `${titleId}-why` : emptyWhy ? `${titleId}-empty` : undefined}
            >
              <span className="btn-face">{postLabel}</span>
              {busy && <span className="btn-spinner" aria-hidden="true" />}
            </button>
            {emptyWhy && (
              <span id={`${titleId}-empty`} hidden>
                {emptyWhy}
              </span>
            )}
            {emptyWhy && postAsked > 0 && <WhyBubble key={postAsked} anchor={postRef} text={emptyWhy} onGone={() => setPostAsked(0)} />}
          </>
        )}
      </header>

      {pictureEditing?.file ? (
        <div className="cmp-scroll">
          <PictureEditor
            file={pictureEditing.file}
            handle={user?.username ?? ''}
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
        <div className="cmp-confirm" role="alertdialog" aria-labelledby={`${titleId}-confirm`}>
          <p id={`${titleId}-confirm`} className="cmp-confirm-q">
            {mode === 'create' ? t('composer.close.keepQuestion') : t('composer.close.discardQuestion')}
          </p>
          {mode === 'create' && <p className="cmp-hint">{t('composer.close.keepHint')}</p>}
          <div className="cmp-confirm-actions">
            {mode === 'create' && (
              <button
                type="button"
                className="cmp-chip cmp-chip-strong"
                onClick={() => {
                  // The last few keystrokes may still be waiting for the save timer.
                  if (userId) saveDraft(userId, draft);
                  onClose();
                }}
                autoFocus
              >
                {t('composer.close.keep')}
              </button>
            )}
            <button type="button" className="cmp-chip cmp-chip-danger" onClick={discard} autoFocus={mode !== 'create'}>
              {mode === 'create' ? t('composer.close.delete') : t('composer.close.discard')}
            </button>
            <button type="button" className="cmp-chip" onClick={() => setConfirmClose(false)}>
              {t('composer.close.stay')}
            </button>
          </div>
        </div>
      ) : held || postsOff ? (
        <div className="cmp-scroll">{held ? <HeldNotice /> : <ParentalNote />}</div>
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
            void addFiles(files);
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
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => {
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
                      setNote(null);
                      bodyRef.current?.focus();
                    }}
                  >
                    {t('composer.startOver')}
                  </button>
                </>
              )}
            </p>
          )}

          {showTitle && (
            <div className="cmp-field">
              <label className="cmp-label" htmlFor={titleFieldId}>
                {t('post.title')}
              </label>
              <input
                id={titleFieldId}
                dir={textDir(title)}
                className="input cmp-input cmp-title-input"
                value={title}
                placeholder={t('post.titlePlaceholder')}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={onBodyKeyDown}
                aria-invalid={titleLeft < 0}
              />
              {titleLeft < 20 && <span className={`cmp-count${titleLeft < 0 ? ' cmp-over' : ''}`}>{titleLeft}</span>}
              <fieldset className="cmp-kind">
                <legend className="sr-only">{t('post.kind')}</legend>
                {(['story', 'poem'] as const).map((k) => (
                  <label key={k} className={`cmp-kind-option${(k === 'poem' ? type === 'poem' : type !== 'poem') ? ' is-on' : ''}`}>
                    <input
                      type="radio"
                      name={`${titleFieldId}-kind`}
                      checked={k === 'poem' ? type === 'poem' : type !== 'poem'}
                      onChange={() => setType(k === 'poem' ? 'poem' : null)}
                    />
                    {k === 'poem' ? t('civak.kind.poem') : t('civak.kind.story')}
                  </label>
                ))}
              </fieldset>
            </div>
          )}

          <div className={`cmp-write${decor ? ' is-written' : ''}`} style={decor ? paperWordsStyle(decor, scheme, body) : undefined}>
            <Avatar url={user?.avatarUrl} glyphSize={20} />
            <textarea
              ref={bodyRef}
              dir={textDir(body)}
              className={`cmp-body ${nudged}`.trim()}
              value={body}
              rows={3}
              placeholder={pictures.length > 0 ? t('composer.placeholderPictures') : t('composer.placeholder')}
              aria-label={t('composer.bodyLabel')}
              aria-invalid={bodyLeft < 0}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={onBodyKeyDown}
              onPaste={onPaste}
            />
          </div>
          {bodyLeft <= 0 && maxBody < POST_BODY_MAX_PLUS && !member && plusOfferAllowed(user) && (
            // As with pictures: a calm word at the limit, only to a known adult who may be offered Hevalo+.
            <p className="cmp-plus" data-testid="composer-plus-longer">
              {t('composer.plusLonger', { max: wholeCount(POST_BODY_MAX_PLUS, locale) })}
              {plusLink}
            </p>
          )}
          {drawn && !drawingOverPictures && <p className="cmp-kept">{t('composer.drawingKept')}</p>}

          {sheetShown && (
            <div className="cmp-sheet" ref={sheetRef}>
              <PostOnPaper
                body={body}
                decor={sheetDecor}
                board={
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
                }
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
            onRetry={(id) => {
              const p = pictures.find((x) => x.id === id);
              if (p?.file) void upload(id, p.file, p.ownWork);
            }}
          />
          {pictures.length >= maxPictures && !member && plusOfferAllowed(user) && (
            // A calm word at the limit, only to a known adult who may be offered Hevalo+; the draft is kept on the way.
            <p className="cmp-plus">
              {t('composer.plusMore', { max: SLIDESHOW_MAX_PICTURES_PLUS })}
              {plusLink}
            </p>
          )}
          <PictureRefusals pictures={pictures} />

          {openIndex >= 0 && (
            <PictureDetails
              picture={pictures[openIndex]!}
              index={openIndex}
              total={pictures.length}
              onMove={(to) => movePicture(openIndex, to)}
              onAltChange={(text) => patchPicture(pictures[openIndex]!.id, { altText: text })}
              onOwnWorkChange={(own) => setOwnWork(pictures[openIndex]!.id, own)}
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

          {showSource && (
            <div className="cmp-field">
              <label className="cmp-label" htmlFor={sourceFieldId}>
                {t('composer.source')}
              </label>
              <input
                id={sourceFieldId}
                dir={textDir(source)}
                className="input cmp-input"
                value={source}
                placeholder={t('composer.sourcePlaceholder')}
                onChange={(e) => setSource(e.target.value)}
                onKeyDown={onBodyKeyDown}
                aria-invalid={sourceLeft < 0}
              />
              {sourceLeft < 20 && <span className={`cmp-count${sourceLeft < 0 ? ' cmp-over' : ''}`}>{sourceLeft}</span>}
            </div>
          )}

          <p className="cmp-hint cmp-own">{t('composer.ownHint')}</p>
        </div>
      )}

      {writing && (
        <footer className="cmp-foot">
          <div className="cmp-tools" role="toolbar" aria-label={t('composer.tools')}>
            <button
              type="button"
              className="cmp-tool"
              onClick={() => fileRef.current?.click()}
              disabled={pictures.length >= maxPictures || busy || reserving}
              aria-label={t('composer.addPicture', { n: pictures.length, max: maxPictures })}
              title={t('composer.addPicture', { n: pictures.length, max: maxPictures })}
            >
              <PhotoIcon size={20} />
            </button>
            <button
              type="button"
              className={`cmp-tool${showTitle ? ' is-on' : ''}`}
              aria-pressed={showTitle}
              aria-label={t('composer.addTitle')}
              title={t('composer.addTitle')}
              onClick={() => {
                const next = !showTitle;
                setShowTitle(next);
                // Removing the title makes it a saying again.
                if (!next) {
                  setTitle('');
                  setType(null);
                }
              }}
            >
              <TextIcon size={20} />
            </button>
            <button
              type="button"
              className={`cmp-tool${showSource ? ' is-on' : ''}`}
              aria-pressed={showSource}
              aria-label={t('composer.addSource')}
              title={t('composer.addSource')}
              onClick={() => {
                const next = !showSource;
                setShowSource(next);
                if (!next) setSource('');
              }}
            >
              <LinkIcon size={20} />
            </button>
            <button
              type="button"
              className={`cmp-tool${sheetOpen && pictures.length === 0 ? ' is-on' : ''}`}
              aria-pressed={pictures.length === 0 ? sheetOpen : undefined}
              aria-label={t('composer.addStickers')}
              title={t('composer.addStickers')}
              onClick={stickersTool}
              disabled={busy || (pictures.length > 0 && !pictures.some((p) => p.previewUrl))}
            >
              <StickerIcon size={20} />
            </button>
          </div>

          {/* One live region each, so nothing is read twice: why Post is not ready (polite) and a refusal (assertive). */}
          <div className="cmp-why-wrap">
            <p className="cmp-why" id={`${titleId}-why`} role="status">
              {blocker ?? ''}
            </p>
            {error &&
              (accountLimitOf(error) ? (
                <SendError error={error} className="cmp-why" />
              ) : (
                <p className="cmp-why cmp-why-error" role="alert">
                  {composerErrorText(error, t, maxPictures)}
                </p>
              ))}
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            aria-label={t('picture.file')}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              void addFiles(files);
            }}
          />
        </footer>
      )}
    </ComposerDialog>
  );
}

/**
 * Which picture each sticker's place counts to: along a post's every picture, a removed one included and not shown here
 * (null), or along a draft's pictures as they are.
 */
function stickerIds(post: ComposedPost | null | undefined, pictures: readonly ComposerPicture[]): Array<string | null> {
  if (!post) return pictures.map((p) => p.id);
  let next = 0;
  return post.media.map((m) => (m.state === 'removed' ? null : (pictures[next++]?.id ?? null)));
}

/** The kind a title cannot imply, which is only a helbest. */
function initialType(post: ComposedPost | null | undefined): WrittenPostType | null {
  return post?.type === 'poem' ? 'poem' : null;
}

function initialPictures(post: ComposedPost | null | undefined, draft: PostDraft | undefined): ComposerPicture[] {
  if (post) {
    // A picture moderation took down stays with the post on the server, out of sight; it is not edited.
    return post.media.filter((m) => m.state !== 'removed').map((m) => ({
      id: localId(),
      file: null,
      previewUrl: m.url,
      mediaKey: m.mediaKey,
      serverUrl: m.url,
      altText: m.altText ?? '',
      // Unknown for a posted picture (PostMediaView does not say), and never shown for one.
      ownWork: true,
      status: 'ready',
      progress: 1,
      error: null,
      // One still waiting for a person is marked as it is on the post's page.
      review: m.state === 'held' ? 'held' : null,
      rejection: null,
      existing: true,
    }));
  }
  return (draft?.pictures ?? []).map((p) => ({
    id: localId(),
    file: null,
    previewUrl: p.localUri,
    mediaKey: p.mediaKey,
    serverUrl: p.localUri,
    altText: p.altText,
    ownWork: p.ownWork,
    status: 'ready',
    progress: 1,
    error: null,
    // A draft does not keep whether its picture was held; the post says so once posted.
    review: null,
    rejection: null,
    existing: false,
  }));
}
