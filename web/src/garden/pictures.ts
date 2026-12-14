import { GARDEN_PICTURES, type GardenPictureName } from '@kurda/shared';

/** The painted pictures are served beside the app. */
export const pictureUrl = (name: GardenPictureName): string => `/garden/${name}.webp`;

/** Whether a picture has been painted yet; the visitors come before their pictures do, and wait unseen until then. */
export const isPainted = (name: string): name is GardenPictureName => name in GARDEN_PICTURES;
