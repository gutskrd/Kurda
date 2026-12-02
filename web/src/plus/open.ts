import { PLUS_ON_SALE } from '@kurda/shared';

/**
 * Whether the Hevalo+ page can be opened: while Hevalo+ is on sale, and in development. It sells nothing: it says that
 * Hevalo+ is bought in the phone app. The one link to it is the locked gift vault's, shown only to a known adult.
 */
export const PLUS_PAGE_OPEN = PLUS_ON_SALE || import.meta.env.DEV;
