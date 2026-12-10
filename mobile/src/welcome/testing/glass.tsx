/**
 * The welcome's glass in component tests, which cannot draw with Skia: no skin and no lens, and no picture of a view,
 * so the opening keeps its own name on screen as it does where Skia is missing.
 */
import type { LensProps, SkinProps, Snapshot } from '../glassTypes';

export function GlassSkin(_: SkinProps): null {
  return null;
}

export function GlassLens(_: LensProps): null {
  return null;
}

export async function snapshotOf(): Promise<Snapshot | null> {
  return null;
}
