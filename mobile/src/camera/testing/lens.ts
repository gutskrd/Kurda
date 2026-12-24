import { vi } from 'vitest';
import type { LensCamera, LensEvents, LensSide, LensZoom } from '../../../modules/hevalo-lens';

/**
 * Hevalo's own camera as a page sees it. A test mocks `modules/hevalo-lens` with `lensModule`, says which phone this is
 * with `phone`, and speaks as the phone does with `say`.
 */

export const VIEW = { uri: 'file:///view.jpg', width: 1536, height: 2048 };
export const FACE = { uri: 'file:///face.jpg', width: 1536, height: 2048 };
const SHOTS = { back: VIEW, front: FACE } as const;
const NEAR: LensZoom = { steps: [0.5, 1, 2], least: 0.5, most: 8 };

type Heard = (event?: unknown) => void;
const heard = new Map<keyof LensEvents, Set<Heard>>();
let sides: readonly LensSide[] = [];

export const phone = {
  /** The phone has Hevalo's own camera at all. */
  has: true,
  together: true,
  zoom: NEAR as LensZoom | undefined,
  open: vi.fn(async (_sides: readonly LensSide[]): Promise<void> => undefined),
  take: vi.fn(async (_options: { light: boolean }): Promise<void> => undefined),
  close: vi.fn(async () => undefined),
  near: vi.fn(),
  focus: vi.fn(),
};

export function resetLens(): void {
  phone.has = true;
  phone.together = true;
  phone.zoom = NEAR;
  phone.open.mockReset().mockResolvedValue(undefined);
  phone.take.mockReset().mockResolvedValue(undefined);
  phone.close.mockClear();
  phone.near.mockClear();
  phone.focus.mockClear();
  heard.clear();
}

export function say<Name extends keyof LensEvents>(name: Name, ...event: Parameters<LensEvents[Name]>): void {
  for (const listener of heard.get(name) ?? []) listener(event[0]);
}

const camera: LensCamera = {
  get together() {
    return phone.together;
  },
  openAsync: async (wanted) => {
    await phone.open(wanted);
    sides = wanted;
    return Object.fromEntries(wanted.map((side) => [side, phone.zoom ?? { steps: [1], least: 1, most: 1 }]));
  },
  closeAsync: phone.close,
  takeAsync: async (options) => {
    await phone.take(options);
    return Object.fromEntries(sides.map((side) => [side, SHOTS[side]]));
  },
  zoom: phone.near,
  focus: phone.focus,
  addListener: (name, listener) => {
    const all = heard.get(name) ?? new Set<Heard>();
    heard.set(name, all.add(listener as Heard));
    return { remove: () => void all.delete(listener as Heard) };
  },
};
export const lensModule = {
  get lensCamera() {
    return phone.has ? camera : null;
  },
  LensView: () => null,
};
