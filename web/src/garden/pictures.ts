import type { GardenPictureName } from '@kurda/shared';

/** The painted pictures are served beside the site. */
export const pictureUrl = (name: GardenPictureName): string => `/garden/${name}.webp`;
