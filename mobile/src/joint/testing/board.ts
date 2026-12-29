/**
 * A post made together, for component tests: a server that keeps one board as the real one does and tells of each change,
 * and the live connection to it (mocked in place of realtime/RealtimeProvider). What a friend does is `friend.*`; what
 * this phone told the others is `wire.said`.
 */
import { useEffect, useRef } from 'react';
import { act } from '@testing-library/react';
import {
  DEFAULT_PAPER, jointRoom,
  type JointCard, type JointChange, type JointEvent, type JointFriend, type JointLive, type JointPerson, type JointRefusal, type JointThing, type JointView, type JointVoice, type JointWhat,
} from '@kurda/shared';
import type { ApiClient } from '../../api/client';
import type { ApiResult } from '../../api/types';
import { fail, fakeClient, ok } from '../../reports/testing/auth';

const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const BOARD = uuid(900);
export const [P1, P2] = [uuid(901), uuid(902)];
export const POST = uuid(950);

export const person = (id: string, name: string, over: Partial<JointPerson> = {}): JointPerson => ({
  id, part: `part-${id}`, username: name.toLowerCase(), displayName: name, avatarUrl: null, asked: false, ready: false, ...over,
});
export const line = (points = [100, 100, 300, 100], color: 'crimson' | 'navy' = 'crimson'): JointWhat => ({ kind: 'line', line: { tool: 'pen', color, width: 6, points } });

// ── the connection

type Hear = (event: { type: string }, room: string | null) => void;
export const wire = {
  state: 'open' as 'open' | 'connecting',
  said: [] as Partial<JointLive>[],
  ears: new Set<Hear>(),
  again: new Set<() => void>(),
};
const theirs = { sendJointLive: (_board: string, live: Partial<JointLive>): boolean => (wire.state === 'open' ? (wire.said.push(live), true) : false) };
export const useRealtime = (): typeof theirs => theirs;
export const useRealtimeState = (): string => wire.state;
export const useRealtimeRoom = (): void => undefined;
export function useRealtimeListener(hear: Hear): void {
  const latest = useRef(hear);
  latest.current = hear;
  useEffect(() => {
    const ear: Hear = (event, room) => latest.current(event, room);
    wire.ears.add(ear);
    return () => void wire.ears.delete(ear);
  }, []);
}
export function useRealtimeReconnect(open: () => void): void {
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    const back = (): void => latest.current();
    wire.again.add(back);
    return () => void wire.again.delete(back);
  }, []);
}
const tell = (event: JointEvent): void => act(() => [...wire.ears].forEach((ear) => ear(event, jointRoom(BOARD))));

// ── the server

interface Board {
  starter: string;
  people: JointPerson[];
  pages: { id: string; by: string }[];
  things: JointThing[];
  seq: number;
  /** Why the next changes are not kept. */
  refuses: JointRefusal | null;
  /** Nobody answers. */
  down: boolean;
  /** Others on it still have something to say before it goes up. */
  waiting: string[] | null;
  /** The list this person sees, and their friends. */
  cards: JointCard[];
  friends: JointFriend[];
  canStart: boolean;
  gone: boolean;
}

export function board(me: string, over: Partial<Board> = {}) {
  const at: Board = {
    starter: me, people: [person(me, 'Zelal'), person('u-rojda', 'Rojda')], pages: [{ id: P1, by: me }], things: [], seq: 1, refuses: null, down: false, waiting: null, cards: [], friends: [], canStart: true, gone: false, ...over,
  };
  let n = 100;
  const view = (): JointView => ({ id: BOARD, status: 'open', starter: at.starter, paper: DEFAULT_PAPER, seq: at.seq, people: at.people, pages: at.pages, things: at.things, postId: null });
  const keep = (changes: readonly JointChange[], by: string) => {
    const from = at.seq;
    const things: (JointThing | { id: string; gone: true })[] = [];
    let pages = false;
    for (const change of changes) {
      if ('put' in change) {
        const was = at.things.find((one) => one.id === change.put.id);
        const now = { ...was, ...change.put, by, n: was?.n ?? ++n } as JointThing;
        at.things = [...at.things.filter((one) => one !== was), now];
        things.push(now);
      } else if ('take' in change) {
        at.things = at.things.filter((one) => one.id !== change.take);
        things.push({ id: change.take, gone: true });
      } else {
        pages = true;
        at.pages = 'addPage' in change ? [...at.pages, { id: change.addPage, by }] : at.pages.filter((page) => page.id !== change.takePage);
      }
    }
    at.seq += 1;
    return { from, seq: at.seq, things, ...(pages ? { pages: at.pages } : {}) };
  };
  const speaks = (who: string, said: JointVoice | null): void => {
    at.people = at.people.map(({ voice: _, ...one }) => (one.id === who ? { ...one, ready: false, ...(said ? { voice: said } : {}) } : { ...one, ...(_ ? { voice: _ } : {}) }));
  };
  const reach = <T,>(answer: () => ApiResult<T>) => (): ApiResult<T> => (at.down ? (fail({ kind: 'network' }) as ApiResult<T>) : at.gone ? (fail({ kind: 'client', status: 404, code: 'JOINT_NOT_FOUND' }) as ApiResult<T>) : answer());
  const server = fakeClient({
    'GET /joint': reach(() => ok({ boards: at.cards, canStart: at.canStart })),
    'GET /joint/friends': reach(() => ok({ people: at.friends })),
    'POST /joint': reach(() => ok(view())),
    [`GET /joint/${BOARD}`]: reach(() => ok(view())),
    [`POST /joint/${BOARD}/join`]: reach(() => ok(view())),
    [`POST /joint/${BOARD}/things`]: (body: unknown) => {
      const { changes } = body as { changes: JointChange[] };
      if (at.down) return fail({ kind: 'network' });
      if (at.refuses) {
        const why = at.refuses;
        at.refuses = null;
        return ok({ from: at.seq, seq: at.seq, things: [], refused: changes.map((_, i) => ({ at: i, why })) });
      }
      return ok({ ...keep(changes, me), refused: [] });
    },
    [`POST /joint/${BOARD}/ready`]: (body: unknown) => {
      at.people = at.people.map((one) => (one.id === me ? { ...one, ready: (body as { ready: boolean }).ready } : one));
      return ok({ people: at.people });
    },
    [`POST /joint/${BOARD}/post`]: (body: unknown) =>
      at.waiting ? fail({ kind: 'client', status: 409, code: 'JOINT_NOT_READY' }) : (body as { seq: number }).seq !== at.seq ? fail({ kind: 'client', status: 409, code: 'JOINT_CHANGED' }) : ok({ postId: POST, held: false }),
    [`PUT /joint/${BOARD}/paper`]: (body: unknown) => ok({ seq: (at.seq += 1), paper: (body as { paper: unknown }).paper }),
    [`PUT /joint/${BOARD}/voice`]: (body: unknown) => {
      if (at.down) return fail({ kind: 'network' });
      const { audioMediaId } = body as { audioMediaId: string | null };
      speaks(me, audioMediaId ? { url: `https://cdn.test/${audioMediaId}.m4a`, ms: 4000, bars: '9'.repeat(40) } : null);
      return ok({ from: at.seq, seq: (at.seq += 1), people: at.people });
    },
    [`POST /joint/${BOARD}/ask`]: () => ok({ people: at.people }),
    [`DELETE /joint/${BOARD}/people/${me}`]: () => ok(null),
    [`DELETE /joint/${BOARD}/people/u-rojda`]: () => ok(null),
    [`DELETE /joint/${BOARD}`]: () => ok(null),
  });
  const { calls } = server;
  // Asked for from a number on, the whole board is as good an answer.
  const client = { ...server, get: (path: string) => server.get(path.split('?')[0]!) } as unknown as ApiClient;
  return {
    at,
    client,
    calls,
    /** What this phone sent of its own, in order. */
    sent: (): JointChange[] => calls.filter((call) => call.path === `/joint/${BOARD}/things`).flatMap((call) => (call.body as { changes: JointChange[] }).changes),
    friend: {
      does: (changes: JointChange[], by = 'u-rojda'): void => tell({ type: 'joint_things', by, ...keep(changes, by) } as unknown as JointEvent),
      live: (live: Partial<JointLive>, by = 'u-rojda'): void => tell({ type: 'joint_live', by, page: P1, doing: 'look', ...live } as unknown as JointEvent),
      ready: (by = 'u-rojda'): void => {
        at.people = at.people.map((one) => (one.id === by ? { ...one, ready: true } : one));
        tell({ type: 'joint_people', people: at.people } as unknown as JointEvent);
      },
      speaks: (said: JointVoice | null, by = 'u-rojda'): void => {
        speaks(by, said);
        tell({ type: 'joint_things', by, from: at.seq, seq: (at.seq += 1), things: [] });
        tell({ type: 'joint_people', people: at.people });
      },
      posts: (): void => tell({ type: 'joint_posted', postId: POST } as unknown as JointEvent),
      ends: (): void => tell({ type: 'joint_over' } as unknown as JointEvent),
    },
  };
}
