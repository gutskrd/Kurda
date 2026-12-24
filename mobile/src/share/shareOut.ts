import { Share } from 'react-native';

/**
 * Hand a message to the system share sheet, with the address at the end of the text. Dismissing the sheet is a
 * choice, not a failure, so nothing is said either way.
 */
export function shareOut(text: string): void {
  void Share.share({ message: text }).catch(() => undefined);
}
