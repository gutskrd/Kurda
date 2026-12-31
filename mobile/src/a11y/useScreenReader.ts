import { AccessibilityInfo } from 'react-native';
import { phoneSetting, usePhoneSetting } from './phoneSetting';

const READER = phoneSetting<boolean | null>(
  null,
  // A phone that cannot answer counts as having none on, so nothing waits on it for ever.
  (tell) => void AccessibilityInfo.isScreenReaderEnabled().then(tell, () => tell(false)),
  (tell) => AccessibilityInfo.addEventListener('screenReaderChanged', tell),
  { anew: true },
);

/** Whether a screen reader (VoiceOver, TalkBack) is on, following it as it is turned on or off; null until the phone has answered. */
export function useScreenReaderAnswer(): boolean | null {
  return usePhoneSetting(READER);
}

/** Whether a screen reader is on, taken as off until the phone has answered. */
export function useScreenReader(): boolean {
  return useScreenReaderAnswer() ?? false;
}
