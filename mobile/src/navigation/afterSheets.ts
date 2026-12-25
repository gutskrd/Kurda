import type { NavigationAction } from '@react-navigation/native';
import { closeSheets, isLeaving, sheetIsUp, whenClear } from '../theme/sheetLeaving';
import { OVER_APP } from './stackOptions';

/**
 * A page that covers the whole screen, shown or taken away while a sheet or a page of its own window is still on its way
 * out, is dropped by an iPhone, and every full page after it with it. So such a step waits, and any after it behind it.
 * Any other page opens under a sheet, where nobody would see it, so the sheet makes way.
 */

interface Stack {
  routes: readonly { key?: string; name: string }[];
}

/** The pages that cover the screen: the first one over the app, and all that stand on it (stackOptions.ts). */
function fullPages(state: Stack): (string | undefined)[] {
  const first = state.routes.findIndex((r) => OVER_APP.has(r.name));
  return first < 0 ? [] : state.routes.slice(first).map((r) => r.key);
}

const sameFullPages = (a: Stack, b: Stack): boolean => {
  const [was, now] = [fullPages(a), fullPages(b)];
  return was.length === now.length && was.every((key, i) => key === now[i]);
};

const front = (state: Stack): string | undefined => state.routes[state.routes.length - 1]?.key;

let dispatch: ((action: NavigationAction) => void) | null = null;
let held: NavigationAction[] = [];
let letting = false;

function letGo(): void {
  const steps = held;
  held = [];
  letting = true;
  try {
    for (const step of steps) dispatch?.(step);
  } finally {
    letting = false;
  }
}

/** The app's way to take a held step again, set by its navigation container. */
export function carryOnWith(take: ((action: NavigationAction) => void) | null): void {
  dispatch = take;
}

/** What the stack becomes after `action`: `next`, or as it is while the step waits for a sheet. */
export function afterSheets<State extends Stack, Next extends Stack>(state: State, action: NavigationAction, next: Next | null): Next | State | null {
  if (letting || !dispatch || next === null || (next as Stack) === state) return next;
  if (held.length === 0) {
    if (!sheetIsUp() && !isLeaving()) return next;
    if (sameFullPages(state, next)) {
      if (front(state) !== front(next)) closeSheets();
      return next;
    }
    whenClear(letGo);
  }
  held.push(action);
  return state;
}
