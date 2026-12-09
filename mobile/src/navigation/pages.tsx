import { useCallback, type ReactElement } from 'react';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { AppErrorBoundary } from '../errors/AppErrorBoundary';
import { Arrive, originOf } from '../theme/origin';
import { cardOptions } from './stackOptions';

/**
 * What the signed-in stack (App.tsx) and child mode (family/ChildRoot.tsx) share about their pages, so a child's page
 * opens, closes and recovers from a crash as everyone else's does.
 */

/**
 * Back from a screen, only while it is the one in front. A second tap during the transition, or an exit that
 * arrives after a page was pushed over it, would otherwise close whichever screen is on top.
 */
export const backFrom = (navigation: { isFocused(): boolean; goBack(): void }) => (): void => {
  if (navigation.isFocused()) navigation.goBack();
};

type CardOptions = (args: { route: { key: string } }) => NativeStackNavigationOptions;

/**
 * A pushed page. One opened by a press on a card, tile or header button fades in while growing out of what was
 * pressed (theme/origin); any other slides in. Decided once per page when first drawn, so a page that faded in fades
 * back out over its card. `heldCard` is one whose swipe would leave a game or round under way.
 */
export function useCardOptions(): { card: CardOptions; heldCard: CardOptions } {
  const reduceMotion = useReducedMotion();
  const card = useCallback<CardOptions>(({ route }) => cardOptions(!reduceMotion && originOf(route.key) !== null), [reduceMotion]);
  const heldCard = useCallback<CardOptions>((args) => ({ ...card(args), gestureEnabled: false }), [card]);
  return { card, heldCard };
}

/**
 * Every page is wrapped in `Arrive`, which grows a press-opened page out of what was pressed. A page that throws shows
 * its own recovery, with the way back it came; the home (route `Tabs`) has no way back, only another try.
 */
export function pageLayout({
  children,
  route,
  options,
  navigation,
}: {
  children: ReactElement;
  route: { key: string; name: string };
  options: NativeStackNavigationOptions;
  navigation: { goBack(): void };
}): ReactElement {
  return (
    <Arrive routeKey={route.key} grows={options.animation === 'fade'}>
      <AppErrorBoundary onBack={route.name === 'Tabs' ? undefined : () => navigation.goBack()}>{children}</AppErrorBoundary>
    </Arrive>
  );
}
