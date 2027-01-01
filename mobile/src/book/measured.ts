import { useEffect, useState } from 'react';
import { APP_VERSION } from '../feedback/appInfo';
import { deviceStore } from '../keyboard/deviceStore';

/** How high each piece of a chapter stands, by its id. */
export type Heights = ReadonlyMap<string, number>;

/** What was measured while the app runs, by the content it was measured for. */
const found = new WeakMap<object, Map<string, Heights>>();

/**
 * What was measured before the app was last closed. Measuring a chapter builds all of it unseen, which a slow phone takes
 * half a second for, so the heights of the chapters opened last stay on this phone, by what the chapter says.
 */
const KEPT = 'hevalo_book_heights_v1';
const CHAPTERS = 6;
type OnPhone = Readonly<Record<string, Record<string, number>>>;
let onPhone: OnPhone | null = null;

async function readOnPhone(): Promise<OnPhone> {
  const raw = onPhone ? null : await deviceStore.get(KEPT);
  if (onPhone) return onPhone;
  try {
    const kept = JSON.parse(raw ?? 'null') as { app?: unknown; heights?: OnPhone } | null;
    onPhone = (kept?.app === APP_VERSION && kept.heights) || {};
  } catch {
    onPhone = {};
  }
  return onPhone;
}

/** What this phone has of them; null until it has said. */
export function useHeightsOnPhone(): OnPhone | null {
  const [kept, setKept] = useState(onPhone);
  useEffect(() => {
    let live = true;
    void readOnPhone().then((all) => live && setKept(all));
    return () => {
      live = false;
    };
  }, []);
  return kept;
}

/** Test seam: the app as it starts, with nothing read from the phone yet. */
export function forgetHeights(): void {
  onPhone = null;
}

const prints = new WeakMap<object, string>();

/** A short name for what a chapter says, another as soon as a letter of it is. */
function printOf(content: object): string {
  const known = prints.get(content);
  if (known) return known;
  const words = JSON.stringify(content);
  let print = 0;
  for (let i = 0; i < words.length; i += 1) print = (Math.imul(print, 31) + words.charCodeAt(i)) | 0;
  const name = `${words.length}:${print}`;
  prints.set(content, name);
  return name;
}

/** The heights measured earlier for `content` laid out `as` it is now: null when there are none, undefined until the phone has said. */
export function heightsBefore(content: object, as: string, kept: OnPhone | null): Heights | null | undefined {
  const now = found.get(content)?.get(as);
  if (now) return now;
  if (!kept) return undefined;
  const earlier = kept[`${printOf(content)}:${as}`];
  return earlier ? new Map(Object.entries(earlier)) : null;
}

/** Whether these were measured since the app was started, and not on another day, under letters that may have changed since. */
export const measuredNow = (content: object, as: string): boolean => found.get(content)?.has(as) ?? false;

export function keepHeights(content: object, as: string, heights: Heights): void {
  const sizes = found.get(content) ?? new Map<string, Heights>();
  sizes.set(as, heights);
  found.set(content, sizes);
  const key = `${printOf(content)}:${as}`;
  void readOnPhone().then((all) => {
    const others = Object.entries(all).filter(([name]) => name !== key);
    onPhone = Object.fromEntries([...others.slice(1 - CHAPTERS), [key, Object.fromEntries(heights)]]);
    return deviceStore.set(KEPT, JSON.stringify({ app: APP_VERSION, heights: onPhone }));
  });
}
