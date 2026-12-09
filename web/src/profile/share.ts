import { friendCodeUrl } from '@kurda/shared';
import { shareOrCopy, type ShareOutcome } from '../lib/shareOrCopy';

/**
 * Sharing a profile link through the device's share sheet, or copying it where there is none; the caller words the
 * outcome.
 */

/** The address of a profile, as anybody can open it. */
function profileUrl(userId: string): string {
  return new URL(`/app/users/${userId}`, window.location.origin).toString();
}

export function shareProfileLink(userId: string, name: string): Promise<ShareOutcome> {
  return shareOrCopy({ title: name, url: profileUrl(userId) });
}

/** The friend code's own short address, which opens the profile with its Add-friend button. */
export function shareFriendCode(userId: string, name: string): Promise<ShareOutcome> {
  return shareOrCopy({ title: name, url: friendCodeUrl(window.location.origin, userId) });
}
