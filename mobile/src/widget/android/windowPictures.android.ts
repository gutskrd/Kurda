/**
 * The window widget's pictures, the iPhone widget's own (targets/letter-widget/Window.xcassets), which only Android's
 * bundle carries: the iPhone app has them in its extension already (windowPictures.ts).
 */
import type { WindowPictures } from './windowPictures';
import BOARDS from '../../../targets/letter-widget/Window.xcassets/window-boards.imageset/window-boards.jpg';
import ROOSTER from '../../../targets/letter-widget/Window.xcassets/window-rooster.imageset/window-rooster.jpg';
import HEN from '../../../targets/letter-widget/Window.xcassets/window-hen.imageset/window-hen.jpg';
import APPLE from '../../../targets/letter-widget/Window.xcassets/window-apple.imageset/window-apple.jpg';
import PLEASED from '../../../targets/letter-widget/Window.xcassets/window-pleased.imageset/window-pleased.jpg';
import TEA from '../../../targets/letter-widget/Window.xcassets/window-tea.imageset/window-tea.jpg';
import PIGEON from '../../../targets/letter-widget/Window.xcassets/window-pigeon.imageset/window-pigeon.jpg';
import AWAKE from '../../../targets/letter-widget/Window.xcassets/window-awake.imageset/window-awake.jpg';
import ASLEEP from '../../../targets/letter-widget/Window.xcassets/window-asleep.imageset/window-asleep.jpg';

export const WINDOW_PICTURES: WindowPictures = {
  boards: BOARDS,
  scenes: { rooster: ROOSTER, hen: HEN, apple: APPLE, pleased: PLEASED, tea: TEA, pigeon: PIGEON, awake: AWAKE, asleep: ASLEEP },
};
