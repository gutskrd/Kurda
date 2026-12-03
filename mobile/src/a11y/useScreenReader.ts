import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Whether a screen reader (VoiceOver, TalkBack) is on, following it as it is turned on or off; null until the phone has answered. */
export function useScreenReaderAnswer(): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    // A phone that cannot answer counts as having none on, so nothing waits on it for ever.
    AccessibilityInfo.isScreenReaderEnabled().then(
      (v) => {
        if (alive) setOn(v);
      },
      () => {
        if (alive) setOn(false);
      },
    );
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return on;
}

/** Whether a screen reader is on, taken as off until the phone has answered. */
export function useScreenReader(): boolean {
  return useScreenReaderAnswer() ?? false;
}
