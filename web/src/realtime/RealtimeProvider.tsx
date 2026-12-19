import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { API_URL } from '../lib/config';
import { RealtimeClient } from './RealtimeClient';
import type { RealtimeEventEnvelope, RealtimeState, TypingTarget } from './events';

/**
 * App-wide realtime context, connected while signed in. Only the tab holding the `hevalo-realtime` Web Lock opens the
 * socket, fanning events out to other tabs over a BroadcastChannel; without Web Locks each tab connects, and the
 * client's 4001 cooldown keeps them from fighting.
 *
 * Rooms beyond `user:<id>` are joined through the leader's socket: each tab announces the rooms it wants, and the
 * leader joins the union and leaves the rest. Tabs re-announce on `hello`, so a new leader or tab reconciles. A typing
 * ping from another tab goes through the leader's socket the same way.
 */
interface RealtimeContextValue {
  state: RealtimeState;
  /** Subscribes to one event type; returns an unsubscribe function. */
  onEvent: (type: string, handler: (envelope: RealtimeEventEnvelope) => void) => () => void;
  /** Ref-counted room join for this tab; returns the matching leave. */
  joinRoom: (room: string) => () => void;
  /** Sends a typing ping over the socket; false when it is not open, for the caller to use HTTP. */
  sendTyping: (target: TypingTarget) => boolean;
}

const RealtimeCtx = createContext<RealtimeContextValue | null>(null);

type EventHandler = (envelope: RealtimeEventEnvelope) => void;

/** BroadcastChannel message shapes for cross-tab coordination. */
type BcMessage =
  | { k: 'event'; env: RealtimeEventEnvelope }
  | { k: 'state'; s: RealtimeState }
  | { k: 'rooms'; tabId: string; rooms: string[] }
  | { k: 'typing'; target: TypingTarget }
  | { k: 'hello' };

/** A typing target as another tab posted it, rebuilt from its id alone so the channel carries nothing else to the socket. */
function typingTargetOf(value: unknown): TypingTarget | null {
  const v = value as { to?: unknown; group?: unknown } | null;
  if (typeof v?.to === 'string') return { to: v.to };
  if (typeof v?.group === 'string') return { group: v.group };
  return null;
}

export function RealtimeProvider({
  children,
  client: injectedClient,
}: {
  children: ReactNode;
  /** Injectable for tests. */
  client?: RealtimeClient;
}): React.JSX.Element {
  const { client: api, status, user } = useAuth();
  // An account still confirming its address may not open the connection (api/src/plugins/activation.ts), so it waits.
  const live = status === 'signedIn' && user?.emailVerified !== false;
  const [state, setState] = useState<RealtimeState>('idle');

  // Event subscribers, stable across renders.
  const handlers = useRef<Map<string, Set<EventHandler>>>(new Map());
  const deliver = useRef((env: RealtimeEventEnvelope) => {
    const set = handlers.current.get(env.event.type);
    if (!set) return;
    for (const h of [...set]) {
      try {
        h(env);
      } catch {
        /* A subscriber throwing must not break delivery. */
      }
    }
  }).current;

  // Room coordination state, surviving effect re-runs.
  const tabId = useRef(Math.random().toString(36).slice(2)).current;
  const clientRef = useRef<RealtimeClient | null>(null);
  const isLeaderRef = useRef(false);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const myRoomCounts = useRef<Map<string, number>>(new Map()); // This tab's ref-counts.
  const peerRooms = useRef<Map<string, Set<string>>>(new Map()); // Other tabs' rooms, by tab id.
  const leaderJoined = useRef<Set<string>>(new Set()); // What the socket is joined to.

  // Union of every tab's desired rooms.
  const roomUnion = useRef(() => {
    const union = new Set<string>();
    for (const [room, n] of myRoomCounts.current) if (n > 0) union.add(room);
    for (const rooms of peerRooms.current.values()) for (const r of rooms) union.add(r);
    return union;
  }).current;

  // Leader-only: make the socket's joined rooms match the union.
  const reconcile = useRef(() => {
    if (!isLeaderRef.current) return;
    const rc = clientRef.current;
    if (!rc) return;
    const want = roomUnion();
    for (const room of want) if (!leaderJoined.current.has(room)) rc.join(room);
    for (const room of [...leaderJoined.current]) if (!want.has(room)) rc.leave(room);
    leaderJoined.current = want;
  }).current;

  const announce = useRef(() => {
    const mine = [...myRoomCounts.current.entries()].filter(([, n]) => n > 0).map(([r]) => r);
    bcRef.current?.postMessage({ k: 'rooms', tabId, rooms: mine } satisfies BcMessage);
  }).current;


  useEffect(() => {
    if (!live) return;

    const rc =
      injectedClient ??
      new RealtimeClient({
        url: API_URL,
        fetchTicket: async () => {
          const r = await api.post<{ ticket: string }>('/realtime/ticket');
          if (r.ok) return { ok: true as const, ticket: r.data.ticket };
          return { ok: false as const, refused: r.error.status === 401 || r.error.status === 403 };
        },
        onDiagnostic: import.meta.env.DEV ? (d) => console.debug('[realtime]', d.category) : undefined,
      });
    clientRef.current = rc;

    const bc = 'BroadcastChannel' in globalThis ? new BroadcastChannel('hevalo-realtime') : null;
    bcRef.current = bc;

    // The leader passes its socket's events and state to local subscribers and other tabs, and reconciles rooms on
    // every open so they are rejoined after a reconnect.
    const offEvent = rc.on('event', (env) => {
      deliver(env);
      bc?.postMessage({ k: 'event', env } satisfies BcMessage);
    });
    const offState = rc.on('state', (s) => {
      setState(s);
      bc?.postMessage({ k: 'state', s } satisfies BcMessage);
      if (s === 'open') {
        leaderJoined.current = new Set(); // A fresh socket starts in no rooms.
        reconcile();
      }
    });
    if (bc) {
      bc.onmessage = (m: MessageEvent) => {
        const d = m.data as BcMessage;
        if (d?.k === 'event') deliver(d.env);
        else if (d?.k === 'state') setState(d.s);
        else if (d?.k === 'rooms') {
          if (d.tabId === tabId) return;
          peerRooms.current.set(d.tabId, new Set(d.rooms));
          reconcile();
        } else if (d?.k === 'typing') {
          const target = typingTargetOf(d.target);
          if (isLeaderRef.current && target) rc.sendTyping(target);
        } else if (d?.k === 'hello') {
          // A new tab appeared: re-announce our rooms for it to reconcile, and as leader tell it how the socket is,
          // since it otherwise hears the state only when it next changes.
          announce();
          if (isLeaderRef.current) bc.postMessage({ k: 'state', s: rc.state } satisfies BcMessage);
        }
      };
      bc.postMessage({ k: 'hello' } satisfies BcMessage); // Ask peers to re-announce.
    }

    // Tab leadership: only the Web Lock holder connects the socket.
    let cancelled = false;
    let releaseLock: (() => void) | undefined;
    const locks = (navigator as { locks?: LockManager }).locks;
    const becomeLeader = (): void => {
      isLeaderRef.current = true;
      leaderJoined.current = new Set();
      rc.connect();
      reconcile(); // Join rooms wanted before election, applied on 'open'.
    };
    if (locks?.request) {
      const held = new Promise<void>((resolve) => {
        releaseLock = resolve;
      });
      void locks.request('hevalo-realtime', { mode: 'exclusive' }, async () => {
        if (cancelled) return;
        becomeLeader();
        await held; // Hold the lock, staying leader, until cleanup.
      });
    } else {
      becomeLeader();
    }

    return () => {
      cancelled = true;
      offEvent();
      offState();
      releaseLock?.();
      if (bc) {
        bc.onmessage = null;
        bc.close();
      }
      bcRef.current = null;
      isLeaderRef.current = false;
      if (!injectedClient) rc.destroy();
      clientRef.current = null;
      leaderJoined.current = new Set();
      setState('idle');
    };
  }, [live, api, injectedClient, deliver, reconcile, announce, tabId]);

  const value = useMemo<RealtimeContextValue>(
    () => ({
      state,
      onEvent: (type, handler) => {
        let set = handlers.current.get(type);
        if (!set) {
          set = new Set();
          handlers.current.set(type, set);
        }
        set.add(handler);
        return () => {
          set?.delete(handler);
        };
      },
      joinRoom: (room) => {
        const counts = myRoomCounts.current;
        counts.set(room, (counts.get(room) ?? 0) + 1);
        if (counts.get(room) === 1) {
          reconcile();
          announce();
        }
        return () => {
          const n = (counts.get(room) ?? 0) - 1;
          if (n <= 0) {
            counts.delete(room);
            reconcile();
            announce();
          } else {
            counts.set(room, n);
          }
        };
      },
      sendTyping: (target) => {
        if (isLeaderRef.current) return clientRef.current?.sendTyping(target) ?? false;
        // another tab holds the socket: hand the ping to it while it says the socket is open
        if (state !== 'open' || !bcRef.current) return false;
        bcRef.current.postMessage({ k: 'typing', target } satisfies BcMessage);
        return true;
      },
    }),
    [state, reconcile, announce],
  );

  return <RealtimeCtx.Provider value={value}>{children}</RealtimeCtx.Provider>;
}

/** The current realtime connection state, or 'idle' when no provider is mounted, as in isolated unit tests. */
export function useRealtime(): { state: RealtimeState } {
  const ctx = useContext(RealtimeCtx);
  return { state: ctx?.state ?? 'idle' };
}

/** Sends a typing ping over the shared socket; false without a provider or an open socket, for the caller to use HTTP. */
export function useRealtimeTyping(): (target: TypingTarget) => boolean {
  const ctx = useContext(RealtimeCtx);
  return useCallback((target: TypingTarget) => ctx?.sendTyping(target) ?? false, [ctx]);
}

/**
 * Subscribes to realtime events of one type, such as 'dm'. It re-subscribes whenever the handler changes, so callers
 * should keep it stable with useCallback. A no-op without a provider.
 */
export function useRealtimeEvent(type: string, handler: (envelope: RealtimeEventEnvelope) => void): void {
  const ctx = useContext(RealtimeCtx);
  useEffect(() => {
    if (!ctx) return;
    return ctx.onEvent(type, handler);
  }, [ctx, type, handler]);
}

/** Keeps a room joined while the calling component is mounted. Ref-counted and cross-tab safe; a no-op without a provider. */
export function useRealtimeRoom(room: string | null | undefined): void {
  const ctx = useContext(RealtimeCtx);
  useEffect(() => {
    if (!ctx || !room) return;
    return ctx.joinRoom(room);
  }, [ctx, room]);
}

/**
 * Like useRealtimeRoom for a changing set of rooms, such as every group the reader is in. Keyed by the joined string
 * rather than array identity, so an equal list re-derived on each render does not churn joins.
 */
export function useRealtimeRooms(rooms: readonly string[]): void {
  const ctx = useContext(RealtimeCtx);
  const key = rooms.join(',');
  useEffect(() => {
    if (!ctx || key === '') return;
    const leaves = key.split(',').map((room) => ctx.joinRoom(room));
    return () => {
      for (const leave of leaves) leave();
    };
  }, [ctx, key]);
}
