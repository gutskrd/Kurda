import type { ImageSourcePropType } from 'react-native';
import type { WindowScene } from '../window';

export interface WindowPictures {
  /** The shutter's boards the words stand on. */
  boards: ImageSourcePropType;
  scenes: Record<WindowScene, ImageSourcePropType>;
}

/** Only Android draws this widget from the app's code (windowPictures.android.ts); every other build carries no pictures for it. */
export const WINDOW_PICTURES: WindowPictures | null = null;
