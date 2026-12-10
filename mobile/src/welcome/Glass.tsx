/** The welcome's glass on a phone: Skia draws it (GlassCanvas.tsx); the web preview loads Skia first (Glass.web.tsx). */
import { makeImageFromView } from '@shopify/react-native-skia';
import type { RefObject } from 'react';
import type { View } from 'react-native';
import type { Snapshot } from './glassTypes';

export { GlassLens, GlassSkin } from './GlassCanvas';

/** A picture of a view as it stands, for the glass to carry; none when the phone cannot take one. */
export async function snapshotOf(view: RefObject<View | null>): Promise<Snapshot | null> {
  if (!view.current) return null;
  try {
    const image = await makeImageFromView(view as RefObject<View>);
    return image ? { image } : null;
  } catch {
    return null;
  }
}
