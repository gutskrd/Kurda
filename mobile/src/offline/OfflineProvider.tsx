/**
 * Lessons downloaded for offline use, for the whole app (OfflineContext.ts says what it offers). Lessons finished offline
 * are sent as the app opens, as soon as the phone is online again, when the app returns to the front, and after a failed
 * sending once its wait is over. Downloads belong to the account that made them and go at sign-out, when another
 * account signs in, and once Hevalo says membership has ended; the lessons waiting to be sent stay with their account.
 * Past the end the phone knows, they stay shut until Hevalo has been asked again, since the plan may have renewed.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { offlineUpToDate, type OfflineUnit } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { isPlusMember } from '../gifts/nudges';
import { forgetAccount, keepAccount } from './account';
import { OfflineContext, type DownloadState, type OfflineValue } from './OfflineContext';
import { addToOutbox, readOutbox, sendOutbox, type FinishedAttempt } from './outbox';
import { keepUnit, loadUnit, offlineSupported, readKept, removeAll, removeUnit, resumeUnit, type Kept, type KeptUnit, type Progress } from './store';

/** The shortest wait before a timed retry, so a clock a little behind never sends in a tight loop. */
const MIN_WAIT_MS = 1000;

const NONE: KeptUnit[] = [];

export function OfflineProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { client, user, status, fromPhone, refreshUser } = useAuth();
  const supported = offlineSupported();
  const [online, setOnline] = useState(true);
  const [kept, setKept] = useState<Kept | null>(null);
  const [read, setRead] = useState(false);
  // Downloads under way, by unit: the share saved so far.
  const [shares, setShares] = useState<Record<string, number>>({});
  const busy = useRef(new Set<string>());
  const [waiting, setWaiting] = useState(0);
  const userId = status === 'signedIn' && user ? user.id : null;
  const member = isPlusMember(user);
  const mine = useMemo(() => (kept !== null && kept.owner === userId ? kept.units : NONE), [kept, userId]);

  useEffect(() => {
    if (!supported) return;
    void readKept().then((k) => {
      setKept(k);
      setRead(true);
    });
  }, [supported]);

  // Gone at sign-out, for another account, and once /me (never the phone's own copy or clock) says membership has ended.
  useEffect(() => {
    if (!supported || !read) return;
    const ended = userId !== null && !fromPhone && user?.premium === false;
    const other = userId !== null && kept !== null && kept.owner !== userId;
    if (status === 'signedOut' || ended || other) {
      if (kept !== null) void removeAll().then(() => setKept(null));
      void forgetAccount();
      return;
    }
    if (userId === null || fromPhone || !user) return;
    // The account kept beside its downloads, to open with no connection; refreshed each time Hevalo has said it.
    if (kept && kept.units.length > 0) void keepAccount(user);
    else void forgetAccount();
  }, [supported, read, status, userId, fromPhone, user, kept]);

  // Sending: one round, then a timer for the next one due.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const send = useCallback(
    async (force = false): Promise<void> => {
      if (!userId) return;
      const round = await sendOutbox(client, userId, { force });
      setWaiting(round.left);
      if (round.sent > 0) void refreshUser();
      if (timer.current) clearTimeout(timer.current);
      timer.current = round.nextAt === null ? null : setTimeout(() => void send(), Math.max(MIN_WAIT_MS, round.nextAt - Date.now()));
    },
    [client, userId, refreshUser],
  );

  useEffect(() => {
    if (!userId) {
      setWaiting(0);
      return;
    }
    void readOutbox(userId).then((list) => setWaiting(list.length));
    void send();
    let wasOffline = false;
    const net = NetInfo.addEventListener((state) => {
      setOnline(state.isConnected !== false);
      if (state.isConnected === false) wasOffline = true;
      else if (state.isConnected === true && wasOffline) {
        wasOffline = false;
        void send(true);
      }
    });
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') void send();
    });
    return () => {
      net();
      front.remove();
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [userId, send]);

  const track = useCallback(
    (unitId: string) => (p: Progress) => setShares((s) => ({ ...s, [unitId]: p.total > 0 ? Math.min(1, p.done / p.total) : 1 })),
    [],
  );
  const settle = useCallback(async (unitId: string): Promise<void> => {
    busy.current.delete(unitId);
    setShares((s) => Object.fromEntries(Object.entries(s).filter(([id]) => id !== unitId)));
    setKept(await readKept());
  }, []);

  const download = useCallback(
    async (pack: OfflineUnit): Promise<boolean> => {
      if (!userId || busy.current.has(pack.unitId)) return false;
      busy.current.add(pack.unitId);
      setShares((s) => ({ ...s, [pack.unitId]: 0 }));
      try {
        await keepUnit(userId, pack, track(pack.unitId));
        return true;
      } catch {
        return false;
      } finally {
        await settle(pack.unitId);
      }
    },
    [userId, track, settle],
  );

  const resume = useCallback(
    async (unitId: string): Promise<boolean> => {
      const unit = mine.find((u) => u.unitId === unitId);
      if (!userId || !unit || busy.current.has(unitId)) return false;
      busy.current.add(unitId);
      setShares((s) => ({ ...s, [unitId]: 0 }));
      try {
        const whole = await resumeUnit(userId, unit, track(unitId));
        // Its saved lessons are damaged: removed, to be downloaded again.
        if (!whole) await removeUnit(unitId);
        return whole !== null;
      } catch {
        return false;
      } finally {
        await settle(unitId);
      }
    },
    [userId, mine, track, settle],
  );

  // A download cut short (the app closed, the connection lost) goes on by itself once, when the phone is online.
  const resumed = useRef(new Set<string>());
  useEffect(() => {
    if (!online || !userId || !member) return;
    for (const unit of mine) {
      if (unit.whole || resumed.current.has(unit.unitId)) continue;
      resumed.current.add(unit.unitId);
      void resume(unit.unitId);
    }
  }, [online, userId, member, mine, resume]);

  const value = useMemo<OfflineValue>(
    () => ({
      supported,
      online,
      member,
      units: mine,
      waiting,
      stateOf(unitId, lessonIds): DownloadState {
        const share = shares[unitId];
        if (share !== undefined) return { kind: 'downloading', share };
        const unit = mine.find((u) => u.unitId === unitId);
        if (!unit) return { kind: 'none' };
        if (!unit.whole) return { kind: 'stopped' };
        const fresh = lessonIds.length === 0 || offlineUpToDate(unit.lessons.map((l) => l.lessonId), lessonIds);
        return fresh ? { kind: 'kept', unit } : { kind: 'outdated', unit };
      },
      unitOf: (lessonId) => (member ? (mine.find((u) => u.whole && u.lessons.some((l) => l.lessonId === lessonId)) ?? null) : null),
      prepare: (unitId) => client.get<OfflineUnit>(`/offline/units/${encodeURIComponent(unitId)}`),
      download,
      resume,
      remove: async (unitId) => {
        const next = await removeUnit(unitId);
        setKept(next);
      },
      load: (unit: KeptUnit) => loadUnit(unit),
      finish: async (attempt: FinishedAttempt) => {
        if (!userId) return;
        const list = await addToOutbox(userId, attempt);
        setWaiting(list.length);
        void send();
      },
    }),
    [supported, online, member, mine, waiting, shares, client, download, resume, userId, send],
  );

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}
