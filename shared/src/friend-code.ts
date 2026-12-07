/**
 * A person's friend code: the short address it holds, how a scanned code is read back to the person it names, and the
 * drawing of the code that both apps make from here, so the website and the phone show the same squares.
 *
 * The address is `<site>/add/<user id>`: the id never changes where a username can, and the website and the app both
 * open that person's profile from it, where the friend request is sent as from anywhere else. The code holds the address
 * in capitals (`friendCodeText`), which QR codes store more densely, so it is a sparse 37 squares a side.
 */
import { DEER_MARK_VIEW } from './art/deer-mark.js';
import { qrModules } from './qr.js';
import { ACCENT, PAGE } from './themes.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The address a friend code holds, on the site at `origin`. */
export function friendCodeUrl(origin: string, userId: string): string {
  return `${origin.replace(/\/+$/, '')}/add/${userId.toLowerCase()}`;
}

/** What a QR code's alphanumeric mode can hold. */
const ALPHANUMERIC = /^[0-9A-Z $%*+\-./:]+$/;

/**
 * What the code itself carries: the address in capitals, which a browser reads the same (the scheme and the host take
 * any case, and both apps read the path in any case), and which a QR code stores in fewer squares. An address that
 * capitals would change is carried as it is.
 */
export function friendCodeText(url: string): string {
  const upper = url.toUpperCase();
  return ALPHANUMERIC.test(upper) ? upper : url;
}

/**
 * The person a scanned code or a pasted link names: a profile on one of `origins` exactly, at `/add/<id>` or
 * `/app/users/<id>`, in any case, its query ignored. Null for anything else, a lookalike host or one with a name or
 * port before it included, so a code from elsewhere opens nothing.
 */
export function friendCodeUserId(text: string, origins: readonly string[]): string | null {
  const link = /^([a-z][a-z0-9+.-]*:\/\/[^/?#\s]+)(\/[^?#\s]*)?(?:[?#]\S*)?$/i.exec(text.trim());
  if (!link) return null;
  const site = link[1]!.toLowerCase();
  if (!origins.some((origin) => origin.replace(/\/+$/, '').toLowerCase() === site)) return null;
  const id = /^\/(?:add|app\/users)\/([^/]+)\/?$/i.exec(link[2] ?? '')?.[1];
  return id && UUID.test(id) ? id.toLowerCase() : null;
}

/** The colours of a friend code, the same in light and dark: dark ink on a light card, which every camera reads. */
export const FRIEND_CODE_INK = {
  paper: '#FFFFFF',
  ink: PAGE.light.ink,
  /** The handle and the line under the code. */
  soft: PAGE.light.inkSoft,
  /** The tile in the middle, in the one accent, and the deer on it. */
  tile: ACCENT.light.fill,
  deer: '#FFFFFF',
} as const;

/** Modules of clear paper round the code, as the standard asks, so a camera finds its edge against anything. */
export const FRIEND_CODE_QUIET = 4;

/** The middle the deer sits in is at most this share of the code's width. */
const MARK_SHARE = 0.2;

/** One module's side in drawing units, so every corner is a whole tenth. */
const UNIT = 10;
/** A single dark module is a dot, and the end of a run a half circle. */
const ROUND = UNIT / 2;
/** A finder pattern's side, in modules. */
const EYE = 7;

export interface FriendCodeMark {
  /** The tile's top-left corner, side and corner radius. */
  x: number;
  y: number;
  size: number;
  radius: number;
  /** Where the deer (`deerMarkPath`, in its `DEER_MARK_VIEW` square) is drawn on the tile. */
  deer: { x: number; y: number; scale: number };
}

export interface FriendCodeDrawing {
  /** The square's side in drawing units, quiet zone included: the drawing's view box is `0 0 size size`. */
  size: number;
  /** Modules a side, without the quiet zone. */
  modules: number;
  /** Every dark module and the three corner eyes as one path, filled nonzero in `FRIEND_CODE_INK.ink`. */
  d: string;
  /** The tile in the middle and the deer on it; null for a code too small or too dense to give up its middle. */
  mark: FriendCodeMark | null;
}

/**
 * The clear middle, in modules: the widest odd number within a fifth of the code, from five. Only up to version 6 (41
 * modules a side), since from version 7 an alignment pattern sits in the very middle.
 */
function middleOf(modules: number): number {
  if (modules > 41) return 0;
  const side = Math.floor(modules * MARK_SHARE);
  const odd = side % 2 === 0 ? side - 1 : side;
  return odd >= 5 ? odd : 0;
}

const n = (v: number): string => String(Math.round(v * 10) / 10);

/** A box drawn clockwise, each corner rounded by its own radius (top-left, top-right, bottom-right, bottom-left). */
function box(x: number, y: number, w: number, h: number, [tl, tr, br, bl]: readonly [number, number, number, number]): string {
  let d = `M${n(x + tl)} ${n(y)}H${n(x + w - tr)}`;
  if (tr) d += `a${n(tr)} ${n(tr)} 0 0 1 ${n(tr)} ${n(tr)}`;
  d += `V${n(y + h - br)}`;
  if (br) d += `a${n(br)} ${n(br)} 0 0 1 ${n(-br)} ${n(br)}`;
  d += `H${n(x + bl)}`;
  if (bl) d += `a${n(bl)} ${n(bl)} 0 0 1 ${n(-bl)} ${n(-bl)}`;
  d += `V${n(y + tl)}`;
  if (tl) d += `a${n(tl)} ${n(tl)} 0 0 1 ${n(tl)} ${n(-tl)}`;
  return `${d}Z`;
}

/** A rounded box drawn the other way round, so inside a clockwise one it cuts a hole under the nonzero rule. */
function hole(x: number, y: number, w: number, r: number): string {
  return (
    `M${n(x + r)} ${n(y)}a${n(r)} ${n(r)} 0 0 0 ${n(-r)} ${n(r)}V${n(y + w - r)}a${n(r)} ${n(r)} 0 0 0 ${n(r)} ${n(r)}` +
    `H${n(x + w - r)}a${n(r)} ${n(r)} 0 0 0 ${n(r)} ${n(-r)}V${n(y + r)}a${n(r)} ${n(r)} 0 0 0 ${n(-r)} ${n(-r)}Z`
  );
}

/** A finder pattern as a soft ring round a soft square, its sides keeping the 1:1:3:1:1 a camera looks for. */
function eye(x: number, y: number): string {
  const r = (k: number): [number, number, number, number] => [k, k, k, k];
  return box(x, y, EYE * UNIT, EYE * UNIT, r(2.2 * UNIT)) + hole(x + UNIT, y + UNIT, 5 * UNIT, 1.4 * UNIT) + box(x + 2 * UNIT, y + 2 * UNIT, 3 * UNIT, 3 * UNIT, r(UNIT));
}

/**
 * The friend code for `text` (`friendCodeText` of the address) at high error correction: its dark modules joined into
 * soft runs, single ones as dots, the eyes rounded, and the middle cleared for the deer's tile with half a module of
 * paper round it. High correction reads the code with that middle gone many times over.
 */
export function friendCodeDrawing(text: string): FriendCodeDrawing {
  const grid = qrModules(text, 'H');
  const modules = grid.length;
  const middle = middleOf(modules);
  const from = (modules - middle) / 2;
  const inEye = (r: number, c: number): boolean => (r < EYE && (c < EYE || c >= modules - EYE)) || (r >= modules - EYE && c < EYE);
  const inMiddle = (r: number, c: number): boolean => middle > 0 && r >= from && r < from + middle && c >= from && c < from + middle;
  const dark = (r: number, c: number): boolean =>
    r >= 0 && c >= 0 && r < modules && c < modules && grid[r]![c]! && !inEye(r, c) && !inMiddle(r, c);
  const at = (i: number): number => (FRIEND_CODE_QUIET + i) * UNIT;

  let d = eye(at(0), at(0)) + eye(at(modules - EYE), at(0)) + eye(at(0), at(modules - EYE));
  for (let r = 0; r < modules; r += 1) {
    for (let c = 0; c < modules; ) {
      if (!dark(r, c)) {
        c += 1;
        continue;
      }
      let end = c;
      while (dark(r, end + 1)) end += 1;
      // A corner rounds where nothing dark meets it from above or below; the run's own ends already have nothing beside.
      const corners = [!dark(r - 1, c), !dark(r - 1, end), !dark(r + 1, end), !dark(r + 1, c)].map((open) => (open ? ROUND : 0));
      d += box(at(c), at(r), (end - c + 1) * UNIT, UNIT, corners as [number, number, number, number]);
      c = end + 1;
    }
  }

  let mark: FriendCodeMark | null = null;
  if (middle > 0) {
    const size = (middle - 1) * UNIT;
    const x = at(from) + UNIT / 2;
    // At the 300 points or so the apps show the code, the deer is large enough to be drawn whole (`DEER_MARK_FULL_FROM`).
    const deer = size * 0.8;
    mark = { x, y: x, size, radius: size * 0.26, deer: { x: x + (size - deer) / 2, y: x + (size - deer) / 2, scale: deer / DEER_MARK_VIEW } };
  }
  return { size: at(modules + FRIEND_CODE_QUIET), modules, d, mark };
}
