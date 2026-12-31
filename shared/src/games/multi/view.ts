/**
 * What `GET /mp/:game/:id` answers: one lobby or game of any multiplayer learning game as one viewer may see it. The
 * envelope (lobby, seats, clock, result) is the same for every game, so both apps draw the room once (`GameRoom`); `board`
 * is the game's own view for this viewer from its rules' `viewFor`. People are seats: another player's `userId` is
 * `seat:N`, their name only when the viewer may see it, and no account id appears but the viewer's own.
 */
import type { GameAccess } from '../../stories.js';
import type { RatedState } from '../../ranks.js';
import type { LetterDialect } from '../letters.js';
import type { MultiGame } from './games.js';

export type MultiStatus = 'lobby' | 'active' | 'finished' | 'cancelled';

/** A lobby friends are invited to, or one person against Hevalo. */
export type MultiMode = 'group' | 'solo';

export interface MultiSeat {
  seat: number;
  /** the viewer's own id on their own seat, `seat:N` on everyone else's */
  userId: string;
  /** null unless the viewer may see it, shown as "Player N" (or Hevalo, for a computer seat) */
  name: string | null;
  avatarUrl: string | null;
  isMe: boolean;
  isHost: boolean;
  /** left after the start; stays listed so seats do not move */
  gone: boolean;
  /** missed two turns in a row or not heard from, so their turns are passed over until they are back */
  away: boolean;
  team: number | null;
  /** a computer seat ('hevalo'); null for a person */
  bot: string | null;
}

export interface MultiResult {
  seat: number;
  place: number;
  score: number;
  /** placement XP paid to that seat; null for a computer seat or a game that paid none */
  xpAwarded: number | null;
}

export interface MultiView<Board = unknown, Settings = unknown> {
  id: string;
  game: MultiGame;
  mode: MultiMode;
  status: MultiStatus;
  /** bumped by every change; `?v=` waits for a newer one */
  version: number;
  /** the server's clock when this was built, which every countdown is drawn from */
  serverNow: string;
  dialect: LetterDialect;
  /** the settings anyone in the lobby may see */
  settings: Settings;
  access: GameAccess;
  /** the code a friend types to join, while the lobby can be joined; null after */
  code: string | null;
  rated: RatedState;
  minPlayers: number;
  maxPlayers: number;
  /** teams in a team game (0 when every seat plays for itself) */
  teams: number;
  /** the viewer is the host */
  isHost: boolean;
  /** the host plays too; false when they only run the game, keeping its controls without a turn (a quiz night's presenter) */
  hostPlays: boolean;
  /** the viewer holds the host controls now: the host, or a stand-in while the host is away or gone */
  canControl: boolean;
  /** the host: the viewer's own id when they host, else the host's `seat:N` */
  createdBy: string;
  nextLobbyId: string | null;
  players: MultiSeat[];
  /** Played alone against Hevalo: the viewer's highest score before this game, null when it is their first; absent with other people. */
  best?: number | null;
  /** the viewer's own seat; null for someone who may join but has not */
  me: { seat: number; team: number | null } | null;
  startedAt: string | null;
  finishedAt: string | null;
  /** once finished: every seat's place, best first */
  results: MultiResult[] | null;
  board: Board;
}

/** `POST /mp/:game/:id/moves`: the view after the move, and what only the mover is told. */
export interface MultiMoveAnswer<Board = unknown, Outcome = unknown, Settings = unknown> {
  view: MultiView<Board, Settings>;
  outcome: Outcome;
}

/** The host only runs this game: they keep its controls and watch, with no turn and no place. */
export function hostSitsOut(view: Pick<MultiView, 'hostPlays'>): boolean {
  // An older server says nothing, and its hosts all played but a quiz night's presenter, whose board says so itself.
  return view.hostPlays === false;
}

/** The viewer is a host who only runs the game, so the board treats them as one watching. */
export function watchesAsHost(view: Pick<MultiView, 'hostPlays' | 'isHost'>): boolean {
  return view.isHost && hostSitsOut(view);
}

/** The view as the board should take it: a host who only runs the game has no seat at the table. */
export function playedView<V extends Pick<MultiView, 'hostPlays' | 'isHost' | 'me'>>(view: V): V {
  return watchesAsHost(view) ? { ...view, me: null } : view;
}

/** The seats a room has for players, the host's own left out when they only run the game. */
export function playerRoom(view: Pick<MultiView, 'hostPlays' | 'maxPlayers'>): number {
  return Math.max(0, view.maxPlayers - (hostSitsOut(view) ? 1 : 0));
}

/** Those playing among the seats listed: everyone present but a host who only runs the game. */
export function playersAt<S extends Pick<MultiSeat, 'isHost' | 'gone'>>(view: Pick<MultiView, 'hostPlays'>, seats: readonly S[]): S[] {
  return seats.filter((p) => !p.gone && !(p.isHost && hostSitsOut(view)));
}
