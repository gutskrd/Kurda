/**
 * The sky the Hevalo+ page opens in: three banks of cloud, one behind the other, over an evening green, the nearer the
 * brighter. The nearest ends in the page's own colour, so the cloud becomes the page the rest is written on. Each bank is
 * its own picture, so the app can stand the member's face between two of them and let each drift by itself.
 */
import { PAGE, type ThemeScheme } from '../themes.js';
import { linearAt, mix, n } from './svg.js';

/** A bank's drawing, one unit a point on a phone. It is wider than any phone, so a bank has room to drift. */
export const CLOUD_BANK = { width: 760, height: 200 } as const;
export type CloudBank = 'far' | 'mid' | 'near';

/** The sky from the top of the page down to the clouds. */
export const PLUS_SKY: Readonly<Record<ThemeScheme, readonly [string, string, string]>> = {
  light: ['#0F4A3C', '#17624F', '#4FA98B'],
  dark: ['#0C352D', '#114A3D', '#2B7A64'],
};

/** Each bank's own tone and what lies lower on it: a shade in its hollows, or for the nearest the page it turns into. */
const TONE: Readonly<Record<ThemeScheme, Readonly<Record<CloudBank, readonly [cloud: string, lower: string]>>>> = {
  light: { far: ['#86C7AE', '#75BBA0'], mid: ['#CFE9DD', '#BADDCD'], near: [PAGE.light.page, PAGE.light.page] },
  dark: { far: ['#2A7561', '#256956'], mid: ['#4A937E', '#40856F'], near: ['#79B7A3', PAGE.dark.page] },
};

/** The hollows between a bank's heaps from left to right, and how round the heap that ends there is. */
type Hollow = readonly [x: number, y: number, r: number];
const HEAPS: Readonly<Record<CloudBank, readonly Hollow[]>> = {
  far: [[-40, 96, 0], [96, 74, 74], [196, 58, 58], [282, 92, 54], [366, 118, 58], [452, 104, 50], [530, 62, 56], [640, 44, 66], [712, 84, 50], [810, 96, 70]],
  mid: [[-60, 120, 0], [72, 96, 78], [152, 78, 46], [250, 112, 62], [330, 146, 56], [420, 150, 52], [500, 116, 54], [612, 84, 68], [692, 108, 48], [820, 128, 80]],
  near: [[-30, 118, 0], [120, 104, 88], [214, 130, 56], [312, 160, 58], [446, 164, 78], [540, 128, 58], [628, 104, 54], [800, 122, 98]],
};

const along = (hollows: readonly Hollow[], dx = 0, dy = 0): string => {
  const [first, ...rest] = hollows as readonly [Hollow, ...Hollow[]];
  return `M${n(first[0] + dx)} ${n(first[1] + dy)}${rest.map(([x, y, r]) => `A${r} ${r} 0 0 1 ${n(x + dx)} ${n(y + dy)}`).join('')}`;
};

/** One bank of cloud, its foot filled to the drawing's end; `id` keeps its colours apart from another drawing's. */
export function cloudBankSvg(bank: CloudBank, scheme: ThemeScheme, id = 'plus-cloud'): string {
  const { width, height } = CLOUD_BANK;
  const [cloud, lower] = TONE[scheme][bank];
  const close = `V${height}H-60Z`;
  const outline = `${along(HEAPS[bank])}${close}`;
  const body =
    bank !== 'near'
      ? `<path d="${outline}" fill="${cloud}"/><path d="${along(HEAPS[bank], 10, 26)}${close}" fill="${lower}"/>`
      : cloud === lower
        ? `<path d="${outline}" fill="${cloud}"/>`
        : `<defs>${linearAt(id, [[0, cloud], [0.5, mix(cloud, lower, 0.66)], [1, lower]], 0, 60, 0, height - 4)}</defs><path d="${outline}" fill="url(#${id})"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${body}</svg>`;
}
