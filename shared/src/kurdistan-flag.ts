/**
 * Kurdistan's flag, which no state-based flag set has, drawn by Hevalo itself. On its own, without the country set in
 * flags.ts, so a screen that shows only this flag does not load every state's.
 */

/** The width and height the flag is drawn at, in its own units: 3:2, like the country flags. */
const W = 513;
const H = 342;

/**
 * Red, white and green, with the golden sun of twenty-one rays in the middle, its rays reaching a quarter of the
 * flag's height from the centre, well into the red and the green, and its disc an eighth, as the flag is drawn.
 * `square` keeps only the middle square, for a round sign that clips it to a circle.
 */
export function kurdistanFlagSvg(square = false): string {
  const cx = W / 2;
  const cy = H / 2;
  const n = 21;
  const tip = H / 4;
  const foot = H * 0.124;
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    // One ray points straight up; each is a narrow triangle whose base meets the next one's at the disc.
    const a = (i / n) * 2 * Math.PI - Math.PI / 2;
    const half = Math.PI / n;
    const at = (r: number, t: number): string => `${(cx + r * Math.cos(t)).toFixed(1)} ${(cy + r * Math.sin(t)).toFixed(1)}`;
    pts.push(`M${at(foot, a - half)}L${at(tip, a)}L${at(foot, a + half)}Z`);
  }
  const band = H / 3;
  const view = square ? `${(W - H) / 2} 0 ${H} ${H}` : `0 0 ${W} ${H}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">` +
    `<path fill="#ED2024" d="M0 0h${W}v${band}H0z"/>` +
    `<path fill="#FFF" d="M0 ${band}h${W}v${band}H0z"/>` +
    `<path fill="#278E43" d="M0 ${band * 2}h${W}v${band}H0z"/>` +
    `<g fill="#FEBD11"><circle cx="${cx}" cy="${cy}" r="${(foot + 0.5).toFixed(1)}"/><path d="${pts.join('')}"/></g>` +
    `</svg>`
  );
}
