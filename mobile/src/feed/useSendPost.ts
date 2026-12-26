import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { ApiClient } from '../api/client';
import type { ApiError, ApiResult } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import type { Group } from '../groups/api';
import { useI18n } from '../i18n/I18nContext';
import { newestFirst } from '../messages/list';
import { listFriends } from '../play/api';
import { shownName } from '../social/format';
import { listedChats } from '../social/toWhom';

/** Somebody a post can be sent to: a friend, or a group the reader is in, by its name alone. */
export interface SendTo {
  userId: string;
  username: string;
  displayName: string | null;
  photoUrl: string | null;
  group: boolean;
}

/** Everybody a post can be sent to, who was written with lately first. Groups that could not be read are only missing. */
export async function readPeople(client: ApiClient): Promise<ApiResult<SendTo[]>> {
  const [friends, chats, groups] = await Promise.all([listFriends(client), listedChats(client), client.get<{ groups: Group[] }>('/me/groups')]);
  if (!friends.ok) return friends;
  const last = new Map(chats.map((c) => [c.userId, c.lastAt]));
  const rows = [
    ...friends.data.friends.map((f) => ({ at: last.get(f.userId), to: { userId: f.userId, username: f.username, displayName: f.displayName ?? null, photoUrl: f.avatarUrl ?? null, group: false } })),
    ...(groups.ok ? groups.data.groups : [])
      .filter((g) => g.archivedAt === null)
      .map((g) => ({ at: g.lastAt, to: { userId: g.id, username: '', displayName: g.name, photoUrl: g.photoUrl ?? null, group: true } })),
  ];
  return { ok: true, data: newestFirst(rows, (row) => row.at).map((row) => row.to) };
}

/** Sends `text` to one of them as a chat message. */
export const sendWords = (client: Pick<ApiClient, 'post'>, to: SendTo, text: string): Promise<ApiResult<unknown>> =>
  client.post(to.group ? `/groups/${to.userId}/chat` : `/chat/${to.userId}/messages`, { body: text });

/**
 * Sending `text` to friends and groups as a chat message: whom to, who was written with lately first, and how far each
 * has got, so it can go to several one after another. One the server did not take says why and can be tried again.
 * Nothing is read until `wanted`. The friends that could not be read are said as that, never as having none.
 */
export function useSendPost(
  text: string,
  wanted: boolean,
): {
  people: SendTo[] | null;
  unread: ApiError | null;
  readAgain: () => void;
  sent: Readonly<Record<string, 'sending' | 'sent'>>;
  send: (to: SendTo) => void;
  failed: ApiError | null;
  dismiss: () => void;
} {
  const { client } = useAuth();
  const { t } = useI18n();
  const [people, setPeople] = useState<SendTo[] | null>(null);
  const [unread, setUnread] = useState<ApiError | null>(null);
  const [round, setRound] = useState(0);
  const [sent, setSent] = useState<Record<string, 'sending' | 'sent'>>({});
  const [failed, setFailed] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void readPeople(client).then((read) => {
      if (!live) return;
      if (read.ok) setPeople(read.data);
      else setUnread(read.error);
    });
    return () => {
      live = false;
    };
  }, [client, wanted, round]);

  const send = async (to: SendTo): Promise<void> => {
    if (sent[to.userId]) return;
    setFailed(null);
    setSent((now) => ({ ...now, [to.userId]: 'sending' }));
    const res = await sendWords(client, to, text);
    if (!res.ok) {
      setSent(({ [to.userId]: _, ...rest }) => rest);
      setFailed(res.error);
      haptic('error');
      return;
    }
    haptic('tap');
    setSent((now) => ({ ...now, [to.userId]: 'sent' }));
    AccessibilityInfo.announceForAccessibility?.(t('share.sentTo', { name: shownName(to) }));
  };

  return {
    people,
    unread,
    readAgain: () => {
      setUnread(null);
      setRound((r) => r + 1);
    },
    sent,
    send: (to) => void send(to),
    failed,
    dismiss: () => setFailed(null),
  };
}
