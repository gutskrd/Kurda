/**
 * The point a view turns, leans and grows about. The phone reads whole numbers only from an origin written as text,
 * taking "52.87%" for "87%", which throws the part off the page; a point that is worked out goes to it as values.
 */
export type Origin = [number | string, number | string, number];

/** A point as shares of the view, from 0 to 1, from its top left. */
export const shareOrigin = (x: number, y: number): Origin => [`${percent(x)}%`, `${percent(y)}%`, 0];

/** A point in points from the view's top left. */
export const pointOrigin = (x: number, y: number): Origin => [x, y, 0];

const percent = (share: number): number => Math.round(share * 100_000) / 1000;
