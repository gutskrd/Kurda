import { loadAsync } from 'expo-font';
import SpecialElite from '../../assets/fonts/SpecialElite-Regular.ttf';
import Vazirmatn from '../../assets/fonts/Vazirmatn-Regular.ttf';
import Caveat from '../../assets/fonts/Caveat-Regular.ttf';
import ArefRuqaa from '../../assets/fonts/ArefRuqaa-Regular.ttf';
import Lora from '../../assets/fonts/Lora-Regular.ttf';
import NotoNaskhArabic from '../../assets/fonts/NotoNaskhArabic-Regular.ttf';

/**
 * The writing faces in the web preview, which has no app bundle to build them into: the files the phone embeds,
 * registered under the same family names (shared WRITING_FACES), once, the first time writing is shown.
 */

/** Each family by the file it is in; the names are the phone's, so one style serves both. */
export const FACE_FILES: Readonly<Record<string, number>> = {
  'SpecialElite-Regular': SpecialElite,
  'Vazirmatn-Regular': Vazirmatn,
  'Caveat-Regular': Caveat,
  'ArefRuqaa-Regular': ArefRuqaa,
  'Lora-Regular': Lora,
  'NotoNaskhArabic-Regular': NotoNaskhArabic,
};

let loaded = false;
let loading: Promise<void> | null = null;

export function facesLoaded(): boolean {
  return loaded;
}

/** Loads every face once; a face that cannot load leaves the writing in the browser's own, which still reads. */
export function loadWritingFaces(): Promise<void> {
  loading ??= loadAsync({ ...FACE_FILES }).then(
    () => {
      loaded = true;
    },
    () => {
      loaded = true;
    },
  );
  return loading;
}
