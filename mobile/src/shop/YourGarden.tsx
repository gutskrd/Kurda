import { useNavigation } from '@react-navigation/native';
import type { GardenGlimpse } from '@kurda/shared';
import { GardenEmblem } from '../garden/ProfileGarden';
import { useGarden } from '../garden/api';
import { formatNumber, sideBySide } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { ART, YoursRow, YoursRowSkeleton } from './YoursRow';

/**
 * The garden in the Shop, as on the website (web/src/shop/YourGarden.tsx): its emblem and the gems held, opening the
 * garden's seed shop. Buying happens in the garden itself, so a new thing lands where the learner can see and move it.
 * Nothing shows on a server without gardens.
 */
export function YourGarden(): React.JSX.Element | null {
  const { t, locale } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const { answer, error, missing, load } = useGarden();
  const garden = answer?.garden ?? null;
  if (missing) return null;
  if (!garden) {
    if (!error) return <YoursRowSkeleton />;
    return <YoursRow art={<GardenEmblem garden={null} size={ART} />} label={t('garden.eyebrow')} value={t('common.retry')} onPress={() => void load()} testID="shop-your-garden" />;
  }
  const glimpse: GardenGlimpse = {
    level: garden.level,
    things: garden.things.flatMap((x) => (x.u === null || x.v === null ? [] : [{ kind: x.kind, u: x.u, v: x.v, stage: x.stage, ready: x.ready }])),
  };
  return (
    <YoursRow
      art={<GardenEmblem garden={glimpse} size={ART} />}
      label={t('garden.eyebrow')}
      value={sideBySide([t('garden.shop.title'), t('garden.gems', { count: formatNumber(garden.gewher, locale) })], locale)}
      onPress={() => navigation.navigate('Garden', { seeds: true })}
      testID="shop-your-garden"
    />
  );
}
