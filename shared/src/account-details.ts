/**
 * Correcting an account's details from the console: the name, the username and the email address. The API and the console
 * both read these shapes (api/src/admin/account-details.ts).
 */

/** An address the team is moving an account to, waiting for the link sent there. */
export interface EmailMove {
  email: string;
  /** when the link went, and when it stops working */
  at: string;
  until: string;
}

/** What the console shows beside the form (GET /admin/users/:id/details). */
export interface AccountDetailsView {
  moving: EmailMove | null;
}

/** A correction (PUT /admin/users/:id/details): only what is named changes. */
export interface AccountCorrection {
  /** null takes the name away, so the username stands in for it */
  displayName?: string | null;
  username?: string;
  /** asked to confirm first; the account keeps its old address until then */
  email?: string;
  /** for the person's history; they are never shown it */
  reason: string;
}
