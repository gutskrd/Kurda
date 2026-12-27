import type { ImageSourcePropType } from 'react-native';
import type { FireStage } from '@kurda/shared';
import type { WindowScene } from '../window';

export interface WindowPictures {
  /** The shutter's boards the words stand on. */
  boards: ImageSourcePropType;
  scenes: Record<WindowScene, ImageSourcePropType>;
  /** The streak's fire at each stage it burns. */
  fires: Record<Exclude<FireStage, 'cold'>, ImageSourcePropType>;
}

/** Only Android draws this widget from the app's code (windowPictures.android.ts); every other build carries no pictures for it. */
export const WINDOW_PICTURES: WindowPictures | null = null;
