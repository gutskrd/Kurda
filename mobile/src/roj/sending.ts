import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import type { RojCard, RojCorner, RojGround, RojItem, RojKind, RojPage, RojWho } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { Translate } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import type { PickedPicture } from '../composer/picked';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore } from '../keyboard/deviceStore';
import { useBackOnline } from '../net/backOnline';
import { useIsOnline } from '../net/useNetworkStatus';
import { showSnack } from '../theme/snack';
import type { Film } from './film/films';
import { layersOf, type Thing } from './make';
import { nothingKept, shareRoj, type Kept, type RojDraft } from './share';
import { noteShared, readRoj, stillMaking } from './store';

/**
 * Days on their way up. Share closes the camera at once and the day goes up behind whatever comes next, one after the
 * other, while its owner's face on Home shows how far it is. One that lost its connection goes on by itself when the
 * connection is back, also after the app was closed; one that was refused waits there with the reason. While Undo is
 * offered nothing of it has left the phone.
 */

/** A painted card as it looks here, and the lesson or chapter the server makes it from. */
export interface MadeCard {
  id?: string;
  card: RojCard;
}

/** A day as it was made, which is enough to share it or to open it again. */
export interface Made {
  kind: RojKind;
  card?: MadeCard | null;
  view: PickedPicture | null;
  face: PickedPicture | null;
  film?: Film;
  /** The face is the large one. */
  swapped: boolean;
  corner: RojCorner;
  ground: RojGround;
  things: readonly Thing[];
  /** The words that are the photo's other side. */
  page?: RojPage;
  /** Who it is for; friends where it was made before that was asked. */
  who?: RojWho;
}

export interface Sending {
  id: number;
  made: Made;
  /** When Share was pressed. */
  at: number;
  /** How much of its pictures or its video is up, 0 to 1. */
  sent: number;
  /** Why it stopped; null while it is going or waiting its turn. */
  error: string | null;
  /** It stopped for want of a connection, and goes on by itself once there is one. */
  offline: boolean;
  /** Undo is still offered, and it goes once that is gone. */
  held?: boolean;
  kept: Kept;
}

/** Who shares, and how to say what went wrong. */
export interface Sender {
  client: ApiClient;
  userId: string;
  t: Translate;
  locale: string;
  /** The account is private, so what is for everyone is for its followers. */
  closed?: boolean;
}

const KEY = 'hevalo_roj_sending_v1';
/** A day older than this no longer goes up by itself: its owner says whether it still should. */
const FRESH_MS = 60 * 60 * 1000;
/** And after a day it is let go of. */
const KEPT_MS = 24 * FRESH_MS;

interface Held {
  userId: string | null;
  jobs: readonly Sending[];
}

let held: Held = { userId: null, jobs: [] };
let going = false;
let restored = false;
let lastId = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const set = (next: Held): void => {
  held = next;
  for (const listener of listeners) listener();
};

/** Kept on the phone until it is up, so closing the app loses nothing. */
function save(): void {
  if (held.jobs.length === 0) return void deviceStore.remove(KEY);
  const jobs = held.jobs.map(({ made, at, kept }) => ({ made, at, kept: { ...kept, keys: [...kept.keys] } }));
  void deviceStore.set(KEY, JSON.stringify({ userId: held.userId, jobs }));
}

const change = (id: number, to: Partial<Sending>): void => set({ ...held, jobs: held.jobs.map((job) => (job.id === id ? { ...job, ...to } : job)) });
const without = (id: number): void => {
  set({ ...held, jobs: held.jobs.filter((job) => job.id !== id) });
  save();
};

/** The two pictures as they stand on the screen: the large one, and a Rûbirû's small one, unless a page has taken its place. */
export function draftOf({ kind, card = null, view, face, film, swapped, corner, ground, things, page, who }: Made): RojDraft {
  const [large, small] = swapped && face !== null ? [face, view] : [view, face];
  const sides = page ? ({ kind: 'photo', picture: large, face: null } as const) : { kind, picture: large, face: small };
  return { ...sides, card, film: film ?? null, ground, layers: layersOf(things, page || kind === 'rubiru' ? corner : undefined, page), ...(who ? { who } : {}) };
}

/** Sends what waits, the oldest first, until nothing is left that can go. */
async function go(sender: Sender): Promise<void> {
  if (going) return;
  going = true;
  try {
    for (;;) {
      const job = held.userId === sender.userId ? held.jobs.find((j) => j.error === null && !j.held) : undefined;
      if (!job) return;
      const wanted = (): boolean => held.jobs.some((j) => j.id === job.id);
      const res = await shareRoj({
        client: sender.client,
        draft: draftOf(job.made),
        kept: job.kept,
        since: job.at,
        t: sender.t,
        locale: sender.locale,
        onProgress: (sent) => change(job.id, { sent }),
        wanted,
      });
      if (!wanted()) continue;
      if (res.ok) {
        arrived(sender, res.item);
        without(job.id);
      } else {
        change(job.id, { error: res.error ?? '', offline: res.offline === true, sent: 0 });
        save();
        // What stopped this one would stop the next one too.
        if (res.offline) return;
      }
    }
  } finally {
    going = false;
  }
}

/** A video is made ready in some seconds, and its owner's row is read again around then. */
const READY_AROUND_MS = [8_000, 20_000, 60_000] as const;

function arrived(sender: Sender, item: RojItem | null): void {
  if (item) noteShared(sender.userId, item);
  else void readRoj(sender.client, sender.userId);
  if (item?.making) {
    for (const ms of READY_AROUND_MS) setTimeout(() => stillMaking(item.id) && void readRoj(sender.client, sender.userId), ms);
  }
  // Another one that can still be taken back keeps the place its Undo stands in.
  if (held.jobs.some((job) => job.held)) return;
  showSnack({ text: sender.t(item?.making ? 'roj.film.making' : item?.checking ? 'roj.checking' : item?.who?.audience === 'everyone' ? (sender.closed ? 'roj.make.sharedFollowers' : 'roj.make.sharedAll') : 'roj.make.shared'), icon: 'check' });
}

/** Shares a day. With `undo` it waits while Undo is offered; pressed, the day is taken back and `undo` opens it again. */
export function sendRoj(sender: Sender, made: Made, undo?: () => void): void {
  const mine = held.userId === sender.userId ? held.jobs : [];
  lastId += 1;
  const id = lastId;
  set({ userId: sender.userId, jobs: [...mine, { id, made, at: Date.now(), sent: 0, error: null, offline: false, held: undo !== undefined, kept: nothingKept() }] });
  save();
  if (undo) offerUndo(sender, id, undo);
  else void go(sender);
}

/** Longer than the offer ever stays, for a phone that never showed it. */
const HELD_AT_MOST_MS = 60 * 1000;

/** Holds a day until its offer has left the screen. A phone put away takes it as gone, or the day would wait for the next look. */
function offerUndo(sender: Sender, id: number, undo: () => void): void {
  const letGo = (): void => {
    clearTimeout(atMost);
    away.remove();
    change(id, { held: false });
    void go(sender);
  };
  const atMost = setTimeout(letGo, HELD_AT_MOST_MS);
  const away = AppState.addEventListener('change', (state) => {
    if (state === 'background') letGo();
  });
  const takenBack = (): void => {
    if (!held.jobs.some((job) => job.id === id)) return;
    without(id);
    undo();
  };
  showSnack({ text: sender.t('roj.make.sending'), icon: 'send', action: { label: sender.t('common.undo'), onPress: takenBack }, onGone: letGo });
}

export function sendAgain(sender: Sender, id: number): void {
  change(id, { error: null, offline: false, sent: 0 });
  void go(sender);
}

/** Thrown away, or taken back to be changed; what is already up is cleared by the server after a day. */
export const takeBack = (id: number): void => without(id);

/** The connection is back: what only waited for it goes on. */
function goOn(sender: Sender): void {
  if (held.userId !== sender.userId) return;
  set({ ...held, jobs: held.jobs.map((job) => (job.offline ? { ...job, error: null, offline: false } : job)) });
  void go(sender);
}

/** What was still on its way when the app was closed. */
async function restore(sender: Sender): Promise<void> {
  if (restored) return;
  restored = true;
  const raw = await deviceStore.get(KEY);
  if (!raw) return;
  try {
    const was = JSON.parse(raw) as { userId: string; jobs: { made: Made; at: number; kept: { checked: boolean; asked: boolean; keys: [string, string][] } }[] };
    if (was.userId !== sender.userId) return void deviceStore.remove(KEY);
    const now = Date.now();
    const jobs = was.jobs
      .filter(({ at }) => now - at < KEPT_MS)
      .map(({ made, at, kept }): Sending => {
        lastId += 1;
        const fresh = now - at < FRESH_MS;
        return { id: lastId, made, at, sent: 0, error: fresh ? null : '', offline: false, kept: { ...kept, keys: new Map(kept.keys) } };
      });
    set({ userId: sender.userId, jobs: [...jobs, ...(held.userId === sender.userId ? held.jobs : [])] });
    save();
    void go(sender);
  } catch {
    // Not what this version writes: there is nothing to go on with.
    void deviceStore.remove(KEY);
  }
}

/** Signed out, or posts switched off: nothing of theirs goes up any more. */
export function forgetSending(): void {
  if (held.jobs.length > 0) void deviceStore.remove(KEY);
  if (held.jobs.length > 0 || held.userId !== null) set({ userId: null, jobs: [] });
}

/** For tests: as if the app had just been opened. */
export function resetSending(): void {
  set({ userId: null, jobs: [] });
  going = false;
  restored = false;
}

export function useSender(): Sender | null {
  const { client, user } = useAuth();
  const { t, locale } = useI18n();
  const userId = user && !user.guest ? user.id : null;
  const closed = user?.privateAccount === true && user.knownAdult === true;
  return useMemo(() => (userId ? { client, userId, t, locale, closed } : null), [client, userId, t, locale, closed]);
}

/** The reader's own days on their way, the oldest first. */
export function useSending(): readonly Sending[] {
  const { user } = useAuth();
  const state = useSyncExternalStore(subscribe, useCallback(() => held, []));
  return user && state.userId === user.id ? state.jobs : NONE;
}
const NONE: readonly Sending[] = [];

/** Keeps them going: picks up what an earlier visit left, and goes on when the connection comes back. */
export function useKeepSending(open: boolean): void {
  const sender = useSender();
  const online = useIsOnline();
  const latest = useRef(sender);
  useEffect(() => {
    latest.current = sender;
  }, [sender]);
  const userId = sender?.userId ?? null;
  useEffect(() => {
    if (!open || !userId) forgetSending();
    else if (latest.current) void restore(latest.current);
  }, [open, userId]);
  useEffect(() => {
    if (online && latest.current) goOn(latest.current);
  }, [online]);
  // Also where the phone had its connection all along and only Hevalo could not be reached.
  useBackOnline(() => latest.current && goOn(latest.current));
}
