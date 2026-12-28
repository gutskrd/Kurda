import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Under this much height between the status bar and the home indicator, a scene at full size pushes the answers off the page. */
const ROOM = 660;

/** Whether a question's scene draws smaller and closer, so its answers are on the page with it on a short phone. */
export function useShortPhone(): boolean {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return height > 0 && height - insets.top - insets.bottom < ROOM;
}
