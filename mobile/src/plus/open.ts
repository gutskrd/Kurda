import { PLUS_ON_SALE } from '@kurda/shared';

/**
 * Whether the Hevalo+ page can be opened: while Hevalo+ is on sale, and in a development build, so the page can be
 * looked at with the switch off. The shop and the family page link to it for a known adult whose checkout is open,
 * and Settings keeps the way to it for a member, who manages their subscription there.
 */
export const PLUS_PAGE_OPEN = PLUS_ON_SALE || (typeof __DEV__ === 'boolean' && __DEV__);
