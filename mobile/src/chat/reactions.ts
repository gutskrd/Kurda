import { useCallback, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  applyFace,
  applyReaction,
  myReaction,
  type MessageFace,
  type MessageMark,
  type MessageReactionCount,
  type MessageReactionPut,
  type ReactionChange,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { ApiError } from '../api/types';
import { answer } from '../roj/faces';
import { useAnswering, type Answering } from '../roj/useAnswering';
import { showNotice } from '../theme/notice';
import { showSnack } from '../theme/snack';
import { useSteady } from '../theme/useSteady';
import { dropVoice } from './voice/files';

/** What a thread's messages need for reacting and unsending. */
interface Actable {
  id: string;
  body: string | null;
  deleted?: boolean;
  unsent?: boolean;
  reactions?: MessageReactionCount[];
  faces?: MessageFace[];
}

/** A message once its writer unsent it: in its place, with nothing of what it said. */
export function asUnsent<M extends Actable>(m: M): M {
  return { ...m, body: '', deleted: true, unsent: true, reactions: [], faces: [] };
}

/** A group message a moderator removed: in its place, said to be removed rather than unsent. */
export function asRemoved<M extends Actable>(m: M): M {
  return { ...m, body: '', deleted: true, unsent: false, reactions: [], faces: [] };
}

/** A reaction as it arrives over the live connection: whose, and the face with it where this reader may see it. */
export interface LiveReaction extends Pick<ReactionChange, 'was' | 'now'> {
  userId: string;
  face?: string | null;
  faceId?: string | null;
}

export interface MessageActions<M> {
  /** A reaction chosen in a message's menu: sent, taken off again, or its face taken first. */
  pick: (m: M, mark: MessageMark) => void;
  takeOff: (m: M) => void;
  /** The faces, and the one being taken for a message. */
  answering: Answering<M, MessageMark>;
  /** One of the reader's own faces was deleted, and goes from every message it stood under. */
  faceGone: (mark: MessageMark) => void;
  /** The message whose reactions are looked through. */
  asking: M | null;
  ask: (m: M | null) => void;
  unsend: (m: M) => void;
  live: (messageId: string, change: LiveReaction) => void;
  unsentLive: (messageId: string) => void;
}

/**
 * Reacting to messages and unsending them in an open thread, direct or group. A reaction carries the reader's own face
 * where they made one, as on a day or a post (roj/faces.ts). Each change shows at once and is sent behind that; the
 * server's answer settles it, and a refusal puts the message back as it was and is handed to the thread to say why.
 * `live` and `unsentLive` apply what arrives over the live connection, from others or the reader's other devices.
 */
export function useMessageActions<M extends Actable>({
  setMessages,
  reactPath,
  unsendPath,
  onRefused,
}: {
  setMessages: Dispatch<SetStateAction<M[]>>;
  reactPath: (messageId: string) => string;
  unsendPath: (messageId: string) => string;
  onRefused: (error: ApiError) => void;
}): MessageActions<M> {
  const { client, user } = useAuth();
  const me = user?.id ?? '';
  /** How many answers of the reader's are still on their way to each message. */
  const sending = useRef(new Map<string, number>());
  const [asking, ask] = useState<M | null>(null);

  const update = useCallback((id: string, next: (m: M) => M) => setMessages((list) => list.map((m) => (m.id === id && !m.deleted ? next(m) : m))), [setMessages]);

  const answering = useAnswering<M, MessageMark>({
    once: true,
    chosen: (m) => myReaction(m.reactions),
    send: async (sender, m, mark, how) => {
      const { id } = m;
      const count = (by: number): void => void sending.current.set(id, (sending.current.get(id) ?? 0) + by);
      count(1);
      const said = await answer<MessageMark, MessageReactionPut>(
        sender,
        {
          id,
          path: reactPath(id),
          reaction: myReaction(m.reactions),
          reactionFace: m.faces?.find((f) => f.userId === me)?.face ?? null,
          note: (now, face) =>
            update(id, (x) => ({
              ...x,
              reactions: applyReaction(x.reactions, { was: null, now, mine: true }),
              faces: applyFace(x.faces, me, now && { reaction: now, face, faceId: null }),
            })),
        },
        mark,
        how,
      );
      count(-1);
      const { put, stands } = said;
      if (stands && put) update(id, (x) => ({ ...x, reactions: put.reactions, faces: put.reactionFace && put.reaction ? applyFace(put.faces, me, { reaction: put.reaction, face: put.reactionFace, faceId: null }) : put.faces }));
      if (!said.refused) return said;
      onRefused(said.refused);
      return {};
    },
    say: (text, wrong) => (wrong ? showNotice(text) : showSnack({ text })),
  });
  const pick = useSteady(answering.pick);
  const takeOff = useSteady(answering.takeOff);

  const faceGone = useCallback(
    (mark: MessageMark) => setMessages((list) => list.map((m) => (m.faces?.some((f) => f.userId === me && f.reaction === mark) ? { ...m, faces: applyFace(m.faces, me, null) } : m))),
    [me, setMessages],
  );

  const unsend = useCallback(
    (m: M) => {
      update(m.id, asUnsent);
      void client.delete(unsendPath(m.id)).then((res) => {
        if (res.ok) return void dropVoice(m.id);
        // back as it was, words and all, and the thread says why
        setMessages((list) => list.map((x) => (x.id === m.id ? m : x)));
        onRefused(res.error);
      });
    },
    [client, onRefused, setMessages, unsendPath, update],
  );

  const live = useCallback(
    (messageId: string, { userId, was, now, face = null, faceId = null }: LiveReaction) => {
      const mine = userId === me;
      // The echo of an answer given here: the server's own word on it, or a later answer, is on its way.
      if (mine && (sending.current.get(messageId) ?? 0) > 0) return;
      update(messageId, (x) => {
        // Shown already, with the picture that is on this phone.
        if (mine && myReaction(x.reactions) === now) return x;
        return { ...x, reactions: applyReaction(x.reactions, { was, now, mine }), faces: applyFace(x.faces, userId, now && { reaction: now, face, faceId }) };
      });
    },
    [me, update],
  );
  const unsentLive = useCallback(
    (messageId: string) => {
      update(messageId, asUnsent);
      void dropVoice(messageId);
    },
    [update],
  );

  return useMemo(
    () => ({ pick, takeOff, answering, faceGone, asking, ask, unsend, live, unsentLive }),
    [pick, takeOff, answering, faceGone, asking, unsend, live, unsentLive],
  );
}
