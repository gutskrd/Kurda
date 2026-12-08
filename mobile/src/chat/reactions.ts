import { useCallback, useMemo, useRef, type Dispatch, type SetStateAction } from 'react';
import { applyReaction, myReaction, type MessageReaction, type MessageReactionCount, type ReactionChange } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { ApiError } from '../api/types';

/** What a thread's messages need for reacting and unsending. */
interface Actable {
  id: string;
  body: string | null;
  deleted?: boolean;
  unsent?: boolean;
  reactions?: MessageReactionCount[];
}

/** A message once its writer unsent it: in its place, with nothing of what it said. */
export function asUnsent<M extends Actable>(m: M): M {
  return { ...m, body: '', deleted: true, unsent: true, reactions: [] };
}

/** A group message a moderator removed: in its place, said to be removed rather than unsent. */
export function asRemoved<M extends Actable>(m: M): M {
  return { ...m, body: '', deleted: true, unsent: false, reactions: [] };
}

/**
 * Reacting to messages and unsending them in an open thread, direct or group, as on the website
 * (web/src/chat/useMessageActions.ts). Each change shows at once and is sent behind that; the server's answer settles
 * the chips, and a refusal puts the message back as it was and is handed to the thread to say why. Only the latest
 * tap on a message is settled by its answer, so quick taps never flicker. `live` and `unsentLive` apply what arrives
 * over the live connection, from the other side or the reader's other devices.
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
}): {
  react: (m: M, emoji: MessageReaction | null) => void;
  unsend: (m: M) => void;
  live: (messageId: string, change: ReactionChange) => void;
  unsentLive: (messageId: string) => void;
} {
  const { client } = useAuth();
  const taps = useRef(new Map<string, number>());

  const update = useCallback((id: string, next: (m: M) => M) => setMessages((list) => list.map((m) => (m.id === id ? next(m) : m))), [setMessages]);

  const react = useCallback(
    (m: M, emoji: MessageReaction | null) => {
      const had = myReaction(m.reactions);
      const tap = (taps.current.get(m.id) ?? 0) + 1;
      taps.current.set(m.id, tap);
      update(m.id, (x) => ({ ...x, reactions: applyReaction(x.reactions, { was: had, now: emoji, mine: true }) }));
      void client.put<{ reactions: MessageReactionCount[] }>(reactPath(m.id), { emoji }).then((res) => {
        if (taps.current.get(m.id) !== tap) return;
        if (res.ok) {
          update(m.id, (x) => (x.deleted ? x : { ...x, reactions: res.data.reactions }));
          return;
        }
        update(m.id, (x) => (x.deleted ? x : { ...x, reactions: applyReaction(x.reactions, { was: emoji, now: had, mine: true }) }));
        onRefused(res.error);
      });
    },
    [client, onRefused, reactPath, update],
  );

  const unsend = useCallback(
    (m: M) => {
      update(m.id, asUnsent);
      void client.delete(unsendPath(m.id)).then((res) => {
        if (res.ok) return;
        // back as it was, words and all, and the thread says why
        update(m.id, () => m);
        onRefused(res.error);
      });
    },
    [client, onRefused, unsendPath, update],
  );

  const live = useCallback(
    (messageId: string, change: ReactionChange) => update(messageId, (x) => (x.deleted ? x : { ...x, reactions: applyReaction(x.reactions, change) })),
    [update],
  );
  const unsentLive = useCallback((messageId: string) => update(messageId, asUnsent), [update]);

  return useMemo(() => ({ react, unsend, live, unsentLive }), [react, unsend, live, unsentLive]);
}
