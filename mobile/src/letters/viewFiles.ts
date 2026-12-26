// The pictures of the letters screen's window, bundled with the app; scripts/generate-letter-view.mjs writes this file.
import type { ImageSourcePropType } from 'react-native';
import type { TreeSky } from '@kurda/shared';
import day from '../../assets/letter-view/day.webp';
import dayClouds from '../../assets/letter-view/day-clouds.webp';
import dawn from '../../assets/letter-view/dawn.webp';
import dawnClouds from '../../assets/letter-view/dawn-clouds.webp';
import dusk from '../../assets/letter-view/dusk.webp';
import duskClouds from '../../assets/letter-view/dusk-clouds.webp';
import night from '../../assets/letter-view/night.webp';
import nightClouds from '../../assets/letter-view/night-clouds.webp';
import brushPerched from '../../assets/letter-view/brush-perched.webp';
import brushHappy from '../../assets/letter-view/brush-happy.webp';
import brushSleep from '../../assets/letter-view/brush-sleep.webp';
import brushBob from '../../assets/letter-view/brush-bob.webp';
import brushPeck1 from '../../assets/letter-view/brush-peck-1.webp';
import brushPeck2 from '../../assets/letter-view/brush-peck-2.webp';
import brushPeck from '../../assets/letter-view/brush-peck.webp';
import brushTurn from '../../assets/letter-view/brush-turn.webp';
import brushFront from '../../assets/letter-view/brush-front.webp';
import brushHello from '../../assets/letter-view/brush-hello.webp';
import brushPerchedLetter from '../../assets/letter-view/brush-perched-letter.webp';
import brushPeck1Letter from '../../assets/letter-view/brush-peck-1-letter.webp';
import brushPeck2Letter from '../../assets/letter-view/brush-peck-2-letter.webp';
import brushFlyUpLetter from '../../assets/letter-view/brush-fly-up-letter.webp';
import brushFlyOutLetter from '../../assets/letter-view/brush-fly-out-letter.webp';
import brushFlyDownLetter from '../../assets/letter-view/brush-fly-down-letter.webp';
import brushFlyInLetter from '../../assets/letter-view/brush-fly-in-letter.webp';
import brushTurnLetter from '../../assets/letter-view/brush-turn-letter.webp';
import brushFrontLetter from '../../assets/letter-view/brush-front-letter.webp';

/** The view at each hour, and the clouds that drift over its sky. */
export const VIEW_FILES: Record<TreeSky, { scene: ImageSourcePropType; clouds: ImageSourcePropType }> = {
  day: { scene: day, clouds: dayClouds },
  dawn: { scene: dawn, clouds: dawnClouds },
  dusk: { scene: dusk, clouds: duskClouds },
  night: { scene: night, clouds: nightClouds },
};

/** The brushwork laid over a pigeon, by its pose, with `-letter` when it holds one. */
export const BRUSH_FILES: Readonly<Partial<Record<string, ImageSourcePropType>>> = {
  'perched': brushPerched,
  'happy': brushHappy,
  'sleep': brushSleep,
  'bob': brushBob,
  'peck-1': brushPeck1,
  'peck-2': brushPeck2,
  'peck': brushPeck,
  'turn': brushTurn,
  'front': brushFront,
  'hello': brushHello,
  'perched-letter': brushPerchedLetter,
  'peck-1-letter': brushPeck1Letter,
  'peck-2-letter': brushPeck2Letter,
  'fly-up-letter': brushFlyUpLetter,
  'fly-out-letter': brushFlyOutLetter,
  'fly-down-letter': brushFlyDownLetter,
  'fly-in-letter': brushFlyInLetter,
  'turn-letter': brushTurnLetter,
  'front-letter': brushFrontLetter,
};
