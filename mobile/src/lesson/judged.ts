/**
 * A lesson or practice session this app judges itself. The server sends each exercise with its check when asked
 * (`checks=1`), so an answer is judged the moment it is given, by the server's own grading (shared `gradeAnswer`), and
 * the lesson goes on where the connection does not. First answers are kept on this phone and sent together: with the
 * finish, or before it when the learner leaves or drinks a potion. The server grades each again and alone decides what
 * the lesson earns.
 */
import { GIVEN_AGO_MAX_MS, costsHeart, gradeAnswer, type GivenAnswer, type Hearts, type JudgedExercise } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { isClosed, type PotionResult, type SessionPaths, type SessionTransport } from './transport';
import type { SessionResults, SessionView, Unsent } from './types';

type JudgedView = Omit<SessionView, 'exercises'> & { exercises: JudgedExercise[] };

/** Whether a session came with what judging it needs; one from an older server did not. */
export const isJudged = (view: SessionView): view is JudgedView => view.exercises.length > 0 && view.exercises.every((ex) => ex.check !== undefined);

const unsentKey = (sessionId: string): string => `hevalo:unsent:${sessionId}`;

/** The hearts after a first answer to an exercise. */
const heartsAfter = (hearts: Hearts | undefined, ex: JudgedExercise, accepted: boolean): Hearts | undefined =>
  hearts && costsHeart(ex.type, accepted, ex.review) ? { ...hearts, left: Math.max(0, hearts.left - 1) } : hearts;

async function readUnsent(sessionId: string, store: DeviceStore): Promise<Unsent[]> {
  try {
    const raw = await store.get(unsentKey(sessionId));
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((u): u is Unsent => typeof u?.exerciseId === 'string' && typeof u.at === 'number') : [];
  } catch {
    return [];
  }
}

/** A session as it was left on this phone: with the answers given here that the server does not have yet. */
export async function withUnsent(view: SessionView, store: DeviceStore = deviceStore): Promise<SessionView> {
  if (!isJudged(view)) return view;
  const byId = new Map(view.exercises.map((ex) => [ex.id, ex]));
  const unsent = (await readUnsent(view.sessionId, store)).filter((u) => byId.has(u.exerciseId) && !view.answered[u.exerciseId]);
  if (unsent.length === 0) return view;
  const answered = { ...view.answered };
  let hearts = view.hearts;
  for (const { exerciseId, answer } of unsent) {
    const ex = byId.get(exerciseId)!;
    const { verdict, accepted } = gradeAnswer(ex.check, answer);
    answered[exerciseId] = { verdict, accepted };
    hearts = heartsAfter(hearts, ex, accepted);
  }
  return { ...view, answered, unsent, ...(hearts ? { hearts } : {}) };
}

const refused = (code: string, status: number): ApiResult<never> => ({ ok: false, error: { kind: 'client', code, message: code, status } });

export function judgedTransport(
  client: ApiClient,
  paths: SessionPaths,
  view: JudgedView,
  { store = deviceStore, now = Date.now }: { store?: DeviceStore; now?: () => number } = {},
): SessionTransport {
  const byId = new Map(view.exercises.map((ex) => [ex.id, ex]));
  const answered = new Set(Object.keys(view.answered));
  const { potion, restart } = paths;
  let unsent: readonly Unsent[] = view.unsent ?? [];
  let hearts = view.hearts;
  let sending: Promise<ApiResult<unknown>> | null = null;

  const keep = (list: readonly Unsent[]): void => {
    unsent = list;
    void (list.length > 0 ? store.set(unsentKey(view.sessionId), JSON.stringify(list)) : store.remove(unsentKey(view.sessionId)));
  };
  const given = (list: readonly Unsent[]): GivenAnswer[] =>
    list.map(({ exerciseId, answer, at }) => ({ exerciseId, answer, ago: Math.min(GIVEN_AGO_MAX_MS, Math.max(0, Math.round(now() - at))) }));
  const letGo = (list: readonly Unsent[]): void => keep(unsent.filter((u) => !list.includes(u)));

  /** Sends what is kept, one sending at a time. A session that is over will never take them, so they are let go. */
  const send = async (): Promise<ApiResult<unknown>> => {
    while (sending) await sending;
    const list = unsent;
    if (list.length === 0) return { ok: true, data: null };
    sending = client.put(paths.answers(view.sessionId), { answers: given(list) });
    const res = await sending;
    sending = null;
    if (res.ok || isClosed(res.error)) letGo(list);
    return res;
  };

  return {
    async answer(_session, { exerciseId, answer }) {
      const ex = byId.get(exerciseId);
      if (!ex) return refused('EXERCISE_NOT_FOUND', 404);
      const first = !answered.has(exerciseId);
      if (first && hearts?.left === 0) return refused('OUT_OF_HEARTS', 409);
      const graded = gradeAnswer(ex.check, answer);
      if (first) {
        answered.add(exerciseId);
        hearts = heartsAfter(hearts, ex, graded.accepted);
        keep([...unsent, { exerciseId, answer, at: now() }]);
      }
      return { ok: true, data: { ...graded, ...ex.afterAnswer, duplicate: !first, ...(hearts ? { hearts } : {}) } };
    },
    async retry(_session, { exerciseId, answer }) {
      const ex = byId.get(exerciseId);
      return ex ? { ok: true, data: { ...gradeAnswer(ex.check, answer), ...ex.afterAnswer } } : refused('EXERCISE_NOT_FOUND', 404);
    },
    async complete(id) {
      while (sending) await sending;
      const list = unsent;
      const res = await client.post<SessionResults>(paths.complete(id), list.length > 0 ? { answers: given(list) } : undefined);
      if (res.ok) letGo(list);
      return res;
    },
    async leave() {
      await send();
    },
    ...(potion
      ? {
          // The server counts the hearts from the answers it has, so it is given them before the potion is drunk.
          async potion(id: string, body: { left: number }): Promise<ApiResult<PotionResult>> {
            const sent = await send();
            if (!sent.ok) return sent;
            const res = await client.post<PotionResult>(potion(id), body);
            if (res.ok) hearts = res.data.hearts;
            return res;
          },
        }
      : {}),
    ...(restart
      ? {
          async restart(id: string) {
            await send();
            const res = await client.post<SessionView>(`${restart(id)}?checks=1`);
            // This session is closed now; whatever of it did not get through counts for nothing.
            if (res.ok) keep([]);
            return res;
          },
        }
      : {}),
  };
}
