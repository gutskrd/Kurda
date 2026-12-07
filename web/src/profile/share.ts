import { friendCodeUrl } from '@kurda/shared';

/**
 * Sharing a profile link through the device's share sheet, or copying it where there is none; the caller words the
 * outcome.
 */
type ShareOutcome = 'shared' | 'copied' | 'failed';

/** The address of a profile, as anybody can open it. */
function profileUrl(userId: string): string {
  return new URL(`/app/users/${userId}`, window.location.origin).toString();
}

async function shareUrl(url: string, title: string): Promise<ShareOutcome> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, url });
      return 'shared';
    } catch {
      // Dismissed or refused, so copying is still a useful fallback.
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export function shareProfileLink(userId: string, name: string): Promise<ShareOutcome> {
  return shareUrl(profileUrl(userId), name);
}

/** The friend code's own short address, which opens the profile with its Add-friend button. */
export function shareFriendCode(userId: string, name: string): Promise<ShareOutcome> {
  return shareUrl(friendCodeUrl(window.location.origin, userId), name);
}
