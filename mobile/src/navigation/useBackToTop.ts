import { useEffect, type RefObject } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { TabNavigation } from './rootStack';

/** What a tab's page is taken back up by: its list, whatever kind it is, or a way to the top of its own. */
type Climbs =
  | { scrollToTop(): void }
  | { scrollTo(to: { y: number; animated: boolean }): void }
  | { scrollToOffset(to: { offset: number; animated: boolean }): void }
  | { getScrollResponder(): unknown };

/**
 * A tap on the tab that is already open takes its page back to the top. The navigation library leaves this to the phone
 * wherever the phone draws the bar, and the phone does not find the lists of these pages, so each page says what its own is.
 */
export function useBackToTop(page: RefObject<Climbs | null>): void {
  const navigation = useNavigation<TabNavigation>();
  useEffect(
    () =>
      navigation.addListener('tabPress', () => {
        // Told before the tabs change: a tap that only comes to this tab finds its page not in front yet.
        if (navigation.isFocused()) climb(page.current);
      }),
    [navigation, page],
  );
}

function climb(page: Climbs | null): void {
  if (!page) return;
  if ('scrollToTop' in page) page.scrollToTop();
  else if ('scrollTo' in page) page.scrollTo({ y: 0, animated: true });
  else if ('scrollToOffset' in page) page.scrollToOffset({ offset: 0, animated: true });
  // A list in sections only hands out the scroller it stands in.
  else climb(page.getScrollResponder() as Climbs | null);
}
