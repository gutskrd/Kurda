import { loadAsync } from 'expo-font';
import FACE from '../../assets/fonts/InstrumentSerif-Italic.ttf';

/** The welcome's italic serif in the web preview, which has no app bundle to build it into: loaded once, under the phone's name. */
export const SERIF = 'InstrumentSerif-Italic';

let loading: Promise<void> | null = null;
let loaded = false;

export function serifLoaded(): boolean {
  return loaded;
}

/** Loads the face once; if it cannot load, the words stay in the page's own face, which still reads. */
export function loadSerif(): Promise<void> {
  loading ??= loadAsync({ [SERIF]: FACE }).then(
    () => {
      loaded = true;
    },
    () => undefined,
  );
  return loading;
}
