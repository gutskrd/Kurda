interface Fiber {
  memoizedProps?: Record<string, unknown>;
  stateNode?: unknown;
  return?: Fiber | null;
  child?: Fiber | null;
  sibling?: Fiber | null;
}

/** The way down to what drew this element, the nearest first. */
function wayTo(el: HTMLElement, from: Fiber | null | undefined, above: readonly Fiber[] = []): readonly Fiber[] | null {
  for (let fiber = from; fiber; fiber = fiber.sibling) {
    const way = [fiber, ...above];
    if (fiber.stateNode === el) return way;
    const below = wayTo(el, fiber.child, way);
    if (below) return below;
  }
  return null;
}

/**
 * The props an element was given as a phone reads them, which the web build does not put on the page: the nearest that
 * have `name`. Looked for from the top, since the element itself may still hold what it was drawn with before.
 */
export function phoneProps(el: HTMLElement, name: string): Record<string, unknown> {
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'))!;
  let top = (el as unknown as Record<string, Fiber | undefined>)[key];
  while (top?.return) top = top.return;
  const drawn = (top?.stateNode as { current?: Fiber } | undefined)?.current;
  return wayTo(el, drawn)?.find((fiber) => fiber.memoizedProps?.[name] !== undefined)?.memoizedProps ?? {};
}
