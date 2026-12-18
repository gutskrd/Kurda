/**
 * Hevalo's significant changes: updates that, where the law has the app stores ask, a supervised minor may use only
 * once a parent says yes. Hevalo decides what counts (docs/app-store/significant-changes.md says how). The first
 * store release has none; each later one is added here, entered in Play Console with the same effective date, and
 * its features check `useStoreConsent` before they open.
 */
import type { TranslationKey } from '../i18n/translations';

export interface SignificantChange {
  /** A stable name, also the key a parent's answer is kept under on the phone. */
  id: string;
  /** The first app version that carries it: a learner whose first version already did got it with the download. */
  version: string;
  /** The day it takes effect (YYYY-MM-DD, from 00:00 UTC), the same effective date as in Play Console. */
  effective: string;
  /** The features it opens; each new or changed place asks for its own key. */
  features: readonly string[];
  /** The sentence the parent reads, in the learner's language; Play Console holds the store's own copy of it. */
  description: TranslationKey;
}

export const SIGNIFICANT_CHANGES: readonly SignificantChange[] = [];
