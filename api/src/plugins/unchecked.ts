/**
 * Reading a request part that no schema checked: a hook that sees every route's body, or a websocket upgrade's query.
 * Only an own string property counts; anything else, inherited names included, reads as absent.
 */
export function uncheckedString(part: unknown, key: string): string | undefined {
  if (typeof part !== 'object' || part === null) return undefined;
  const value: unknown = Object.getOwnPropertyDescriptor(part, key)?.value;
  return typeof value === 'string' ? value : undefined;
}
