import { Platform } from 'react-native';
import type { TranslationKey } from '../i18n/translations';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { openLegal } from './links';
import { Alert } from '../theme/Alert';

/**
 * Before the first picture leaves the phone, the person is told that an AI service checks every picture and asked
 * whether that is all right, since personal data may go to a third party's AI only with permission given first. A yes
 * is kept on this phone, so the question comes once; a no, or closing it, chooses no picture and asks again next time.
 */
const KEY = 'hevalo_picture_check_v1';

type Translate = (key: TranslationKey) => string;

/** A yes already known while the app runs, so the next picture need not wait for the stored answer. */
let known = false;

export function pictureCheckAllowed(): boolean {
  return known;
}

export async function allowsPictureCheck(t: Translate, store: DeviceStore = deviceStore): Promise<boolean> {
  if (!known && (await store.get(KEY)) === 'allowed') known = true;
  if (known) return true;
  const allowed = Platform.OS === 'web' ? askInBrowser(t) : await askOnPhone(t);
  if (allowed) {
    known = true;
    await store.set(KEY, 'allowed');
  }
  return allowed;
}

function askOnPhone(t: Translate): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    Alert.alert(
      t('pictures.check.title'),
      t('pictures.check.body'),
      [
        // Reading the policy chooses nothing yet: the question comes again with the next picture.
        {
          text: t('pictures.check.read'),
          onPress: () => {
            openLegal('pictureChecks');
            resolve(false);
          },
        },
        { text: t('pictures.check.notNow'), style: 'cancel', onPress: () => resolve(false) },
        { text: t('pictures.check.allow'), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** A browser shows no phone dialog, so the app's web build asks with the browser's own. */
function askInBrowser(t: Translate): boolean {
  return typeof window !== 'undefined' && typeof window.confirm === 'function' && window.confirm(`${t('pictures.check.title')}\n\n${t('pictures.check.body')}`);
}
