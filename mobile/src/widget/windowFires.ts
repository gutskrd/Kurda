import type { ImageSourcePropType } from 'react-native';
import { fireLevel, type FireStage } from '@kurda/shared';
import SPARK from '../../targets/letter-widget/Window.xcassets/fire-spark.imageset/fire-spark.png';
import KINDLING from '../../targets/letter-widget/Window.xcassets/fire-kindling.imageset/fire-kindling.png';
import CAMPFIRE from '../../targets/letter-widget/Window.xcassets/fire-campfire.imageset/fire-campfire.png';
import BIGFIRE from '../../targets/letter-widget/Window.xcassets/fire-bigfire.imageset/fire-bigfire.png';
import BONFIRE from '../../targets/letter-widget/Window.xcassets/fire-bonfire.imageset/fire-bonfire.png';
import BLAZE from '../../targets/letter-widget/Window.xcassets/fire-blaze.imageset/fire-blaze.png';
import NEWROZ from '../../targets/letter-widget/Window.xcassets/fire-newroz.imageset/fire-newroz.png';

/** The streak's fire on the window widget, the app's own at rest: the iPhone widget's pictures, for Android's widget and the preview in Settings. */
const FIRES: Record<Exclude<FireStage, 'cold'>, ImageSourcePropType> = {
  spark: SPARK,
  kindling: KINDLING,
  campfire: CAMPFIRE,
  bigfire: BIGFIRE,
  bonfire: BONFIRE,
  blaze: BLAZE,
  newroz: NEWROZ,
};

/** The fire of a streak of `days`; a number is only shown from the first day on, so it always burns. */
export function windowFire(days: number): ImageSourcePropType {
  const { stage } = fireLevel(days);
  return FIRES[stage === 'cold' ? 'spark' : stage];
}
