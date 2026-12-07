import { POLICY_VERSION } from '@kurda/shared';

/**
 * Consent policy constants. The version is the date in @kurda/shared (legal.ts) that the Terms and Privacy pages show;
 * moving it when either materially changes makes /me say needsReconsent: true, and the apps ask the member to agree
 * again (POST /me/consent). The parental-consent age is `DIGITAL_CONSENT_AGE` in @kurda/shared, applied from the birth
 * month on every ask (users/age.ts).
 */
export const CURRENT_POLICY_VERSION = POLICY_VERSION;
