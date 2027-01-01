/** How high each piece of a chapter stands, by its id. */
export type Heights = ReadonlyMap<string, number>;

const found = new WeakMap<object, Map<string, Heights>>();

/** The heights measured earlier for `content` laid out `as` it is now, so that a chapter opened again stands at once. */
export const heightsBefore = (content: object, as: string): Heights | null => found.get(content)?.get(as) ?? null;

export function keepHeights(content: object, as: string, heights: Heights): void {
  const sizes = found.get(content) ?? new Map<string, Heights>();
  sizes.set(as, heights);
  found.set(content, sizes);
}
