/** Where letter drafts are kept (drafts.ts), apart from the paper tables so signing out does not load them. */
export const DRAFTS_KEY = 'hevalo_letter_drafts';

/** Every draft let go: at sign-out, so nobody at this browser next finds what was being written. */
export function forgetDrafts(): void {
  try {
    localStorage.removeItem(DRAFTS_KEY);
  } catch {
    // nothing could be kept, so nothing is left behind
  }
}
