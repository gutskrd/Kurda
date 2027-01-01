/**
 * How the tries of a solo round are taken. A round that came with its `checks` is judged here, by the judge the server
 * grades with (shared `soloJudge`), so a verdict never waits for the connection: its tries are kept on this phone and
 * sent together, with the finish or when the round is left. Any other (Detective, whose hints and board are the server's)
 * sends each try and waits for the verdict.
 */
import {
  SHOW_ANSWER,
  itemOver,
  passageTaken,
  soloJudge,
  type GameDialect,
  type MemoryCheck,
  type MemoryThiefItemView,
  type SoloItemState,
  type SoloResults,
  type SoloSessionView,
  type SoloTry,
  type SoloVerdict,
} from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

export interface SoloPlay<Item, H, C> {
  answer(index: number, answer: unknown, attempt: number): Promise<ApiResult<SoloVerdict<H, C>>>;
  /** A studied item is ready to be answered (The Memory Thief): the item as it now is. */
  begin(index: number): Promise<ApiResult<{ item: Item }>>;
  finish(): Promise<ApiResult<SoloResults>>;
  /** The round is left; what the server does not have yet is sent. */
  leave(): void;
}

/** Where a kind of round is asked for: the games' own addresses, or the proverbs'. */
export type SoloPath = '/games/solo/sessions' | '/proverbs/rounds';

type View = SoloSessionView<unknown>;

/** One round a game and variety is kept, so a round given up leaves nothing behind once the next is played. */
const keptKey = ({ game, dialect }: Pick<View, 'game' | 'dialect'>): string => `hevalo:round:${game}:${dialect}`;

async function readKept(view: View, store: DeviceStore): Promise<SoloTry[]> {
  try {
    const kept: unknown = JSON.parse((await store.get(keptKey(view))) ?? 'null');
    const { id, tries } = (kept ?? {}) as { id?: unknown; tries?: unknown };
    return id === view.id && Array.isArray(tries) ? tries.filter((t): t is SoloTry => typeof t?.index === 'number' && typeof t.attempt === 'number') : [];
  } catch {
    return [];
  }
}

const verdictOf = (view: View, { index, answer, attempt = 1 }: SoloTry): SoloVerdict<never, never> => {
  const judge = soloJudge(view.game)!;
  const check = view.checks![index];
  const dialect: GameDialect = view.dialect;
  const shown = answer === SHOW_ANSWER;
  const correct = !shown && judge.grade(check, answer, dialect);
  const done = itemOver(correct, attempt, answer);
  return {
    index,
    attempt,
    correct,
    firstTry: correct && attempt === 1,
    done,
    shown,
    hint: done ? null : judge.hint(check, answer, dialect),
    correction: done ? judge.correction(check, answer, dialect) : null,
    why: done ? judge.why(check) : null,
  };
};

/** Where an item stands after a try. */
export const stateAfter = ({ index, attempt, correct, firstTry, done }: SoloVerdict<unknown, unknown>): SoloItemState => ({ index, attempts: attempt, correct, firstTry, done });

const isJudged = (view: View): boolean => soloJudge(view.game) !== null && view.checks?.length === view.items.length;

/** The tries that follow on from what the server has, and the round with them. */
function layOver<V extends View>(view: V, kept: readonly SoloTry[]): { view: V; unsent: SoloTry[] } {
  const states = [...view.states];
  const unsent = kept.filter((t) => {
    const state = states[t.index];
    if (!state || state.done || t.attempt !== state.attempts + 1) return false;
    states[t.index] = stateAfter(verdictOf(view, t));
    return true;
  });
  return { view: { ...view, states }, unsent };
}

/** Plays a round, just made or come back to: the round as this phone knows it, and how its tries are taken. */
export async function playRound<Item, H, C, V extends SoloSessionView<Item>>(
  client: ApiClient,
  path: SoloPath,
  sent: V,
  store: DeviceStore = deviceStore,
): Promise<{ view: V; play: SoloPlay<Item, H, C> }> {
  const at = `${path}/${sent.id}`;
  if (!isJudged(sent)) {
    return {
      view: sent,
      play: {
        answer: (index, answer, attempt) => client.post(`${at}/answers`, { index, answer, attempt }),
        begin: (index) => client.post(`${at}/begin`, { index }),
        finish: () => client.post(`${at}/finish`),
        leave: () => undefined,
      },
    };
  }

  const { view, unsent } = layOver(sent, await readKept(sent, store));
  let tries: readonly SoloTry[] = unsent;
  let over = false;
  const begun = new Set<number>();
  const keep = (list: readonly SoloTry[]): void => {
    tries = list;
    void (list.length > 0 ? store.set(keptKey(view), JSON.stringify({ id: view.id, tries: list })) : store.remove(keptKey(view)));
  };
  const open = new Set(view.states.filter((st) => !st.done).map((st) => st.index));
  // The round on its way to the server, which ends it; none once that failed.
  let ending: Promise<ApiResult<SoloResults>> | null = null;
  const end = (): Promise<ApiResult<SoloResults>> => {
    const sending = client.post<SoloResults>(`${at}/finish`, tries.length > 0 ? { tries } : undefined).then((res) => {
      if (res.ok) {
        over = true;
        keep([]);
      } else ending = null;
      return res;
    });
    ending = sending;
    return sending;
  };

  return {
    view,
    play: {
      async answer(index, answer, attempt) {
        const t: SoloTry = { index, attempt, answer };
        const verdict = verdictOf(view, t);
        begun.delete(index);
        keep([...tries, t]);
        if (verdict.done) open.delete(index);
        // Nothing is left to answer: the results are asked for while the last verdict is read.
        if (open.size === 0) void end();
        return { ok: true, data: verdict };
      },
      async begin(index) {
        begun.add(index);
        return { ok: true, data: { item: passageTaken(view.items[index] as MemoryThiefItemView, view.checks![index] as MemoryCheck) as Item } };
      },
      async finish() {
        const ahead = await ending;
        return ahead?.ok ? ahead : end();
      },
      leave() {
        if (over || ending) return;
        // they stay here too: the server takes each once, and a round come back to before they arrive has them already
        if (tries.length > 0) void client.put(`${at}/tries`, { tries });
        for (const index of begun) void client.post(`${at}/begin`, { index });
      },
    },
  };
}
