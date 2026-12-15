/**
 * The app-wide notices and checks only a signed-in member can get, in their own file so App.tsx fetches them once
 * someone is signed in and a visitor's first download leaves them out.
 */
import { StandingWarnings } from '../reports/StandingWarnings';
import { GiftArrivals } from '../gifts/GiftArrivals';
import { BagNews } from '../gifts/BagNews';
import { BadgeCelebrations } from '../badges/BadgeCelebrations';
import { AccountWatch } from '../reports/AccountWatch';
import { ReconsentPrompt } from '../legal/ReconsentPrompt';

/** Shown wherever the member is, above the app's gates. */
export function MemberNotices(): React.JSX.Element {
  return (
    <>
      <StandingWarnings />
      {/* "Rojda sent you a gift — Open", anywhere in the app. */}
      <GiftArrivals />
      <BagNews />
      {/* A badge earned, celebrated wherever you are, after a game's own result. */}
      <BadgeCelebrations />
    </>
  );
}

/** Inside the gates: nothing here runs while Hevalo is offline, the account is suspended or a parent has it resting. */
export function MemberChecks(): React.JSX.Element {
  return (
    <>
      {/* A limit given or lifted, a hold included, shows as soon as the server says so. */}
      <AccountWatch />
      {/* After the Terms or the Privacy Policy changed, a member is asked to agree again. */}
      <ReconsentPrompt />
    </>
  );
}
