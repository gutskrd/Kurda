import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { ROJ_NOW, isRojReaction, type NewRojReaction, type RojFace, type RojItem, type RojMark, type RojReaction, type RojReactionPut } from '@kurda/shared';
import { describeError, notReached } from '../api/errors';
import type { PickedPicture } from '../composer/picked';
import { uploadPicture } from '../composer/upload';
import { deviceStore } from '../keyboard/deviceStore';
import type { Sender } from './sending';
import { noteReaction } from './store';

/**
 * The reader's own faces, one for each reaction, and answering a day with them. An answer shows at once and goes up
 * behind whatever comes next, one after the other, so the server hears them in the order they were given. A face that
 * found no connection stays in its place and goes along with the next tap on it.
 */

interface Held {
  /** whose faces these are; another account's are never shown */
  userId: string | null;
  read: boolean;
  kept: readonly RojFace[];
  /** Taken, and not with the server yet. */
  taken: Readonly<Partial<Record<RojReaction, PickedPicture>>>;
  /** Sent as the emoji alone, because its owner chose to show no face for it. */
  plain: readonly RojReaction[];
}

const NOBODY: Held = { userId: null, read: false, kept: [], taken: {}, plain: [] };
const PLAIN_MARKS = 'hevalo_roj_plain_v1';

let held: Held = NOBODY;
const listeners = new Set<() => void>();
const set = (next: Held): void => {
  held = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const mineOf = (userId: string): Held => (held.userId === userId ? held : { ...NOBODY, userId });

/** What a tap on a mark does: send the face, send the emoji alone, or take the picture first. */
export type FaceWay = 'face' | 'plain' | 'take';

export interface FacesNow {
  /** The face that goes with a mark, or null for the emoji alone. */
  face: (mark: RojMark) => string | null;
  /** The kept one's id, once the server has it. */
  id: (mark: RojMark) => string | null;
  checking: (mark: RojMark) => boolean;
  way: (mark: RojMark) => FaceWay;
  /** Its owner chose to send this one as the emoji alone. */
  plain: (mark: RojMark) => boolean;
}

function facesOf(state: Held): FacesNow {
  const kept = (mark: RojMark): RojFace | undefined => state.kept.find((f) => f.reaction === mark);
  const taken = (mark: RojMark): PickedPicture | undefined => (mark === ROJ_NOW ? undefined : state.taken[mark]);
  const face = (mark: RojMark): string | null => taken(mark)?.uri ?? kept(mark)?.picture ?? null;
  return {
    face,
    id: (mark) => kept(mark)?.id ?? null,
    checking: (mark) => kept(mark)?.checking ?? false,
    way: (mark) => {
      if (mark === ROJ_NOW) return 'take';
      if (face(mark)) return 'face';
      // Before they are read, the server is left to use the face it has.
      return !state.read || state.plain.includes(mark) ? 'plain' : 'take';
    },
    plain: (mark) => isRojReaction(mark) && state.plain.includes(mark) && !face(mark),
  };
}

async function readFaces({ client, userId }: Pick<Sender, 'client' | 'userId'>): Promise<void> {
  const [res, raw] = await Promise.all([client.get<{ faces: RojFace[] }>('/roj/faces'), deviceStore.get(PLAIN_MARKS)]);
  if (!res.ok) return;
  set({ ...mineOf(userId), read: true, kept: res.data.faces ?? [], plain: plainIn(raw, userId) });
}

function plainIn(raw: string | null, userId: string): RojReaction[] {
  try {
    const was = JSON.parse(raw ?? 'null') as { userId?: string; marks?: unknown[] } | null;
    return was?.userId === userId ? (was.marks ?? []).filter(isRojReaction) : [];
  } catch {
    return [];
  }
}

function setPlain(userId: string, mark: RojReaction, plain: boolean): void {
  const mine = mineOf(userId);
  if (mine.plain.includes(mark) === plain) return;
  const marks = plain ? [...mine.plain, mark] : mine.plain.filter((m) => m !== mark);
  set({ ...mine, plain: marks });
  void deviceStore.set(PLAIN_MARKS, JSON.stringify({ userId, marks }));
}

const without = (mark: RojReaction): Held['taken'] => Object.fromEntries(Object.entries(held.taken).filter(([m]) => m !== mark));

/** What the server last said about a day while answers to it are under way, to go back to when one is refused. */
const known = new Map<string, { reaction: RojMark | null; face: string | null }>();
const latest = new Map<string, number>();
let turns = 0;
let queue: Promise<unknown> = Promise.resolve();

export interface Answered {
  /** Why it did not go through, in words for the reader. */
  error?: string;
  /** A person looks at the picture before the friend sees it. */
  checking?: boolean;
}

/** Answers a day: with the face there is or a new `shot`, with the emoji alone (`plain`), or, with null, takes the answer off. */
export function answerRoj(sender: Sender, item: RojItem, mark: RojMark | null, { shot, plain = false }: { shot?: PickedPicture; plain?: boolean } = {}): Promise<Answered> {
  const { id } = item;
  turns += 1;
  const turn = turns;
  latest.set(id, turn);
  if (!known.has(id)) known.set(id, { reaction: item.reaction, face: item.reactionFace ?? null });
  if (isRojReaction(mark)) {
    if (shot) {
      set({ ...mineOf(sender.userId), taken: { ...mineOf(sender.userId).taken, [mark]: shot } });
      setPlain(sender.userId, mark, false);
    } else if (plain && !facesOf(mineOf(sender.userId)).face(mark)) setPlain(sender.userId, mark, true);
  }
  const picture = shot ?? (isRojReaction(mark) && !plain ? mineOf(sender.userId).taken[mark] : undefined);
  noteReaction(id, mark, picture?.uri ?? (mark && !plain ? facesOf(mineOf(sender.userId)).face(mark) : null));

  const run = queue.then(async (): Promise<Answered> => {
    // Changed again since: only a face to be kept still has to go up.
    if (latest.get(id) !== turn && !(picture && isRojReaction(mark))) return {};
    const said = await tell(sender, id, mark, picture, plain);
    if (latest.get(id) === turn) {
      const now = known.get(id);
      if (said.error !== undefined && now) noteReaction(id, now.reaction, now.face);
      known.delete(id);
      latest.delete(id);
    }
    return said;
  });
  queue = run.catch(() => undefined);
  return run;
}

async function tell({ client, userId, t, locale }: Sender, id: string, mark: RojMark | null, picture: PickedPicture | undefined, plain: boolean): Promise<Answered> {
  const body: NewRojReaction = { emoji: mark, ...(plain ? { plain } : {}) };
  /** The face is of no use any more: refused, or with the server now. */
  const letGo = (): void => {
    if (isRojReaction(mark) && held.userId === userId && held.taken[mark] === picture) set({ ...held, taken: without(mark) });
  };
  if (picture) {
    const up = await uploadPicture(client, { uri: picture.uri, contentType: picture.contentType, use: 'face' }, t, () => undefined, undefined, locale);
    if (!up.ok) {
      if (!up.offline) letGo();
      return { error: up.error };
    }
    body.pictureKey = up.mediaKey;
  }
  const res = await client.put<RojReactionPut>(`/roj/${id}/reaction`, body);
  if (!res.ok) {
    if (picture && !notReached(res.error)) letGo();
    return { error: describeError(res.error, t) };
  }
  known.set(id, { reaction: res.data.reaction, face: picture?.uri ?? res.data.reactionFace });
  const { kept } = res.data;
  if (kept && held.userId === userId) {
    // The picture on the phone is there already, so the round does not go empty while the same one loads.
    set({ ...held, kept: [...held.kept.filter((f) => f.reaction !== kept.reaction), { ...kept, picture: picture?.uri ?? kept.picture }] });
  }
  if (picture) letGo();
  return { checking: res.data.checking };
}

/** The emoji alone is no longer what its owner wants for a mark: the next tap on it takes a picture. */
export function forgetPlain({ userId }: Pick<Sender, 'userId'>, mark: RojMark): void {
  if (isRojReaction(mark)) setPlain(userId, mark, false);
}

/** Deletes a kept face: every day it stands on goes back to the emoji. */
export async function deleteFace({ client, userId, t }: Sender, mark: RojMark): Promise<string | null> {
  if (!isRojReaction(mark)) return null;
  const id = facesOf(mineOf(userId)).id(mark);
  if (id) {
    const res = await client.delete(`/roj/faces/${id}`);
    if (!res.ok && res.error.status !== 404) return describeError(res.error, t);
  }
  if (held.userId === userId) set({ ...held, kept: held.kept.filter((f) => f.reaction !== mark), taken: without(mark) });
  return null;
}

/** The reader's faces, read when a friend's day opens. */
export function useFaces(sender: Sender | null): FacesNow {
  const state = useSyncExternalStore(subscribe, () => held);
  const userId = sender?.userId ?? null;
  const client = sender?.client;
  useEffect(() => {
    if (client && userId) void readFaces({ client, userId });
  }, [client, userId]);
  return useMemo(() => facesOf(userId && state.userId === userId ? state : NOBODY), [state, userId]);
}

/** For tests: as if the app had just been opened. */
export function resetFaces(): void {
  known.clear();
  latest.clear();
  queue = Promise.resolve();
  set(NOBODY);
}
