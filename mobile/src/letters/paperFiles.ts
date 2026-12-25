// What a sheet of paper is painted with, bundled with the app, by name; scripts/generate-stickers.mjs writes this file.
import type { ImageSourcePropType } from 'react-native';
import rough from '../../assets/papers/rough.webp';
import handmade from '../../assets/papers/handmade.webp';
import linen from '../../assets/papers/linen.webp';
import fibre from '../../assets/papers/fibre.webp';
import petals from '../../assets/papers/petals.webp';
import clouds from '../../assets/papers/clouds.webp';
import aged from '../../assets/papers/aged.webp';
import chalk from '../../assets/papers/chalk.webp';
import flecks from '../../assets/papers/flecks.webp';

export const PAPER_FILES = {
  rough,
  handmade,
  linen,
  fibre,
  petals,
  clouds,
  aged,
  chalk,
  flecks,
} satisfies Record<string, ImageSourcePropType>;
