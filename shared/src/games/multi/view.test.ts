import { describe, expect, it } from 'vitest';
import { hostSitsOut, playedView, playerRoom, playersAt, watchesAsHost } from './view.js';

const seat = (n: number, extra: { isHost?: boolean; gone?: boolean } = {}) => ({ seat: n, isHost: false, gone: false, ...extra });

describe('a host who only runs the game', () => {
  it('is told apart from one who plays, and an older server’s silence means the host plays', () => {
    expect(hostSitsOut({ hostPlays: false })).toBe(true);
    expect(hostSitsOut({ hostPlays: true })).toBe(false);
    expect(hostSitsOut({} as { hostPlays: boolean })).toBe(false);
  });

  it('watches the board without a seat, while everyone else keeps theirs', () => {
    const me = { seat: 1, team: null };
    expect(watchesAsHost({ isHost: true, hostPlays: false })).toBe(true);
    expect(playedView({ isHost: true, hostPlays: false, me }).me).toBeNull();
    expect(playedView({ isHost: true, hostPlays: true, me }).me).toBe(me);
    expect(playedView({ isHost: false, hostPlays: false, me }).me).toBe(me);
  });

  it('leaves the host’s own seat out of the room and of the players counted', () => {
    expect(playerRoom({ maxPlayers: 7, hostPlays: false })).toBe(6);
    expect(playerRoom({ maxPlayers: 6, hostPlays: true })).toBe(6);
    const seats = [seat(1, { isHost: true }), seat(2), seat(3, { gone: true }), seat(4)];
    expect(playersAt({ hostPlays: false }, seats).map((s) => s.seat)).toEqual([2, 4]);
    expect(playersAt({ hostPlays: true }, seats).map((s) => s.seat)).toEqual([1, 2, 4]);
  });
});
