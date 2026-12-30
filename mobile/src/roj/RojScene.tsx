import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ROJ_W, type RojItem } from '@kurda/shared';
import type { Translate } from '../api/errors';
import { useI18n } from '../i18n/I18nContext';
import { ON_MEDIA } from '../theme/MediaGlass';
import { Text } from '../theme/Text';
import { spacing, typography } from '../theme/tokens';
import { RojFilm, type Playable } from './film/RojFilm';
import { isPainted } from './make';
import { RojOver, RojPaint } from './RojPicture';
import { RojShots, WithPhoto, sidesOf } from './RojShots';
import type { Stage } from './stage';

/**
 * One Roj being looked at, in the player of a day and on a page of Home: its sides, its video over the first picture, and
 * what lies over the photo, with a wheel until the picture is there.
 */

/** Whether the words are what is seen first: their maker said so, or the photo beside them is gone. */
export const opensOnWords = ({ layers: { page }, picture }: RojItem): boolean => page !== undefined && (page.first === true || picture === null);
export const swapLabel = (t: Translate, { layers }: RojItem): string => t(layers.page ? 'roj.swapPage' : 'roj.swap');

export function RojScene({
  item,
  owner,
  stage,
  swapped,
  onSwap,
  onHold,
  failed,
  onReady,
  film,
}: {
  item: RojItem;
  owner: string;
  stage: Pick<Stage, 'width'>;
  /** The second side is the large one. */
  swapped: boolean;
  onSwap: () => void;
  /** A finger is on the small side, or has left it. */
  onHold: (held: boolean) => void;
  failed: boolean;
  onReady: (ok: boolean) => void;
  /** Its video, where it has one that may be played. */
  film: Playable | null;
}): React.JSX.Element {
  const { t } = useI18n();
  const [here, setHere] = useState(isPainted(item.kind));
  /** Where the one who looks has put the small side, which nobody else sees. */
  const [corner, setCorner] = useState(item.layers.corner);
  const words = swapped && item.layers.page !== undefined;
  const scale = stage.width / ROJ_W;
  return (
    <>
      {isPainted(item.kind) ? (
        <RojPaint item={item} width={stage.width} owner={owner} />
      ) : (
        <RojShots
          sides={sidesOf(item)}
          corner={corner}
          onCorner={setCorner}
          onHold={onHold}
          scale={scale}
          swapped={swapped}
          onSwap={onSwap}
          swapLabel={swapLabel(t, item)}
          onLoad={() => {
            setHere(true);
            onReady(true);
          }}
          onError={() => onReady(false)}
        />
      )}
      {film ? <RojFilm {...film} /> : null}
      <WithPhoto away={words}>
        <RojOver layers={item.layers} scale={scale} />
      </WithPhoto>
      {words ? null : item.making && !here ? (
        <View style={styles.wait}>
          <Text style={styles.failed}>{t('roj.film.making')}</Text>
        </View>
      ) : film ? null : failed ? (
        <View style={styles.wait}>
          <Text style={styles.failed}>{t('roj.noPicture')}</Text>
        </View>
      ) : !here ? (
        <View style={styles.wait} pointerEvents="none">
          <ActivityIndicator color={ON_MEDIA.ink} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  wait: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  failed: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, textAlign: 'center', paddingHorizontal: spacing.lg },
});
