import { asksForProof } from '@kurda/shared';
import type { Translate } from '../api/errors';
import { Alert } from '../theme/Alert';

/**
 * Asks once before a comment or a group message that tells somebody they are not Kurdish, or mocks how they speak it.
 * True to send, which is at once for everything else; false leaves the words in the field to be changed.
 */
export function askFirst(body: string, t: Translate): Promise<boolean> {
  if (!asksForProof(body)) return Promise.resolve(true);
  return new Promise((resolve) => {
    Alert.alert(
      t('noProof.title'),
      undefined,
      [
        { text: t('noProof.change'), style: 'cancel', onPress: () => resolve(false) },
        { text: t('noProof.send'), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
