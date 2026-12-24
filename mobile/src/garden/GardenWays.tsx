/**
 * What a garden's owner reaches for now and then, folded into one spade at the top of the page (a "+" is for posting):
 * new seeds, paths, looks, the animals that came, and showing it to friends. Each comes out as a painted picture with its
 * word beside it, so the page itself keeps nothing but the hill and the one green button.
 */
import { useState, type ReactNode } from 'react';
import { Image, StyleSheet } from 'react-native';
import type { GardenPictureName } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { HeaderButton } from '../navigation/HeaderButton';
import { PLUS_MENU_DISC, PlusMenu } from '../theme/PlusMenu';
import { radii } from '../theme/tokens';
import { pictureOf } from './GardenScene';

/** A garden picture's width and height in its disc: small enough that its corners stay inside the round. */
const ART = 40;

export interface GardenWay {
  key: string;
  label: string;
  art: ReactNode;
  /** the one chosen last, ringed */
  chosen?: boolean;
  onPress: () => void;
  testID: string;
}

/** One of the garden's own painted pictures, for a way's disc. A view with its own sky fills the whole round (`view`). */
export function WayArt({ picture, view = false }: { picture: GardenPictureName; view?: boolean }): React.JSX.Element {
  return <Image source={pictureOf(picture)} style={view ? styles.view : styles.art} resizeMode={view ? 'cover' : 'contain'} accessibilityIgnoresInvertColors />;
}

/** The spade and its ways, each as the first week opens it; while there is only one, the spade does it at once. */
export function GardenWays({ ways }: { ways: readonly GardenWay[] }): React.JSX.Element {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const only = ways.length === 1 ? ways[0] : undefined;
  return (
    <>
      <HeaderButton icon="shovel" label={only ? only.label : t('garden.more')} onPress={only ? only.onPress : () => setOpen(true)} testID={only ? only.testID : 'garden-more'} />
      <PlusMenu visible={open} icon="shovel" title={t('garden.more')} items={ways} onClose={() => setOpen(false)} testID="garden-ways" />
    </>
  );
}

const styles = StyleSheet.create({
  art: { width: ART, height: ART },
  view: { width: PLUS_MENU_DISC, height: PLUS_MENU_DISC, borderRadius: radii.pill },
});
