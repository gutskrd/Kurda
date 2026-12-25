/**
 * Which way somebody goes through a list, for what goes on the way on and comes back on the way back. A turn counts once
 * it is a few points long, so a resting thumb changes nothing.
 */
export interface Way {
  /** The farthest point of the way being gone, which a turn is measured from. */
  from: number;
  back: boolean;
}

/** Scrolled this far the other way, it is a turn. */
const TURN = 24;

export function follow(way: Way, y: number): void {
  if (way.back ? y < way.from : y > way.from) way.from = y;
  if (way.back ? y - way.from <= TURN : way.from - y <= TURN) return;
  way.from = y;
  way.back = !way.back;
}
