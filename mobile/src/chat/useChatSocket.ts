import { useCallback } from 'react';
import type { ChatMessageExtras, MessageMark } from '@kurda/shared';
import { useRealtimeListener } from '../realtime/RealtimeProvider';
import { isChatEvent } from '../realtime/events';

/** DM events pushed on the user channel. */
export interface ChatEvent {
  type: 'dm' | 'dm_read' | 'dm_typing' | 'dm_delivered' | 'dm_reaction' | 'dm_unsent' | 'dm_background';
  from?: string;
  by?: string;
  /** A reaction or an unsend: the other side of the chat, as `from` is whoever reacted or unsent. */
  to?: string;
  messageId?: string;
  /** The chat's background changed: the other person in it. */
  with?: string;
  /** A reaction put on (null: taken off), and the one it replaced. */
  emoji?: MessageMark | null;
  was?: MessageMark | null;
  /** The face with it, where this reader may see it. */
  face?: string | null;
  faceId?: string | null;
  /** A gift or a game card has no text (`body` null) and says what it is in `kind`. */
  message?: { id: string; senderId: string; body: string | null; createdAt: string } & Partial<ChatMessageExtras>;
}

/**
 * DM events (new messages, receipts, typing, reactions, unsending) as they arrive on your own channel, over the shared connection
 * (RealtimeProvider). Receive-only; messages are sent over HTTP.
 */
export function useChatSocket(onEvent: (event: ChatEvent) => void): void {
  useRealtimeListener(
    useCallback(
      (event, room) => {
        if (isChatEvent(event, room)) onEvent(event as unknown as ChatEvent);
      },
      [onEvent],
    ),
  );
}
