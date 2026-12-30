interface Fiber {
  memoizedProps?: Record<string, unknown>;
  return?: Fiber;
}
/** The props an element was given as a phone reads them, which the web build does not put on the page: the nearest that have `name`. */
export function phoneProps(el: HTMLElement, name: string): Record<string, unknown> {
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'))!;
  let fiber = (el as unknown as Record<string, Fiber | undefined>)[key];
  while (fiber && fiber.memoizedProps?.[name] === undefined) fiber = fiber.return;
  return fiber?.memoizedProps ?? {};
}
