import { useContext } from 'react';
import { NavigationRouteContext, useNavigation, usePreventRemove } from '@react-navigation/native';

/**
 * The iOS edge swipe on a page drawn inside a screen (a flow's later question, a story being read): it goes to the
 * page before through `onBack`, as Back does, instead of taking the whole screen away. Every other way out still
 * leaves. Android's back is `useHardwareBack`. Draws nothing, and does nothing outside a screen.
 */
export function SwipeBack({ onBack }: { onBack: () => void }): React.JSX.Element | null {
  return useContext(NavigationRouteContext) ? <Held onBack={onBack} /> : null;
}

function Held({ onBack }: { onBack: () => void }): null {
  const navigation = useNavigation();
  usePreventRemove(true, ({ data }) => {
    // The native stack reports a finished swipe as a pop; buttons and links that leave use other actions.
    if (data.action.type === 'POP') onBack();
    else navigation.dispatch(data.action);
  });
  return null;
}
