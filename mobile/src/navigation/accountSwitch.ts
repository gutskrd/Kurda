/**
 * A phone handed from one signed-in account to another (a parent to their child, the child back) starts on the new
 * account's home. Both stacks share route names, so the navigation state would otherwise carry the last account's open
 * pages over, a parent's family page shown to the child.
 */
import { useState } from 'react';

/** True when one signed-in account follows another; signing in or out starts afresh on its own. */
export function accountSwitched(before: string | null, now: string | null): boolean {
  return before !== null && now !== null && before !== now;
}

/** Calls `restart` during the render in which a different account is signed in, so no frame shows the old pages. */
export function useRestartOnAccountSwitch(account: string | null, restart: () => void): void {
  const [shown, setShown] = useState(account);
  if (account !== shown) {
    setShown(account);
    if (accountSwitched(shown, account)) restart();
  }
}
