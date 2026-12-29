import type { ImageSourcePropType } from 'react-native';
import type { LogoMood } from '@kurda/shared';
import ALA from '../../assets/logo/ala.webp';
import BEHAR from '../../assets/logo/behar.webp';
import BERF from '../../assets/logo/berf.webp';
import NEWROZ from '../../assets/logo/newroz.webp';
import SEV from '../../assets/logo/sev.webp';
import XEW from '../../assets/logo/xew.webp';
import YELDA from '../../assets/logo/yelda.webp';
import ZIMAN from '../../assets/logo/ziman.webp';

/** Hevalo's faces on the logo's own days, alone on a clear ground (scripts/generate-logo-moods.mjs). */
export const LOGO_FACES: Record<LogoMood, ImageSourcePropType> = {
  newroz: NEWROZ,
  yelda: YELDA,
  ziman: ZIMAN,
  ala: ALA,
  behar: BEHAR,
  berf: BERF,
  xew: XEW,
  sev: SEV,
};
