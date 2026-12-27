import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ChatBackground, ChatBackgroundLook, ChatKind, OwnChatBackground } from '@kurda/shared';
import type { ApiClient } from '../../api/client';
import { useSayNotSaved } from '../../api/optimistic';
import { useAuth } from '../../auth/AuthContext';
import { onAccountChange } from '../../auth/accountReset';
import type { PickedPicture } from '../../composer/picked';
import { readyToSend } from '../../composer/readyToSend';
import { uploadPicture } from '../../composer/upload';
import { useI18n } from '../../i18n/I18nContext';
import { deviceStore } from '../../keyboard/deviceStore';
import { showNotice } from '../../theme/notice';

/**
 * The backgrounds of chats, one to a chat and the same for everybody in it (api chat/backgrounds.ts). A chat brings its
 * own with its messages and asks again when it hears of a change. This phone keeps a copy, so that a chat opens with
 * its background before the server has answered.
 */

export type ChatWhich = { chat: ChatKind; id: string };
/** A chat with what it is called, so that it can be named among the three. */
export type ChatWith = Omit<OwnChatBackground, 'look'>;
type Held = Readonly<Record<string, ChatBackground>>;

/** How many chats' backgrounds this phone remembers; the oldest go first. */
const REMEMBERED = 60;

let whose: string | null = null;
let held: Held = {};
let opened: Promise<void> | null = null;
const watching = new Set<() => void>();

const storeOf = (userId: string): string => `hevalo_chat_grounds_v2.${userId}`;
const keyOf = (of: ChatWhich): string => `${of.chat}:${of.id}`;

function show(next: Held): void {
  held = next;
  watching.forEach((tell) => tell());
}

/** Shows a background behind one chat, or the plain page. */
function place(of: ChatWhich, ground: ChatBackground | null): void {
  const others = Object.entries(held).filter(([key]) => key !== keyOf(of));
  show(Object.fromEntries(ground ? [...others, [keyOf(of), ground]] : others));
}

const isOnPhone = (uri: string | null): uri is string => uri !== null && !/^https?:/.test(uri);

/** What a chat has now, as the server says. */
export function holdGround(of: ChatWhich, now: ChatBackground | null | undefined): void {
  // An older server says nothing of it.
  if (!whose || now === undefined) return;
  const was = held[keyOf(of)];
  if (!was && !now) return;
  // A photo just sent is on the phone already, so it does not go while the same one loads.
  const next = now && was && was.id === now.id && isOnPhone(was.photo) ? { ...now, photo: was.photo } : now;
  if (next && JSON.stringify(next) === JSON.stringify(was)) return;
  place(of, next);
  // A photo that is being checked has a link that ends, so it is asked for again instead.
  const lasting = Object.entries(held).filter(([, one]) => !one.checking && !isOnPhone(one.photo));
  void deviceStore.set(storeOf(whose), JSON.stringify(Object.fromEntries(lasting.slice(-REMEMBERED))));
}

/** What this phone kept from last time. */
function open(userId: string): Promise<void> {
  if (whose !== userId) {
    closeGrounds();
    whose = userId;
  }
  return (opened ??= deviceStore.get(storeOf(userId)).then((raw) => {
    if (!raw || whose !== userId) return;
    try {
      show({ ...(JSON.parse(raw) as Held), ...held });
    } catch {
      // Unreadable: the server's word is on its way.
    }
  }));
}

/** Another person is at the app: nothing of this one's is shown to them. */
export function closeGrounds(): void {
  whose = null;
  opened = null;
  show({});
}
onAccountChange(closeGrounds);

const watch = (tell: () => void): (() => void) => {
  watching.add(tell);
  return () => watching.delete(tell);
};

/** The background of one chat; null for the plain page. */
export function useChatGround(of: ChatWhich): ChatBackground | null {
  const { user } = useAuth();
  const userId = user?.id;
  useEffect(() => {
    if (userId) void open(userId);
  }, [userId]);
  return useSyncExternalStore(watch, () => held[keyOf(of)]) ?? null;
}

/** Reads the background of a chat again: somebody in it has just changed it. */
export async function readGround(client: ApiClient, of: ChatWhich): Promise<void> {
  const res = await client.get<{ background: ChatBackground | null }>(`/chat-backgrounds/${of.chat}/${of.id}`);
  if (res.ok) holdGround(of, res.data.background);
}

/** Done, refused, or three chats have one already and one of them has to go first. */
export type GroundPut = 'done' | 'refused' | 'full';

export interface GroundChanges {
  /** The chats this person has one on; null until the server has said. */
  own: readonly OwnChatBackground[] | null;
  /** Puts one behind a chat, a ready-made one at once and a photo as soon as it is up. */
  put: (chat: ChatWith, look: ChatBackgroundLook, photo?: PickedPicture) => Promise<GroundPut>;
  takeOff: (chat: ChatWhich) => Promise<boolean>;
}

type Changed = { background: ChatBackground | null; own: OwnChatBackground[] };

/** Changing the background of a chat. `on` once somebody is about to: only then is it asked which chats have one. */
export function useGroundChanges(on: boolean): GroundChanges {
  const { client, user } = useAuth();
  const { t, locale } = useI18n();
  const sayNotSaved = useSayNotSaved();
  const [own, setOwn] = useState<readonly OwnChatBackground[] | null>(null);

  const readOwn = useCallback(async (): Promise<void> => {
    const res = await client.get<{ own: OwnChatBackground[] }>('/me/chat-backgrounds');
    if (res.ok) setOwn(res.data.own);
  }, [client]);
  useEffect(() => {
    if (on) void readOwn();
  }, [on, readOwn]);

  return useMemo<GroundChanges>(
    () => ({
      own,
      put: async (chat, look, photo) => {
        if (!user) return 'refused';
        const was = held[keyOf(chat)] ?? null;
        const sent = photo ? await readyToSend(photo) : null;
        place(chat, { id: '', look, photo: sent?.uri ?? null, checking: false, by: { id: user.id, name: user.displayName ?? user.username }, mayTakeOff: true });
        const body: { look: ChatBackgroundLook; imageMediaId?: string } = { look };
        if (sent) {
          const up = await uploadPicture(client, { uri: sent.uri, contentType: sent.contentType, use: 'chat' }, t, () => undefined, undefined, locale);
          if (!up.ok) {
            place(chat, was);
            showNotice(up.error);
            return 'refused';
          }
          body.imageMediaId = up.mediaKey;
        }
        const res = await client.put<Changed>(`/chat-backgrounds/${chat.chat}/${chat.id}`, body);
        if (!res.ok) {
          place(chat, was);
          if (res.error.code !== 'CHAT_BACKGROUND_FULL') {
            sayNotSaved(res.error);
            return 'refused';
          }
          await readOwn();
          return 'full';
        }
        setOwn(res.data.own);
        const { background } = res.data;
        if (background && sent) place(chat, { ...background, photo: sent.uri });
        holdGround(chat, background);
        return 'done';
      },
      takeOff: async (chat) => {
        const was = held[keyOf(chat)] ?? null;
        place(chat, null);
        const res = await client.delete<Changed>(`/chat-backgrounds/${chat.chat}/${chat.id}`);
        place(chat, was);
        if (!res.ok) {
          sayNotSaved(res.error);
          return false;
        }
        setOwn(res.data.own);
        // Somebody may have put another there in the meantime.
        holdGround(chat, res.data.background);
        return true;
      },
    }),
    [client, locale, own, readOwn, sayNotSaved, t, user],
  );
}
