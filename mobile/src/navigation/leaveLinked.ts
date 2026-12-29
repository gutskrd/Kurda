/**
 * Leaving a screen a link can open (a riddle, a proverb, an exercise): back to the screen that opened it, or else to
 * `home`, its collection. A link lays the tabs under the screen, so for a screen that came with an address the tabs
 * count as nothing behind it; the screen then replaces itself with `home`, and Back from there goes to the tabs.
 */

/** `path` is the address a link opened it with. */
type Route = { name: string; path?: string };

export type LeavingNavigation<S extends string> = {
  canGoBack(): boolean;
  goBack(): void;
  replace(screen: S): void;
  getState(): { index: number; routes: ReadonlyArray<Route> };
};

export function leaveLinked<S extends string>(navigation: LeavingNavigation<S>, home: S): void {
  const { index, routes } = navigation.getState();
  const laidByLink = routes[index]?.path !== undefined && routes[index - 1]?.name === 'Tabs';
  if (navigation.canGoBack() && !laidByLink) navigation.goBack();
  else navigation.replace(home);
}
