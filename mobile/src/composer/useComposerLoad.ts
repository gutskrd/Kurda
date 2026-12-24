import { useEffect, useEffectEvent, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { DEFAULT_REPLY_RULE, type LetterDecor } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { DeviceStore } from '../keyboard/deviceStore';
import { getWrittenPost, listServerDrafts, type ComposerPost } from './api';
import { clearDraft, loadDraft, pictureExists, saveDraft } from './drafts';
import { fromPost, fromStoredDraft, paperBefore, toStoredDraft, type ComposerPicture, type ComposerState } from './model';
import { loadReplyRule } from './ReplyRule';

/**
 * What the composer opens on and how it is kept: your own post to edit (`postId`), or for a new post this phone's draft
 * (drafts.ts) and any drafts an older app left on the server, one of which can be opened to finish. A new post's draft is
 * saved a moment after each change. A new post starts with whoever the writer last let reply, and quoting a post
 * (`quoteOf`) puts it under the draft's words.
 */
export function useComposerLoad({
  postId,
  quoteOf,
  store,
  full,
  setState,
  setOriginal,
  startUpload,
  onOpen,
}: {
  postId?: string;
  /** The post being quoted, from its Quote button. */
  quoteOf?: string;
  store?: DeviceStore;
  /** The composer as it would be saved, paper and all. */
  full: ComposerState;
  setState: Dispatch<SetStateAction<ComposerState>>;
  /** The post as it was before this edit. */
  setOriginal: (post: ComposerPost) => void;
  startUpload: (picture: ComposerPicture) => Promise<void>;
  /** Puts the opened post's or draft's paper on the desk, and shows its title and source fields when it has them. */
  onOpen: (decor: LetterDecor | null | undefined, showTitle: boolean, showSource: boolean) => void;
}) {
  const { client, user } = useAuth();
  const [mode, setMode] = useState<'new' | 'edit' | 'finish'>(postId ? 'edit' : 'new');
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [serverDrafts, setServerDrafts] = useState<ComposerPost[]>([]);

  /** Load a post into the composer, to edit it or to finish an old draft. */
  const open = (post: ComposerPost, as: 'edit' | 'finish') => {
    setOriginal(post);
    setMode(as);
    setState(fromPost(post));
    // A post opens on the paper it is shown on, with its drawing and notes.
    onOpen(paperBefore(post), !!post.title, !!post.sourceCredit);
    setReady(true);
  };

  const load = useEffectEvent(async (active: () => boolean) => {
    if (postId) {
      const res = await getWrittenPost(client, postId);
      if (!active()) return;
      if (!res.ok) {
        setLoadFailed(true);
        return;
      }
      open(res.data, 'edit');
      return;
    }
    // A new post: this phone's draft, and any left on the server by an older app.
    const [draft, drafts, rule] = await Promise.all([
      user ? loadDraft(user.id, store) : Promise.resolve(null),
      listServerDrafts(client),
      user ? loadReplyRule(user.id, store) : Promise.resolve(DEFAULT_REPLY_RULE),
    ]);
    if (!active()) return;
    if (drafts.ok) setServerDrafts(drafts.data.posts);
    // Left unset for anyone, so a draft that changes nothing about replies is kept as one from before the rule was.
    const opening = { ...(rule !== DEFAULT_REPLY_RULE ? { replyRule: rule } : {}), ...(quoteOf ? { quoteOf } : {}) };
    if (draft) {
      const restored = fromStoredDraft(draft);
      const pictures: ComposerPicture[] = [];
      for (const p of restored.pictures) {
        // A kept file the phone has since lost cannot come back.
        if (p.status === 'done' || (await pictureExists(p.localUri))) pictures.push(p);
      }
      if (!active()) return;
      // A photo the camera took while the draft was loading joins the draft's pictures.
      setState((s) => ({ draft: { ...opening, ...restored.draft, ...(quoteOf ? { quoteOf } : {}) }, pictures: [...pictures, ...s.pictures] }));
      onOpen(
        restored.draft.decor,
        !!restored.draft.title.trim() || (restored.draft.type !== null && restored.draft.type !== 'gotin'),
        !!restored.draft.sourceCredit.trim(),
      );
      for (const p of pictures) if (p.status === 'uploading') void startUpload(p);
    } else if (Object.keys(opening).length > 0) {
      setState((s) => ({ ...s, draft: { ...s.draft, ...opening } }));
    }
    setReady(true);
  });
  // Once, on opening.
  useEffect(() => {
    let active = true;
    void load(() => active);
    return () => {
      active = false;
    };
  }, []);

  // The draft is saved a moment after each change, for a new post only. Once the post is up or the draft deleted, a
  // pending save would write it straight back as a draft (with used picture keys), so both cancel it first.
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const discarded = useRef(false);
  useEffect(() => {
    if (!ready || mode !== 'new' || !user || discarded.current) return;
    const timer = setTimeout(() => {
      saveTimer.current = null;
      if (!discarded.current) void saveDraft(user.id, toStoredDraft(full), store);
    }, 500);
    saveTimer.current = timer;
    return () => clearTimeout(timer);
  }, [ready, mode, full, user, store]);

  /** No more saving: the draft is done with. */
  const forgetDraft = async () => {
    discarded.current = true;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (user) await clearDraft(user.id, store);
  };

  return { mode, ready, loadFailed, serverDrafts, open, forgetDraft };
}
