/**
 * The server is up but its database is away for a moment, as when it restarts. The API answers 503 with this code and
 * says when to come back, and the apps ask once more for whatever they were reading before showing an error.
 */

export const BRIEF_OUTAGE_CODE = 'BRIEF_OUTAGE';

/** A restarted database is back within a few seconds. */
export const BRIEF_OUTAGE_RETRY_SECONDS = 2;

/** How long an app waits before asking again: spread out, so everyone who was refused does not return at once. */
export function briefOutageWaitMs(random: () => number = Math.random): number {
  return Math.round(BRIEF_OUTAGE_RETRY_SECONDS * 1000 * (1 + random()));
}
