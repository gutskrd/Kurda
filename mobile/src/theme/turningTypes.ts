/** What a turning page is given (TurningSheet.tsx, its web twin and the tests' stand-in share these). */
import type { SkImage } from '@shopify/react-native-skia';
import type { SharedValue } from 'react-native-reanimated';

/** A picture of a page as it stands. */
export type PagePicture = SkImage;

/** How a page's paper looks as it turns: its back, the light on its roll, and how strong the shadows it throws are. */
export interface SheetLook {
  back: string;
  sheen: string;
  shade: number;
}

export interface TurningSheetProps {
  /** The page's own size, and what is left free on each side of it. */
  width: number;
  height: number;
  gutter: number;
  /** The pages' pictures, in their order; those not taken yet are missing. At least one is there. */
  pictures: SharedValue<readonly (PagePicture | null)[]>;
  /** The page in the air, -1 for none, and how far it has turned. */
  air: SharedValue<{ page: number; t: number }>;
  /** The height the finger took it at. */
  held: SharedValue<number>;
  look: SheetLook;
  /** The pages go from right to left. */
  mirrored: boolean;
}
