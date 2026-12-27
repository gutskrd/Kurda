import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { Framed, frameTierOf } from '../ranks/art';
import { TIER_NAME_KEY } from '../ranks/format';
import { IconOverlay } from './cosmetic-parts';
import { FACE, FRAMED } from './ProfileHead';
import type { ProfileIcon } from './types';

/**
 * The face at the top of a profile with what it wears: the frame round it, and the icon over the frame's shoulder. Every
 * profile and the shop's preview draw it with this, so a look sits the same wherever it is seen.
 */

export interface FaceLook {
  /** A season frame is drawn from its SKU, a shop frame from its picture. */
  frameSku?: string | null;
  frameUrl?: string | null;
  icon?: ProfileIcon | null;
}

/** Whether a frame is drawn round the face, which makes it larger. */
export const wearsFrame = ({ frameSku, frameUrl }: FaceLook): boolean => !!frameTierOf(frameSku) || !!(frameSku && frameUrl);

export function DressedFace({ look, children }: { look: FaceLook; children: ReactNode }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <View>
      <Framed sku={look.frameSku} url={look.frameUrl} size={FRAMED} label={(tier) => t('season.frameOf', { tier: t(TIER_NAME_KEY[tier]) })}>
        {children}
      </Framed>
      {look.icon ? <IconOverlay icon={look.icon} size={FACE} room={wearsFrame(look) ? (FRAMED - FACE) / 2 : 0} /> : null}
    </View>
  );
}
