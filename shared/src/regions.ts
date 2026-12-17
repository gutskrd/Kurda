/**
 * The countries Hevalo is not offered in. A country's privacy and online-safety law reaches a service that is offered
 * there or that follows what people there do, so a closed country gets no new accounts and no app: the website's edge
 * answers its visitors with a notice instead (web/src/worker.ts), the server refuses sign-ups from it, and the stores
 * leave it off the phone app's list. Reopening one means taking it out of this list once Hevalo meets that country's
 * rules (docs/privacy/regions.md).
 */

/** ISO 3166-1 codes, as the network edge stamps a request with its visitor's country; docs/privacy/regions.md says why each is closed. */
export const CLOSED_REGIONS: readonly string[] = [
  'GB', // United Kingdom
  'BR', // Brazil
  'ID', // Indonesia
  'VN', // Vietnam
  'KP', // North Korea
];

/** The 451 code of a sign-up the server refuses because it comes from a closed country. */
export const REGION_UNAVAILABLE = 'REGION_UNAVAILABLE';

/** How the website's edge tells the app it is being opened from a closed country: a meta tag in the page's head. */
export const CLOSED_REGION_META = 'hevalo-region';

/** Whether `country`, as the edge stamped it, is one Hevalo is not offered in. Unknown or missing is open. */
export function isClosedRegion(country: string | null | undefined): boolean {
  if (typeof country !== 'string') return false;
  return CLOSED_REGIONS.includes(country.trim().toUpperCase());
}
