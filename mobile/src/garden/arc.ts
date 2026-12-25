/** A point over the garden's page, in points. */
export interface Point {
  x: number;
  y: number;
}

/** Where along a flight its arc is drawn through, from leaving to landing. */
export const ARC_STEPS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];

/** The way from one point to another on an arc that reaches `lift` points over the higher of the two, as the places it passes at `ARC_STEPS`. */
export function arcOf(from: Point, to: Point, lift: number): { x: number[]; y: number[] } {
  const over = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - lift };
  const along = (a: number, c: number, b: number): number[] => ARC_STEPS.map((s) => (1 - s) * (1 - s) * a + 2 * (1 - s) * s * c + s * s * b);
  return { x: along(from.x, over.x, to.x), y: along(from.y, over.y, to.y) };
}
