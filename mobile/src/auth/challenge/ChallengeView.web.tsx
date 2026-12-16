import type { ChallengeAction, ChallengeMessage } from './page';

/** The web build of the app runs no check: the website has its own, and this build is only for previews. */
export const CHALLENGE_RUNS = false;

/** Draws nothing in the web build (ChallengeView.tsx is the phone's). */
export function ChallengeView(_props: { action: ChallengeAction; locale: string; dark: boolean; shown: boolean; onMessage: (message: ChallengeMessage) => void }): null {
  return null;
}
