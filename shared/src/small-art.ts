/**
 * The shop's pictures that the website also keeps small (scripts/generate-small-pictures.mjs): a background 640 by 360, and
 * an icon, a gift or a frame 192 each way. Most of them stand beside a name or in a list, as wide as a fingertip.
 */

/** Where the small ones of a kind lie, and how wide they are. The backgrounds' are the covers a story wears on a card. */
const SMALL = {
  backgrounds: { dir: '/cosmetics/covers', width: 640 },
  frames: { dir: '/cosmetics/small/frames', width: 192 },
  gifts: { dir: '/cosmetics/small/gifts', width: 192 },
  icons: { dir: '/cosmetics/small/icons', width: 192 },
} as const;

const KEPT_SMALL = /^\/cosmetics\/(backgrounds|frames|gifts|icons)\/([\w-]+)\.(?:png|webp)$/;

/** The small one of the picture at a site path, or null for one that is kept in one size only. */
export function smallArt(path: string): { path: string; width: number } | null {
  const [, kind, name] = KEPT_SMALL.exec(path) ?? [];
  if (!kind) return null;
  const { dir, width } = SMALL[kind as keyof typeof SMALL];
  return { path: `${dir}/${name}.webp`, width };
}
