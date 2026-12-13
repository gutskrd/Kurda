import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useSocialRail, type Arrival, type RailEdit, type SocialRailData } from './useSocialRail';
import type { ShownChange } from '../lib/optimistic';
import { readRenamed } from '../lib/renamedKey';

interface RailContext {
  data: SocialRailData;
  loading: boolean;
  /** The first answer never came, so the bell offers a retry. */
  failed: boolean;
  arrivals: Arrival[];
  dismiss: (key: string) => void;
  refresh: () => void;
  /** Draws a change at once, before the server has it (useSocialRail `railEdits`). */
  adjust: (edit: RailEdit) => ShownChange;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Wide screens only: the rail is a strip of icons rather than a full column. */
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  /** Everything in the social column waiting on you: invites, requests and group messages; notifications have the bell. */
  total: number;
  /** The top of the open column, where Home puts its day on a wide screen (home/TodayRow.tsx); null while absent. */
  daySlot: HTMLElement | null;
  setDaySlot: (slot: HTMLElement | null) => void;
}

/**
 * The value outside a provider, as on signed-out pages. A frozen module constant, so callers need no null check and
 * the nav does not re-render on each pass.
 */
const NO_CHANGE: ShownChange = { undo: () => undefined, keep: () => undefined };

const ABSENT: RailContext = {
  data: {
    you: null,
    friends: [],
    requests: [],
    challenges: [],
    groups: [],
    notifications: [],
    unread: { notifications: 0, groups: 0, requests: 0, challenges: 0 },
  },
  loading: false,
  failed: false,
  arrivals: [],
  dismiss: () => undefined,
  refresh: () => undefined,
  adjust: () => NO_CHANGE,
  open: false,
  setOpen: () => undefined,
  collapsed: false,
  setCollapsed: () => undefined,
  total: 0,
  daySlot: null,
  setDaySlot: () => undefined,
};

const COLLAPSED_KEY = 'hevalo_rail_collapsed';
/* The key's name from before the app was renamed; see `readRenamed`. */
const LEGACY_COLLAPSED_KEY = 'mykurda_rail_collapsed';

function readCollapsed(): boolean {
  try {
    return readRenamed(localStorage, COLLAPSED_KEY, LEGACY_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

const Ctx = createContext<RailContext | null>(null);

/** Whether a provider is above us — the toggle renders nothing when it isn't. */
export function useRailPresent(): boolean {
  return useContext(Ctx) !== null;
}

export function useRail(): RailContext {
  return useContext(Ctx) ?? ABSENT;
}

/**
 * Holds the rail's data and open state for the nav toggle and the panel, which cannot share state by nesting. One
 * provider sits above the routes (App.tsx), so switching shells keeps the data; a shell still wraps itself in one so
 * it works alone, and that inner one stands aside when a provider is already above it.
 */
export function RailProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const above = useContext(Ctx);
  if (above) return <>{children}</>;
  return <OwnRail>{children}</OwnRail>;
}

function OwnRail({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { data, loading, failed, arrivals, dismiss, refresh, soon, adjust } = useSocialRail();
  const { pathname } = useLocation();
  const shownPath = useRef(pathname);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [daySlot, setDaySlot] = useState<HTMLElement | null>(null);

  // Column or strip is a per-browser preference, kept across page loads.
  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
    } catch {
      // A browser with site data blocked still gets a working rail.
    }
  }, [collapsed]);

  // A new page reads the rail again soon, so the level and purse in the bar include a lesson or game just finished.
  useEffect(() => {
    if (pathname === shownPath.current) return;
    shownPath.current = pathname;
    soon();
  }, [pathname, soon]);

  // Escape closes the drawer.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // Notifications have their own bell, so they are not counted here too.
  const total = data.unread.challenges + data.unread.requests + data.unread.groups;

  const value = useMemo(
    () => ({ data, loading, failed, arrivals, dismiss, refresh, adjust, open, setOpen, collapsed, setCollapsed, total, daySlot, setDaySlot }),
    [data, loading, failed, arrivals, dismiss, refresh, adjust, open, collapsed, total, daySlot],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
