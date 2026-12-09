/**
 * Rules about the seats at a table that every game shares, free of the database: who holds the host controls.
 */

/** What the controls rule reads of a seat. Times are epoch milliseconds. */
export interface ControlSeat {
  /** null for a computer seat */
  userId: string | null;
  seat: number;
  joinedAt: number;
}

/**
 * Who holds the host controls: the host while present, else the earliest-joined present person until the host is back.
 * Host controls only make a game move sooner (deadlines keep it going anyway), so handing them on is harmless. Each game
 * says who is present, since only it knows who is still in and who is away.
 */
export function controlHolder<S extends ControlSeat>(hostId: string | null, seats: readonly S[], present: (s: S) => boolean): string | null {
  const host = hostId ? seats.find((s) => s.userId === hostId) : undefined;
  if (host && present(host)) return host.userId;
  const standIn = seats.filter(present).sort((a, b) => a.joinedAt - b.joinedAt || a.seat - b.seat)[0];
  return standIn?.userId ?? null;
}
