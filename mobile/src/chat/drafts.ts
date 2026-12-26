import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { ChatQuote } from '@kurda/shared';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/**
 * Words typed into a conversation and not sent yet, and the message they answer, kept per conversation: leaving a chat
 * and coming back, or the app closing, finds them still in the field. They stay on this phone for the account that typed
 * them (another account's are dropped on read), untouched ones go after a month, and sign-out clears them. Storage answers
 * after the first render, so the drafts are read into memory once; if the store refuses, they last only while the app is
 * open.
 */

export const CHAT_DRAFTS_KEY = 'hevalo_chat_drafts_v1';
/** Drafts untouched this long are dropped. */
const KEEP_MS = 30 * 86_400_000;
/** More conversations than anyone leaves words in at once. */
const KEEP_MAX = 40;
/** Typing is kept in memory at once and written to storage this long after it stops. */
const WRITE_AFTER_MS = 400;

/** A conversation with one friend, by their id. */
export const dmDraft = (userId: string): string => `dm:${userId}`;
/** A group's conversation, by its id. */
export const groupDraft = (groupId: string): string => `group:${groupId}`;

interface Drawer {
  who: string;
  drafts: Record<string, { body: string; at: number; reply?: ChatQuote }>;
}

let store: DeviceStore = deviceStore;
let drawer: Drawer | null = null;
let reading: { who: string; done: Promise<void> } | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;

function fresh(drafts: Drawer['drafts']): Drawer['drafts'] {
  const now = Date.now();
  const kept = Object.entries(drafts)
    .filter(([, d]) => d && typeof d.body === 'string' && typeof d.at === 'number' && now - d.at < KEEP_MS)
    .sort(([, a], [, b]) => b.at - a.at)
    .slice(0, KEEP_MAX);
  return Object.fromEntries(kept);
}

/** Reads `who`'s drafts into memory, once. */
function load(who: string): Promise<void> {
  if (drawer?.who === who) return Promise.resolve();
  if (reading?.who === who) return reading.done;
  const done = store
    .get(CHAT_DRAFTS_KEY)
    .catch(() => null)
    .then((raw) => {
      if (reading?.who !== who) return;
      let found: Drawer | null = null;
      try {
        const parsed = raw ? (JSON.parse(raw) as Drawer) : null;
        if (parsed && parsed.who === who && parsed.drafts && typeof parsed.drafts === 'object') found = parsed;
      } catch {
        // An unreadable store counts as empty.
      }
      // Anything typed while the store was being read is newer than what it held.
      drawer = { who, drafts: { ...fresh(found?.drafts ?? {}), ...(drawer?.who === who ? drawer.drafts : {}) } };
      reading = null;
    });
  reading = { who, done };
  return done;
}

function writeSoon(): void {
  if (writeTimer !== null) clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    writeTimer = null;
    const d = drawer;
    if (!d) return;
    const drafts = fresh(d.drafts);
    void (Object.keys(drafts).length === 0 ? store.remove(CHAT_DRAFTS_KEY) : store.set(CHAT_DRAFTS_KEY, JSON.stringify({ who: d.who, drafts }))).catch(
      () => undefined,
    );
  }, WRITE_AFTER_MS);
}

/** Keeps what the field holds for `place`; an empty field drops its draft, and with it what it was to answer. */
function keep(who: string, place: string, body: string, reply: ChatQuote | null): void {
  if (drawer?.who !== who) drawer = { who, drafts: {} };
  const had = drawer.drafts[place]?.body ?? '';
  if (body.trim()) drawer.drafts[place] = { body, at: Date.now(), ...(reply ? { reply } : null) };
  else if (had) delete drawer.drafts[place];
  else return;
  writeSoon();
}

const NOTHING: { body: string; reply: ChatQuote | null } = { body: '', reply: null };
function draftOf(who: string, place: string): { body: string; reply: ChatQuote | null } {
  if (drawer?.who !== who) return NOTHING;
  const d = drawer.drafts[place];
  return d && Date.now() - d.at < KEEP_MS ? { body: d.body, reply: d.reply ?? null } : NOTHING;
}

/**
 * The field's words for a conversation and the message they answer, kept as they change. The draft left there comes back
 * once it has been read, unless something has been typed meanwhile.
 */
export function useChatDraft(who: string | null, place: string): [string, Dispatch<SetStateAction<string>>, ChatQuote | null, Dispatch<SetStateAction<ChatQuote | null>>] {
  const [text, setText] = useState(() => (who ? draftOf(who, place).body : ''));
  const [reply, setReply] = useState(() => (who ? draftOf(who, place).reply : null));
  const changed = useRef(false);

  useEffect(() => {
    if (!who) return;
    let live = true;
    void load(who).then(() => {
      if (!live || changed.current) return;
      const draft = draftOf(who, place);
      setText(draft.body);
      setReply(draft.reply);
    });
    return () => {
      live = false;
    };
  }, [who, place]);

  useEffect(() => {
    if (who && changed.current) keep(who, place, text, reply);
  }, [who, place, text, reply]);

  const set = useCallback<Dispatch<SetStateAction<string>>>((next) => {
    changed.current = true;
    setText(next);
  }, []);
  const answer = useCallback<Dispatch<SetStateAction<ChatQuote | null>>>((next) => {
    changed.current = true;
    setReply(next);
  }, []);
  return [text, set, reply, answer];
}

/** Clears every draft from memory and the phone, at sign-out. */
export function forgetChatDrafts(): Promise<void> {
  drawer = null;
  reading = null;
  if (writeTimer !== null) clearTimeout(writeTimer);
  writeTimer = null;
  return store.remove(CHAT_DRAFTS_KEY).catch(() => undefined);
}

/** Forgets what is in memory, for tests, with the phone's storage to use in its place. */
export function resetChatDrafts(next: DeviceStore = deviceStore): void {
  store = next;
  drawer = null;
  reading = null;
  if (writeTimer !== null) clearTimeout(writeTimer);
  writeTimer = null;
}
