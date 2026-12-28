/**
 * Kevok's page, which the app carries (pageFile.ts) and shows in a web view: the name it goes by, and which addresses
 * count as it, so nothing the view is somehow taken to is ever listened to.
 */

import { namedAsSite } from '../../theme/pageHeard';

/** The address the page is given. Nothing is fetched from it. */
export const FLIGHT_PAGE = 'https://hevalo.app/flight';

/** The page in the screen's scheme, so its own ground matches the app around it from its first frame. */
export function flightSource(html: string, dark: boolean): { html: string; baseUrl: string } {
  return { html: html.replace('<html ', `<html data-theme="${dark ? 'dark' : 'light'}" `), baseUrl: FLIGHT_PAGE };
}

/** Only the page itself, never another page or another site. Android calls a page it was handed blank. */
export function fromFlightPage(url: string | undefined): boolean {
  return url === FLIGHT_PAGE || url === 'about:blank';
}

/** Who a message is from: the page, by its address or, on Android, by its site. */
export function saidByFlightPage(sender: string | undefined): boolean {
  return fromFlightPage(sender) || namedAsSite(sender, FLIGHT_PAGE);
}
