/**
 * Kevok's page on the website (web/flight.html), which the phone shows in a web view: where it is, and which addresses
 * count as it, so nothing the view is somehow taken to is ever listened to.
 */

export const FLIGHT_PAGE = 'https://hevalo.app/flight';

/** The page in the screen's scheme, so its own ground matches the app around it while it loads. */
export function flightUrl(dark: boolean): string {
  return `${FLIGHT_PAGE}?theme=${dark ? 'dark' : 'light'}`;
}

/** Only the page itself, never another page or another site. */
export function fromFlightPage(url: string | undefined): boolean {
  return url === FLIGHT_PAGE || (url?.startsWith(`${FLIGHT_PAGE}?`) ?? false);
}
