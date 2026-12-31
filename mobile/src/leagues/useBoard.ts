import { useCallback, useRef, useState } from 'react';
import type { ApiError } from '../api/types';
import { useFocusRead } from '../api/focusRead';
import { useKept } from '../api/kept';
import { useAuth } from '../auth/AuthContext';
import type { PageState } from '../theme/PageFoot';
import { useNewest } from '../theme/useNewest';

/**
 * Reading one of the rankings' boards, a page at a time: the XP of this week, this season or all time, against everyone,
 * friends or a country. What was read is kept, so turning back to a board shows it at once while it is brought up to date.
 */

/** Over what time XP is counted. */
export type XpSpan = 'week' | 'season' | 'all';
/** The boards' ids at the API (`GET /leaderboards/:type`). */
const BOARD = { week: 'weekly_xp', season: 'season_xp', all: 'all_time_xp' } as const satisfies Record<XpSpan, string>;
/** Whom a board compares the reader with. */
export type BoardScope = 'friends' | 'global' | 'country';

export interface BoardEntry {
  userId: string;
  username: string;
  /** The name they chose; an older server sends none. */
  displayName?: string | null;
  score: number;
  /** Ties share a place, so two rows can carry the same one. */
  rank: number;
  /** Already resolved; an older server sends none, and the row draws the default avatar. */
  avatarUrl?: string | null;
}

export interface Board {
  top: BoardEntry[];
  total: number;
  /** Your own place is null only below the cut of a board that stops at `depth`. */
  me: { rank: number | null; score: number } | null;
  /** Every board but this week's lists the top this many and no further. */
  depth?: number;
  /** Country scope only; null when the profile has no country set. */
  country?: string | null;
}

/** One page of the board. The browser uses the same size. */
const PAGE = 25;
/** The most the server gives at once: how much of a board read far down is brought up to date in one go. */
const MOST = 100;
/** Coming back within this long keeps what is shown; the boards themselves are built every few minutes. */
const KEEP_MS = 60_000;

/** A board as far as it was read. */
interface Read {
  board: Board;
  entries: BoardEntry[];
}

export interface BoardRead {
  board: Board | null;
  entries: BoardEntry[];
  error: ApiError | null;
  /** Where the next page stands. */
  next: PageState;
  /** Reads the board again; resolves once it is there or failed. */
  again: () => Promise<unknown>;
  more: () => void;
}

/** The board of `span` against `scope`; with no scope (the week's own league group is on screen) nothing is asked for. */
export function useBoard(span: XpSpan, scope: BoardScope | null): BoardRead {
  const { client } = useAuth();
  const type = BOARD[span];
  const key = `board:${type}:${scope ?? 'none'}`;
  const [read, setRead] = useKept<Read | null>(key, null);
  const [failed, setFailed] = useState<{ key: string; error: ApiError } | null>(null);
  const [next, setNext] = useState<PageState>('more');
  // Which board is on screen, and how far it was read; an answer for one switched away from is dropped.
  const shown = useRef({ key, count: 0 });
  useNewest(shown, { key, count: read?.entries.length ?? 0 });

  const begin = useCallback(
    async (live: () => boolean): Promise<boolean> => {
      if (scope === null) return true;
      setNext('more');
      const limit = Math.min(MOST, Math.max(PAGE, shown.current.count));
      const res = await client.get<Board>(`/leaderboards/${type}?scope=${scope}&limit=${limit}&offset=0`);
      if (!live() || shown.current.key !== key) return false;
      setFailed(res.ok ? null : { key, error: res.error });
      if (res.ok) setRead({ board: res.data, entries: res.data.top ?? [] });
      return res.ok;
    },
    [client, type, scope, key, setRead],
  );
  useFocusRead(begin, { keepFor: KEEP_MS });

  // The page on its way, told apart before the next draw: a list may say twice that its end is near.
  const asking = useRef('');
  const more = async (): Promise<void> => {
    const offset = read?.entries.length ?? 0;
    const page = `/leaderboards/${type}?scope=${scope}&limit=${PAGE}&offset=${offset}`;
    if (!read || scope === null || asking.current === page || offset === 0 || offset >= read.board.total) return;
    asking.current = page;
    setNext('loading');
    const res = await client.get<Board>(page);
    if (asking.current === page) asking.current = '';
    if (shown.current.key !== key || shown.current.count !== offset) return;
    setNext(res.ok ? 'more' : 'failed');
    if (!res.ok) return;
    const known = new Set(read.entries.map((e) => e.userId));
    const top = (res.data.top ?? []).filter((e) => !known.has(e.userId));
    // A board that shrank meanwhile ends here rather than being asked for the same page for ever.
    setRead({ board: top.length > 0 ? res.data : { ...res.data, total: offset }, entries: [...read.entries, ...top] });
  };

  return {
    board: read?.board ?? null,
    entries: read?.entries ?? [],
    error: failed?.key === key ? failed.error : null,
    next,
    again: () => begin(() => true),
    more: () => void more(),
  };
}
