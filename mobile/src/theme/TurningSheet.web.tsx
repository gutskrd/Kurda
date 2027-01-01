/** The browser cannot take a picture of a page, so there the pages slide. */
import type { View } from 'react-native';
import type { PagePicture, TurningSheetProps } from './turningTypes';

export const PAGES_TURN = false;

export async function pictureOf(_view: View): Promise<PagePicture | null> {
  return null;
}

export function TurningSheet(_: TurningSheetProps): null {
  return null;
}
