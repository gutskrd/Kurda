/**
 * The royal field's figures: the winged stag traced from the owner's reference, leaping with his forelegs tucked and
 * his wings raised, and the four-point star he leaps toward. The stag keeps the reference's proportions and its
 * scissor-cut edge exactly, so nothing here may smooth, thin or restyle him.
 */

/**
 * The stag as traced, in the reference's own pixels: 401 wide and 567 tall, facing right, his antlers' top at y 0.
 * `body` is his outline with the near wing, `wing` the far wing showing past his chest, `eye` the hole cut for his eye.
 */
const TRACE = {
  body: [
    181, 0.2, 182, 28.5, 189, 43.5, 194, 49.2, 195, 56.5, 241.8, 93, 237.2, 96, 215.2, 91, 207.5, 87, 197.2, 87, 193.8, 65.2, 186.5, 49, 179, 51.2,
    184, 66.2, 183, 81.8, 177.8, 77.5, 170.8, 55.5, 170.8, 47.2, 165.5, 45, 160, 46.2, 161, 57.5, 165.8, 69, 164.2, 70, 158.8, 62.5, 153.8, 36.2,
    141, 35.2, 148, 68.5, 155.2, 78.8, 179.5, 93.8, 185.2, 101.8, 211.2, 108.8, 229.8, 111, 210.5, 126, 189, 138.2, 199.2, 152.8, 220.5, 151.8, 232,
    139.2, 231, 167.5, 228, 182.2, 229, 192.5, 221, 218.2, 219, 235.5, 208.2, 240, 195.5, 255, 163.2, 235, 129.2, 208, 124.5, 202, 102.2, 187, 9.8,
    95.2, 8, 103.5, 3, 112.2, 0, 135.5, 5, 157.5, 10.2, 165.8, 37.5, 185.8, 41, 191.2, 38.5, 194, 24, 197.2, 21.2, 217.8, 38.2, 231.8, 63.8, 236,
    42.2, 245, 52, 262.5, 68.2, 271.8, 90.5, 269.8, 83, 280.5, 93.2, 289.8, 115.5, 288.8, 130.5, 282.8, 128, 291.5, 138.2, 298.8, 172.8, 295, 153.5,
    306, 129.5, 314, 126.8, 313.5, 115.2, 299, 102.5, 303, 91.2, 302, 76.5, 309, 45.2, 309, 13.2, 319, 27.2, 333.8, 45.5, 338.8, 52.2, 342.8, 71,
    338.2, 71, 377.5, 83, 420.5, 78, 432.5, 65, 447.2, 61, 521.5, 56, 529.5, 45, 540.2, 51.2, 566.8, 64.8, 553.5, 77.8, 528.5, 87.8, 454.2, 93.2,
    447.8, 100.8, 443.5, 124, 416, 121, 433.5, 113.2, 445.8, 133.5, 460.8, 141.2, 469.8, 151, 471.2, 148, 482.5, 138, 491.2, 143.2, 514.5, 152.8,
    504.5, 161.8, 490.5, 168.8, 466.2, 135.8, 437.5, 132.8, 427.5, 135.2, 421.8, 145.5, 417.8, 156.8, 406.5, 161.5, 393, 142.2, 393, 139.2, 385.8,
    167.2, 391.8, 207.5, 387.8, 216, 413.5, 250, 442.2, 249, 460.5, 243, 476.5, 233, 491.2, 232, 498.5, 213.2, 503, 212, 505.2, 210.2, 528.8, 220.5,
    524.8, 239.8, 511.5, 266.8, 457.5, 267.8, 444.2, 271.5, 438, 247.8, 408.5, 244.8, 401.2, 252.8, 385.2, 268, 364, 270, 370.5, 266, 382.5, 260,
    391.2, 260, 397.5, 292.5, 390.8, 299, 401.2, 301, 435.5, 286.2, 445, 290.2, 468.8, 312.8, 446.5, 316.8, 434.5, 314.8, 416.5, 315.8, 390.2, 307.8,
    374.2, 284.2, 372, 280.8, 370.5, 284.8, 356.5, 282.8, 347.5, 283.8, 332.2, 296.8, 294.5, 297, 156, 313.8, 129.2, 324.5, 120.8, 327.8, 114.2,
    337.8, 105.5, 340.8, 94.2, 334.8, 87.5, 336.8, 81.2, 333.8, 64.2, 330.5, 61, 324.2, 60, 293.5, 78, 275.2, 77, 257, 83.8, 253.5, 80, 245.2, 78,
    230.8, 66.5, 236.8, 42.5, 234.8, 23.2, 230, 22.2, 230, 31.5, 225, 41.2, 222, 56.5, 220.2, 57, 214.8, 53.5, 213.8, 11.2, 200, 11.2, 202, 34.5,
    200, 35.8, 195.8, 28.5, 190.8, 3.2
  ],
  wing: [
    395.5, 83, 390, 88.2, 381, 108.5, 365, 130.5, 356, 139.2, 345, 158.5, 303, 202.2, 303, 273.5, 306.2, 281.8, 330.8, 274.5, 332.8, 264.2, 321.2,
    263, 319, 261, 352.5, 249.8, 362.8, 237.5, 361.8, 230.2, 357.5, 223, 347, 222, 366.5, 214.8, 386.8, 197.5, 390.8, 183.5, 388.8, 172.2, 373, 175,
    391.8, 157.5, 391.8, 148.2, 399.8, 132.5, 399.8, 98.2
  ],
  eye: [
    282, 92.2, 277.5, 102, 266.8, 102.5, 270.2, 92.8, 274.2, 90.8
  ],
};

const pairs = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]]);

/** The stag's size in his own units. */
export const STAG_SIZE = { width: 401, height: 567 };

/** The stag's outlines, `{ solid, holes }`, scaled by `k` with his feet's baseline at `at`, facing right or (`facing` -1) left. */
export function stag(at, k, facing = 1) {
  const place = (o) => o.map(([x, y]) => [at[0] + facing * x * k, at[1] + (y - STAG_SIZE.height) * k]);
  return { solid: [pairs(TRACE.body), pairs(TRACE.wing)].map(place), holes: [pairs(TRACE.eye)].map(place) };
}

/**
 * The four-point star: long points up and down, shorter ones to the sides, its sides drawn in toward its heart, so
 * its points are fine and its middle full. `r` is its height from the middle, `wide` the side points' share of it.
 */
export function star([cx, cy], r, { wide = 0.72, waist = 0.2 } = {}) {
  const tips = [[0, -r], [r * wide, 0], [0, r], [-r * wide, 0]];
  const out = [];
  for (let i = 0; i < 4; i++) {
    const a = tips[i];
    const b = tips[(i + 1) % 4];
    const c = [(a[0] + b[0]) * waist, (a[1] + b[1]) * waist];
    for (let s = 0; s < 14; s++) {
      const t = s / 14;
      const m = 1 - t;
      out.push([cx + m * m * a[0] + 2 * m * t * c[0] + t * t * b[0], cy + m * m * a[1] + 2 * m * t * c[1] + t * t * b[1]]);
    }
  }
  return out;
}

/** The bounds of several outlines, [x0, y0, x1, y1]. */
export function bounds(outlines) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const o of outlines) {
    for (const [x, y] of o) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  return [x0, y0, x1, y1];
}
