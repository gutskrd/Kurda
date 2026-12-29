import type { LeagueStandingRow, LeagueZone } from '@kurda/shared';
import type { Locale } from '../i18n/translations';
import { shownName } from '../social/format';
import { formatCompact, formatNumber } from '../i18n/format';
import type { BoardEntry } from './useBoard';

/** Someone's place on whatever table the rankings show: a board's row or a member of the week's league group. */
export interface Standing {
  key: string;
  /** Null for a group member the reader may not see by name; they keep their place and XP. */
  userId: string | null;
  name: string | null;
  avatarUrl: string | null;
  xp: number;
  /** Null only for the reader below the cut of a board that stops at a depth. */
  rank: number | null;
  self: boolean;
  zone: LeagueZone;
}

/** The XP somebody has on a table: to the point, so it shows what sets two apart, and short only from a hundred thousand. */
export const standingXp = (xp: number, locale: Locale): string => (xp < 100_000 ? formatNumber(xp, locale) : formatCompact(xp, locale));

/** How many stand on the podium; everybody after them has a row. */
export const PODIUM = 3;

export function fromBoard(entry: BoardEntry, myId: string | null): Standing {
  return { key: entry.userId, userId: entry.userId, name: shownName(entry), avatarUrl: entry.avatarUrl ?? null, xp: entry.score, rank: entry.rank, self: entry.userId === myId, zone: 'stay' };
}

export function fromLeague(row: LeagueStandingRow, place: number): Standing {
  return { key: row.userId ?? `place-${place}`, userId: row.userId, name: row.username === null ? null : shownName({ username: row.username, displayName: row.displayName }), avatarUrl: row.avatarUrl ?? null, xp: row.weeklyXp, rank: row.rank, self: row.isSelf, zone: row.zone };
}

/** What the list under the podium holds: people, and in a league the lines they cross to move up or down. */
export type Line = { kind: 'row'; key: string; row: Standing } | { kind: 'line'; key: string; zone: 'promotion' | 'demotion' };

/**
 * The rows after the podium, with a line under the last one moving up and over the first one moving down. A group merged
 * from two tiers scores each on its own, so its zones take turns down the table and only the rows' own arrows say them.
 */
export function linesAfterPodium(rows: readonly Standing[], zoned: boolean): Line[] {
  const out: Line[] = [];
  rows.forEach((row, i) => {
    if (i < PODIUM) return;
    const before = rows[i - 1]!.zone;
    if (zoned && before === 'promotion' && row.zone !== 'promotion') out.push({ kind: 'line', key: 'line-up', zone: 'promotion' });
    if (zoned && row.zone === 'demotion' && before !== 'demotion') out.push({ kind: 'line', key: 'line-down', zone: 'demotion' });
    out.push({ kind: 'row', key: row.key, row });
  });
  return out;
}
